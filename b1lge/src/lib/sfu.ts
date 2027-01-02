const API = "https://rtc.live.cloudflare.com/v1";

export function sfuReady(): boolean {
  return Boolean(process.env.CLOUDFLARE_REALTIME_APP_ID && process.env.CLOUDFLARE_REALTIME_APP_SECRET);
}

async function sfuFetch(path: string, init?: RequestInit): Promise<Response> {
  const appId = process.env.CLOUDFLARE_REALTIME_APP_ID;
  const secret = process.env.CLOUDFLARE_REALTIME_APP_SECRET;
  if (!appId || !secret) {
    return Response.json({ error: "Cloudflare Realtime kimlik bilgileri yok." }, { status: 503 });
  }
  const headers = new Headers(init?.headers);
  headers.set("Authorization", `Bearer ${secret}`);
  if (init?.body) headers.set("Content-Type", "application/json");
  return fetch(`${API}/apps/${appId}${path}`, { ...init, headers });
}

export async function closeSfuPublish(sessionId: string): Promise<void> {
  if (!sessionId) return;
  const info = await sfuFetch(`/sessions/${sessionId}`, { method: "GET" });
  const data = (await info.json().catch(() => ({}))) as {
    tracks?: { location?: string; mid?: string; status?: string }[];
  };
  const mids = (data.tracks || [])
    .filter((track) => track.location === "local" && track.mid && track.status !== "inactive")
    .map((track) => ({ mid: String(track.mid) }));
  if (mids.length === 0) return;
  await sfuFetch(`/sessions/${sessionId}/tracks/close`, {
    method: "PUT",
    body: JSON.stringify({ tracks: mids, force: true }),
  });
}

export async function createSfuSession(): Promise<{ sessionId: string }> {
  const res = await sfuFetch("/sessions/new", { method: "POST" });
  const data = (await res.json()) as { sessionId?: string; errorDescription?: string };
  if (!res.ok || !data.sessionId) {
    throw new Error(data.errorDescription || "SFU oturumu açılamadı.");
  }
  return { sessionId: data.sessionId };
}

export async function sfuProxy(path: string, method: string, body?: unknown): Promise<Response> {
  const res = await sfuFetch(path, {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  return new Response(text, {
    status: res.status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

const TURN_URLS = [
  "turn:turn.cloudflare.com:3478?transport=udp",
  "turn:turn.cloudflare.com:3478?transport=tcp",
  "turns:turn.cloudflare.com:5349?transport=tcp",
  "turn:turn.cloudflare.com:443?transport=udp",
  "turn:turn.cloudflare.com:80?transport=tcp",
  "turns:turn.cloudflare.com:443?transport=tcp",
];

function withTurnTls(servers: RTCIceServer[]): RTCIceServer[] {
  return servers.map((server) => {
    if (!server.username || !server.credential) return server;
    const urls = Array.isArray(server.urls) ? server.urls.map(String) : [String(server.urls)];
    if (!urls.some((url) => url.startsWith("turn:") || url.startsWith("turns:"))) return server;
    const merged = [...urls];
    for (const url of TURN_URLS) {
      if (!merged.includes(url)) merged.push(url);
    }
    return { ...server, urls: merged };
  });
}

function hasTurn(servers: RTCIceServer[]): boolean {
  return servers.some((server) => {
    const urls = Array.isArray(server.urls) ? server.urls : [server.urls];
    return urls.some((url) => String(url).startsWith("turn:") || String(url).startsWith("turns:"));
  });
}

export async function iceServers(): Promise<RTCIceServer[]> {
  const fallback: RTCIceServer[] = [
    { urls: ["stun:stun.cloudflare.com:3478", "stun:stun.cloudflare.com:443"] },
  ];
  const keyId = process.env.CLOUDFLARE_TURN_KEY_ID;
  const token = process.env.CLOUDFLARE_TURN_KEY_API_TOKEN;
  if (!keyId || !token) return fallback;
  let lastStatus = 0;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const res = await fetch(`${API}/turn/keys/${keyId}/credentials/generate-ice-servers`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ ttl: 3600 }),
      });
      lastStatus = res.status;
      if (!res.ok) continue;
      const data = (await res.json()) as { iceServers?: RTCIceServer[] | RTCIceServer };
      const servers = Array.isArray(data.iceServers) ? data.iceServers : data.iceServers ? [data.iceServers] : [];
      const ready = withTurnTls(servers);
      if (hasTurn(ready)) return ready;
    } catch {
      lastStatus = 0;
    }
  }
  throw new Error(lastStatus ? `TURN sunucuları alınamadı (${lastStatus}).` : "TURN sunucuları alınamadı.");
}
