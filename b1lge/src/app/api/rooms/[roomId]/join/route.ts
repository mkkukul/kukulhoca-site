import { assertSameOrigin, newId, readSession, sessionCookie } from "@/lib/auth";
import { accountCanEnterRoom, canEnterRoom, coachIdOf, deniedRoomResponse, teacherMembershipValid } from "@/lib/access";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { ensureCoachRoomApi, joinRoomApi, setRoomLiveApi, snapshotRoomApi, viewRoomApi } from "@/lib/rooms-api";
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
  if (!canEnterRoom(session, room)) return deniedRoomResponse();

  const teacherAccount = session.account?.role === "teacher" && accountCanEnterRoom(session, room);
  if (teacherAccount || teacherMembershipValid(session, room)) {
    if (teacherAccount && !teacherMembershipValid(session, room)) {
      const coachId = coachIdOf(session);
      const created = coachId ? await ensureCoachRoomApi(session.account!.name, coachId) : null;
      if (!created || created.roomId !== roomId) {
        return Response.json({ error: "Öğretmen oturumu geçersiz." }, { status: 403 });
      }
      session.pid = created.teacherId;
      session.rooms[roomId] = { role: "teacher", token: created.teacherToken };
    }
    await setRoomLiveApi(roomId, true);
    const snapshot = await snapshotRoomApi(roomId, session.pid, false);
    return Response.json(
      { room: snapshot?.room },
      { headers: { "Set-Cookie": sessionCookie(session, request), "Cache-Control": "no-store" } },
    );
  }

  if (session.rooms[roomId]?.role === "teacher") {
    return Response.json({ error: "Öğretmen oturumu geçersiz." }, { status: 403 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    name?: string;
    pin?: string;
    muted?: boolean;
    cameraOff?: boolean;
  };
  const membership = session.rooms[roomId];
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
    identity: session.account?.userId ? `user:${session.account.userId}` : `guest:${participantId}`,
  });
  if (!result.ok) return Response.json({ error: result.error }, { status: result.status });

  session.pid = result.participant.id;
  session.rooms[roomId] = { role: "student", token: result.participant.id };
  return Response.json(
    { room: result.room },
    { headers: { "Set-Cookie": sessionCookie(session, request), "Cache-Control": "no-store" } },
  );
}
