"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Logo } from "@/components/Logo";
import { KukulhocaLogin, type SignedInUser } from "@/components/KukulhocaLogin";

export default function HomePage() {
  const router = useRouter();
  const [roomCode, setRoomCode] = useState("");
  const [name, setName] = useState("Öğretmen");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [user, setUser] = useState<SignedInUser | null>(null);
  const [loginOpen, setLoginOpen] = useState(false);
  const [waiting, setWaiting] = useState("");
  const [ready, setReady] = useState(false);

  async function enterAccount() {
    const res = await fetch("/api/rooms/enter", { method: "POST" });
    const data = (await res.json()) as { href?: string; message?: string; error?: string };
    if (!res.ok) throw new Error(data.error || "Odaya girilemedi.");
    if (data.href && data.href.startsWith("/oda/")) {
      router.replace(data.href);
      return true;
    }
    setWaiting(data.message || "Öğretmeniniz henüz canlı dersi açmadı.");
    return false;
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("giris") === "1") setLoginOpen(true);
    fetch("/api/auth/me")
      .then((res) => res.json())
      .then(async (data: { user?: SignedInUser | null }) => {
        if (!data.user) {
          if (params.get("bekle") === "1") setWaiting("Öğretmeniniz henüz canlı dersi açmadı.");
          if (params.get("davet") === "yok") setError("Davet bulunamadı veya ders sona erdi.");
          setReady(true);
          return;
        }
        setUser(data.user);
        if (data.user.role === "teacher") setName(data.user.name);
        try {
          const moved = await Promise.race([
            enterAccount(),
            new Promise<boolean>((_, reject) => {
              window.setTimeout(() => reject(new Error("Odaya girilemedi. Bağlantı zaman aşımına uğradı.")), 10000);
            }),
          ]);
          if (!moved) setReady(true);
        } catch (err) {
          setError(err instanceof Error ? err.message : "Odaya girilemedi.");
          setReady(true);
        }
      })
      .catch(() => setReady(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!user || user.role !== "student" || !waiting) return;
    const timer = setInterval(() => {
      void enterAccount().catch(() => undefined);
    }, 4000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, waiting]);

  function joinRoom(event: FormEvent) {
    event.preventDefault();
    const raw = roomCode.trim();
    const short = raw.match(/\/k\/([a-z0-9]{6})/i) || raw.match(/^([a-z0-9]{6})$/i);
    if (short) {
      router.push(`/k/${short[1].toUpperCase()}`);
      return;
    }
    const fromLink = raw.match(/\/oda\/([a-f0-9]{32})/i);
    const code = (fromLink?.[1] || raw).toLowerCase();
    if (!/^[a-f0-9]{32}$/.test(code)) {
      setError("Oda bağlantısını, davet kodunu veya 32 karakterlik kodu girin.");
      return;
    }
    router.push(`/oda/${code}`);
  }

  async function createGuestRoom(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, pin: "" }),
      });
      const data = (await res.json()) as { roomId?: string; error?: string };
      if (!res.ok || !data.roomId) throw new Error(data.error || "Oda açılamadı.");
      router.push(`/oda/${data.roomId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Oda açılamadı.");
      setBusy(false);
    }
  }

  async function signOut() {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setWaiting("");
  }

  if (!ready) {
    return <main className="center-screen">Ders odası hazırlanıyor…</main>;
  }

  return (
    <main className="home">
      <header className="home-top">
        <Logo />
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          {user ? <span className="chip">{user.name}</span> : null}
          {user ? (
            <button type="button" className="chip" onClick={() => void signOut()}>
              Çıkış
            </button>
          ) : (
            <button type="button" className="btn" onClick={() => setLoginOpen(true)}>
              Giriş
            </button>
          )}
        </div>
      </header>

      <section className="home-main">
        <div className="card">
          <h1>Canlı ders</h1>
          {waiting ? <p className="ok">{waiting}</p> : <p className="muted">Oda bağlantısıyla katılın.</p>}
          <form onSubmit={joinRoom}>
            <label className="field">
              Oda kodu veya bağlantı
              <input className="inp" value={roomCode} onChange={(e) => setRoomCode(e.target.value)} placeholder="Bağlantı veya kod" />
            </label>
            <button className="btn green full">Katıl</button>
          </form>
        </div>

        {!user && (
          <form onSubmit={createGuestRoom} className="card">
            <h2>Öğretmen odası</h2>
            <p className="muted">kukulhoca.com girişi olmadan deneme odası açın. Misafir öğrenciler bekleme odasında onay bekler.</p>
            <label className="field">
              Görünen ad
              <input className="inp" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
            </label>
            <button className="btn full" disabled={busy}>
              {busy ? "Açılıyor…" : "Oda aç"}
            </button>
          </form>
        )}
        {error && <p className="err">{error}</p>}
      </section>

      <KukulhocaLogin
        open={loginOpen}
        onClose={() => setLoginOpen(false)}
        onSignedIn={(next) => {
          setUser(next);
          setLoginOpen(false);
          void enterAccount()
            .then((moved) => {
              if (!moved) setReady(true);
            })
            .catch((err: unknown) => setError(err instanceof Error ? err.message : "Odaya girilemedi."));
        }}
      />
    </main>
  );
}
