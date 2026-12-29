import { createHmac, randomBytes, timingSafeEqual } from "crypto";

const COOKIE = "61lge_session";

export type AccountRole = "teacher" | "student";

export type AccountIdentity = {
  role: AccountRole;
  sourceRole: "koc" | "ogr";
  userId: string;
  name: string;
  sinav?: string;
  sinif?: string;
  kocId?: string;
};

export type SessionPayload = {
  pid: string;
  rooms: Record<string, { role: "teacher" | "student"; token: string }>;
  account?: AccountIdentity;
  invites?: Record<string, string>;
};

function secret(): string {
  const g = globalThis as typeof globalThis & { __61lgeSecret?: string };
  if (!g.__61lgeSecret) {
    g.__61lgeSecret =
      process.env.SESSION_SIGNING_SECRET || process.env.SESSION_SECRET || randomBytes(32).toString("hex");
  }
  return g.__61lgeSecret;
}

function sign(value: string): string {
  return createHmac("sha256", secret()).update(value).digest("base64url");
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

export function newId(bytes = 16): string {
  return randomBytes(bytes).toString("hex");
}

export function hashPin(roomId: string, pin: string): string {
  return createHmac("sha256", secret()).update(`${roomId}:${pin}`).digest("hex");
}

export function readExistingSession(request: Request): SessionPayload | null {
  const cookie = request.headers.get("cookie") || "";
  const match = cookie.match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`));
  if (!match) return null;
  const raw = decodeURIComponent(match[1]);
  const dot = raw.lastIndexOf(".");
  if (dot < 1) return null;
  const body = raw.slice(0, dot);
  const sig = raw.slice(dot + 1);
  if (!safeEqual(sign(body), sig)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as SessionPayload;
    if (!parsed?.pid || typeof parsed.rooms !== "object") return null;
    parsed.account = readAccount(parsed.account);
    parsed.invites = readInvites(parsed.invites);
    return parsed;
  } catch {
    return null;
  }
}

export function readSession(request: Request): SessionPayload {
  return readExistingSession(request) ?? { pid: newId(12), rooms: {} };
}

function readInvites(value: unknown): Record<string, string> | undefined {
  if (!value || typeof value !== "object") return undefined;
  const invites: Record<string, string> = {};
  for (const [roomId, code] of Object.entries(value as Record<string, unknown>)) {
    if (!/^[a-f0-9]{32}$/.test(roomId) || typeof code !== "string") continue;
    const normalized = code.trim().toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(normalized)) continue;
    invites[roomId] = normalized;
    if (Object.keys(invites).length >= 8) break;
  }
  return Object.keys(invites).length ? invites : undefined;
}

export function bindInvite(session: SessionPayload, roomId: string, code: string) {
  const normalized = code.trim().toUpperCase();
  if (!/^[a-f0-9]{32}$/.test(roomId) || !/^[A-Z0-9]{6}$/.test(normalized)) return;
  const invites = { ...(session.invites || {}) };
  invites[roomId] = normalized;
  const ids = Object.keys(invites);
  if (ids.length > 8) {
    for (const extra of ids.slice(0, ids.length - 8)) delete invites[extra];
  }
  session.invites = invites;
}

function readAccount(value: unknown): AccountIdentity | undefined {
  if (!value || typeof value !== "object") return undefined;
  const account = value as AccountIdentity;
  if (account.sourceRole !== "koc" && account.sourceRole !== "ogr") return undefined;
  const role = account.sourceRole === "koc" ? "teacher" : "student";
  if (typeof account.userId !== "string" || typeof account.name !== "string") return undefined;
  const userId = account.userId.trim().slice(0, 80);
  const name = account.name.trim().slice(0, 40);
  if (!userId || !name) return undefined;
  return {
    role,
    sourceRole: account.sourceRole,
    userId,
    name,
    sinav: typeof account.sinav === "string" ? account.sinav.slice(0, 40) : undefined,
    sinif: typeof account.sinif === "string" ? account.sinif.slice(0, 40) : undefined,
    kocId: typeof account.kocId === "string" ? account.kocId.slice(0, 80) : undefined,
  };
}

function cookieSecure(request: Request): boolean {
  const forwarded = (request.headers.get("x-forwarded-proto") || "").split(",")[0]?.trim();
  if (forwarded === "https") return true;
  if (forwarded === "http") return false;
  return new URL(request.url).protocol === "https:";
}

export function sessionCookie(payload: SessionPayload, request: Request): string {
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const value = `${body}.${sign(body)}`;
  const secure = cookieSecure(request) ? "; Secure" : "";
  return `${COOKIE}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=86400${secure}`;
}

export function clearSessionCookie(request: Request): string {
  const secure = cookieSecure(request) ? "; Secure" : "";
  return `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`;
}

export function publicAccount(account: AccountIdentity | undefined) {
  if (!account) return null;
  return {
    role: account.role,
    sourceRole: account.sourceRole,
    name: account.name,
    userId: account.userId,
    sinav: account.sinav || "",
    sinif: account.sinif || "",
    label: account.sourceRole === "koc" ? "Koç" : "Öğrenci",
  };
}

export function assertSameOrigin(request: Request): Response | null {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") {
    return Response.json({ error: "İstek reddedildi." }, { status: 403 });
  }
  if (!site) {
    const origin = request.headers.get("origin");
    if (!origin) return Response.json({ error: "İstek reddedildi." }, { status: 403 });
  }
  return null;
}

export function realtimeConfigured(): boolean {
  return Boolean(process.env.CLOUDFLARE_REALTIME_APP_ID && process.env.CLOUDFLARE_REALTIME_APP_SECRET);
}
