import { realtimeConfigured } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json(
    {
      realtime: realtimeConfigured(),
      turn: Boolean(process.env.CLOUDFLARE_TURN_KEY_ID && process.env.CLOUDFLARE_TURN_KEY_API_TOKEN),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
