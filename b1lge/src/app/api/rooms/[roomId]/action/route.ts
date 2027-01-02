import { assertSameOrigin, readExistingSession } from "@/lib/auth";
import { canEnterRoom, deniedRoomResponse } from "@/lib/access";
import { rateLimit } from "@/lib/rate-limit";
import { actionRoomApi, participantOf, viewRoomApi } from "@/lib/rooms-api";
import { closeSfuPublish } from "@/lib/sfu";

export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ roomId: string }> }) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  const { roomId } = await context.params;
  const room = await viewRoomApi(roomId);
  if (!room) return Response.json({ error: "Oda bulunamadı." }, { status: 404 });

  const session = readExistingSession(request);
  if (!session || !canEnterRoom(session, room)) return deniedRoomResponse();
  const membership = session.rooms[roomId];
  if (!membership) return Response.json({ error: "Oturum gerekli." }, { status: 401 });
  if (membership.role === "teacher" && (membership.token !== room.teacherToken || session.pid !== room.teacherId)) {
    return Response.json({ error: "Öğretmen oturumu geçersiz." }, { status: 403 });
  }

  const actor = participantOf(room, session.pid);
  if (!actor) return Response.json({ error: "Bu odadan çıkarıldınız veya engellendiniz." }, { status: 403 });

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const type = String(body.type || "");
  const limit = type === "erase" ? 80 : type === "cursor" || type === "laser" ? 40 : type === "chat" ? 8 : type === "speaking" ? 8 : 20;
  if (!rateLimit(`${actor.id}:${type === "cursor" || type === "laser" ? "pointer" : type}`, limit, 2000)) {
    return Response.json({ error: "Çok hızlı işlem. Biraz yavaşlayın." }, { status: 429 });
  }

  const teacherOnly = new Set([
    "admit",
    "admitAll",
    "reject",
    "lock",
    "waitingRoom",
    "kick",
    "muteAll",
    "studentsCannotUnmute",
    "studentsCannotCamera",
    "cameraAll",
    "requestMedia",
    "pen",
    "pin",
    "chatMode",
    "stage",
    "lowerHand",
    "end",
    "lessonTitle",
    "freeze",
    "focus",
    "testAuth",
    "view",
    "layout",
    "page",
  ]);
  const teacher = membership.role === "teacher";
  if (teacherOnly.has(type) && actor.role !== "teacher") {
    return Response.json({ error: "Bu işlem yalnızca öğretmene açıktır." }, { status: 403 });
  }

  const kickTarget =
    type === "kick" ? room.participants.find((person) => person.id === String(body.participantId || "")) : undefined;
  const result = await actionRoomApi(roomId, session.pid, teacher, membership.token, body);
  if (!result.ok) return Response.json({ error: result.error }, { status: result.status });
  if (kickTarget?.publishSessionId) {
    await closeSfuPublish(kickTarget.publishSessionId).catch(() => undefined);
  }
  return Response.json(
    { room: result.room, scores: result.scores },
    { headers: { "Cache-Control": "no-store" } },
  );
}
