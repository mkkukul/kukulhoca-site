import { readExistingSession } from "@/lib/auth";
import { canEnterRoom, deniedRoomResponse } from "@/lib/access";
import { snapshotRoomApi, viewRoomApi } from "@/lib/rooms-api";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ roomId: string }> }) {
  const { roomId } = await context.params;
  const room = await viewRoomApi(roomId);
  if (!room) return Response.json({ error: "Oda bulunamadı." }, { status: 404 });
  const session = readExistingSession(request);
  if (!canEnterRoom(session, room)) return deniedRoomResponse();
  const membership = session?.rooms[roomId];
  const viewerId = membership ? session?.pid ?? null : null;
  const snapshot = await snapshotRoomApi(roomId, viewerId, false);
  if (!snapshot) return Response.json({ error: "Oda bulunamadı." }, { status: 404 });
  const includeScores = membership?.role === "teacher" || Boolean(snapshot.room.you?.admitted);
  const scored = includeScores ? await snapshotRoomApi(roomId, viewerId, true) : snapshot;
  return Response.json(
    {
      room: scored?.room ?? snapshot.room,
      scores: scored?.scores ?? [],
      exists: true,
      hasPin: snapshot.hasPin,
      locked: snapshot.locked,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
