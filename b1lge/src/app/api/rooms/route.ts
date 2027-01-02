import { assertSameOrigin, readExistingSession, sessionCookie } from "@/lib/auth";
import { coachIdOf } from "@/lib/access";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { ensureCoachRoomApi } from "@/lib/rooms-api";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  if (!rateLimit(clientKey(request, "create"), 8, 60_000)) {
    return Response.json({ error: "Çok fazla oda oluşturuldu. Biraz bekleyin." }, { status: 429 });
  }
  const session = readExistingSession(request);
  if (!session?.account) {
    return Response.json({ error: "Ders odası açmak için kukulhoca.com Koç girişi gerekli." }, { status: 401 });
  }
  if (session.account.role !== "teacher") {
    return Response.json(
      { error: "Öğrenci hesabıyla ders odası açılamaz. Öğretmenin paylaştığı davet bağlantısıyla katılın." },
      { status: 403 },
    );
  }
  const coachId = coachIdOf(session);
  if (!coachId) {
    return Response.json({ error: "Koç kimliği alınamadı." }, { status: 403 });
  }
  const created = await ensureCoachRoomApi(session.account.name, coachId);
  if (!created) {
    return Response.json({ error: "Şu anda yeni oda açılamıyor. Biraz sonra yeniden deneyin." }, { status: 503 });
  }
  session.pid = created.teacherId;
  session.rooms[created.roomId] = { role: "teacher", token: created.teacherToken };
  return Response.json(
    { roomId: created.roomId, demo: created.demo, inviteCode: created.inviteCode },
    { headers: { "Set-Cookie": sessionCookie(session, request), "Cache-Control": "no-store" } },
  );
}
