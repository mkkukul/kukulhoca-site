import { rateLimit } from "@/lib/rate-limit";
import { lookupInviteApi } from "@/lib/rooms-api";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ code: string }> }) {
  const ip = request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for") || "local";
  if (!rateLimit(`invite:${ip}`, 20, 60_000)) {
    return Response.json({ error: "Çok fazla deneme. Biraz bekleyin." }, { status: 429 });
  }
  const { code } = await context.params;
  const found = await lookupInviteApi(code);
  if (!found) return Response.json({ error: "Davet bulunamadı veya ders sona erdi." }, { status: 404 });
  return Response.json({ roomId: found.roomId }, { headers: { "Cache-Control": "no-store" } });
}
