import { assertSameOrigin, newId, readSession, sessionCookie } from "@/lib/auth";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { createRoomApi } from "@/lib/rooms-api";
import { cleanName, cleanPin } from "@/lib/sanitize";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  if (!rateLimit(clientKey(request, "create"), 8, 60_000)) {
    return Response.json({ error: "Çok fazla oda oluşturuldu. Biraz bekleyin." }, { status: 429 });
  }
  const body = (await request.json().catch(() => ({}))) as { name?: string; pin?: string };
  const session = readSession(request);
  if (session.account?.role === "student") {
    return Response.json(
      { error: "Öğrenci hesabıyla ders odası açılamaz. Oda bağlantısıyla öğrenci olarak katılın." },
      { status: 403 },
    );
  }
  if (!session.pid) session.pid = newId(12);
  const fallbackName = session.account?.role === "teacher" ? session.account.name : "Öğretmen";
  const created = await createRoomApi(cleanName(body.name || fallbackName), cleanPin(body.pin));
  if (!created) {
    return Response.json({ error: "Şu anda yeni oda açılamıyor. Biraz sonra yeniden deneyin." }, { status: 503 });
  }
  session.pid = created.teacherId;
  session.rooms[created.roomId] = { role: "teacher", token: created.teacherToken };
  return Response.json(
    { roomId: created.roomId, demo: created.demo },
    { headers: { "Set-Cookie": sessionCookie(session, request), "Cache-Control": "no-store" } },
  );
}
