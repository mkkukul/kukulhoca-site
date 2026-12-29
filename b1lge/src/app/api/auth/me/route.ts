import { publicAccount, readExistingSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const session = readExistingSession(request);
  return Response.json(
    { user: publicAccount(session?.account) },
    { headers: { "Cache-Control": "no-store" } },
  );
}
