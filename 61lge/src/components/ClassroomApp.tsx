"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { Logo } from "@/components/Logo";
import { AnnotationCanvas, type Tool } from "@/components/AnnotationCanvas";
import { KukulhocaLogin, type SignedInUser } from "@/components/KukulhocaLogin";
import { enableAiNoise, micLevel, type NoiseHandle } from "@/lib/audio";
import { connectPublisher, subscribeTracks } from "@/lib/sfu-client";
import type { Choice, Participant, RoomPublic } from "@/lib/types";

const COLORS = ["#f8fafc", "#111827", "#ef4444", "#f59e0b", "#22c55e", "#3b82f6", "#a855f7"];

async function postAction(roomId: string, body: Record<string, unknown>) {
  const res = await fetch(`/api/rooms/${roomId}/action`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await res.json()) as { error?: string };
  if (!res.ok) throw new Error(data.error || "İşlem yapılamadı.");
}

function formatClock(startedAt: number, now: number) {
  const total = Math.max(0, Math.floor((now - startedAt) / 1000));
  const h = String(Math.floor(total / 3600)).padStart(2, "0");
  const m = String(Math.floor((total % 3600) / 60)).padStart(2, "0");
  const s = String(total % 60).padStart(2, "0");
  return `${h}:${m}:${s}`;
}

export function ClassroomApp({ roomId }: { roomId: string }) {
  const [phase, setPhase] = useState<"loading" | "green" | "waiting" | "class" | "gone">("loading");
  const [room, setRoom] = useState<RoomPublic | null>(null);
  const [meta, setMeta] = useState<{ hasPin: boolean; locked: boolean; missing?: boolean }>({ hasPin: false, locked: false });
  const [name, setName] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [cameraId, setCameraId] = useState("");
  const [micId, setMicId] = useState("");
  const [level, setLevel] = useState(0);
  const [preview, setPreview] = useState<MediaStream | null>(null);
  const [screen, setScreen] = useState<MediaStream | null>(null);
  const [now, setNow] = useState(Date.now());
  const [stripOpen, setStripOpen] = useState(true);
  const [tool, setTool] = useState<Tool>("pen");
  const [color, setColor] = useState("#ef4444");
  const [strokeWidth, setStrokeWidth] = useState(3);
  const [stamp, setStamp] = useState<"check" | "cross" | "star">("check");
  const [toolbarOpen, setToolbarOpen] = useState(true);
  const [toolbarPos, setToolbarPos] = useState({ x: 16, y: 72 });
  const [panel, setPanel] = useState<"none" | "chat" | "quiz" | "security" | "people">("none");
  const [chatText, setChatText] = useState("");
  const [aiNoise, setAiNoise] = useState(false);
  const [blur, setBlur] = useState(false);
  const [quizCount, setQuizCount] = useState(5);
  const [quizTimer, setQuizTimer] = useState<0 | 30 | 60>(30);
  const [toast, setToast] = useState("");
  const [entered, setEntered] = useState(false);
  const [account, setAccount] = useState<SignedInUser | null>(null);
  const [loginOpen, setLoginOpen] = useState(false);
  const lastPointer = useRef(0);
  const previewRef = useRef<HTMLVideoElement>(null);
  const stageVideoRef = useRef<HTMLVideoElement>(null);
  const selfVideoRef = useRef<HTMLVideoElement>(null);
  const noiseRef = useRef<NoiseHandle | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const sessionRef = useRef<string | null>(null);
  const drag = useRef<{ dx: number; dy: number } | null>(null);
  const lastHandCount = useRef(0);
  const roomRef = useRef<RoomPublic | null>(null);
  roomRef.current = room;

  const you = room?.you;
  const isTeacher = you?.role === "teacher";
  const me = room?.participants.find((p) => p.id === you?.id);

  const loadMeta = useCallback(async () => {
    const res = await fetch(`/api/rooms/${roomId}`);
    if (res.status === 404) {
      setMeta({ hasPin: false, locked: false, missing: true });
      setPhase("gone");
      return;
    }
    const data = (await res.json()) as { room: RoomPublic; hasPin: boolean; locked: boolean };
    setMeta({ hasPin: data.hasPin, locked: data.locked });
    if (data.room.you) {
      setRoom(data.room);
      setName(data.room.you.name);
      if (!data.room.you.admitted) setPhase("waiting");
      else setPhase(entered ? "class" : "green");
    } else {
      setPhase("green");
    }
  }, [roomId, entered]);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((res) => res.json())
      .then((data: { user?: SignedInUser | null }) => {
        if (!data.user) return;
        setAccount(data.user);
        setName((current) => current || data.user?.name || "");
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    void loadMeta();
  }, [loadMeta]);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let stopLevel = () => {};
    let stream: MediaStream | null = null;
    async function startPreview() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            deviceId: cameraId ? { exact: cameraId } : undefined,
            width: { ideal: 640 },
            height: { ideal: 360 },
            frameRate: { ideal: 15 },
          },
          audio: {
            deviceId: micId ? { exact: micId } : undefined,
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        setPreview(stream);
        const list = await navigator.mediaDevices.enumerateDevices();
        setDevices(list);
        stopLevel = micLevel(stream, setLevel);
      } catch {
        setError("Kamera veya mikrofon açılamadı. İzinleri kontrol edin.");
      }
    }
    if (phase === "green" || phase === "class") void startPreview();
    return () => {
      stopLevel();
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [phase, cameraId, micId]);

  useEffect(() => {
    if (previewRef.current && preview) previewRef.current.srcObject = preview;
    if (selfVideoRef.current && preview) selfVideoRef.current.srcObject = preview;
  }, [preview, phase]);

  useEffect(() => {
    if (stageVideoRef.current) stageVideoRef.current.srcObject = screen;
  }, [screen, room?.stageMode]);

  useEffect(() => {
    if (phase !== "waiting" && phase !== "class") return;
    const source = new EventSource(`/api/rooms/${roomId}/events`);
    source.onmessage = (event) => {
      const next = JSON.parse(event.data) as RoomPublic;
      setRoom(next);
      if (!next.you) setPhase("gone");
      else if (!next.you.admitted) setPhase("waiting");
      else setPhase("class");
    };
    source.onerror = () => {
      void loadMeta();
    };
    return () => source.close();
  }, [phase, roomId, loadMeta]);

  useEffect(() => {
    if (!isTeacher || !room) return;
    const hands = room.participants.filter((p) => p.handRaised).length;
    if (hands > lastHandCount.current) {
      try {
        const ctx = new AudioContext();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.frequency.value = 740;
        gain.gain.value = 0.04;
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.12);
      } catch {
        /* audio optional */
      }
    }
    lastHandCount.current = hands;
  }, [isTeacher, room]);

  useEffect(() => {
    if (phase !== "class" || !roomRef.current || roomRef.current.demo || !preview) return;
    let cancelled = false;
    async function connect() {
      try {
        const ice = await fetch(`/api/realtime/ice?roomId=${encodeURIComponent(roomId)}`).then((res) => res.json()) as { iceServers: RTCIceServer[] };
        const published = await connectPublisher({
          roomId,
          stream: preview!,
          screen,
          iceServers: ice.iceServers,
          onRemote: () => undefined,
        });
        if (cancelled) {
          published.pc.close();
          return;
        }
        pcRef.current = published.pc;
        sessionRef.current = published.sessionId;
        await postAction(roomId, {
          type: "tracks",
          sessionId: published.sessionId,
          tracks: published.tracks,
        });
        const current = roomRef.current;
        const remotes = (current?.participants || [])
          .filter((p) => p.id !== current?.you?.id && p.publishSessionId)
          .flatMap((p) => {
            const names = [p.tracks.camera, p.tracks.mic, p.tracks.screen, p.tracks.screenAudio].filter(Boolean) as string[];
            return names.map((trackName) => ({ sessionId: p.publishSessionId as string, trackName }));
          });
        await subscribeTracks({
          roomId,
          sessionId: published.sessionId,
          pc: published.pc,
          remote: remotes,
        });
      } catch (err) {
        setToast(err instanceof Error ? err.message : "Canlı medya bağlanamadı.");
      }
    }
    void connect();
    return () => {
      cancelled = true;
      pcRef.current?.close();
      pcRef.current = null;
    };
  }, [phase, preview, screen, roomId, room?.demo]);

  const admittedStudents = useMemo(
    () => (room?.participants || []).filter((p) => p.role === "student" && p.admitted),
    [room],
  );
  const teacher = room?.participants.find((p) => p.role === "teacher");
  const canDraw = Boolean(isTeacher || me?.canDraw || room?.classPen);
  const question = room?.quiz.questions[room.quiz.currentIndex];

  async function join(event: FormEvent) {
    event.preventDefault();
    setError("");
    const res = await fetch(`/api/rooms/${roomId}/join`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, pin }),
    });
    const data = (await res.json()) as { room?: RoomPublic; error?: string };
    if (!res.ok || !data.room) {
      setError(data.error || "Katılım başarısız.");
      return;
    }
    setRoom(data.room);
    setEntered(true);
    setPhase(data.room.you?.admitted ? "class" : "waiting");
  }

  async function act(body: Record<string, unknown>) {
    const type = String(body.type || "");
    if (type === "cursor" || type === "laser" || type === "erase") {
      const nowMs = Date.now();
      if (nowMs - lastPointer.current < 80) return;
      lastPointer.current = nowMs;
    }
    try {
      await postAction(roomId, body);
    } catch (err) {
      if (type === "cursor" || type === "laser") return;
      setToast(err instanceof Error ? err.message : "İşlem yapılamadı.");
    }
  }

  async function shareScreen() {
    try {
      const media = await navigator.mediaDevices.getDisplayMedia({
        video: { width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: true,
      });
      setScreen(media);
      media.getVideoTracks()[0]?.addEventListener("ended", () => {
        setScreen(null);
        void act({ type: "stage", screenSharing: false, stageMode: "board" });
      });
      await act({ type: "stage", screenSharing: true, stageMode: "screen" });
    } catch {
      setToast("Ekran paylaşımı başlatılamadı.");
    }
  }

  async function toggleNoise() {
    if (!preview) return;
    if (aiNoise) {
      noiseRef.current?.stop();
      noiseRef.current = null;
      setAiNoise(false);
      return;
    }
    try {
      noiseRef.current = await enableAiNoise(preview);
      setAiNoise(true);
    } catch {
      setToast("Gürültü engelleyici bu tarayıcıda açılamadı.");
    }
  }

  function summaryText() {
    if (!room) return "";
    const lines = ["61lge canlı test özeti", ""];
    room.scores.forEach((row, index) => {
      lines.push(`${index + 1}. ${row.name} — Doğru ${row.correct} / Yanlış ${row.wrong} / Boş ${row.blank} / Puan ${row.score}`);
    });
    return lines.join("\n");
  }

  if (phase === "loading") {
    return <main className="grid min-h-dvh place-items-center text-[#9aa8b8]">Oda hazırlanıyor…</main>;
  }

  if (phase === "gone") {
    return (
      <main className="grid min-h-dvh place-items-center px-6 text-center">
        <div>
          <Logo />
          <p className="mt-6 text-lg">Bu oda bulunamadı veya oturum sona erdi.</p>
          <Link href="/" className="mt-4 inline-block text-[#3ee0b2]">Ana sayfaya dön</Link>
        </div>
      </main>
    );
  }

  if (phase === "green") {
    return (
      <main className="mx-auto flex min-h-dvh max-w-5xl flex-col px-5 py-6">
        <Logo compact />
        <div className="mt-6 grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
          <div className="aspect-video overflow-hidden rounded-3xl border border-[#243041] bg-black">
            <video ref={previewRef} autoPlay muted playsInline className={`h-full w-full object-cover ${blur ? "blur-md" : ""}`} />
          </div>
          <form onSubmit={join} className="rounded-3xl border border-[#243041] bg-[#10151d] p-5">
            <h1 className="text-2xl font-semibold">Yeşil oda</h1>
            <p className="mt-1 text-sm text-[#9aa8b8]">Kameranızı ve mikrofonunuzu derse girmeden deneyin.</p>
            {account ? (
              <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-[#243041] bg-[#07090d] px-3 py-2 text-sm text-[#d5deea]">
                <span>{account.name} · {account.label}</span>
                <button
                  type="button"
                  className="text-xs text-[#9aa8b8]"
                  onClick={() => {
                    void fetch("/api/auth/logout", { method: "POST" }).then(() => {
                      setAccount(null);
                    });
                  }}
                >
                  Çıkış
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setLoginOpen(true)}
                className="mt-3 w-full rounded-xl border border-[#7aa2ff] px-3 py-2 text-sm font-semibold text-[#dbe6ff]"
              >
                kukulhoca.com Hesabı ile Giriş
              </button>
            )}
            <label className="mt-4 block text-sm">
              Görünen ad
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#243041] bg-[#07090d] px-3 py-2"
                maxLength={40}
                required
                readOnly={Boolean(account)}
              />
            </label>
            {meta.hasPin && (
              <label className="mt-3 block text-sm">
                Oda şifresi
                <input value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 8))} className="mt-1 w-full rounded-xl border border-[#243041] bg-[#07090d] px-3 py-2" inputMode="numeric" />
              </label>
            )}
            <label className="mt-3 block text-sm">
              Kamera
              <select value={cameraId} onChange={(e) => setCameraId(e.target.value)} className="mt-1 w-full rounded-xl border border-[#243041] bg-[#07090d] px-3 py-2">
                <option value="">Varsayılan</option>
                {devices.filter((d) => d.kind === "videoinput").map((d) => (
                  <option key={d.deviceId} value={d.deviceId}>{d.label || "Kamera"}</option>
                ))}
              </select>
            </label>
            <label className="mt-3 block text-sm">
              Mikrofon
              <select value={micId} onChange={(e) => setMicId(e.target.value)} className="mt-1 w-full rounded-xl border border-[#243041] bg-[#07090d] px-3 py-2">
                <option value="">Varsayılan</option>
                {devices.filter((d) => d.kind === "audioinput").map((d) => (
                  <option key={d.deviceId} value={d.deviceId}>{d.label || "Mikrofon"}</option>
                ))}
              </select>
            </label>
            <div className="mt-4">
              <div className="text-sm text-[#9aa8b8]">Mikrofon düzeyi</div>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-[#07090d]">
                <div className="h-full bg-[#3ee0b2]" style={{ width: `${Math.round(level * 100)}%` }} />
              </div>
            </div>
            <label className="mt-4 flex items-center gap-2 text-sm">
              <input type="checkbox" checked={blur} onChange={(e) => setBlur(e.target.checked)} />
              Arka plan bulanıklaştırma
            </label>
            {meta.locked && <p className="mt-3 text-sm text-[#ffc857]">Oda kilitli. Yeni girişler kapalı.</p>}
            {error && <p className="mt-3 text-sm text-[#ff6b7a]">{error}</p>}
            <button className="mt-4 w-full rounded-xl bg-[#3ee0b2] px-4 py-2.5 font-semibold text-[#06231b]">Derse gir</button>
          </form>
        </div>
        <KukulhocaLogin
          open={loginOpen}
          onClose={() => setLoginOpen(false)}
          onSignedIn={(next) => {
            setAccount(next);
            setName(next.name);
            setLoginOpen(false);
          }}
        />
      </main>
    );
  }

  if (phase === "waiting") {
    return (
      <main className="grid min-h-dvh place-items-center px-6 text-center">
        <div className="max-w-md rounded-3xl border border-[#243041] bg-[#10151d] p-8">
          <Logo />
          <h1 className="mt-6 text-2xl font-semibold">Bekleme odası</h1>
          <p className="mt-2 text-[#9aa8b8]">Öğretmen sizi kabul edene kadar burada bekleyin.</p>
        </div>
      </main>
    );
  }

  if (!room || !you) return null;

  const boardClass =
    room.boardMode === "dark" ? "bg-[#111827]" : room.boardMode === "grid" ? "stage-grid" : "bg-[#f7f4ec]";

  return (
    <div className="flex h-dvh flex-col bg-[#07090d] text-[#f4f7fb]">
      <header className="flex h-12 items-center justify-between gap-3 border-b border-[#243041] px-3">
        <div className="flex items-center gap-3">
          <Logo compact />
          <span className="hidden text-xs text-[#9aa8b8] sm:inline">Ders süresi {formatClock(room.startedAt, now)}</span>
        </div>
        <div className="flex items-center gap-2">
          {room.demo && (
            <span className="max-w-[46vw] truncate rounded-full border border-[#243041] bg-[#10151d] px-2.5 py-1 text-[11px] text-[#9aa8b8]">
              Önizleme kipi · Secrets ile çok cihazlı canlı oda açılır
            </span>
          )}
          <button className="rounded-lg border border-[#243041] px-2 py-1 text-xs" onClick={() => setStripOpen((v) => !v)}>
            {stripOpen ? "Şeridi gizle" : "Şeridi aç"}
          </button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <section className="relative min-w-0" style={{ width: stripOpen ? "90%" : "100%", flex: stripOpen ? "0 0 90%" : "1 1 auto" }}>
          <div className={`absolute inset-0 ${room.stageMode === "board" ? boardClass : "bg-black"}`}>
            {room.stageMode === "screen" && screen && (
              <video ref={stageVideoRef} autoPlay muted playsInline className="h-full w-full object-contain" />
            )}
            {room.stageMode === "screen" && !screen && (
              <div className="grid h-full place-items-center text-[#9aa8b8]">Ekran paylaşımı bekleniyor</div>
            )}
            {room.stageMode === "board" && (
              <div className={`grid h-full place-items-center text-sm ${room.boardMode === "dark" ? "text-[#9aa8b8]" : "text-[#5c5346]"}`}>
                Boş tahta
              </div>
            )}
          </div>

          <AnnotationCanvas
            strokes={room.strokes}
            lasers={room.lasers}
            cursors={room.cursors}
            enabled={canDraw || tool === "laser"}
            tool={tool}
            color={color}
            width={strokeWidth}
            stamp={stamp}
            authorName={you.name}
            onStroke={(stroke) => void act({ type: "stroke", stroke })}
            onErase={(point) => void act({ type: "erase", ...point })}
            onLaser={(point) => void act({ type: "laser", ...point })}
            onCursor={(point) => void act({ type: "cursor", ...point })}
          />

          {toolbarOpen ? (
            <div
              className="absolute z-20 w-[min(92vw,280px)] rounded-2xl border border-[#243041] bg-[#10151d]/95 p-2 shadow-xl"
              style={{ left: toolbarPos.x, top: toolbarPos.y }}
            >
              <div
                className="mb-2 flex cursor-move items-center justify-between px-1 text-xs text-[#9aa8b8]"
                onPointerDown={(event) => {
                  drag.current = { dx: event.clientX - toolbarPos.x, dy: event.clientY - toolbarPos.y };
                  event.currentTarget.setPointerCapture(event.pointerId);
                }}
                onPointerMove={(event) => {
                  if (!drag.current) return;
                  setToolbarPos({ x: event.clientX - drag.current.dx, y: event.clientY - drag.current.dy });
                }}
                onPointerUp={() => {
                  drag.current = null;
                }}
              >
                <span>Çizim araçları</span>
                <button onClick={() => setToolbarOpen(false)}>Gizle</button>
              </div>
              <div className="flex flex-wrap gap-1">
                {([
                  ["pen", "Kalem"],
                  ["highlighter", "Fosforlu"],
                  ["text", "Metin"],
                  ["eraser", "Silgi"],
                  ["laser", "Lazer"],
                ] as [Tool, string][]).map(([id, label]) => (
                  <button key={id} onClick={() => setTool(id)} aria-label={`Araç ${label}`} className={`rounded-lg px-2 py-1 text-xs ${tool === id ? "bg-[#3ee0b2] text-[#06231b]" : "bg-[#07090d]"}`}>
                    {label}
                  </button>
                ))}
              </div>
              <div className="mt-2 flex flex-wrap gap-1">
                {([
                  ["line", "Çizgi"],
                  ["arrow", "Ok"],
                  ["rect", "Dikdörtgen"],
                  ["ellipse", "Daire"],
                ] as [Tool, string][]).map(([id, label]) => (
                  <button key={id} onClick={() => setTool(id)} className={`rounded-lg px-2 py-1 text-xs ${tool === id ? "bg-[#7aa2ff] text-[#071226]" : "bg-[#07090d]"}`}>
                    {label}
                  </button>
                ))}
              </div>
              <div className="mt-2 flex gap-1">
                {(["check", "cross", "star"] as const).map((id) => (
                  <button key={id} onClick={() => { setStamp(id); setTool("stamp"); }} className="rounded-lg bg-[#07090d] px-2 py-1 text-sm">
                    {id === "check" ? "✓" : id === "cross" ? "✗" : "★"}
                  </button>
                ))}
              </div>
              <div className="mt-2 flex gap-1">
                {COLORS.map((item) => (
                  <button key={item} onClick={() => setColor(item)} className="h-5 w-5 rounded-full border border-white/30" style={{ background: item }} aria-label={item} />
                ))}
              </div>
              <label className="mt-2 block text-[11px] text-[#9aa8b8]">
                Kalınlık
                <input type="range" min={1} max={16} value={strokeWidth} onChange={(e) => setStrokeWidth(Number(e.target.value))} className="w-full" />
              </label>
              <div className="mt-2 flex gap-1">
                <button className="rounded-lg bg-[#07090d] px-2 py-1 text-xs" onClick={() => void act({ type: "undo" })}>Geri al</button>
                <button className="rounded-lg bg-[#07090d] px-2 py-1 text-xs" onClick={() => void act({ type: "redo" })}>İleri al</button>
              </div>
              {isTeacher && (
                <div className="mt-2 grid gap-1">
                  <button className="rounded-lg bg-[#07090d] px-2 py-1 text-left text-xs" onClick={() => void act({ type: "clear", scope: "mine" })}>Kendi çizimlerimi sil</button>
                  <button className="rounded-lg bg-[#07090d] px-2 py-1 text-left text-xs" onClick={() => void act({ type: "clear", scope: "students" })}>Öğrenci çizimlerini sil</button>
                  <button className="rounded-lg bg-[#07090d] px-2 py-1 text-left text-xs" onClick={() => void act({ type: "clear", scope: "all" })}>Tümünü sil</button>
                </div>
              )}
              {!canDraw && <p className="mt-2 text-[11px] text-[#ffc857]">Kalem izni öğretmen tarafından kilitli.</p>}
            </div>
          ) : (
            <button className="absolute left-3 top-3 z-20 rounded-full bg-[#10151d] px-3 py-1 text-xs" onClick={() => setToolbarOpen(true)}>
              Araçlar
            </button>
          )}

          {room.quiz.active && !isTeacher && question && !question.locked && (
            <div className="absolute bottom-16 left-1/2 z-20 flex -translate-x-1/2 gap-2 rounded-2xl border border-[#243041] bg-[#10151d]/95 p-2">
              {(["A", "B", "C", "D"] as Choice[]).map((choice) => (
                <button
                  key={choice}
                  disabled={Boolean(question.answers[you.id])}
                  onClick={() => void act({ type: "quizAnswer", choice })}
                  className="h-10 w-10 rounded-xl bg-[#07090d] font-semibold disabled:opacity-40"
                >
                  {choice}
                </button>
              ))}
            </div>
          )}

          <div className="absolute bottom-3 left-3 z-20 flex flex-wrap gap-1">
            {["👍", "👏", "❓", "🎉"].map((emoji) => (
              <button key={emoji} className="rounded-full bg-[#10151d]/90 px-2 py-1" onClick={() => void act({ type: "react", emoji })}>
                {emoji}
              </button>
            ))}
          </div>
          <div className="pointer-events-none absolute right-3 top-3 z-10 flex flex-col items-end gap-1">
            {room.reactions.slice(-4).map((reaction) => (
              <div key={reaction.id} className="rounded-full bg-[#10151d]/90 px-2 py-1 text-sm">
                {reaction.emoji} {reaction.authorName}
              </div>
            ))}
          </div>
        </section>

        {stripOpen && (
          <aside className="flex min-h-0 flex-col border-l border-[#243041] bg-[#0c1118]" style={{ width: "10%", flex: "0 0 10%", minWidth: 112 }}>
            <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-2">
              {teacher && <CameraCard person={teacher} self={teacher.id === you.id} videoRef={teacher.id === you.id ? selfVideoRef : undefined} teacherView={Boolean(isTeacher)} onAct={act} />}
              {admittedStudents
                .slice()
                .sort((a, b) => Number(b.pinned) - Number(a.pinned))
                .map((person) => (
                  <CameraCard
                    key={person.id}
                    person={person}
                    self={person.id === you.id}
                    videoRef={person.id === you.id ? selfVideoRef : undefined}
                    teacherView={Boolean(isTeacher)}
                    onAct={act}
                  />
                ))}
            </div>
          </aside>
        )}
      </div>

      <footer className="relative z-40 flex flex-wrap items-center gap-1 border-t border-[#243041] bg-[#07090d] px-2 py-2">
        <button className="rounded-lg bg-[#10151d] px-2 py-1 text-xs" onClick={() => void act({ type: "mute", muted: !me?.muted })}>
          {me?.muted ? "Sesi aç" : "Sessize al"}
        </button>
        <button className="rounded-lg bg-[#10151d] px-2 py-1 text-xs" onClick={() => void act({ type: "camera", cameraOff: !me?.cameraOff })}>
          {me?.cameraOff ? "Kamerayı aç" : "Kamerayı kapat"}
        </button>
        {!isTeacher && (
          <button className="rounded-lg bg-[#10151d] px-2 py-1 text-xs" onClick={() => void act({ type: "hand", raised: !me?.handRaised })}>
            {me?.handRaised ? "Sözü geri al" : "Söz iste"}
          </button>
        )}
        {isTeacher && (
          <>
            <button className="rounded-lg bg-[#10151d] px-2 py-1 text-xs" onClick={() => void shareScreen()}>Ekran paylaş</button>
            <button className="rounded-lg bg-[#10151d] px-2 py-1 text-xs" onClick={() => void act({ type: "stage", stageMode: "board", screenSharing: false })}>Boş tahta</button>
            <button className="rounded-lg bg-[#10151d] px-2 py-1 text-xs" onClick={() => void act({ type: "stage", boardMode: room.boardMode === "light" ? "dark" : room.boardMode === "dark" ? "grid" : "light" })}>
              Tahta: {room.boardMode === "light" ? "Açık" : room.boardMode === "dark" ? "Koyu" : "Kareli"}
            </button>
            <button className="rounded-lg bg-[#10151d] px-2 py-1 text-xs" onClick={() => void act({ type: "muteAll" })}>Tümünü sessize al</button>
            <button className="rounded-lg bg-[#10151d] px-2 py-1 text-xs" onClick={() => void act({ type: "pen", scope: "class", enabled: !room.classPen })}>
              {room.classPen ? "Sınıf kalemini kilitle" : "Sınıfa kalem ver"}
            </button>
          </>
        )}
        <button className="rounded-lg bg-[#10151d] px-2 py-1 text-xs" onClick={() => void toggleNoise()}>
          {aiNoise ? "Gürültü engelleyici açık" : "Yapay zeka gürültü engelleyici"}
        </button>
        <button className="rounded-lg bg-[#10151d] px-2 py-1 text-xs" onClick={() => setBlur((v) => !v)}>
          {blur ? "Bulanıklık açık" : "Arka plan bulanıklaştırma"}
        </button>
        <button className="rounded-lg bg-[#10151d] px-2 py-1 text-xs" onClick={() => setPanel(panel === "chat" ? "none" : "chat")}>Sohbet</button>
        <button className="rounded-lg bg-[#10151d] px-2 py-1 text-xs" onClick={() => setPanel(panel === "quiz" ? "none" : "quiz")}>Canlı test</button>
        <button className="rounded-lg bg-[#10151d] px-2 py-1 text-xs" onClick={() => setPanel(panel === "people" ? "none" : "people")}>Katılımcılar</button>
        {isTeacher && (
          <button className="rounded-lg bg-[#10151d] px-2 py-1 text-xs" onClick={() => setPanel(panel === "security" ? "none" : "security")}>Güvenlik</button>
        )}
        <button
          className="rounded-lg bg-[#10151d] px-2 py-1 text-xs"
          onClick={() => {
            void navigator.clipboard.writeText(`${window.location.origin}/oda/${room.id}`);
            setToast("Oda bağlantısı kopyalandı.");
          }}
        >
          Bağlantıyı kopyala
        </button>
      </footer>

      {panel !== "none" && (
        <div className="absolute bottom-24 right-3 z-50 max-h-[62vh] w-[min(92vw,360px)] overflow-y-auto rounded-2xl border border-[#243041] bg-[#10151d] p-3 shadow-2xl">
          {panel === "chat" && (
            <div>
              <div className="mb-2 flex items-center justify-between">
                <h2 className="font-semibold">Sohbet</h2>
                {isTeacher && (
                  <select value={room.chatMode} onChange={(e) => void act({ type: "chatMode", mode: e.target.value })} className="rounded-lg bg-[#07090d] px-2 py-1 text-xs">
                    <option value="closed">Kapalı</option>
                    <option value="teacher">Sadece öğretmene</option>
                    <option value="open">Herkese açık</option>
                  </select>
                )}
              </div>
              <div className="max-h-56 space-y-2 overflow-y-auto text-sm">
                {room.chat.map((message) => (
                  <p key={message.id}><span className="text-[#3ee0b2]">{message.authorName}: </span>{message.text}</p>
                ))}
              </div>
              <form
                className="mt-2 flex gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  void act({ type: "chat", text: chatText });
                  setChatText("");
                }}
              >
                <input value={chatText} onChange={(e) => setChatText(e.target.value)} className="min-w-0 flex-1 rounded-lg bg-[#07090d] px-2 py-1 text-sm" maxLength={400} />
                <button className="rounded-lg bg-[#3ee0b2] px-2 py-1 text-xs font-semibold text-[#06231b]">Gönder</button>
              </form>
            </div>
          )}

          {panel === "quiz" && (
            <div className="text-sm">
              <h2 className="font-semibold">Canlı test</h2>
              {isTeacher && !room.quiz.active && (
                <div className="mt-3 grid gap-2">
                  <label>Soru sayısı
                    <input type="number" min={1} max={40} value={quizCount} onChange={(e) => setQuizCount(Number(e.target.value))} className="mt-1 w-full rounded-lg bg-[#07090d] px-2 py-1" />
                  </label>
                  <label>Süre
                    <select value={quizTimer} onChange={(e) => setQuizTimer(Number(e.target.value) as 0 | 30 | 60)} className="mt-1 w-full rounded-lg bg-[#07090d] px-2 py-1">
                      <option value={30}>30 sn</option>
                      <option value={60}>60 sn</option>
                      <option value={0}>Süresiz</option>
                    </select>
                  </label>
                  <button className="rounded-lg bg-[#3ee0b2] px-3 py-2 font-semibold text-[#06231b]" onClick={() => void act({ type: "quizStart", count: quizCount, timer: quizTimer, speedBonus: room.quiz.speedBonus })}>
                    Testi başlat
                  </button>
                </div>
              )}
              {room.quiz.active && question && (
                <div className="mt-3">
                  <p>Soru {question.index + 1}{room.quiz.plannedCount ? ` / ${room.quiz.plannedCount}` : ""}</p>
                  {isTeacher && <p className="mt-1 text-[#9aa8b8]">{room.markedCount}/{admittedStudents.length} öğrenci işaretledi</p>}
                  {isTeacher && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      <button className="rounded-lg bg-[#07090d] px-2 py-1" onClick={() => void act({ type: "quizLock" })}>Cevapları kilitle</button>
                      {(["A", "B", "C", "D"] as Choice[]).map((choice) => (
                        <button key={choice} className={`rounded-lg px-2 py-1 ${question.correct === choice ? "bg-[#3ee0b2] text-[#06231b]" : "bg-[#07090d]"}`} onClick={() => void act({ type: "quizCorrect", choice })}>
                          Doğru {choice}
                        </button>
                      ))}
                      <button className="rounded-lg bg-[#07090d] px-2 py-1" onClick={() => void act({ type: "quizNext", timer: quizTimer })}>Sonraki soru</button>
                      <button className="rounded-lg bg-[#07090d] px-2 py-1" onClick={() => void act({ type: "quizFinish" })}>Testi bitir</button>
                    </div>
                  )}
                  <label className="mt-2 flex items-center gap-2">
                    <input type="checkbox" checked={room.quiz.speedBonus} disabled={!isTeacher} onChange={(e) => void act({ type: "quizBonus", enabled: e.target.checked })} />
                    Hız bonusu
                  </label>
                </div>
              )}
              {room.distribution && (
                <div className="mt-3 space-y-1">
                  {(["A", "B", "C", "D"] as Choice[]).map((choice) => (
                    <div key={choice} className="flex items-center gap-2">
                      <span className="w-4">{choice}</span>
                      <div className="h-2 flex-1 rounded-full bg-[#07090d]">
                        <div className="h-full rounded-full bg-[#7aa2ff]" style={{ width: `${Math.min(100, room.distribution![choice] * 12)}%` }} />
                      </div>
                      <span>{room.distribution![choice]}</span>
                    </div>
                  ))}
                </div>
              )}
              <div className="mt-3">
                <h3 className="font-medium">Skor tablosu</h3>
                {room.scores.map((row, index) => (
                  <p key={row.id} className="text-[#d5deea]">{index + 1}. {row.name} · D {row.correct} Y {row.wrong} B {row.blank} · {row.score}</p>
                ))}
              </div>
              {(room.quiz.finished || (!room.quiz.active && room.scores.length > 0)) && isTeacher && (
                <button
                  className="mt-3 rounded-lg border border-[#3ee0b2] px-3 py-1"
                  onClick={() => {
                    void navigator.clipboard.writeText(summaryText());
                    setToast("Özet kopyalandı.");
                  }}
                >
                  Özeti kopyala
                </button>
              )}
            </div>
          )}

          {panel === "security" && isTeacher && (
            <div className="grid gap-2 text-sm">
              <h2 className="font-semibold">Güvenlik</h2>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={room.waitingRoom} onChange={(e) => void act({ type: "waitingRoom", enabled: e.target.checked })} />
                Bekleme odası
              </label>
              <button className="rounded-lg bg-[#07090d] px-2 py-1 text-left" onClick={() => void act({ type: "lock", locked: !room.locked })}>
                {room.locked ? "Oda kilidini aç" : "Odayı kilitle"}
              </button>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={room.studentsCannotUnmute} onChange={(e) => void act({ type: "studentsCannotUnmute", enabled: e.target.checked })} />
                Öğrenciler kendi sesini açamasın
              </label>
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <span>Bekleyenler</span>
                  <button className="text-xs text-[#3ee0b2]" onClick={() => void act({ type: "admitAll" })}>Hepsini kabul et</button>
                </div>
                {room.waiting.length === 0 && <p className="text-[#9aa8b8]">Bekleyen yok.</p>}
                {room.waiting.map((person) => (
                  <div key={person.id} className="mb-1 flex items-center justify-between gap-2 rounded-lg bg-[#07090d] px-2 py-1">
                    <span>{person.name}</span>
                    <span className="flex gap-1">
                      <button onClick={() => void act({ type: "admit", participantId: person.id })}>Kabul et</button>
                      <button onClick={() => void act({ type: "reject", participantId: person.id })}>Reddet</button>
                    </span>
                  </div>
                ))}
              </div>
              <div>
                <p className="mb-1">Söz isteyenler</p>
                {room.participants.filter((p) => p.handRaised).map((person) => (
                  <button key={person.id} className="mb-1 block w-full rounded-lg bg-[#07090d] px-2 py-1 text-left" onClick={() => void act({ type: "lowerHand", participantId: person.id })}>
                    {person.name} · eli indir
                  </button>
                ))}
              </div>
            </div>
          )}

          {panel === "people" && (
            <div className="text-sm">
              <h2 className="font-semibold">Katılımcılar</h2>
              {room.participants.filter((p) => p.admitted).map((person) => (
                <div key={person.id} className="mt-2 flex items-center justify-between gap-2">
                  <span>{person.name}{person.role === "teacher" ? " · Öğretmen" : ""}</span>
                  {isTeacher && person.role === "student" && (
                    <span className="flex gap-1 text-xs">
                      <button onClick={() => void act({ type: "pen", participantId: person.id, enabled: !person.canDraw })}>{person.canDraw ? "Kalemi al" : "Kalem ver"}</button>
                      <button onClick={() => void act({ type: "kick", participantId: person.id, ban: true })}>At ve engelle</button>
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {toast && (
        <button className="absolute bottom-16 left-1/2 z-40 -translate-x-1/2 rounded-full bg-[#10151d] px-3 py-1 text-xs" onClick={() => setToast("")}>
          {toast}
        </button>
      )}
    </div>
  );
}

function CameraCard({
  person,
  self,
  videoRef,
  teacherView,
  onAct,
}: {
  person: Participant;
  self: boolean;
          videoRef?: RefObject<HTMLVideoElement | null>;
  teacherView: boolean;
  onAct: (body: Record<string, unknown>) => Promise<void>;
}) {
  return (
    <div className={`overflow-hidden rounded-xl border border-[#243041] bg-[#10151d] ${person.speaking ? "speaker-ring" : ""}`}>
      <div className="relative aspect-video bg-[#07090d]">
        {self && videoRef ? (
          <video ref={videoRef} autoPlay muted playsInline className="h-full w-full object-cover" />
        ) : (
          <div className="grid h-full place-items-center text-lg font-semibold text-[#7aa2ff]">{person.name.slice(0, 1)}</div>
        )}
        <div className="absolute left-1 top-1 flex gap-1 text-[10px]">
          {person.muted && <span className="rounded bg-black/70 px-1">Sessiz</span>}
          {person.handRaised && <span className="rounded bg-[#ffc857] px-1 text-black">Söz</span>}
          {person.canDraw && person.role === "student" && <span className="rounded bg-[#3ee0b2] px-1 text-black">Kalem</span>}
        </div>
      </div>
      <div className="flex items-center justify-between gap-1 px-1.5 py-1 text-[11px]">
        <span className="truncate">{person.name}</span>
        {teacherView && person.role === "student" && (
          <span className="flex gap-1">
            <button onClick={() => void onAct({ type: "pen", participantId: person.id, enabled: !person.canDraw })}>{person.canDraw ? "Al" : "Ver"}</button>
            <button onClick={() => void onAct({ type: "pin", participantId: person.id, pinned: !person.pinned })}>İğne</button>
          </span>
        )}
      </div>
    </div>
  );
}
