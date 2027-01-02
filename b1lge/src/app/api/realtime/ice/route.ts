import { readExistingSession } from "@/lib/auth";
import { canEnterRoom, deniedRoomResponse } from "@/lib/access";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { participantOf, viewRoomApi } from "@/lib/rooms-api";
import { iceServers, sfuReady } from "@/lib/sfu";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const session = readExistingSession(request);
  if (!session) return Response.json({ error: "Oturum gerekli." }, { status: 401 });

  const roomId = new URL(request.url).searchParams.get("roomId") || "";
  const room = await viewRoomApi(roomId);
  if (!room) return Response.json({ error: "Oda bulunamadı." }, { status: 404 });

  if (!canEnterRoom(session, room)) return deniedRoomResponse();
  const membership = session.rooms[roomId];
  const actor = participantOf(room, session.pid);
  if (!membership || !actor || !actor.admitted) {
    return Response.json({ error: "Odaya kabul edilmeden bağlantı bilgisi alınamaz." }, { status: 403 });
  }
  if (membership.role === "teacher" && (membership.token !== room.teacherToken || session.pid !== room.teacherId)) {
    return Response.json({ error: "Öğretmen oturumu geçersiz." }, { status: 403 });
  }
  if (!rateLimit(`${session.pid}:ice`, 12, 60_000) || !rateLimit(clientKey(request, "ice"), 30, 60_000)) {
    return Response.json({ error: "Çok fazla bağlantı isteği. Biraz bekleyin." }, { status: 429 });
  }

  const turn = Boolean(process.env.CLOUDFLARE_TURN_KEY_ID && process.env.CLOUDFLARE_TURN_KEY_API_TOKEN);
  if (!sfuReady()) {
    return Response.json({ iceServers: [{ urls: "stun:stun.cloudflare.com:3478" }], demo: true, turn: false });
  }
  try {
    const servers = await iceServers();
    const turnReady = servers.some((server) => {
      const urls = Array.isArray(server.urls) ? server.urls : [server.urls];
      return urls.some((url) => String(url).startsWith("turn:") || String(url).startsWith("turns:"));
    });
    return Response.json({ iceServers: servers, demo: false, turn: turn && turnReady }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Bağlantı sunucuları alınamadı.";
    return Response.json({ error: message }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
