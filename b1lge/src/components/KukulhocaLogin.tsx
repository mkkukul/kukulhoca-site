"use client";

import { FormEvent, useState } from "react";
import { Logo } from "@/components/Logo";

export type SignedInUser = {
  role: "teacher" | "student";
  sourceRole: "koc" | "ogr";
  name: string;
  label: string;
};

export function KukulhocaLogin({
  open,
  variant = "modal",
  note,
  onClose,
  onSignedIn,
}: {
  open: boolean;
  variant?: "modal" | "page";
  note?: string;
  onClose?: () => void;
  onSignedIn: (user: SignedInUser) => void;
}) {
  const [role, setRole] = useState<"koc" | "ogr">("koc");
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

  const form = (
    <form onSubmit={submit} className="card login-card">
      <div className="login-head">
        <div>
          <h1>kukulhoca.com hesabı</h1>
          <p className="muted">Koç veya öğrenci kodunuzla giriş yapın.</p>
        </div>
        {variant === "modal" && onClose && (
          <button type="button" onClick={onClose} className="chip">
            Kapat
          </button>
        )}
      </div>
      {note && <p className="err">{note}</p>}
      <div className="seg login-roles" role="tablist" aria-label="Hesap türü">
        <button type="button" role="tab" aria-selected={role === "koc"} className={role === "koc" ? "on" : ""} onClick={() => setRole("koc")}>
          Koç
        </button>
        <button type="button" role="tab" aria-selected={role === "ogr"} className={role === "ogr" ? "on" : ""} onClick={() => setRole("ogr")}>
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
  );

  if (variant === "page") {
    return (
      <main className="home login-page">
        <header className="home-top">
          <Logo />
        </header>
        <section className="home-main">{form}</section>
      </main>
    );
  }

  return <div className="login-modal">{form}</div>;
}
