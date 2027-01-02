"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Logo } from "@/components/Logo";
import { Meeting } from "@/components/Meeting";
import { PreJoin, type JoinChoice } from "@/components/PreJoin";
import { KukulhocaLogin, type SignedInUser } from "@/components/KukulhocaLogin";
import { unlockAudio } from "@/lib/audio";
import type { RoomPublic } from "@/lib/types";

const CONNECT_TIMEOUT_MS = 10_000;

function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error(message)), ms);
    promise.then(
      (value) => {
        window.clearTimeout(timer);
        resolve(value);
      },
      (err: unknown) => {
        window.clearTimeout(timer);
        reject(err);
      },
    );
  });
}

async function readMedia(): Promise<MediaStream | null> {
  const gum = navigator.mediaDevices?.getUserMedia?.bind(navigator.mediaDevices);
  if (!gum) return null;
  try {
    return await withTimeout(
      gum({
        video: true,
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      }),
      4000,
      "Kamera izni zaman aşımına uğradı.",
    );
  } catch {
    try {
      return await withTimeout(
        gum({ audio: { echoCancellation: true, noiseSuppression: true } }),
        2500,
        "Mikrofon izni zaman aşımına uğradı.",
      );
    } catch {
      return null;
    }
  }
}

export function ClassroomApp({ roomId, invite = false }: { roomId: string; invite?: boolean }) {
  const [phase, setPhase] = useState<"loading" | "prejoin" | "connecting" | "waiting" | "class" | "gone" | "ended" | "kicked" | "failed" | "denied">("loading");
  const [room, setRoom] = useState<RoomPublic | null>(null);
  const [meta, setMeta] = useState<{ hasPin: boolean; locked: boolean }>({ hasPin: false, locked: false });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [account, setAccount] = useState<SignedInUser | null>(null);
  const [accountReady, setAccountReady] = useState(false);
  const [loginOpen, setLoginOpen] = useState(false);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [speakerId, setSpeakerId] = useState("");
  const [now, setNow] = useState(Date.now());
  const [reconnecting, setReconnecting] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const attemptRef = useRef(0);
  attemptRef.current = attempt;

  const joinedKey = `61lge-joined-${roomId}`;

  const fail = useCallback((message: string) => {
    setError(message);
    setBusy(false);
    setPhase("failed");
  }, []);

  const loadMeta = useCallback(async () => {
    const res = await withTimeout(fetch(`/api/rooms/${roomId}`), CONNECT_TIMEOUT_MS, "Oda bilgisi zaman aşımına uğradı.");
    if (res.status === 404) {
      setPhase((current) => (current === "ended" ? "ended" : "gone"));
      return;
    }
    if (res.status === 403 || res.status === 401) {
      setPhase("denied");
      return;
    }
    if (!res.ok) {
      fail("Oda bilgisi alınamadı. Tekrar deneyin.");
      return;
    }
    const data = (await res.json()) as { room: RoomPublic; hasPin: boolean; locked: boolean };
    setMeta({ hasPin: data.hasPin, locked: data.locked });
    if (data.room.ended) {
      setRoom(data.room);
      setPhase("ended");
      return;
    }
    if (data.room.kicked) {
      setRoom(data.room);
      setPhase("kicked");
      return;
    }
    if (data.room.you) {
      setRoom(data.room);
      const resumed = sessionStorage.getItem(joinedKey) === "1";
      if (!data.room.you.admitted) setPhase("waiting");
      else if (resumed) setPhase("class");
      else setPhase((current) => (current === "connecting" ? current : "prejoin"));
    } else {
      setPhase((current) => (current === "connecting" ? current : "prejoin"));
    }
  }, [roomId, joinedKey, fail]);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((res) => res.json())
      .then((data: { user?: SignedInUser | null }) => {
        if (data.user) setAccount(data.user);
      })
      .catch(() => undefined)
      .finally(() => setAccountReady(true));
  }, [attempt]);

  useEffect(() => {
    void loadMeta().catch((err: unknown) => {
      fail(err instanceof Error ? err.message : "Oda bilgisi alınamadı.");
    });
  }, [loadMeta, fail, attempt]);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (phase !== "loading" && phase !== "connecting") return;
    const timer = window.setTimeout(() => {
      fail(phase === "loading" ? "Oda açılamadı. Bağlantı zaman aşımına uğradı." : "Derse bağlanılamadı. Bağlantı zaman aşımına uğradı.");
    }, CONNECT_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, [phase, fail, attempt]);

  useEffect(() => {
    if (phase !== "class" || stream) return;
    let cancelled = false;
    void readMedia().then((next) => {
      if (!next) return;
      if (cancelled) next.getTracks().forEach((track) => track.stop());
      else setStream(next);
    });
    return () => {
      cancelled = true;
    };
  }, [phase, stream]);

  useEffect(() => {
    if (phase === "class" || phase === "waiting" || phase === "prejoin" || phase === "connecting" || phase === "loading") return;
    setStream((current) => {
      current?.getTracks().forEach((track) => track.stop());
      return null;
    });
  }, [phase]);

  useEffect(() => {
    if (phase !== "waiting" && phase !== "class") return;
    let stopped = false;
    let source: EventSource | null = null;
    let delay = 600;
    const connect = () => {
      source = new EventSource(`/api/rooms/${roomId}/events`);
      source.onmessage = (event) => {
        const next = JSON.parse(event.data) as RoomPublic;
        setReconnecting(false);
        delay = 600;
        setRoom(next);
        if (next.kicked) setPhase("kicked");
        else if (next.ended) setPhase("ended");
        else if (!next.you) setPhase("gone");
        else if (!next.you.admitted) setPhase("waiting");
        else setPhase("class");
      };
      source.onerror = () => {
        source?.close();
        if (stopped) return;
        setReconnecting(true);
        window.setTimeout(() => {
          if (!stopped) connect();
        }, delay);
        delay = Math.min(8000, delay * 2);
        void loadMeta().catch(() => undefined);
      };
    };
    connect();
    return () => {
      stopped = true;
      source?.close();
    };
  }, [phase, roomId, loadMeta]);

  async function join(choice: JoinChoice) {
    const started = attemptRef.current;
    setBusy(true);
    setError("");
    setPhase("connecting");
    try {
      void unlockAudio();
      localStorage.setItem("61lge-name", choice.name);
      const res = await withTimeout(
        fetch(`/api/rooms/${roomId}/join`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: choice.name,
            pin: choice.pin,
            muted: !choice.micOn,
            cameraOff: !choice.camOn,
          }),
        }),
        CONNECT_TIMEOUT_MS,
        "Derse bağlanılamadı. Bağlantı zaman aşımına uğradı.",
      );
      const data = (await res.json()) as { room?: RoomPublic; error?: string };
      if (started !== attemptRef.current) return;
      if (res.status === 404) {
        setPhase(data.error?.includes("sonlandırıldı") ? "ended" : "gone");
        return;
      }
      if (!res.ok || !data.room) throw new Error(data.error || "Katılım başarısız.");
      choice.stream?.getAudioTracks().forEach((track) => {
        track.enabled = choice.micOn;
      });
      choice.stream?.getVideoTracks().forEach((track) => {
        track.enabled = choice.camOn;
      });
      setStream(choice.stream);
      setSpeakerId(choice.speakerId);
      setRoom(data.room);
      sessionStorage.setItem(joinedKey, "1");
      if (data.room.you?.role === "teacher") {
        await withTimeout(
          fetch(`/api/rooms/${roomId}/action`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ type: "mute", muted: !choice.micOn }),
          }),
          4000,
          "Öğretmen durumu güncellenemedi.",
        ).catch(() => undefined);
        await withTimeout(
          fetch(`/api/rooms/${roomId}/action`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ type: "camera", cameraOff: !choice.camOn }),
          }),
          4000,
          "Öğretmen durumu güncellenemedi.",
        ).catch(() => undefined);
      }
      if (started !== attemptRef.current) return;
      setPhase(data.room.you?.admitted ? "class" : "waiting");
    } catch (err) {
      if (started !== attemptRef.current) return;
      const message = err instanceof Error ? err.message : "Bağlantı kurulamadı. Tekrar deneyin.";
      if (message.includes("zaman aşımı")) fail(message);
      else {
        setError(message);
        setPhase("prejoin");
      }
    } finally {
      setBusy(false);
    }
  }

  function retry() {
    setError("");
    setAccountReady(false);
    setPhase("loading");
    setAttempt((value) => value + 1);
  }

  if (phase === "loading" || phase === "connecting") {
    return (
      <main className="center-screen room-status">
        <Logo compact />
        <p>{phase === "connecting" ? "Bağlanıyor…" : "Oda hazırlanıyor…"}</p>
      </main>
    );
  }

  if (phase === "failed" || phase === "gone" || phase === "ended" || phase === "kicked" || phase === "denied") {
    const message =
      phase === "ended"
        ? "Ders sona erdi"
        : phase === "kicked"
          ? "Dersöğretmen tarafından sizi dersten çıkardı"
          : phase === "denied"
            ? "Bu derse yalnızca davet bağlantısıyla veya kukulhoca.com hesabıyla katılabilirsiniz."
            : phase === "gone"
              ? "Bu oda bulunamadı veya oturum sona erdi."
              : error || "Derse bağlanılamadı.";
    return (
      <main className="center-screen room-status">
        <div className="status-card">
          <Logo compact />
          <p>{message}</p>
          {phase !== "kicked" && phase !== "ended" && (
            <button type="button" className="join-btn" onClick={retry}>
              Tekrar dene
            </button>
          )}
          {phase === "kicked" && (
            <button
              type="button"
              className="join-btn"
              onClick={() => {
                setError("");
                setPhase("prejoin");
              }}
            >
              Tekrar katıl
            </button>
          )}
          <Link href="/" className="status-home">
            Ana sayfa
          </Link>
        </div>
      </main>
    );
  }

  if (phase === "prejoin") {
    if (!accountReady) {
      return (
        <main className="center-screen room-status">
          <Logo compact />
          <p>Oda hazırlanıyor…</p>
        </main>
      );
    }
    const teacher = account?.role === "teacher" || room?.you?.role === "teacher";
    return (
      <>
        <PreJoin
          title="Canlı ders"
          hasPin={meta.hasPin}
          locked={meta.locked}
          accountName={account?.name || room?.you?.name || null}
          defaultName={account?.name || ""}
          defaultMicOn={teacher}
          error={error}
          busy={busy}
          onJoin={(choice) => void join(choice)}
          onRetry={retry}
          onAccountLogin={invite && !account ? () => setLoginOpen(true) : undefined}
        />
        <KukulhocaLogin
          open={loginOpen}
          onClose={() => setLoginOpen(false)}
          onSignedIn={() => {
            setLoginOpen(false);
            setAccountReady(false);
            setAttempt((value) => value + 1);
          }}
        />
      </>
    );
  }

  if (phase === "waiting") {
    return (
      <main className="wait-screen room-status">
        <div className="status-card">
          <Logo compact />
          <h1>Bekleme odası</h1>
          <p>Öğretmen sizi kabul edene kadar burada bekleyin.</p>
          <Link href="/" className="status-home">
            Ana sayfa
          </Link>
        </div>
      </main>
    );
  }

  if (!room?.you) {
    return (
      <main className="center-screen room-status">
        <div className="status-card">
          <Logo compact />
          <p>Oturum bulunamadı. Tekrar deneyin.</p>
          <button type="button" className="join-btn" onClick={retry}>
            Tekrar dene
          </button>
          <Link href="/" className="status-home">
            Ana sayfa
          </Link>
        </div>
      </main>
    );
  }

  return (
    <Meeting
      roomId={roomId}
      room={room}
      setRoom={setRoom}
      localStream={stream}
      speakerId={speakerId}
      now={now}
      reconnecting={reconnecting}
      onLeft={(ended) => {
        sessionStorage.removeItem(joinedKey);
        setPhase(ended ? "ended" : "gone");
      }}
    />
  );
}
