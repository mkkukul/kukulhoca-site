import { readExistingSession } from "@/lib/auth";
import { canEnterRoom, deniedRoomResponse } from "@/lib/access";
import { getRoom, teacherToken } from "@/lib/store";
import { localEventStream, participantOf, roomEventsApi, viewRoomApi, wasRemoved } from "@/lib/rooms-api";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ roomId: string }> }) {
  const { roomId } = await context.params;
  const room = await viewRoomApi(roomId);
  if (!room) return Response.json({ error: "Oda bulunamadı." }, { status: 404 });
  const session = readExistingSession(request);
  if (!session || !canEnterRoom(session, room)) return deniedRoomResponse();
  const membership = session.rooms[roomId];
  if (!membership) return Response.json({ error: "Oturum gerekli." }, { status: 401 });
  if (membership.role === "teacher" && membership.token !== room.teacherToken) {
    return Response.json({ error: "Öğretmen oturumu geçersiz." }, { status: 403 });
  }
  if (!participantOf(room, session.pid) && membership.role !== "teacher" && !wasRemoved(room, session.pid)) {
    return Response.json({ error: "Bu odadan çıkarıldınız." }, { status: 403 });
  }

  const remote = await roomEventsApi(request, roomId, session.pid);
  if (remote) return remote;

  const local = getRoom(roomId);
  if (!local) return Response.json({ error: "Oda bulunamadı." }, { status: 404 });
  if (membership.role === "teacher" && membership.token !== teacherToken(local)) {
    return Response.json({ error: "Öğretmen oturumu geçersiz." }, { status: 403 });
  }
  return localEventStream(request, local, session.pid);
}
