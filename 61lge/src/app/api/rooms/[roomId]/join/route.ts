import { assertSameOrigin, newId, readSession, sessionCookie } from "@/lib/auth";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { joinRoomApi, setRoomLiveApi, snapshotRoomApi, viewRoomApi } from "@/lib/rooms-api";
import { cleanName, cleanPin } from "@/lib/sanitize";

export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ roomId: string }> }) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  const { roomId } = await context.params;
  if (!rateLimit(clientKey(request, `join:${roomId}`), 20, 60_000)) {
    return Response.json({ error: "Çok fazla deneme. Biraz bekleyin." }, { status: 429 });
  }
  const room = await viewRoomApi(roomId);
  if (!room) return Response.json({ error: "Oda bulunamadı." }, { status: 404 });

  const session = readSession(request);
  const membership = session.rooms[roomId];
  if (membership?.role === "teacher" && membership.token === room.teacherToken && session.pid === room.teacherId) {
    await setRoomLiveApi(roomId, true);
    const snapshot = await snapshotRoomApi(roomId, session.pid, false);
    return Response.json(
      { room: snapshot?.room },
      { headers: { "Set-Cookie": sessionCookie(session, request), "Cache-Control": "no-store" } },
    );
  }

  const body = (await request.json().catch(() => ({}))) as {
    name?: string;
    pin?: string;
    muted?: boolean;
    cameraOff?: boolean;
  };
  const participantId = membership?.role === "student" ? session.pid : newId(12);
  const joinName = session.account?.name ? session.account.name : body.name;
  const trusted =
    session.account?.sourceRole === "ogr" &&
    Boolean(session.account.kocId) &&
    session.account.kocId === room.coachId;
  const result = await joinRoomApi(roomId, participantId, cleanName(joinName), cleanPin(body.pin), {
    trusted,
    muted: typeof body.muted === "boolean" ? body.muted : true,
    cameraOff: Boolean(body.cameraOff),
  });
  if (!result.ok) return Response.json({ error: result.error }, { status: result.status });

  session.pid = result.participant.id;
  session.rooms[roomId] = { role: "student", token: result.participant.id };
  return Response.json(
    { room: result.room },
    { headers: { "Set-Cookie": sessionCookie(session, request), "Cache-Control": "no-store" } },
  );
}
