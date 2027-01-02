import { assertSameOrigin, readExistingSession } from "@/lib/auth";
import { canEnterRoom, deniedRoomResponse } from "@/lib/access";
import { rateLimit } from "@/lib/rate-limit";
import { ownsSfuSession, participantOf, viewRoomApi } from "@/lib/rooms-api";
import { sfuProxy, sfuReady } from "@/lib/sfu";

export const dynamic = "force-dynamic";

const ALLOWED = [
  /^\/sessions\/[A-Za-z0-9_-]+\/tracks\/new$/,
  /^\/sessions\/[A-Za-z0-9_-]+\/tracks\/close$/,
  /^\/sessions\/[A-Za-z0-9_-]+\/renegotiate$/,
  /^\/sessions\/[A-Za-z0-9_-]+\/datachannels\/establish$/,
  /^\/sessions\/[A-Za-z0-9_-]+\/datachannels\/new$/,
  /^\/sessions\/[A-Za-z0-9_-]+$/,
];

export async function POST(request: Request) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  if (!sfuReady()) return Response.json({ error: "SFU yapılandırılmadı." }, { status: 409 });

  const body = (await request.json().catch(() => ({}))) as {
    roomId?: string;
    path?: string;
    method?: string;
    payload?: unknown;
  };
  const room = await viewRoomApi(String(body.roomId || ""));
  if (!room) return Response.json({ error: "Oda bulunamadı." }, { status: 404 });
  const session = readExistingSession(request);
  if (!session) return Response.json({ error: "Oturum gerekli." }, { status: 401 });
  if (!canEnterRoom(session, room)) return deniedRoomResponse();
  const membership = session.rooms[room.id];
  const actor = participantOf(room, session.pid);
  if (!membership || !actor?.admitted) {
    return Response.json({ error: "Yetkisiz." }, { status: 403 });
  }
  if (membership.role === "teacher" && (membership.token !== room.teacherToken || session.pid !== room.teacherId)) {
    return Response.json({ error: "Öğretmen oturumu geçersiz." }, { status: 403 });
  }
  if (!rateLimit(`${actor.id}:sfu-proxy`, 60, 10_000)) {
    return Response.json({ error: "Çok fazla medya isteği. Biraz bekleyin." }, { status: 429 });
  }

  const path = String(body.path || "");
  if (!ALLOWED.some((rule) => rule.test(path))) {
    return Response.json({ error: "İzin verilmeyen SFU yolu." }, { status: 400 });
  }
  const sessionId = path.split("/")[2];
  if (!ownsSfuSession(room, actor.id, sessionId)) {
    return Response.json({ error: "Bu SFU oturumu size ait değil.", code: "session_mismatch" }, { status: 403 });
  }

  const method = body.method === "GET" || body.method === "PUT" ? body.method : "POST";
  return sfuProxy(path, method, method === "GET" ? undefined : body.payload);
}
