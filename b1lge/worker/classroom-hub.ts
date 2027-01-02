import { DurableObject } from "cloudflare:workers";
import {
  applyAction,
  createRoom,
  endAbandonedLessons,
  ensureCoachRoom,
  exportRooms,
  findCoachRoom,
  findInviteRoom,
  getRoom,
  importRooms,
  joinStudent,
  publicRoom,
  teacherGraceDeadline,
  scoreboard,
  setPublishSession,
  setRoomLive,
  subscribe,
  takeSessionSlot,
  teacherToken,
  type StoredRoom,
} from "../src/lib/store";

type HubOp =
  | { op: "create"; name: string; pin: string }
  | { op: "ensure"; name: string; coachId: string }
  | { op: "lookup"; coachId: string }
  | { op: "live"; roomId: string; live: boolean }
  | { op: "invite"; code: string }
  | { op: "view"; roomId: string }
  | { op: "snapshot"; roomId: string; viewerId: string | null; scores: boolean }
  | {
      op: "join";
      roomId: string;
      participantId: string;
      name: string;
      pin: string;
      trusted?: boolean;
      muted?: boolean;
      cameraOff?: boolean;
      identity?: string;
    }
  | { op: "action"; roomId: string; participantId: string; teacher: boolean; token: string; body: Record<string, unknown> }
  | { op: "slot"; roomId: string; participantId: string }
  | { op: "publish"; roomId: string; participantId: string; sessionId: string };

export class ClassroomHub extends DurableObject {
  private loaded = false;

  private async load() {
    if (this.loaded) return;
    const rows = (await this.ctx.storage.get<StoredRoom[]>("rooms")) || [];
    importRooms(rows);
    this.loaded = true;
  }

  private async save() {
    await this.ctx.storage.put("rooms", exportRooms());
  }

  async fetch(request: Request): Promise<Response> {
    await this.load();
    const url = new URL(request.url);
    if (url.pathname === "/events") return this.events(request, url);
    if (request.method !== "POST") return new Response("Not found", { status: 404 });
    const body = (await request.json()) as HubOp;
    const result = this.run(body);
    if (body.op !== "view" && body.op !== "snapshot" && body.op !== "lookup" && body.op !== "invite") await this.save();
    await this.armGrace();
    return Response.json(result);
  }

  async alarm() {
    await this.load();
    endAbandonedLessons();
    await this.save();
    await this.armGrace();
  }

  private async armGrace() {
    const due = teacherGraceDeadline();
    if (due) await this.ctx.storage.setAlarm(due);
  }

  private viewOf(room: NonNullable<ReturnType<typeof getRoom>>) {
    const sessionOwners: Record<string, string> = {};
    for (const item of room.ownedSessions) sessionOwners[item.id] = item.participantId;
    for (const person of room.participants.values()) {
      if (person.publishSessionId) sessionOwners[person.publishSessionId] = person.id;
    }
    return {
      id: room.id,
      demo: room.demo,
      hasPin: Boolean(room.pinHash),
      locked: room.locked,
      ended: room.ended,
      coachId: room.coachId,
      inviteCode: room.inviteCode,
      teacherId: room.teacherId,
      teacherToken: teacherToken(room),
      participants: [...room.participants.values()],
      sessionOwners,
      removed: [...room.removed],
    };
  }

  private run(body: HubOp) {
    if (body.op === "create") {
      const created = createRoom(body.name, body.pin);
      if (!created) return null;
      return {
        roomId: created.room.id,
        teacherId: created.teacher.id,
        teacherToken: teacherToken(created.room),
        demo: created.room.demo,
      };
    }
    if (body.op === "ensure") {
      const created = ensureCoachRoom(body.name, body.coachId);
      if (!created) return null;
      return {
        roomId: created.room.id,
        teacherId: created.teacher.id,
        teacherToken: teacherToken(created.room),
        demo: created.room.demo,
        created: created.created,
        inviteCode: created.room.inviteCode,
        live: created.room.live,
      };
    }
    if (body.op === "lookup") {
      const room = findCoachRoom(body.coachId);
      return room ? { roomId: room.id, live: room.live } : null;
    }
    if (body.op === "live") {
      return setRoomLive(body.roomId, Boolean(body.live));
    }
    if (body.op === "invite") {
      const room = findInviteRoom(body.code);
      return room ? { roomId: room.id } : null;
    }
    if (body.op === "view") {
      const room = getRoom(body.roomId);
      if (!room) return null;
      return this.viewOf(room);
    }
    if (body.op === "snapshot") {
      const room = getRoom(body.roomId);
      if (!room) return null;
      return {
        room: publicRoom(room, body.viewerId),
        scores: body.scores ? publicRoom(room, body.viewerId).scores : [],
        hasPin: Boolean(room.pinHash),
        locked: room.locked,
      };
    }
    if (body.op === "join") {
      const room = getRoom(body.roomId);
      if (!room) return { ok: false, status: 404, error: "Oda bulunamadı." };
      const result = joinStudent(room, body.participantId, body.name, body.pin, {
        trusted: body.trusted,
        muted: body.muted,
        cameraOff: body.cameraOff,
        identity: body.identity,
      });
      if (!result.ok) return result;
      return { ok: true, participant: result.participant, room: publicRoom(room, result.participant.id) };
    }
    if (body.op === "action") {
      const room = getRoom(body.roomId);
      if (!room) return { ok: false, status: 404, error: "Oda bulunamadı." };
      if (body.teacher && (body.token !== teacherToken(room) || body.participantId !== room.teacherId)) {
        return { ok: false, status: 403, error: "Öğretmen oturumu geçersiz." };
      }
      const actor = room.participants.get(body.participantId);
      if (!actor) return { ok: false, status: 403, error: "Bu odadan çıkarıldınız veya engellendiniz." };
      if (body.teacher) actor.role = "teacher";
      const ending =
        String(body.body.type || "") === "end" || (String(body.body.type || "") === "leave" && actor.role === "teacher");
      const snapshot = ending ? publicRoom(room, actor.id) : null;
      const result = applyAction(room, actor, body.body);
      if (!result.ok) return result;
      if (ending && snapshot) {
        return { ok: true, room: { ...snapshot, ended: true, you: snapshot.you }, scores: [] };
      }
      const live = getRoom(body.roomId);
      if (!live) return { ok: false, status: 404, error: "Oda bulunamadı." };
      return { ok: true, room: publicRoom(live, actor.id), scores: publicRoom(live, actor.id).scores };
    }
    if (body.op === "slot") {
      const room = getRoom(body.roomId);
      if (!room) return false;
      return takeSessionSlot(room, body.participantId);
    }
    const room = getRoom(body.roomId);
    if (!room) return false;
    return setPublishSession(body.roomId, body.participantId, body.sessionId);
  }

  private events(request: Request, url: URL) {
    const roomId = url.searchParams.get("roomId") || "";
    const pid = url.searchParams.get("pid") || "";
    const room = getRoom(roomId);
    if (!room) return Response.json({ error: "Oda bulunamadı." }, { status: 404 });
    const encoder = new TextEncoder();
    let unsubscribe = () => {};
    let heartbeat: ReturnType<typeof setInterval> | undefined;
    const stream = new ReadableStream({
      start: (controller) => {
        const send = (payload: string) => {
          try {
            controller.enqueue(encoder.encode(payload));
          } catch {
            unsubscribe();
          }
        };
        unsubscribe = subscribe(room, pid, (payload) => {
          send(payload);
          if (payload.includes("\"kicked\":true")) {
            unsubscribe();
            if (heartbeat) clearInterval(heartbeat);
            try {
              controller.close();
            } catch {
              /* already closed */
            }
            void this.save().then(() => this.armGrace());
          }
        });
        heartbeat = setInterval(() => send(": ping\n\n"), 15000);
        void this.save().then(() => this.armGrace());
        request.signal.addEventListener("abort", () => {
          if (heartbeat) clearInterval(heartbeat);
          unsubscribe();
          try {
            controller.close();
          } catch {
            /* already closed */
          }
          void this.save().then(() => this.armGrace());
        });
      },
      cancel: () => {
        if (heartbeat) clearInterval(heartbeat);
        unsubscribe();
        void this.save().then(() => this.armGrace());
      },
    });
    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache, no-transform",
      },
    });
  }
}
