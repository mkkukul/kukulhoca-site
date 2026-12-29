import { assertSameOrigin, readExistingSession } from "@/lib/auth";
import { canEnterRoom, deniedRoomResponse } from "@/lib/access";
import { rateLimit } from "@/lib/rate-limit";
import { participantOf, publishSessionApi, takeSlotApi, viewRoomApi } from "@/lib/rooms-api";
import { createSfuSession, sfuReady } from "@/lib/sfu";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  if (!sfuReady()) return Response.json({ error: "Önizleme kipinde SFU kullanılmaz.", demo: true }, { status: 409 });
  const body = (await request.json().catch(() => ({}))) as { roomId?: string };
  const roomId = String(body.roomId || "");
  const room = await viewRoomApi(roomId);
  if (!room) return Response.json({ error: "Oda bulunamadı." }, { status: 404 });
  const session = readExistingSession(request);
  if (!session) return Response.json({ error: "Oturum gerekli." }, { status: 401 });
  if (!canEnterRoom(session, room)) return deniedRoomResponse();
  const membership = session.rooms[roomId];
  const actor = participantOf(room, session.pid);
  if (!membership || !actor || !actor.admitted) {
    return Response.json({ error: "Odaya kabul edilmeden medya bağlanamaz." }, { status: 403 });
  }
  if (membership.role === "teacher" && (membership.token !== room.teacherToken || session.pid !== room.teacherId)) {
    return Response.json({ error: "Öğretmen oturumu geçersiz." }, { status: 403 });
  }
  if (!rateLimit(`${actor.id}:sfu-session`, 24, 10 * 60_000) || !(await takeSlotApi(roomId, actor.id))) {
    return Response.json({ error: "Çok fazla medya oturumu açıldı. Biraz bekleyin." }, { status: 429 });
  }
  try {
    const created = await createSfuSession();
    const published = await publishSessionApi(roomId, actor.id, created.sessionId);
    if (!published) {
      return Response.json({ error: "Medya oturumu odaya yazılamadı." }, { status: 502 });
    }
    return Response.json({ sessionId: created.sessionId }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "SFU oturumu açılamadı.";
    return Response.json({ error: message }, { status: 502 });
  }
}
