"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Logo } from "@/components/Logo";
import { KukulhocaLogin, type SignedInUser } from "@/components/KukulhocaLogin";

type Lobby = {
  role: "teacher" | "student";
  name: string;
  roomId?: string;
  inviteCode?: string;
  live?: boolean;
  lessonOpen?: boolean;
  message?: string;
  error?: string;
};

export default function HomePage() {
  const router = useRouter();
  const [roomCode, setRoomCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [user, setUser] = useState<SignedInUser | null>(null);
  const [lobby, setLobby] = useState<Lobby | null>(null);
  const [ready, setReady] = useState(false);

  async function loadLobby() {
    const res = await fetch("/api/rooms/enter", { method: "POST" });
    const data = (await res.json()) as Lobby;
    if (!res.ok) throw new Error(data.error || "Ders bilgisi alınamadı.");
    setLobby(data);
    return data;
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("davet") === "yok") setError("Davet bulunamadı veya ders sona erdi.");
    fetch("/api/auth/me")
      .then((res) => res.json())
      .then(async (data: { user?: SignedInUser | null }) => {
        if (!data.user) {
          setReady(true);
          return;
        }
        setUser(data.user);
        try {
          await Promise.race([
            loadLobby(),
            new Promise<never>((_, reject) => {
              window.setTimeout(() => reject(new Error("Ders bilgisi alınamadı. Bağlantı zaman aşımına uğradı.")), 10000);
            }),
          ]);
        } catch (err) {
          setError(err instanceof Error ? err.message : "Ders bilgisi alınamadı.");
        }
        setReady(true);
      })
      .catch(() => setReady(true));
  }, []);

  useEffect(() => {
    if (!user || user.role !== "student") return;
    const timer = setInterval(() => {
      void loadLobby().catch(() => undefined);
    }, 4000);
    return () => clearInterval(timer);
  }, [user]);

  function joinRoom(event: FormEvent) {
    event.preventDefault();
    const raw = roomCode.trim();
    const short = raw.match(/\/k\/([a-z0-9]{6})/i) || raw.match(/^([a-z0-9]{6})$/i);
    if (short) {
      router.push(`/k/${short[1].toUpperCase()}`);
      return;
    }
    setError("Davet kodunu veya davet bağlantısını girin.");
  }

  async function startLesson() {
    setBusy(true);
    setError("");
    try {
      const data = lobby?.roomId ? lobby : await loadLobby();
      if (!data.roomId) throw new Error(data.message || "Ders odası açılamadı.");
      router.push(`/oda/${data.roomId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ders odası açılamadı.");
      setBusy(false);
    }
  }

  async function copyInvite() {
    if (!lobby?.inviteCode) return;
    const url = `${window.location.origin}/k/${lobby.inviteCode}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError(url);
    }
  }

  async function signOut() {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setLobby(null);
    setError("");
  }

  if (!ready) {
    return (
      <main className="center-screen room-status">
        <Logo compact />
        <p>Ders odası hazırlanıyor…</p>
      </main>
    );
  }

  if (user?.role === "teacher") {
    return (
      <main className="dash">
        <header className="dash-top">
          <Logo />
          <div className="dash-user">
            <span>{user.name}</span>
            <button type="button" className="dash-chip" onClick={() => void signOut()}>
              Çıkış
            </button>
          </div>
        </header>
        <section className="dash-main">
          <p className="dash-kicker">Koç</p>
          <h1>{user.name}</h1>
          {lobby?.live ? (
            <button type="button" className="dash-start" disabled={busy} onClick={() => void startLesson()}>
              Derse dön
            </button>
          ) : (
            <button type="button" className="dash-start" disabled={busy || !lobby?.roomId} onClick={() => void startLesson()}>
              Yeni ders başlat
            </button>
          )}
          <form className="dash-card" onSubmit={joinRoom}>
            <label className="dash-field">
              Davet kodu veya bağlantı
              <input
                className="dash-input"
                value={roomCode}
                onChange={(e) => setRoomCode(e.target.value)}
                placeholder="Davet kodu veya bağlantı"
              />
            </label>
            <button className="dash-secondary">Katıl</button>
          </form>
          <div className="dash-card">
            <p className="dash-invite">{lobby?.inviteCode ? `/k/${lobby.inviteCode}` : "Davet linki hazırlanıyor…"}</p>
            <button type="button" className="dash-secondary" disabled={!lobby?.inviteCode} onClick={() => void copyInvite()}>
              {copied ? "Kopyalandı" : "Davet linkini kopyala"}
            </button>
          </div>
          {(error || lobby?.message) && <p className="dash-error">{error || lobby?.message}</p>}
        </section>
      </main>
    );
  }

  if (user?.role === "student") {
    const open = Boolean(lobby?.lessonOpen && lobby.roomId);
    return (
      <main className="dash">
        <header className="dash-top">
          <Logo />
          <div className="dash-user">
            <span>{user.name}</span>
            <button type="button" className="dash-chip" onClick={() => void signOut()}>
              Çıkış
            </button>
          </div>
        </header>
        <section className="dash-main">
          <p className="dash-kicker">Öğrenci</p>
          <h1>{user.name}</h1>
          {open ? (
            <button type="button" className="dash-start" onClick={() => router.push(`/oda/${lobby?.roomId}`)}>
              Hocanın dersi açık — Katıl
            </button>
          ) : (
            <p className="dash-wait">{lobby?.message || "Hocan henüz dersi başlatmadı"}</p>
          )}
          {error && <p className="dash-error">{error}</p>}
        </section>
      </main>
    );
  }

  return (
    <KukulhocaLogin
      open
      variant="page"
      note={error}
      onSignedIn={(next) => {
        setUser(next);
        setError("");
        setReady(false);
        void loadLobby()
          .catch((err: unknown) => setError(err instanceof Error ? err.message : "Ders bilgisi alınamadı."))
          .finally(() => setReady(true));
      }}
    />
  );
}
