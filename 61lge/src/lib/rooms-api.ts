import {
  applyAction,
  createRoom,
  getRoom,
  joinStudent,
  publicRoom,
  scoreboard,
  setPublishSession,
  subscribe,
  takeSessionSlot,
  teacherToken,
  type Room,
} from "./store";
import type { Participant, RoomPublic } from "./types";

export type RoomView = {
  id: string;
  demo: boolean;
  hasPin: boolean;
  locked: boolean;
  teacherId: string;
  teacherToken: string;
  participants: Participant[];
};

type HubOp =
  | { op: "create"; name: string; pin: string }
  | { op: "view"; roomId: string }
  | { op: "snapshot"; roomId: string; viewerId: string | null; scores: boolean }
  | { op: "join"; roomId: string; participantId: string; name: string; pin: string }
  | { op: "action"; roomId: string; participantId: string; teacher: boolean; token: string; body: Record<string, unknown> }
  | { op: "slot"; roomId: string; participantId: string }
  | { op: "publish"; roomId: string; participantId: string; sessionId: string };

function onCloudflareWorkers() {
  return typeof navigator !== "undefined" && navigator.userAgent === "Cloudflare-Workers";
}

async function hub(): Promise<DurableObjectStub | null> {
  // Node `next start` (Grok Build) must keep the in-memory store.
  // Async getCloudflareContext falls back to Wrangler platform proxy and would
  // attach a broken local Durable Object stub outside the Workers runtime.
  if (!onCloudflareWorkers()) return null;
  try {
    const { getCloudflareContext } = await import("@opennextjs/cloudflare");
    const { env } = getCloudflareContext();
    const ns = (env as { CLASSROOM?: DurableObjectNamespace }).CLASSROOM;
    if (!ns) return null;
    return ns.get(ns.idFromName("hub"));
  } catch {
    return null;
  }
}

async function callHub<T>(body: HubOp): Promise<T> {
  const stub = await hub();
  if (!stub) throw new Error("Classroom hub unavailable");
  const res = await stub.fetch("https://classroom/op", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return (await res.json()) as T;
}

function viewOf(room: Room): RoomView {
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

export async function createRoomApi(name: string, pin: string) {
  if (await hub()) return callHub<{ roomId: string; teacherId: string; teacherToken: string; demo: boolean } | null>({ op: "create", name, pin });
  const created = createRoom(name, pin);
  if (!created) return null;
  return {
    roomId: created.room.id,
    teacherId: created.teacher.id,
    teacherToken: teacherToken(created.room),
    demo: created.room.demo,
  };
}

export async function viewRoomApi(roomId: string): Promise<RoomView | null> {
  if (await hub()) return callHub<RoomView | null>({ op: "view", roomId });
  const room = getRoom(roomId);
  return room ? viewOf(room) : null;
}

export async function snapshotRoomApi(roomId: string, viewerId: string | null, scores: boolean) {
  if (await hub()) {
    return callHub<{ room: RoomPublic; scores: ReturnType<typeof scoreboard>; hasPin: boolean; locked: boolean } | null>({
      op: "snapshot",
      roomId,
      viewerId,
      scores,
    });
  }
  const room = getRoom(roomId);
  if (!room) return null;
  const snapshot = publicRoom(room, viewerId);
  return {
    room: snapshot,
    scores: scores ? scoreboard(room) : [],
    hasPin: Boolean(room.pinHash),
    locked: room.locked,
  };
}

export async function joinRoomApi(roomId: string, participantId: string, name: string, pin: string) {
  if (await hub()) {
    return callHub<
      | { ok: true; participant: Participant; room: RoomPublic }
      | { ok: false; status: number; error: string }
      | { ok: false; status: 404; error: string }
    >({ op: "join", roomId, participantId, name, pin });
  }
  const room = getRoom(roomId);
  if (!room) return { ok: false as const, status: 404, error: "Oda bulunamadı." };
  const result = joinStudent(room, participantId, name, pin);
  if (!result.ok) return result;
  return { ok: true as const, participant: result.participant, room: publicRoom(room, result.participant.id) };
}

export async function actionRoomApi(
  roomId: string,
  participantId: string,
  teacher: boolean,
  token: string,
  body: Record<string, unknown>,
) {
  if (await hub()) {
    return callHub<
      | { ok: true; room: RoomPublic; scores: ReturnType<typeof scoreboard> }
      | { ok: false; status: number; error: string }
    >({ op: "action", roomId, participantId, teacher, token, body });
  }
  const room = getRoom(roomId);
  if (!room) return { ok: false as const, status: 404, error: "Oda bulunamadı." };
  if (teacher && (token !== teacherToken(room) || participantId !== room.teacherId)) {
    return { ok: false as const, status: 403, error: "Öğretmen oturumu geçersiz." };
  }
  const actor = room.participants.get(participantId);
  if (!actor) return { ok: false as const, status: 403, error: "Bu odadan çıkarıldınız veya engellendiniz." };
  if (teacher) actor.role = "teacher";
  const result = applyAction(room, actor, body);
  if (!result.ok) return result;
  return { ok: true as const, room: publicRoom(room, actor.id), scores: scoreboard(room) };
}

export async function takeSlotApi(roomId: string, participantId: string) {
  if (await hub()) return callHub<boolean>({ op: "slot", roomId, participantId });
  const room = getRoom(roomId);
  if (!room) return false;
  return takeSessionSlot(room, participantId);
}

export async function publishSessionApi(roomId: string, participantId: string, sessionId: string) {
  if (await hub()) return callHub<boolean>({ op: "publish", roomId, participantId, sessionId });
  return setPublishSession(roomId, participantId, sessionId);
}

export async function roomEventsApi(request: Request, roomId: string, participantId: string): Promise<Response | null> {
  const stub = await hub();
  if (!stub) return null;
  const url = new URL("https://classroom/events");
  url.searchParams.set("roomId", roomId);
  url.searchParams.set("pid", participantId);
  return stub.fetch(url, { signal: request.signal });
}

export function localEventStream(request: Request, room: Room, participantId: string) {
  const encoder = new TextEncoder();
  let unsubscribe = () => {};
  let heartbeat: ReturnType<typeof setInterval> | undefined;
  const stream = new ReadableStream({
    start(controller) {
      const send = (payload: string) => {
        try {
          controller.enqueue(encoder.encode(payload));
        } catch {
          unsubscribe();
        }
      };
      unsubscribe = subscribe(room, participantId, send);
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
    cancel() {
      if (heartbeat) clearInterval(heartbeat);
      unsubscribe();
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}

export function participantOf(view: RoomView, id: string) {
  return view.participants.find((person) => person.id === id);
}
