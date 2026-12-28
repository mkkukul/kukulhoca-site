"use client";

import { FormEvent, useState } from "react";

export type SignedInUser = {
  role: "teacher" | "student";
  sourceRole: "koc" | "ogr";
  name: string;
  label: string;
};

export function KukulhocaLogin({
  open,
  onClose,
  onSignedIn,
}: {
  open: boolean;
  onClose: () => void;
  onSignedIn: (user: SignedInUser) => void;
}) {
  const [role, setRole] = useState<"koc" | "ogr">("ogr");
  const [kod, setKod] = useState("");
  const [sifre, setSifre] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (!open) return null;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/auth/kukulhoca-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role, kod, sifre }),
      });
      const data = (await res.json()) as { user?: SignedInUser; error?: string };
      if (!res.ok || !data.user) throw new Error(data.error || "Giriş yapılamadı.");
      setSifre("");
      onSignedIn(data.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Giriş yapılamadı.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 px-4">
      <form onSubmit={submit} className="w-full max-w-md rounded-3xl border border-[#243041] bg-[#10151d] p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">kukulhoca.com Hesabı ile Giriş</h2>
            <p className="mt-1 text-sm text-[#9aa8b8]">Koç veya öğrenci kodunuzla giriş yapın.</p>
          </div>
          <button type="button" onClick={onClose} className="text-sm text-[#9aa8b8]">
            Kapat
          </button>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setRole("koc")}
            className={`rounded-xl px-3 py-2 text-sm ${role === "koc" ? "bg-[#3ee0b2] font-semibold text-[#06231b]" : "bg-[#07090d]"}`}
          >
            Koç (Öğretmen)
          </button>
          <button
            type="button"
            onClick={() => setRole("ogr")}
            className={`rounded-xl px-3 py-2 text-sm ${role === "ogr" ? "bg-[#7aa2ff] font-semibold text-[#071226]" : "bg-[#07090d]"}`}
          >
            Öğrenci
          </button>
        </div>
        <label className="mt-4 block text-sm">
          Kod
          <input
            value={kod}
            onChange={(e) => setKod(e.target.value)}
            className="mt-1 w-full rounded-xl border border-[#243041] bg-[#07090d] px-3 py-2"
            autoComplete="username"
            maxLength={80}
            required
          />
        </label>
        <label className="mt-3 block text-sm">
          Şifre
          <input
            type="password"
            value={sifre}
            onChange={(e) => setSifre(e.target.value)}
            className="mt-1 w-full rounded-xl border border-[#243041] bg-[#07090d] px-3 py-2"
            autoComplete="current-password"
            maxLength={120}
            required
          />
        </label>
        {error && <p className="mt-3 text-sm text-[#ff6b7a]">{error}</p>}
        <button disabled={busy} className="mt-4 w-full rounded-xl bg-[#3ee0b2] px-4 py-2.5 font-semibold text-[#06231b] disabled:opacity-60">
          {busy ? "Giriş yapılıyor…" : "Giriş yap"}
        </button>
      </form>
    </div>
  );
}
