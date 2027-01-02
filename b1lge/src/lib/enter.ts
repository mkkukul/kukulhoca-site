import type { AccountIdentity, SessionPayload } from "./auth";
import { ensureCoachRoomApi, lookupCoachRoomApi } from "./rooms-api";

export type AccountLobby = {
  href: "/";
  role: "teacher" | "student";
  name: string;
  roomId?: string;
  inviteCode?: string;
  live?: boolean;
  lessonOpen?: boolean;
  message?: string;
};

export async function destinationForAccount(session: SessionPayload, account: AccountIdentity): Promise<AccountLobby> {
  if (account.role === "teacher") {
    const coachId = account.kocId || account.userId;
    const created = await ensureCoachRoomApi(account.name, coachId);
    if (!created) {
      return { href: "/", role: "teacher", name: account.name, message: "Şu anda ders odası açılamıyor." };
    }
    session.pid = created.teacherId;
    session.rooms[created.roomId] = { role: "teacher", token: created.teacherToken };
    return {
      href: "/",
      role: "teacher",
      name: account.name,
      roomId: created.roomId,
      inviteCode: created.inviteCode,
      live: created.live,
    };
  }
  const coachId = account.kocId || "";
  const found = coachId ? await lookupCoachRoomApi(coachId) : null;
  if (!found || !found.live) {
    return {
      href: "/",
      role: "student",
      name: account.name,
      lessonOpen: false,
      message: coachId ? "Hocan henüz dersi başlatmadı" : "Koç bilginiz alınamadı. Öğretmenin paylaştığı davet bağlantısıyla katılın.",
    };
  }
  return {
    href: "/",
    role: "student",
    name: account.name,
    roomId: found.roomId,
    lessonOpen: true,
    message: "Hocanın dersi açık — Katıl",
  };
}
