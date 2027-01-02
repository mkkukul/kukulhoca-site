import type { SessionPayload } from "./auth";
import type { RoomView } from "./rooms-api";

export function coachIdOf(session: SessionPayload): string {
  const account = session.account;
  if (!account) return "";
  return (account.kocId || (account.role === "teacher" ? account.userId : "")).trim();
}

export function accountCanEnterRoom(session: SessionPayload, room: RoomView): boolean {
  const coachId = coachIdOf(session);
  if (!coachId || !room.coachId || coachId !== room.coachId) return false;
  return session.account?.role === "teacher" || session.account?.role === "student";
}

export function inviteBoundToRoom(session: SessionPayload, room: RoomView): boolean {
  const bound = session.invites?.[room.id];
  return Boolean(bound && room.inviteCode && bound === room.inviteCode);
}

export function teacherMembershipValid(session: SessionPayload, room: RoomView): boolean {
  const membership = session.rooms[room.id];
  return Boolean(
    membership?.role === "teacher" && membership.token === room.teacherToken && session.pid === room.teacherId,
  );
}

export function studentMembershipValid(session: SessionPayload, room: RoomView): boolean {
  const membership = session.rooms[room.id];
  if (membership?.role !== "student") return false;
  return room.participants.some((person) => person.id === session.pid);
}

export function canEnterRoom(session: SessionPayload | null, room: RoomView): boolean {
  if (!session) return false;
  if (teacherMembershipValid(session, room) || studentMembershipValid(session, room)) return true;
  if (room.removed?.includes(session.pid)) return true;
  if (accountCanEnterRoom(session, room)) return true;
  if (inviteBoundToRoom(session, room)) return true;
  return false;
}

export function deniedRoomResponse() {
  return Response.json(
    { error: "Bu derse yalnızca davet bağlantısıyla veya kukulhoca.com hesabıyla katılabilirsiniz." },
    { status: 403, headers: { "Cache-Control": "no-store" } },
  );
}
