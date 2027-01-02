import { assertSameOrigin, publicAccount, readSession, sessionCookie } from "@/lib/auth";
import { loginKukulhoca } from "@/lib/kukulhoca";
import { clientKey, rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  if (!rateLimit(clientKey(request, "kukul-login"), 8, 60_000)) {
    return Response.json({ error: "Çok fazla giriş denemesi. Biraz bekleyin." }, { status: 429 });
  }
  const body = (await request.json().catch(() => ({}))) as { role?: string; kod?: string; sifre?: string };
  const result = await loginKukulhoca(String(body.role || ""), String(body.kod || ""), String(body.sifre || ""));
  if ("error" in result) return Response.json({ error: result.error }, { status: 401 });

  const session = readSession(request);
  session.account = result.account;
  return Response.json(
    { user: publicAccount(result.account) },
    { headers: { "Set-Cookie": sessionCookie(session, request), "Cache-Control": "no-store" } },
  );
}
