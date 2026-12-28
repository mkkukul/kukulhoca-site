import { DurableObject } from "cloudflare:workers";
import {
  applyAction,
  createRoom,
  exportRooms,
  getRoom,
  importRooms,
  joinStudent,
  publicRoom,
  scoreboard,
  setPublishSession,
  subscribe,
  takeSessionSlot,
  teacherToken,
  type StoredRoom,
} from "../src/lib/store";

type HubOp =
  | { op: "create"; name: string; pin: string }
  | { op: "view"; roomId: string }
  | { op: "snapshot"; roomId: string; viewerId: string | null; scores: boolean }
  | { op: "join"; roomId: string; participantId: string; name: string; pin: string }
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
    if (body.op !== "view" && body.op !== "snapshot") await this.save();
    return Response.json(result);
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
    if (body.op === "view") {
      const room = getRoom(body.roomId);
      if (!room) return null;
      return {
        id: room.id,
        demo: room.demo,
        hasPin: Boolean(room.pinHash),
        locked: room.locked,
        teacherId: room.teacherId,
        teacherToken: teacherToken(room),
        participants: [...room.participants.values()],
      };
    }
    if (body.op === "snapshot") {
      const room = getRoom(body.roomId);
      if (!room) return null;
      return {
        room: publicRoom(room, body.viewerId),
        scores: body.scores ? scoreboard(room) : [],
        hasPin: Boolean(room.pinHash),
        locked: room.locked,
      };
    }
    if (body.op === "join") {
      const room = getRoom(body.roomId);
      if (!room) return { ok: false, status: 404, error: "Oda bulunamadı." };
      const result = joinStudent(room, body.participantId, body.name, body.pin);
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
      const result = applyAction(room, actor, body.body);
      if (!result.ok) return result;
      return { ok: true, room: publicRoom(room, actor.id), scores: scoreboard(room) };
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
        unsubscribe = subscribe(room, pid, send);
        heartbeat = setInterval(() => send(": ping\n\n"), 15000);
        request.signal.addEventListener("abort", () => {
          if (heartbeat) clearInterval(heartbeat);
          unsubscribe();
          try {
            controller.close();
          } catch {
            /* already closed */
          }
        });
      },
      cancel: () => {
        if (heartbeat) clearInterval(heartbeat);
        unsubscribe();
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
