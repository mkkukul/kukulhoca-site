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
    <div className="login-modal">
      <form onSubmit={submit} className="card">
        <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
          <div>
            <h2>kukulhoca.com hesabı</h2>
            <p className="muted">Koç veya öğrenci kodunuzla giriş yapın.</p>
          </div>
          <button type="button" onClick={onClose} className="chip">
            Kapat
          </button>
        </div>
        <div className="seg" style={{ marginTop: 14 }}>
          <button type="button" className={role === "koc" ? "on" : ""} onClick={() => setRole("koc")}>
            Koç
          </button>
          <button type="button" className={role === "ogr" ? "on" : ""} onClick={() => setRole("ogr")}>
            Öğrenci
          </button>
        </div>
        <label className="field">
          Kod
          <input className="inp" value={kod} onChange={(e) => setKod(e.target.value)} autoComplete="username" maxLength={80} required />
        </label>
        <label className="field">
          Şifre
          <input className="inp" type="password" value={sifre} onChange={(e) => setSifre(e.target.value)} autoComplete="current-password" maxLength={120} required />
        </label>
        {error && <p className="err">{error}</p>}
        <button disabled={busy} className="btn full">
          {busy ? "Giriş yapılıyor…" : "Giriş yap"}
        </button>
      </form>
    </div>
  );
}
