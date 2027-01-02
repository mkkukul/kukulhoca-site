import type { AccountIdentity } from "./auth";
import { cleanName } from "./sanitize";

const DEFAULT_API = "https://ewhpvilramiopqsaletd.supabase.co/functions/v1/api";
const TICKET = /^[0-9a-f]{64}$/i;
const TICKET_ERROR = "Geçersiz veya süresi dolmuş SSO bileti.";

type Upstream = {
  ok?: Record<string, unknown>;
  err?: string;
};

function apiUrl(): string {
  const raw = (process.env.KUKULHOCA_API_URL || DEFAULT_API).trim();
  const url = new URL(raw);
  if (url.protocol !== "https:") throw new Error("KUKULHOCA_API_URL yalnızca https olabilir.");
  return url.toString();
}

async function callKukulhoca(body: unknown, withSsoSecret: boolean): Promise<Upstream> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const secret = process.env.KUKULHOCA_SSO_SECRET;
  if (withSsoSecret && secret) headers["x-sso-secret"] = secret;
  const res = await fetch(apiUrl(), {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  const data = (await res.json().catch(() => ({}))) as Upstream;
  if (!res.ok && !data.err) return { err: "kukulhoca.com yanıt vermedi." };
  return data;
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function pickKocId(
  ok: Record<string, unknown>,
  profile: Record<string, unknown>,
  role: string,
  userId: string,
): string | undefined {
  const nested = ok.data && typeof ok.data === "object" ? (ok.data as Record<string, unknown>) : {};
  const raw =
    text(ok.kocId) ||
    text(ok.koc_id) ||
    text(ok.coachId) ||
    text(profile.kocId) ||
    text(profile.koc_id) ||
    text(nested.kocId) ||
    text(nested.koc_id);
  if (raw) return raw.slice(0, 80);
  if (role === "koc") return userId.slice(0, 80);
  return undefined;
}

export async function verifySsoTicket(ticket: string): Promise<{ account: AccountIdentity } | { error: string }> {
  const clean = ticket.trim();
  if (!TICKET.test(clean)) return { error: TICKET_ERROR };
  try {
    const data = await callKukulhoca({ fn: "verify61lgeTicket", args: [clean] }, true);
    if (data.err || !data.ok) return { error: data.err || TICKET_ERROR };
    const role = text(data.ok.role);
    if (role !== "koc" && role !== "ogr") return { error: "Hesap rolü tanınmadı." };
    const userId = text(data.ok.userId).slice(0, 80);
    if (!userId) return { error: "Hesap kimliği alınamadı." };
    return {
      account: {
        role: role === "koc" ? "teacher" : "student",
        sourceRole: role,
        userId,
        name: cleanName(text(data.ok.name) || (role === "koc" ? "Koç" : "Öğrenci")),
        sinav: text(data.ok.sinav).slice(0, 40),
        sinif: text(data.ok.sinif).slice(0, 40),
        kocId: pickKocId(data.ok, {}, role, userId),
      },
    };
  } catch {
    return { error: "kukulhoca.com girişine şu anda ulaşılamıyor." };
  }
}

export async function loginKukulhoca(
  role: string,
  kod: string,
  sifre: string,
): Promise<{ account: AccountIdentity } | { error: string }> {
  if (role !== "koc" && role !== "ogr") return { error: "Rol seçin." };
  const code = kod.trim().slice(0, 80);
  const password = sifre.slice(0, 120);
  if (!code || !password) return { error: "Kod ve şifre gerekli." };
  try {
    const data = await callKukulhoca({ fn: "login", args: [role, code, password] }, false);
    if (data.err || !data.ok) return { error: data.err || "Giriş yapılamadı." };
    const upstreamRole = text(data.ok.role) || role;
    if (upstreamRole !== "koc" && upstreamRole !== "ogr") return { error: "Hesap rolü tanınmadı." };
    const profile = (data.ok.data && typeof data.ok.data === "object" ? data.ok.data : {}) as Record<string, unknown>;
    const userId = text(profile.id) || text(profile.userId) || text(data.ok.userId) || code;
    return {
      account: {
        role: upstreamRole === "koc" ? "teacher" : "student",
        sourceRole: upstreamRole,
        userId: userId.slice(0, 80),
        name: cleanName(text(profile.ad) || text(profile.name) || (upstreamRole === "koc" ? "Koç" : "Öğrenci")),
        sinav: text(profile.sinav).slice(0, 40) || undefined,
        sinif: text(profile.sinif).slice(0, 40) || undefined,
        kocId: pickKocId(data.ok, profile, upstreamRole, userId),
      },
    };
  } catch {
    return { error: "kukulhoca.com girişine şu anda ulaşılamıyor." };
  }
}
