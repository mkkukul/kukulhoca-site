const NAME_MAX = 40;
const CHAT_MAX = 400;

export function cleanName(input: unknown): string {
  const text = String(input ?? "")
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .replace(/[<>]/g, "")
    .trim()
    .slice(0, NAME_MAX);
  return text || "Katılımcı";
}

export function cleanChat(input: unknown): string | null {
  const text = String(input ?? "")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .trim()
    .slice(0, CHAT_MAX);
  if (!text) return null;
  return text;
}

export function cleanPin(input: unknown): string {
  return String(input ?? "").replace(/\D/g, "").slice(0, 8);
}

export function clamp01(n: unknown): number {
  const v = typeof n === "number" ? n : Number(n);
  if (!Number.isFinite(v)) return 0;
  return Math.min(1, Math.max(0, v));
}
