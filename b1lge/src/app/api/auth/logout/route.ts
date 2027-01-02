import { assertSameOrigin, readExistingSession, sessionCookie } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  const session = readExistingSession(request);
  if (!session) {
    return Response.json({ user: null }, { headers: { "Cache-Control": "no-store" } });
  }
  delete session.account;
  for (const [roomId, membership] of Object.entries(session.rooms)) {
    if (membership.role === "teacher") delete session.rooms[roomId];
  }
  return Response.json(
    { user: null },
    { headers: { "Set-Cookie": sessionCookie(session, request), "Cache-Control": "no-store" } },
  );
}
