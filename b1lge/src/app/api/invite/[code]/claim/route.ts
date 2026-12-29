import { assertSameOrigin, bindInvite, readSession, sessionCookie } from "@/lib/auth";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { lookupInviteApi, viewRoomApi } from "@/lib/rooms-api";

export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ code: string }> }) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  if (!rateLimit(clientKey(request, "invite-claim"), 20, 60_000)) {
    return Response.json({ error: "Çok fazla deneme. Biraz bekleyin." }, { status: 429 });
  }
  const { code } = await context.params;
  const found = await lookupInviteApi(code);
  if (!found) return Response.json({ error: "Davet bulunamadı veya ders sona erdi." }, { status: 404 });
  const room = await viewRoomApi(found.roomId);
  if (!room || room.ended) return Response.json({ error: "Davet bulunamadı veya ders sona erdi." }, { status: 404 });
  const session = readSession(request);
  bindInvite(session, room.id, room.inviteCode || code);
  return Response.json(
    { roomId: room.id },
    { headers: { "Set-Cookie": sessionCookie(session, request), "Cache-Control": "no-store" } },
  );
}
