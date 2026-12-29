import { readSession, sessionCookie } from "@/lib/auth";
import { destinationForAccount } from "@/lib/enter";
import { verifySsoTicket } from "@/lib/kukulhoca";
import { clientKey, rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const ticket = new URL(request.url).searchParams.get("ticket") || "";
  if (!rateLimit(clientKey(request, "sso"), 12, 60_000)) {
    return new Response(null, { status: 302, headers: { Location: "/auth/sso/hata", "Cache-Control": "no-store" } });
  }
  const result = await verifySsoTicket(ticket);
  if ("error" in result) {
    const neden = encodeURIComponent(result.error.slice(0, 180));
    return new Response(null, {
      status: 302,
      headers: { Location: `/auth/sso/hata?neden=${neden}`, "Cache-Control": "no-store" },
    });
  }
  const session = readSession(request);
  session.account = result.account;
  const dest = await destinationForAccount(session, result.account);
  return new Response(null, {
    status: 302,
    headers: {
      Location: dest.href,
      "Set-Cookie": sessionCookie(session, request),
      "Cache-Control": "no-store",
    },
  });
}
