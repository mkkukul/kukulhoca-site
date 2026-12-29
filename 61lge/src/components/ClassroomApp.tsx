"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Logo } from "@/components/Logo";
import { Meeting } from "@/components/Meeting";
import { PreJoin, type JoinChoice } from "@/components/PreJoin";
import type { SignedInUser } from "@/components/KukulhocaLogin";
import { unlockAudio } from "@/lib/audio";
import type { RoomPublic } from "@/lib/types";

export function ClassroomApp({ roomId }: { roomId: string }) {
  const [phase, setPhase] = useState<"loading" | "prejoin" | "connecting" | "waiting" | "class" | "gone" | "ended">("loading");
  const [room, setRoom] = useState<RoomPublic | null>(null);
  const [meta, setMeta] = useState<{ hasPin: boolean; locked: boolean }>({ hasPin: false, locked: false });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [account, setAccount] = useState<SignedInUser | null>(null);
  const [accountReady, setAccountReady] = useState(false);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [speakerId, setSpeakerId] = useState("");
  const [now, setNow] = useState(Date.now());
  const [reconnecting, setReconnecting] = useState(false);
  const [ssoTried, setSsoTried] = useState(false);

  const joinedKey = `61lge-joined-${roomId}`;

  const loadMeta = useCallback(async () => {
    const res = await fetch(`/api/rooms/${roomId}`);
    if (res.status === 404) {
      setPhase((current) => (current === "ended" ? "ended" : "gone"));
      return;
    }
    const data = (await res.json()) as { room: RoomPublic; hasPin: boolean; locked: boolean };
    setMeta({ hasPin: data.hasPin, locked: data.locked });
    if (data.room.ended) {
      setRoom(data.room);
      setPhase("ended");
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
  }, [roomId, joinedKey]);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((res) => res.json())
      .then((data: { user?: SignedInUser | null }) => {
        if (data.user) setAccount(data.user);
      })
      .catch(() => undefined)
      .finally(() => setAccountReady(true));
  }, []);

  useEffect(() => {
    void loadMeta();
  }, [loadMeta]);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (phase !== "class" || stream) return;
    let cancelled = false;
    void navigator.mediaDevices
      .getUserMedia({
        video: true,
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      })
      .then((next) => {
        if (cancelled) next.getTracks().forEach((track) => track.stop());
        else setStream(next);
      })
      .catch(() => {
        void navigator.mediaDevices
          .getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
          .then((next) => {
            if (cancelled) next.getTracks().forEach((track) => track.stop());
            else setStream(next);
          })
          .catch(() => undefined);
      });
    return () => {
      cancelled = true;
    };
  }, [phase, stream]);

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
        if (next.ended) setPhase("ended");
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
        void loadMeta();
      };
    };
    connect();
    return () => {
      stopped = true;
      source?.close();
    };
  }, [phase, roomId, loadMeta]);

  async function join(choice: JoinChoice) {
    setBusy(true);
    setError("");
    setPhase("connecting");
    try {
      await unlockAudio();
      localStorage.setItem("61lge-name", choice.name);
      const res = await fetch(`/api/rooms/${roomId}/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: choice.name,
          pin: choice.pin,
          muted: !choice.micOn,
          cameraOff: !choice.camOn,
        }),
      });
      const data = (await res.json()) as { room?: RoomPublic; error?: string };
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
        await fetch(`/api/rooms/${roomId}/action`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ type: "mute", muted: !choice.micOn }),
        });
        await fetch(`/api/rooms/${roomId}/action`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ type: "camera", cameraOff: !choice.camOn }),
        });
      }
      setPhase(data.room.you?.admitted ? "class" : "waiting");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Bağlantı kurulamadı. Tekrar deneyin.");
      setPhase("prejoin");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!accountReady || !account || ssoTried || phase !== "prejoin") return;
    if (meta.locked || meta.hasPin) return;
    setSsoTried(true);
    setPhase("connecting");
    void (async () => {
      try {
        await unlockAudio();
        let media: MediaStream | null = null;
        try {
          media = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
          });
        } catch {
          media = await navigator.mediaDevices.getUserMedia({ audio: true }).catch(() => null);
        }
        await join({
          name: account.name,
          pin: "",
          micOn: true,
          camOn: Boolean(media?.getVideoTracks().length),
          stream: media,
          cameraId: "",
          micId: "",
          speakerId: "",
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : "Bağlantı kurulamadı.");
        setPhase("prejoin");
      }
    })();
    // join is recreated each render; SSO should run once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account, accountReady, phase, meta.locked, meta.hasPin, ssoTried]);

  if (phase === "loading" || phase === "connecting") {
    return <main className="center-screen">{phase === "connecting" ? "Bağlanıyor…" : "Oda hazırlanıyor…"}</main>;
  }

  if (phase === "gone" || phase === "ended") {
    return (
      <main className="center-screen">
        <div className="card" style={{ width: "min(420px, 100%)" }}>
          <Logo />
          <p style={{ marginTop: 16 }}>{phase === "ended" ? "Ders herkes için sonlandırıldı." : "Bu oda bulunamadı veya oturum sona erdi."}</p>
          <Link href="/" className="btn full" style={{ textDecoration: "none" }}>
            Ana sayfa
          </Link>
        </div>
      </main>
    );
  }

  if (phase === "prejoin") {
    return (
      <PreJoin
        title="Canlı ders"
        hasPin={meta.hasPin}
        locked={meta.locked}
        accountName={account?.name || room?.you?.name || null}
        defaultName={account?.name || ""}
        error={error}
        busy={busy}
        onJoin={(choice) => void join(choice)}
        onRetry={() => {
          setError("");
          setSsoTried(false);
        }}
      />
    );
  }

  if (phase === "waiting") {
    return (
      <main className="wait-screen">
        <div className="card" style={{ width: "min(420px, 100%)" }}>
          <Logo />
          <h1 style={{ marginTop: 16 }}>Bekleme odası</h1>
          <p className="muted">Öğretmen sizi kabul edene kadar burada bekleyin.</p>
        </div>
      </main>
    );
  }

  if (!room?.you) return null;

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
