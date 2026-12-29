import type { AccountIdentity, SessionPayload } from "./auth";
import { ensureCoachRoomApi, lookupCoachRoomApi } from "./rooms-api";

export async function destinationForAccount(session: SessionPayload, account: AccountIdentity): Promise<{
  href: string;
  role: "teacher" | "student";
  message?: string;
}> {
  if (account.role === "teacher") {
    const coachId = account.kocId || account.userId;
    const created = await ensureCoachRoomApi(account.name, coachId);
    if (!created) {
      return { href: "/", role: "teacher", message: "Şu anda ders odası açılamıyor." };
    }
    session.pid = created.teacherId;
    session.rooms[created.roomId] = { role: "teacher", token: created.teacherToken };
    return { href: `/oda/${created.roomId}`, role: "teacher" };
  }
  const coachId = account.kocId || "";
  const found = coachId ? await lookupCoachRoomApi(coachId) : null;
  if (!found) {
    return {
      href: "/?bekle=1",
      role: "student",
      message: coachId
        ? "Öğretmeniniz henüz canlı dersi açmadı. Oda açılınca buradan girebilirsiniz."
        : "Koç bilginiz alınamadı. Öğretmenin paylaştığı oda bağlantısıyla katılın.",
    };
  }
  return { href: `/oda/${found.roomId}`, role: "student" };
}
