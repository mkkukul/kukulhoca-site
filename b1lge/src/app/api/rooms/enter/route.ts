import { assertSameOrigin, readExistingSession, sessionCookie } from "@/lib/auth";
import { destinationForAccount } from "@/lib/enter";
import { clientKey, rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  if (!rateLimit(clientKey(request, "enter"), 20, 60_000)) {
    return Response.json({ error: "Çok fazla deneme. Biraz bekleyin." }, { status: 429 });
  }
  const session = readExistingSession(request);
  if (!session?.account) {
    return Response.json({ error: "kukulhoca.com hesabıyla giriş gerekli." }, { status: 401 });
  }
  const dest = await destinationForAccount(session, session.account);
  return Response.json(dest, {
    headers: { "Set-Cookie": sessionCookie(session, request), "Cache-Control": "no-store" },
  });
}
