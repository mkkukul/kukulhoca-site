"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnnotationCanvas, type Tool } from "@/components/AnnotationCanvas";
import { DrawRail } from "@/components/DrawRail";
import { Icon } from "@/components/icons";
import { Logo } from "@/components/Logo";
import { QuizStage } from "@/components/QuizStage";
import { DeviceMenu, DeviceTest } from "@/components/DeviceTest";
import { playAllRemoteAudio, RemoteAudio } from "@/components/RemoteAudio";
import { enableAiNoise, micLevel, unlockAudio, type NoiseHandle } from "@/lib/audio";
import { enableBackgroundBlur, type BlurHandle } from "@/lib/blur";
import {
  audioConstraints,
  listDevices,
  mediaErrorMessage,
  readDeviceId,
  sinkSupported,
  videoConstraints,
  writeDeviceId,
} from "@/lib/devices";
import { speechSupported, startTurkishCaptions } from "@/lib/captions";
import { noteSfuHttp, RoomConnection } from "@/lib/sfu-client";
import type { Choice, Participant, PresenterLayout, QuestionKind, RoomPublic, ViewMode } from "@/lib/types";

async function captureDisplay() {
  const attempts: DisplayMediaStreamOptions[] = [
    { video: true, audio: true },
    { video: true, audio: false },
    { video: { width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 15 } }, audio: false },
  ];
  let lastError: unknown;
  for (const options of attempts) {
    try {
      return await navigator.mediaDevices.getDisplayMedia(options);
    } catch (err) {
      lastError = err;
      if (err instanceof DOMException && (err.name === "NotAllowedError" || err.name === "AbortError")) throw err;
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Ekran paylaşımı başlatılamadı.");
}

async function postAction(roomId: string, body: Record<string, unknown>) {
  const res = await fetch(`/api/rooms/${roomId}/action`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await res.json()) as { error?: string; room?: RoomPublic };
  if (!res.ok) throw new Error(data.error || "İşlem yapılamadı.");
  return data.room;
}

function formatClock(startedAt: number, now: number) {
  const total = Math.max(0, Math.floor((now - startedAt) / 1000));
  const h = String(Math.floor(total / 3600)).padStart(2, "0");
  const m = String(Math.floor((total % 3600) / 60)).padStart(2, "0");
  const s = String(total % 60).padStart(2, "0");
  return `${h}:${m}:${s}`;
}

function Level({ value, on }: { value: number; on: boolean }) {
  return (
    <span className={`level ${on ? "on" : ""}`} aria-hidden>
      {[0.25, 0.5, 0.75, 1].map((step) => (
        <i key={step} style={{ height: `${Math.max(3, Math.round(12 * (value >= step - 0.2 ? step : 0.2)))}px` }} />
      ))}
    </span>
  );
}

function Tile({
  person,
  stream,
  level,
  self,
  onKick,
}: {
  person: Participant;
  stream: MediaStream | null;
  level: number;
  self: boolean;
  onKick?: (person: Participant) => void;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const [menu, setMenu] = useState(false);
  const showVideo = Boolean(stream && stream.getVideoTracks().length > 0 && !person.cameraOff);
  useEffect(() => {
    const video = ref.current;
    if (!video || !showVideo) return;
    video.srcObject = stream;
    video.muted = true;
    void video.play().catch(() => undefined);
  }, [stream, showVideo]);
  return (
    <div className={`tile ${person.speaking || level > 0.08 ? "speaking" : ""}`}>
      {onKick && person.role === "student" && !self && (
        <div className="tile-menu" data-pop>
          <button type="button" className="icon-btn" aria-label={`${person.name} işlemleri`} onClick={() => setMenu((value) => !value)}>
            ⋯
          </button>
          {menu && (
            <div className="menu compact">
              <button
                type="button"
                onClick={() => {
                  setMenu(false);
                  onKick(person);
                }}
              >
                Dersten çıkar
              </button>
            </div>
          )}
        </div>
      )}
      {showVideo ? <video ref={ref} autoPlay playsInline muted /> : <div className="avatar">{person.name.slice(0, 1)}</div>}
      <div className="nameplate">
        <Level value={level} on={person.speaking || level > 0.08} />
        <span>{self ? "Siz" : person.name}</span>
        {person.muted && <span>Sessiz</span>}
        {person.handRaised && <span>✋</span>}
        {person.canDraw && person.role === "student" && <span>✎</span>}
        {person.cameraOff && <span>Kamera kapalı</span>}
      </div>
    </div>
  );
}

function ViewGlyph({ mode }: { mode: ViewMode }) {
  if (mode === "side") {
    return (
      <svg className="view-glyph" viewBox="0 0 28 18" aria-hidden>
        <rect x="1" y="1" width="17" height="16" rx="2" />
        <rect x="20" y="1" width="7" height="7" rx="1.5" />
        <rect x="20" y="10" width="7" height="7" rx="1.5" />
      </svg>
    );
  }
  if (mode === "gallery") {
    return (
      <svg className="view-glyph" viewBox="0 0 28 18" aria-hidden>
        <rect x="1" y="1" width="12" height="7" rx="1.5" />
        <rect x="15" y="1" width="12" height="7" rx="1.5" />
        <rect x="1" y="10" width="12" height="7" rx="1.5" />
        <rect x="15" y="10" width="12" height="7" rx="1.5" />
      </svg>
    );
  }
  if (mode === "speaker") {
    return (
      <svg className="view-glyph" viewBox="0 0 28 18" aria-hidden>
        <rect x="1" y="1" width="26" height="11" rx="2" />
        <rect x="1" y="14" width="7" height="3" rx="1" />
        <rect x="10.5" y="14" width="7" height="3" rx="1" />
        <rect x="20" y="14" width="7" height="3" rx="1" />
      </svg>
    );
  }
  return (
    <svg className="view-glyph" viewBox="0 0 28 18" aria-hidden>
      <rect x="1" y="1" width="26" height="16" rx="2" />
    </svg>
  );
}

function placeMenu(anchor: DOMRect | null) {
  if (!anchor || typeof window === "undefined") return { left: 8, top: 8, width: 248, maxHeight: 320 };
  const width = Math.min(300, window.innerWidth - 16);
  const left = Math.min(Math.max(8, anchor.right - width), window.innerWidth - width - 8);
  const above = anchor.top > window.innerHeight / 2;
  const barClear = window.innerWidth <= 720 ? 120 : 88;
  if (above) {
    return {
      left,
      bottom: Math.max(barClear, window.innerHeight - anchor.top + 8),
      width,
      maxHeight: Math.max(140, anchor.top - barClear - 12),
    };
  }
  const top = Math.min(Math.max(8, anchor.bottom + 8), window.innerHeight - 120);
  return { left, top, width, maxHeight: Math.max(140, window.innerHeight - top - 8) };
}

export function Meeting({
  roomId,
  room,
  setRoom,
  localStream,
  speakerId,
  now,
  reconnecting,
  onLeft,
}: {
  roomId: string;
  room: RoomPublic;
  setRoom: (room: RoomPublic) => void;
  localStream: MediaStream | null;
  speakerId: string;
  now: number;
  reconnecting: boolean;
  onLeft: (ended: boolean) => void;
}) {
  const you = room.you!;
  const isTeacher = you.role === "teacher";
  const me = room.participants.find((p) => p.id === you.id);
  const [panel, setPanel] = useState<"none" | "chat" | "people" | "more" | "react" | "view" | "layout" | "end" | "quizsetup" | "invite" | "micdev" | "camdev" | "outdev" | "devtest">("none");
  const [tool, setTool] = useState<Tool>("pen");
  const [color, setColor] = useState("#ef4444");
  const [strokeWidth, setStrokeWidth] = useState(3);
  const [stamp, setStamp] = useState<"check" | "cross" | "star">("check");
  const [chatText, setChatText] = useState("");
  const [toast, setToast] = useState("");
  const [screen, setScreen] = useState<MediaStream | null>(null);
  const [localView, setLocalView] = useState<ViewMode>("gallery");
  const contentWasOn = useRef(false);
  const [boardHiddenRev, setBoardHiddenRev] = useState<number | null>(null);
  const [quizCount, setQuizCount] = useState(5);
  const [quizTimer, setQuizTimer] = useState<0 | 30 | 60>(30);
  const [quizKind, setQuizKind] = useState<QuestionKind>("abcd");
  const [soundBlocked, setSoundBlocked] = useState(false);
  const [barOn, setBarOn] = useState(true);
  const [phone, setPhone] = useState(false);
  const [tablet, setTablet] = useState(false);
  const [railOpen, setRailOpen] = useState(true);
  void tablet;
  const [titleDraft, setTitleDraft] = useState("");
  const [canShare, setCanShare] = useState(false);
  const [anchor, setAnchor] = useState<DOMRect | null>(null);
  const [corner, setCorner] = useState<"tl" | "tr" | "bl" | "br">("br");
  const [levels, setLevels] = useState<Record<string, number>>({});
  const [lowBw, setLowBw] = useState(false);
  const [captionsOn, setCaptionsOn] = useState(false);
  const [blurOn, setBlurOn] = useState(false);
  const [noiseOn, setNoiseOn] = useState(false);
  const [kickTarget, setKickTarget] = useState<Participant | null>(null);
  const [kickBan, setKickBan] = useState(false);
  const [personMenu, setPersonMenu] = useState<string | null>(null);
  const [cameraId, setCameraId] = useState("");
  const [micId, setMicId] = useState("");
  const [sinkId, setSinkId] = useState(speakerId);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [deviceLevel, setDeviceLevel] = useState(0);
  const [deviceRev, setDeviceRev] = useState(0);
  const canSink = sinkSupported();
  const [ptt, setPtt] = useState(false);
  const [remoteTick, setRemoteTick] = useState(0);
  const [mediaGen, setMediaGen] = useState(0);
  const [mediaReady, setMediaReady] = useState(0);
  const [subTick, setSubTick] = useState(0);
  const [mediaNotice, setMediaNotice] = useState("");
  const [debugOn, setDebugOn] = useState(false);
  const [debugText, setDebugText] = useState("");
  const connRef = useRef<RoomConnection | null>(null);
  const screenRef = useRef<MediaStream | null>(null);
  const icePolicy = useRef<RTCIceTransportPolicy>("all");
  const iceTurn = useRef(false);
  const mediaLive = useRef(false);
  const publishStream = useRef<MediaStream | null>(localStream);
  const blurRef = useRef<BlurHandle | null>(null);
  const noiseRef = useRef<NoiseHandle | null>(null);
  const screenVideo = useRef<HTMLVideoElement>(null);
  screenRef.current = screen;
  const streamCache = useRef(new Map<string, { key: string; stream: MediaStream }>());
  const audioCache = useRef(new Map<string, { key: string; stream: MediaStream }>());
  const markBlocked = useCallback(() => setSoundBlocked(true), []);
  const lastPointer = useRef(0);
  const lastLaser = useRef(0);
  const lastErase = useRef(0);
  const lastSpeaking = useRef(false);
  const silentSince = useRef(0);
  const lastLevelPaint = useRef(0);
  const roomRef = useRef(room);
  roomRef.current = room;

  const boardVisible = room.boardOpen && boardHiddenRev !== room.boardRev;
  const view: ViewMode = room.viewForced && !isTeacher ? room.viewMode : localView;
  const canDraw = Boolean(isTeacher || me?.canDraw);
  const admitted = room.participants.filter((p) => p.admitted);
  const teacher = room.participants.find((p) => p.role === "teacher");

  const act = useCallback(
    async (body: Record<string, unknown>) => {
      const type = String(body.type || "");
      if (type === "cursor") {
        const stampMs = Date.now();
        if (stampMs - lastPointer.current < 80) return;
        lastPointer.current = stampMs;
      }
      if (type === "erase") {
        const stampMs = Date.now();
        if (stampMs - lastErase.current < 40) return;
        lastErase.current = stampMs;
      }
      if (type === "laser") {
        const stampMs = Date.now();
        if (stampMs - lastLaser.current < 80) return;
        lastLaser.current = stampMs;
      }
      try {
        const next = await postAction(roomId, body);
        if (next) setRoom(next);
      } catch (err) {
        if (type === "cursor" || type === "laser" || type === "caption" || type === "speaking") return;
        setToast(err instanceof Error ? err.message : "İşlem yapılamadı.");
      }
    },
    [roomId, setRoom],
  );

  useEffect(() => {
    if (room.viewForced) setLocalView(room.viewMode);
  }, [room.viewForced, room.viewMode]);

  useEffect(() => {
    const hasContent = room.screenSharing || room.boardOpen || Boolean(room.frozenFrame);
    if (room.viewForced && !isTeacher) {
      contentWasOn.current = hasContent;
      return;
    }
    if (hasContent && !contentWasOn.current) setLocalView("side");
    if (!hasContent && contentWasOn.current) setLocalView("gallery");
    contentWasOn.current = hasContent;
  }, [room.screenSharing, room.boardOpen, room.frozenFrame, room.viewForced, isTeacher]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    const media = window.matchMedia("(max-width: 720px)");
    const tabletMedia = window.matchMedia("(max-width: 1100px)");
    const apply = () => {
      const phoneNow = media.matches;
      setPhone(phoneNow);
      setTablet(!phoneNow && tabletMedia.matches);
      setCanShare(!phoneNow && typeof navigator.mediaDevices?.getDisplayMedia === "function");
    };
    apply();
    media.addEventListener("change", apply);
    tabletMedia.addEventListener("change", apply);
    return () => {
      media.removeEventListener("change", apply);
      tabletMedia.removeEventListener("change", apply);
    };
  }, []);

  useEffect(() => {
    void unlockAudio().then(() => playAllRemoteAudio());
  }, []);

  useEffect(() => {
    if (panel !== "none") {
      setBarOn(true);
      return;
    }
    const hide = window.setTimeout(() => setBarOn(false), 3500);
    return () => window.clearTimeout(hide);
  }, [panel, barOn]);

  useEffect(() => {
    const onMove = (event: MouseEvent) => {
      if (event.clientY > window.innerHeight - 72) setBarOn(true);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPanel("none");
    };
    const onPointer = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest("[data-pop], [data-anchor], .panel, .quiz, .drawbar, .draw-fab")) return;
      setPanel("none");
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("keydown", onKey);
    const resumeSound = () => {
      void unlockAudio().then(() => playAllRemoteAudio());
    };
    window.addEventListener("pointerdown", onPointer);
    window.addEventListener("pointerdown", resumeSound);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("pointerdown", resumeSound);
    };
  }, []);

  useEffect(() => {
    if (!localStream) return;
    return micLevel(localStream, (value) => {
      const audible = me?.muted && !ptt ? 0 : value;
      const nowMs = Date.now();
      if (nowMs - lastLevelPaint.current > 120) {
        lastLevelPaint.current = nowMs;
        setLevels((prev) => ({ ...prev, [you.id]: audible }));
      }
      if (audible > 0.12) {
        silentSince.current = 0;
        if (!lastSpeaking.current) {
          lastSpeaking.current = true;
          void act({ type: "speaking", speaking: true });
        }
        return;
      }
      if (!lastSpeaking.current) return;
      if (!silentSince.current) silentSince.current = nowMs;
      if (nowMs - silentSince.current < 700) return;
      lastSpeaking.current = false;
      silentSince.current = 0;
      void act({ type: "speaking", speaking: false });
    });
  }, [localStream, you.id, me?.muted, ptt, act]);

  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      if (event.code !== "Space" || event.repeat) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT")) return;
      if (!me?.muted) return;
      event.preventDefault();
      setPtt(true);
    };
    const up = (event: KeyboardEvent) => {
      if (event.code === "Space") setPtt(false);
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, [me?.muted]);

  useEffect(() => {
    const micOn = Boolean(me && (!me.muted || ptt));
    localStream?.getAudioTracks().forEach((track) => {
      track.enabled = micOn;
    });
    publishStream.current?.getAudioTracks().forEach((track) => {
      track.enabled = micOn;
    });
    connRef.current?.setTrackEnabled("mic", micOn);
    localStream?.getVideoTracks().forEach((track) => {
      track.enabled = !me?.cameraOff;
    });
    connRef.current?.setTrackEnabled("camera", !me?.cameraOff);
  }, [localStream, me, ptt]);

  useEffect(() => {
    setSinkId(speakerId || readDeviceId("speaker"));
    setCameraId(readDeviceId("camera") || localStream?.getVideoTracks()[0]?.getSettings().deviceId || "");
    setMicId(readDeviceId("mic") || localStream?.getAudioTracks()[0]?.getSettings().deviceId || "");
  }, [speakerId, localStream]);

  useEffect(() => {
    const refresh = () => {
      void listDevices().then((next) => {
        setDevices(next);
        const cameras = next.filter((device) => device.kind === "videoinput");
        const mics = next.filter((device) => device.kind === "audioinput");
        const speakers = next.filter((device) => device.kind === "audiooutput");
        if (cameraId && cameras.length > 0 && !cameras.some((device) => device.deviceId === cameraId)) {
          writeDeviceId("camera", "");
          setCameraId("");
          void switchCamera("");
        }
        if (micId && mics.length > 0 && !mics.some((device) => device.deviceId === micId)) {
          writeDeviceId("mic", "");
          setMicId("");
          void switchMic("");
        }
        if (sinkId && speakers.length > 0 && !speakers.some((device) => device.deviceId === sinkId)) {
          writeDeviceId("speaker", "");
          setSinkId("");
        }
      });
    };
    refresh();
    navigator.mediaDevices?.addEventListener("devicechange", refresh);
    return () => navigator.mediaDevices?.removeEventListener("devicechange", refresh);
    // switch helpers close over the latest mute and pipeline state
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cameraId, micId, sinkId]);

  useEffect(() => {
    if (panel !== "micdev" || !localStream) {
      setDeviceLevel(0);
      return;
    }
    return micLevel(localStream, setDeviceLevel);
  }, [panel, localStream, deviceRev]);

  useEffect(() => {
    if (!localStream || localStream.getAudioTracks().length > 0) return;
    let cancelled = false;
    void navigator.mediaDevices
      .getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
      .then((extra) => {
        const track = extra.getAudioTracks()[0];
        if (!track || cancelled) {
          extra.getTracks().forEach((item) => item.stop());
          return;
        }
        localStream.addTrack(track);
        void connRef.current?.replaceLocal("mic", track);
      })
      .catch(() => setToast("Mikrofon açılamadı. Tarayıcı izinlerini kontrol edin."));
    return () => {
      cancelled = true;
    };
  }, [localStream]);

  useEffect(() => {
    setDebugOn(new URLSearchParams(window.location.search).get("debug") === "1");
  }, []);

  useEffect(() => {
    if (!debugOn || room.demo) return;
    let stop = false;
    const tick = () => {
      const conn = connRef.current;
      if (!conn) {
        setDebugText("bağlantı yok");
        return;
      }
      void conn.debugSnapshot().then((snap) => {
        if (stop) return;
        setDebugText(
          [
            `session ${snap.sessionId || "-"}`,
            `pc ${snap.connectionState}`,
            `ice ${snap.iceConnectionState}`,
            `gather ${snap.iceGatheringState}`,
            `policy ${snap.policy || icePolicy.current}`,
            `pair ${snap.pair || "-"}`,
            `turn ${iceTurn.current ? "yes" : "no"}`,
            `push ${snap.pushed.join(",") || "-"}`,
            `pull ${snap.pulled.join(",") || "-"}`,
            `http ${snap.http.status || "-"} ${snap.http.path || ""} ${snap.http.error || ""}`.trim(),
          ].join("\n"),
        );
      });
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => {
      stop = true;
      window.clearInterval(timer);
    };
  }, [debugOn, room.demo, mediaGen, remoteTick]);

  useEffect(() => {
    if (room.demo) return;
    let cancelled = false;
    const conn = new RoomConnection();
    connRef.current = conn;
    conn.onChange = () => setRemoteTick((n) => n + 1);
    mediaLive.current = false;
    conn.onState = (state) => {
      if (state === "connected") {
        setMediaNotice("");
        return;
      }
      if (state !== "failed") return;
      setMediaNotice("Görüntü bağlantısı kurulamadı, yeniden deneniyor");
      if (!mediaLive.current) return;
      mediaLive.current = false;
      void conn
        .restartIce()
        .then(() => {
          if (connRef.current !== conn) return;
          mediaLive.current = true;
          setMediaNotice("");
          setSubTick((n) => n + 1);
        })
        .catch(() => {
          if (connRef.current !== conn) return;
          window.setTimeout(() => setMediaGen((n) => n + 1), 1000);
        });
    };
    async function readIce() {
      const iceRes = await fetch(`/api/realtime/ice?roomId=${encodeURIComponent(roomId)}`);
      const ice = (await iceRes.json().catch(() => ({}))) as { iceServers?: RTCIceServer[]; turn?: boolean; error?: string };
      noteSfuHttp(iceRes.status, iceRes.ok ? "" : ice.error || "ICE alınamadı.", "/api/realtime/ice");
      if (!iceRes.ok || !Array.isArray(ice.iceServers) || ice.iceServers.length === 0) {
        throw new Error(ice.error || "ICE sunucuları alınamadı.");
      }
      iceTurn.current = Boolean(ice.turn);
      return ice.iceServers;
    }
    async function start() {
      let lastError = "";
      for (let attempt = 0; !cancelled; attempt += 1) {
        icePolicy.current = attempt === 0 ? "all" : "relay";
        try {
          const iceServers = await readIce();
          if (cancelled) return;
          let tracks = await conn.connect({
            roomId,
            stream: publishStream.current,
            iceServers,
            iceTransportPolicy: icePolicy.current,
          });
          if (cancelled) return;
          if (screenRef.current) tracks = await conn.setScreen(screenRef.current);
          if (cancelled) return;
          if (!conn.sessionId) throw new Error("Oturum açılamadı.");
          await act({ type: "tracks", sessionId: conn.sessionId, tracks });
          if (!cancelled) {
            mediaLive.current = true;
            setMediaNotice("");
            setMediaReady((n) => n + 1);
          }
          return;
        } catch (err) {
          lastError = err instanceof Error ? err.message : "Canlı medya bağlanamadı.";
          if (cancelled) return;
          setMediaNotice("Görüntü bağlantısı kurulamadı, yeniden deneniyor");
          if (attempt === 2) setToast(lastError);
          await new Promise((resolve) => window.setTimeout(resolve, attempt < 3 ? 1000 : 2000));
        }
      }
    }
    void start();
    return () => {
      cancelled = true;
      mediaLive.current = false;
      conn.close();
      if (connRef.current === conn) connRef.current = null;
    };
  }, [room.demo, roomId, act, mediaGen]);

  useEffect(() => {
    if (!mediaReady || room.demo) return;
    const conn = connRef.current;
    if (!conn?.sessionId) return;
    let cancelled = false;
    void conn
      .setScreen(screen)
      .then(async (tracks) => {
        if (cancelled || !conn.sessionId) return;
        await act({ type: "tracks", sessionId: conn.sessionId, tracks });
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setToast(err instanceof Error ? err.message : "Ekran paylaşımı iletilemedi.");
          const status = (err as { status?: number }).status;
          if (status === 410 || conn.pc?.connectionState === "failed" || conn.pc?.connectionState === "closed") {
            setMediaGen((n) => n + 1);
          }
        }
      });
    return () => {
      cancelled = true;
    };
  }, [screen, mediaReady, room.demo, act]);

  useEffect(() => {
    const conn = connRef.current;
    if (!conn || room.demo || !mediaReady) return;
    const remotes = room.participants
      .filter((p) => p.id !== you.id && p.publishSessionId && p.admitted)
      .flatMap((p) => {
        const names = [p.tracks.camera, p.tracks.mic, p.tracks.screen, p.tracks.screenAudio].filter(Boolean) as string[];
        return names.map((trackName) => ({ sessionId: p.publishSessionId as string, trackName }));
      });
    void conn.subscribe(remotes).catch((err: unknown) => {
      const status = (err as { status?: number }).status;
      if (status === 410 || conn.pc?.connectionState === "failed" || conn.pc?.connectionState === "closed") {
        setToast(err instanceof Error ? err.message : "Uzak görüntü alınamadı.");
        setMediaNotice("Görüntü bağlantısı kurulamadı, yeniden deneniyor");
        setMediaGen((n) => n + 1);
        return;
      }
      window.setTimeout(() => setSubTick((n) => n + 1), 1000);
    });
  }, [room.participants, room.demo, you.id, remoteTick, mediaReady, subTick]);

  useEffect(() => {
    if (!mediaReady || room.demo) return;
    const timer = window.setInterval(() => {
      const conn = connRef.current;
      if (!conn?.sessionId) return;
      const remotes = roomRef.current.participants
        .filter((p) => p.id !== you.id && p.publishSessionId && p.admitted)
        .flatMap((p) => {
          const names = [p.tracks.camera, p.tracks.mic, p.tracks.screen, p.tracks.screenAudio].filter(Boolean) as string[];
          return names.map((trackName) => ({ sessionId: p.publishSessionId as string, trackName }));
        });
      if (conn.missingRemotes(remotes).length > 0) setSubTick((n) => n + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [mediaReady, room.demo, you.id]);

  useEffect(() => {
    const timer = setInterval(() => {
      const conn = connRef.current;
      if (!conn) return;
      void conn.quality().then((q) => {
        const low = q.loss > 0.08 || q.rtt > 0.4;
        if (low !== lowBw) {
          setLowBw(low);
          void conn.setLowBandwidth(low);
        }
      });
    }, 3000);
    return () => clearInterval(timer);
  }, [lowBw]);

  useEffect(() => {
    if (!captionsOn) return;
    if (!speechSupported()) {
      setToast("Bu tarayıcı canlı altyazıyı desteklemiyor.");
      setCaptionsOn(false);
      return;
    }
    let last = 0;
    const handle = startTurkishCaptions((text) => {
      const stampMs = Date.now();
      if (stampMs - last < 900) return;
      last = stampMs;
      void act({ type: "caption", text });
    });
    return () => handle?.stop();
  }, [captionsOn, act]);

  useEffect(() => {
    const video = screenVideo.current;
    if (!video) return;
    const remoteScreen = room.participants.find((p) => p.id !== you.id && p.tracks.screen && p.publishSessionId);
    const remote = remoteScreen?.publishSessionId
      ? connRef.current?.remotes.get(`${remoteScreen.publishSessionId}:screen`)?.stream || null
      : null;
    const next = screen || remote;
    if (video.srcObject !== next) video.srcObject = next;
    video.muted = true;
    if (next) void video.play().catch(() => undefined);
  }, [screen, room.participants, remoteTick, room.screenSharing, view, you.id]);

  useEffect(() => {
    document.querySelectorAll("video, audio").forEach((node) => {
      const media = node as HTMLMediaElement & { setSinkId?: (id: string) => Promise<void> };
      if (sinkId && media.setSinkId) void media.setSinkId(sinkId).catch(() => undefined);
    });
  }, [sinkId, remoteTick]);

  const cached = (bucket: Map<string, { key: string; stream: MediaStream }>, id: string, key: string, tracks: MediaStreamTrack[]) => {
    if (tracks.length === 0) return null;
    const hit = bucket.get(id);
    if (hit && hit.key === key) return hit.stream;
    const stream = new MediaStream(tracks);
    bucket.set(id, { key, stream });
    return stream;
  };

  const videoFor = (person: Participant): MediaStream | null => {
    if (person.id === you.id) {
      const track = localStream?.getVideoTracks()[0];
      return track ? cached(streamCache.current, person.id, `${track.id}:${deviceRev}`, [track]) : null;
    }
    if (!person.publishSessionId) return null;
    const track = connRef.current?.remotes.get(`${person.publishSessionId}:camera`)?.track;
    return track ? cached(streamCache.current, person.id, `${track.id}:${deviceRev}`, [track]) : null;
  };

  const audioFor = (person: Participant): MediaStream | null => {
    if (person.id === you.id || !person.publishSessionId) return null;
    const track = connRef.current?.remotes.get(`${person.publishSessionId}:mic`)?.track;
    return track ? cached(audioCache.current, `${person.id}:mic`, track.id, [track]) : null;
  };

  const screenAudio = (() => {
    const remote = room.participants.find((p) => p.id !== you.id && p.tracks.screenAudio && p.publishSessionId);
    const track = remote?.publishSessionId ? connRef.current?.remotes.get(`${remote.publishSessionId}:screenAudio`)?.track : null;
    return track ? cached(audioCache.current, "screen", track.id, [track]) : null;
  })();

  async function shareScreen() {
    if (!canShare) {
      setToast("Ekran paylaşımı telefonda yok. Bilgisayardan paylaşın.");
      return;
    }
    if (screen) {
      screen.getTracks().forEach((track) => track.stop());
      setScreen(null);
      await act({ type: "stage", screenSharing: false });
      return;
    }
    try {
      const media = await captureDisplay();
      if (!media.getVideoTracks()[0]) {
        media.getTracks().forEach((track) => track.stop());
        throw new Error("Ekran görüntüsü alınamadı.");
      }
      setScreen(media);
      media.getVideoTracks()[0]?.addEventListener("ended", () => {
        setScreen(null);
        void act({ type: "stage", screenSharing: false });
      });
      await act({ type: "stage", screenSharing: true });
      setPanel("none");
    } catch {
      setToast("Ekran paylaşımı başlatılamadı. Telefonda bu özellik kapalıdır; bilgisayar kullanın.");
    }
  }

  function openMenu(name: typeof panel, event: { currentTarget: HTMLElement }) {
    setAnchor(event.currentTarget.getBoundingClientRect());
    setBarOn(true);
    setPanel(panel === name ? "none" : name);
  }

  async function copyInvite() {
    const url = `${window.location.origin}/k/${room.inviteCode}`;
    try {
      await navigator.clipboard.writeText(url);
      setToast("Davet bağlantısı kopyalandı.");
    } catch {
      setToast(url);
    }
    setPanel("none");
  }

  async function shareInvite() {
    const url = `${window.location.origin}/k/${room.inviteCode}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: "b1lge canlı ders", text: "Derse katıl", url });
      } catch {
        /* dismissed */
      }
    } else {
      await copyInvite();
    }
    setPanel("none");
  }

  async function toggleBlur() {
    if (!localStream) return;
    if (blurOn) {
      blurRef.current?.stop();
      blurRef.current = null;
      publishStream.current = localStream;
      setBlurOn(false);
      const cam = localStream.getVideoTracks()[0] || null;
      await connRef.current?.replaceLocal("camera", cam);
      return;
    }
    try {
      const handle = await enableBackgroundBlur(localStream);
      blurRef.current = handle;
      publishStream.current = handle.stream;
      setBlurOn(true);
      await connRef.current?.replaceLocal("camera", handle.stream.getVideoTracks()[0] || null);
    } catch (err) {
      setToast(err instanceof Error ? err.message : "Arka plan bulanıklaştırılamadı.");
    }
  }

  async function toggleNoise() {
    if (!localStream) return;
    if (noiseOn) {
      noiseRef.current?.stop();
      noiseRef.current = null;
      setNoiseOn(false);
      await connRef.current?.replaceLocal("mic", localStream.getAudioTracks()[0] || null);
      return;
    }
    try {
      const handle = await enableAiNoise(localStream);
      noiseRef.current = handle;
      setNoiseOn(true);
      await connRef.current?.replaceLocal("mic", handle.stream.getAudioTracks()[0] || null);
    } catch {
      setToast("Gürültü engelleyici açılamadı.");
    }
  }

  async function switchCamera(nextId: string) {
    if (!localStream) return;
    try {
      const next = await navigator.mediaDevices.getUserMedia({ video: videoConstraints(nextId) });
      const track = next.getVideoTracks()[0];
      if (!track) throw new Error("Kamera açılamadı.");
      track.enabled = !me?.cameraOff;
      const previous = localStream.getVideoTracks()[0];
      if (previous) {
        localStream.removeTrack(previous);
        previous.stop();
      }
      localStream.addTrack(track);
      next.getTracks().forEach((item) => {
        if (item !== track) item.stop();
      });
      writeDeviceId("camera", nextId);
      setCameraId(nextId);
      if (blurOn) {
        blurRef.current?.stop();
        const handle = await enableBackgroundBlur(localStream);
        blurRef.current = handle;
        publishStream.current = handle.stream;
        await connRef.current?.replaceLocal("camera", handle.stream.getVideoTracks()[0] || null);
      } else {
        publishStream.current = noiseRef.current?.stream || localStream;
        await connRef.current?.replaceLocal("camera", track);
      }
      setDeviceRev((value) => value + 1);
    } catch (err) {
      setToast(mediaErrorMessage(err));
    }
  }

  async function switchMic(nextId: string) {
    if (!localStream) return;
    try {
      const next = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints(nextId) });
      const track = next.getAudioTracks()[0];
      if (!track) throw new Error("Mikrofon açılamadı.");
      const micOn = Boolean(me && (!me.muted || ptt));
      track.enabled = micOn;
      const previous = localStream.getAudioTracks()[0];
      if (previous) {
        localStream.removeTrack(previous);
        previous.stop();
      }
      localStream.addTrack(track);
      next.getTracks().forEach((item) => {
        if (item !== track) item.stop();
      });
      writeDeviceId("mic", nextId);
      setMicId(nextId);
      if (noiseOn) {
        noiseRef.current?.stop();
        const handle = await enableAiNoise(localStream);
        noiseRef.current = handle;
        handle.stream.getAudioTracks().forEach((item) => {
          item.enabled = micOn;
        });
        publishStream.current = handle.stream;
        await connRef.current?.replaceLocal("mic", handle.stream.getAudioTracks()[0] || null);
      } else {
        await connRef.current?.replaceLocal("mic", track);
      }
      connRef.current?.setTrackEnabled("mic", micOn);
      setDeviceRev((value) => value + 1);
    } catch (err) {
      setToast(mediaErrorMessage(err));
    }
  }

  function switchSpeaker(nextId: string) {
    writeDeviceId("speaker", nextId);
    setSinkId(nextId);
  }

  function openKick(person: Participant) {
    setKickBan(false);
    setKickTarget(person);
    setPersonMenu(null);
    setPanel("none");
  }

  async function confirmKick() {
    if (!kickTarget) return;
    await act({ type: "kick", participantId: kickTarget.id, ban: kickBan });
    setKickTarget(null);
    setKickBan(false);
  }

  async function leave(endAll: boolean) {
    try {
      await postAction(roomId, { type: endAll ? "end" : "leave" });
    } catch {
      /* still leave the UI */
    }
    localStream?.getTracks().forEach((track) => track.stop());
    screen?.getTracks().forEach((track) => track.stop());
    connRef.current?.close();
    onLeft(endAll);
  }

  const speaker = useMemo(() => {
    const talking = admitted.find((p) => p.speaking) || admitted.find((p) => p.pinned) || teacher || admitted[0];
    return talking;
  }, [admitted, teacher]);

  const contentOn = view !== "gallery" && (room.screenSharing || boardVisible || Boolean(room.frozenFrame));
  const showAnnotate = boardVisible || room.screenSharing || Boolean(room.frozenFrame);
  const quizHost = isTeacher || Boolean(me?.canQuiz);
  const fullQuiz = room.quiz.presentation === "full" && (room.quiz.active || room.quiz.showingBoard || room.quiz.finished);
  const railHoldsCameras = !phone && contentOn && (view === "side" || view === "speaker") && !fullQuiz;
  const viewOnRail = isTeacher && railHoldsCameras && railOpen;

  function captureStage(): string | null {
    const stage = document.querySelector(".content-stage");
    if (!stage) return null;
    const rect = stage.getBoundingClientRect();
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 900 / Math.max(1, rect.width));
    canvas.width = Math.max(1, Math.round(rect.width * scale));
    canvas.height = Math.max(1, Math.round(rect.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    const board = stage.querySelector(".board-surface");
    ctx.fillStyle = board ? getComputedStyle(board).backgroundColor || "#f7f4ec" : "#f7f4ec";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const video = stage.querySelector("video");
    const image = stage.querySelector("img.frozen-frame") as HTMLImageElement | null;
    const drawing = stage.querySelector("canvas.annotate-canvas") as HTMLCanvasElement | null;
    try {
      if (image) ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      else if (video && video.videoWidth) ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      if (drawing) ctx.drawImage(drawing, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL("image/jpeg", 0.55);
    } catch {
      return null;
    }
  }

  function focusLabel() {
    const ms = room.focus.running && room.focus.endsAt ? Math.max(0, room.focus.endsAt - now) : room.focus.remainingMs;
    const total = Math.ceil(ms / 1000);
    const m = String(Math.floor(total / 60)).padStart(2, "0");
    const s = String(total % 60).padStart(2, "0");
    return `${m}:${s}`;
  }

  function renderCameras() {
    if (view === "speaker" && speaker) {
      return (
        <div className="speaker-layout">
          <Tile person={speaker} stream={videoFor(speaker)} level={levels[speaker.id] || 0} self={speaker.id === you.id} onKick={isTeacher ? openKick : undefined} />
          <div className="filmstrip">
            {admitted
              .filter((p) => p.id !== speaker.id)
              .map((person) => (
                <Tile key={person.id} person={person} stream={videoFor(person)} level={levels[person.id] || 0} self={person.id === you.id} onKick={isTeacher ? openKick : undefined} />
              ))}
          </div>
        </div>
      );
    }
    const count = admitted.length;
    const cls = count <= 1 ? "n1" : count === 2 ? "n2" : count <= 4 ? "n4" : count <= 6 ? "n6" : "more";
    return (
      <div className={`gallery ${cls}`}>
        {admitted.map((person) => (
          <Tile key={person.id} person={person} stream={videoFor(person)} level={levels[person.id] || 0} self={person.id === you.id} onKick={isTeacher ? openKick : undefined} />
        ))}
      </div>
    );
  }

  function renderContent() {
    const boardClass = room.boardMode === "dark" ? "dark" : room.boardMode === "grid" ? "grid" : "light";
    return (
      <div className="content-stage">
        {room.frozenFrame ? (
          <img className="frozen-frame" src={room.frozenFrame} alt="" />
        ) : room.screenSharing ? (
          <video ref={screenVideo} autoPlay playsInline muted />
        ) : (
          <div className={`board-surface ${boardClass}`} />
        )}
        {showAnnotate && (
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
        )}
      </div>
    );
  }

  const menuStyle = placeMenu(anchor);
  const brave = typeof navigator !== "undefined" && (/Brave/i.test(navigator.userAgent) || Boolean((navigator as Navigator & { brave?: unknown }).brave));

  return (
    <div
      className={`meet ${barOn || panel !== "none" ? "" : "bar-hidden"}`}
      onClick={() => setBarOn(true)}
    >
      {admitted.map((person) => (
        <RemoteAudio key={person.id} stream={audioFor(person)} onBlocked={markBlocked} />
      ))}
      <RemoteAudio stream={screenAudio} onBlocked={markBlocked} />
      <header className="meet-top lesson-head">
        <div className="head-left">
          <Logo compact />
          <span className="room-alias">Oda: {room.alias}</span>
          <span className="lesson-timer">{formatClock(room.startedAt, now)}</span>
          {isTeacher ? (
            <form
              className="title-chip"
              onSubmit={(event) => {
                event.preventDefault();
                void act({ type: "lessonTitle", title: titleDraft || room.lessonTitle });
              }}
            >
              <input
                value={titleDraft || room.lessonTitle}
                onChange={(e) => setTitleDraft(e.target.value)}
                onFocus={() => setTitleDraft(room.lessonTitle)}
                maxLength={60}
                aria-label="Ders başlığı"
              />
            </form>
          ) : (
            <span className="title-chip">{room.lessonTitle}</span>
          )}
        </div>
        <div className="head-right">
          {isTeacher && room.waiting.length > 0 && (
            <button type="button" className="wait-chip" onClick={() => void act({ type: "admitAll" })}>
              Bekleme odası: {room.waiting.length} öğrenci — Kabul et
            </button>
          )}
          {isTeacher && <span className="name-chip">Öğretmen: {you.name}</span>}
          {isTeacher && (
            <button type="button" className={`lock-chip ${room.locked ? "on" : ""}`} onClick={() => void act({ type: "lock", locked: !room.locked })}>
              {room.locked ? "Oda kilitli" : "Oda açık"}
            </button>
          )}
          <span className="integre-chip">kukulhoca.com Entegre</span>
          {!isTeacher && canDraw && <span className="pen-chip">Kalem izni: AÇIK</span>}
          {!isTeacher && (
            <>
              <button type="button" className={`head-btn ${me?.handRaised ? "on" : ""}`} onClick={() => void act({ type: "hand", raised: !me?.handRaised })}>
                Söz iste
              </button>
              <button type="button" className="head-btn" data-anchor onClick={(event) => openMenu("chat", event)}>
                Sohbet
              </button>
              <button type="button" className="head-btn leave" onClick={() => void leave(false)}>
                Ayrıl
              </button>
            </>
          )}
          {isTeacher && (
            <button type="button" className="head-btn" data-anchor onClick={(event) => openMenu("invite", event)}>
              Davet et
            </button>
          )}
          {isTeacher && !viewOnRail && (
            <button
              type="button"
              className={`head-btn view-head-btn ${panel === "view" ? "on" : ""}`}
              data-anchor
              aria-label="Görünüm"
              title="Görünüm"
              onClick={(event) => openMenu("view", event)}
            >
              <Icon name="view" size={16} />
            </button>
          )}
        </div>
      </header>

      <div className="meet-body">
        <section className="stage">
          {reconnecting && <div className="banner">Yeniden bağlanılıyor…</div>}
          {mediaNotice && <div className="banner media-notice">{mediaNotice}</div>}
          {room.screenSharing && isTeacher && (
            <div className="share-bar">
              Ekran paylaşımı yapıyorsunuz
              <button type="button" onClick={() => setPanel("layout")}>
                Düzen
              </button>
              <button type="button" onClick={() => void shareScreen()}>
                Paylaşımı durdur
              </button>
            </div>
          )}

          {!contentOn && view !== "content" && renderCameras()}
          {!contentOn && view === "content" && (
            <div style={{ height: "100%", display: "grid", placeItems: "center", color: "#b7c0c9" }}>Paylaşılan içerik yok</div>
          )}
          {isTeacher && phone && contentOn && view !== "content" && !fullQuiz && (
            <div className="phone-cam-strip">
              {admitted.map((person) => (
                <Tile key={person.id} person={person} stream={videoFor(person)} level={levels[person.id] || 0} self={person.id === you.id} onKick={isTeacher ? openKick : undefined} />
              ))}
            </div>
          )}

          {(view === "gallery" || room.focus.running) && (
            <button
              type="button"
              className={`focus-chip ${room.focus.running ? "on" : ""}`}
              onClick={() => isTeacher && void act({ type: "focus", running: !room.focus.running })}
            >
              Odak sayacı {focusLabel()}
            </button>
          )}

          {contentOn && renderContent()}
          {contentOn && !isTeacher && phone && teacher && (
            <div className="student-cams">
              <div className="teacher-float">
                <Tile person={teacher} stream={videoFor(teacher)} level={levels[teacher.id] || 0} self={false} />
              </div>
              <div className="mate-row">
                {admitted
                  .filter((person) => person.role === "student" && person.id !== you.id)
                  .slice(0, 3)
                  .map((person) => (
                    <span key={person.id} className="mate-avatar" title={person.name}>
                      {person.name.slice(0, 1)}
                    </span>
                  ))}
                {admitted.filter((person) => person.role === "student").length > 4 && (
                  <span className="mate-avatar">+{admitted.filter((person) => person.role === "student").length - 4}</span>
                )}
              </div>
            </div>
          )}

          {boardVisible && contentOn && (
            <button type="button" className="icon-btn board-close" onClick={() => (isTeacher ? void act({ type: "stage", boardOpen: false }) : setBoardHiddenRev(room.boardRev))}>
              Tahtayı kapat
            </button>
          )}
          {boardVisible && contentOn && isTeacher && (
            <div className="page-chip">
              <button type="button" onClick={() => void act({ type: "page", dir: "prev" })}>
                Önceki
              </button>
              <span>
                {room.boardPage + 1}/{room.boardPageCount}
              </span>
              <button type="button" onClick={() => void act({ type: "page", dir: "next" })}>
                Sonraki
              </button>
              <button type="button" onClick={() => void act({ type: "page", dir: "add" })}>
                Sayfa ekle
              </button>
              <button type="button" onClick={() => void act({ type: "stage", boardMode: room.boardMode === "light" ? "dark" : room.boardMode === "dark" ? "grid" : "light" })}>
                Zemin
              </button>
            </div>
          )}

          {contentOn && showAnnotate && (canDraw || isTeacher) && !phone && (
            <DrawRail
              tool={tool}
              stamp={stamp}
              canDraw={canDraw}
              teacher={isTeacher}
              penOpen={room.classPen}
              frozen={Boolean(room.frozenFrame)}
              onTool={setTool}
              onStamp={setStamp}
              onUndo={() => void act({ type: "undo" })}
              onClear={(scope) => void act({ type: "clear", scope })}
              onFreeze={() => {
                if (room.frozenFrame) void act({ type: "freeze", clear: true });
                else {
                  const frame = captureStage();
                  if (frame) void act({ type: "freeze", frame });
                  else setToast("Kare alınamadı.");
                }
              }}
              onPenLock={() => void act({ type: "pen", scope: "class", enabled: !room.classPen })}
            />
          )}
          {contentOn && showAnnotate && canDraw && phone && (
            <DrawRail
              horizontal
              tool={tool}
              stamp={stamp}
              canDraw={canDraw}
              teacher={isTeacher}
              penOpen={room.classPen}
              frozen={Boolean(room.frozenFrame)}
              onTool={setTool}
              onStamp={setStamp}
              onUndo={() => void act({ type: "undo" })}
              onClear={(scope) => void act({ type: "clear", scope })}
              onFreeze={() => undefined}
              onPenLock={() => void act({ type: "pen", scope: "class", enabled: !room.classPen })}
            />
          )}

          {room.captions.length > 0 && (
            <div className="captions">
              {room.captions.slice(-2).map((caption) => (
                <p key={caption.id}>
                  {caption.authorName}: {caption.text}
                </p>
              ))}
            </div>
          )}

          {(room.quiz.active || room.quiz.showingBoard || panel === "quizsetup") && (
            <QuizStage
              room={room}
              now={now}
              teacher={isTeacher}
              host={quizHost}
              phone={phone}
              setup={panel === "quizsetup"}
              count={quizCount}
              timer={quizTimer}
              kind={quizKind}
              onCount={setQuizCount}
              onTimer={setQuizTimer}
              onKind={setQuizKind}
              onStart={() => {
                setPanel("none");
                const snapshot = captureStage();
                void act({
                  type: "quizStart",
                  count: quizCount,
                  timer: quizTimer,
                  kind: quizKind,
                  speedBonus: true,
                  presentation: "full",
                  snapshot,
                });
              }}
              onAnswer={(choice: Choice) => void act({ type: "quizAnswer", choice })}
              onText={(text) => void act({ type: "quizAnswer", text })}
              onLock={() => void act({ type: "quizLock" })}
              onCorrect={(choice) => void act({ type: "quizCorrect", choice })}
              onMark={(participantId, accepted) => void act({ type: "quizMark", participantId, accepted })}
              onReveal={() => void act({ type: "quizReveal" })}
              onNext={() => void act({ type: "quizNext", timer: quizTimer, kind: quizKind, snapshot: captureStage() })}
              onFinish={() => void act({ type: "quizFinish" })}
              onDismiss={() => {
                setPanel("none");
                if (quizHost) void act({ type: "quizDismiss" });
              }}
              onReset={() => void act({ type: "quizReset", confirm: true })}
              onPublishTimes={() => void act({ type: "quizPublishTimes", enabled: !room.quiz.timesPublished })}
              onSettings={(patch) => void act({ type: "quizSettings", ...patch })}
              onPrompt={(prompt) => void act({ type: "quizSettings", prompt })}
            />
          )}
        </section>

        {railHoldsCameras && railOpen && (
          <aside className="cam-rail">
            {isTeacher && (
              <div className="cam-rail-head">
                <button
                  type="button"
                  className={`view-rail-btn ${panel === "view" ? "on" : ""}`}
                  data-anchor
                  aria-label="Görünüm"
                  title="Görünüm"
                  onClick={(event) => openMenu("view", event)}
                >
                  <Icon name="view" size={16} />
                  <span>Görünüm</span>
                </button>
              </div>
            )}
            <button type="button" className="rail-toggle" onClick={() => setRailOpen(false)} aria-label="Kamera sütununu kapat">
              ›
            </button>
            {teacher && (
              <div className="cam-teacher">
                <Tile person={teacher} stream={videoFor(teacher)} level={levels[teacher.id] || 0} self={teacher.id === you.id} onKick={isTeacher ? openKick : undefined} />
              </div>
            )}
            <div className="cam-students">
              {admitted
                .filter((person) => person.role === "student")
                .map((person) => (
                  <Tile key={person.id} person={person} stream={videoFor(person)} level={levels[person.id] || 0} self={person.id === you.id} onKick={isTeacher ? openKick : undefined} />
                ))}
            </div>
          </aside>
        )}
        {railHoldsCameras && !railOpen && (
          <button type="button" className="rail-toggle closed" onClick={() => setRailOpen(true)} aria-label="Kamera sütununu aç">
            ‹
          </button>
        )}

        {panel === "people" && (
          <aside className="panel anchored people-panel" data-pop style={{ ...menuStyle, width: Math.min(360, typeof window === "undefined" ? 360 : window.innerWidth - 16) }}>
            <header>
              <h2>Katılımcılar</h2>
              {isTeacher && (
                <button
                  type="button"
                  className={`pen-class-toggle ${room.classPen ? "on" : ""}`}
                  aria-pressed={room.classPen}
                  onClick={() => void act({ type: "pen", scope: "class", enabled: !room.classPen })}
                >
                  {room.classPen ? "Herkes yazabilir" : "Yazma kapalı"}
                </button>
              )}
              <button type="button" className="icon-btn" onClick={() => setPanel("none")}>
                Kapat
              </button>
            </header>
            <div className="body">
              {isTeacher && room.waiting.length > 0 && (
                  <div>
                  <div className="row">
                    <strong>Bekleme odası</strong>
                    <button type="button" className="icon-btn" onClick={() => void act({ type: "admitAll" })}>
                      Hepsini kabul et
                    </button>
                  </div>
                  {room.waiting.map((person) => (
                    <div className="row" key={person.id}>
                      <span>{person.name}</span>
                      <span>
                        <button type="button" className="icon-btn" onClick={() => void act({ type: "admit", participantId: person.id })}>
                          Kabul
                        </button>
                        <button type="button" className="icon-btn" onClick={() => void act({ type: "reject", participantId: person.id })}>
                          Reddet
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          onClick={() => {
                            const waitingPerson = room.participants.find((item) => item.id === person.id);
                            if (waitingPerson) openKick(waitingPerson);
                          }}
                        >
                          Dersten çıkar
                        </button>
                      </span>
                    </div>
                  ))}
                </div>
              )}
              {admitted.map((person) => (
                <div className="row" key={person.id}>
                  <span>
                    {person.name}
                    {person.role === "teacher" ? " · Öğretmen" : ""}
                  </span>
                  {isTeacher && person.role === "student" && (
                    <span className="person-actions">
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={`${person.name} menüsü`}
                        onClick={() => setPersonMenu(personMenu === person.id ? null : person.id)}
                      >
                        ⋯
                      </button>
                      {personMenu === person.id && (
                        <span className="menu compact person-menu" data-pop>
                          <button type="button" onClick={() => openKick(person)}>
                            Dersten çıkar
                          </button>
                        </span>
                      )}
                      <button type="button" className="icon-btn" aria-label={person.muted ? "Sesi açmasını iste" : "Sessize al"} onClick={() => void act({ type: "mute", participantId: person.id, muted: !person.muted })}>
                        <Icon name={person.muted ? "micOff" : "mic"} />
                      </button>
                      <button type="button" className="icon-btn" aria-label={person.cameraOff ? "Kamerayı açmasını iste" : "Kamerayı kapat"} onClick={() => void act({ type: "camera", participantId: person.id, cameraOff: !person.cameraOff })}>
                        <Icon name={person.cameraOff ? "videoOff" : "video"} />
                      </button>
                      <button
                        type="button"
                        className={`icon-btn pen-row-toggle ${person.canDraw ? "on" : ""}`}
                        aria-pressed={person.canDraw}
                        aria-label={person.canDraw ? `${person.name} yazabilir` : `${person.name} yazamaz`}
                        onClick={() => void act({ type: "pen", participantId: person.id, enabled: !person.canDraw })}
                      >
                        {person.canDraw ? "Yazabilir" : "Kalem ver"}
                      </button>
                      <label>
                        Test yetkisi
                        <input
                          type="checkbox"
                          checked={person.canQuiz}
                          onChange={(e) => void act({ type: "testAuth", participantId: person.id, enabled: e.target.checked })}
                        />
                      </label>
                    </span>
                  )}
                </div>
              ))}
              {isTeacher && (
                <div className="people-tools">
                  <button type="button" className="icon-btn" onClick={() => void act({ type: "muteAll" })}>
                    Herkesi sessize al
                  </button>
                  <button type="button" className="icon-btn" onClick={() => void act({ type: "cameraAll" })}>
                    Tüm kameraları kapat
                  </button>
                  <button type="button" className="icon-btn" onClick={() => void act({ type: "requestMedia", mic: true })}>
                    Ses açmalarını iste
                  </button>
                  <button type="button" className="icon-btn" onClick={() => void act({ type: "requestMedia", camera: true })}>
                    Kamera açmalarını iste
                  </button>
                  <label className="row">
                    Öğrenci ses açamasın
                    <input type="checkbox" checked={room.studentsCannotUnmute} onChange={(e) => void act({ type: "studentsCannotUnmute", enabled: e.target.checked })} />
                  </label>
                  <label className="row">
                    Öğrenci kamera açamasın
                    <input type="checkbox" checked={room.studentsCannotCamera} onChange={(e) => void act({ type: "studentsCannotCamera", enabled: e.target.checked })} />
                  </label>
                  <button type="button" className="icon-btn" onClick={() => void act({ type: "pen", scope: "none" })}>
                    Tüm kalemleri al
                  </button>
                </div>
              )}
            </div>
          </aside>
        )}

        {panel === "chat" && (
          <aside className="panel anchored" data-pop style={menuStyle}>
            <header>
              <h2>Sohbet</h2>
              <button type="button" className="icon-btn" onClick={() => setPanel("none")}>
                Kapat
              </button>
            </header>
            <div className="body">
              {isTeacher && (
                <select className="inp" value={room.chatMode} onChange={(e) => void act({ type: "chatMode", mode: e.target.value })}>
                  <option value="open">Herkese açık</option>
                  <option value="teacher">Sadece öğretmene</option>
                  <option value="closed">Kapalı</option>
                </select>
              )}
              {room.chat.map((message) => (
                <p key={message.id}>
                  <strong>{message.authorName}: </strong>
                  {message.text}
                </p>
              ))}
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  void act({ type: "chat", text: chatText });
                  setChatText("");
                }}
              >
                <input className="inp" value={chatText} onChange={(e) => setChatText(e.target.value)} maxLength={400} />
                <button className="btn full">Gönder</button>
              </form>
            </div>
          </aside>
        )}
      </div>

      <footer className="meet-bar round-bar">
        <div className="bar-scroll">
          <div className="bar-split">
            <button type="button" className={`bar-btn ${me?.muted && !ptt ? "hot" : ""}`} onClick={() => void act({ type: "mute", muted: !me?.muted })}>
              <span className="round-ico"><Icon name={me?.muted && !ptt ? "micOff" : "mic"} /></span>
              Mikrofon
            </button>
            <button
              type="button"
              className="bar-chevron"
              data-anchor
              aria-label="Mikrofon cihazları"
              onClick={(event) => openMenu("micdev", event)}
            >
              <Icon name="chevron" size={16} />
            </button>
          </div>
          {canSink && !phone && (
            <button type="button" className="bar-btn" data-anchor aria-label="Hoparlör cihazları" onClick={(event) => openMenu("outdev", event)}>
              <span className="round-ico"><Icon name="speaker" /></span>
              Hoparlör
            </button>
          )}
          <div className="bar-split">
            <button type="button" className={`bar-btn ${me?.cameraOff ? "hot" : ""}`} onClick={() => void act({ type: "camera", cameraOff: !me?.cameraOff })}>
              <span className="round-ico"><Icon name={me?.cameraOff ? "videoOff" : "video"} /></span>
              Kamera
            </button>
            <button
              type="button"
              className="bar-chevron"
              data-anchor
              aria-label="Kamera cihazları"
              onClick={(event) => openMenu("camdev", event)}
            >
              <Icon name="chevron" size={16} />
            </button>
          </div>
          {!phone && (
            <button
              type="button"
              className={`bar-btn ${blurOn ? "on" : ""}`}
              onClick={() => void toggleBlur()}
            >
              <span className="round-ico"><Icon name="blur" /></span>
              Bulanık
            </button>
          )}
          {isTeacher && (
            <button type="button" className={`bar-btn ${screen ? "on" : ""}`} onClick={() => (canShare ? void shareScreen() : setToast("Ekran paylaşımı için bilgisayar kullanın."))}>
              <span className="round-ico"><Icon name="share" /></span>
              Ekran paylaş
            </button>
          )}
          {isTeacher && (
            <button
              type="button"
              className={`bar-btn ${boardVisible ? "on" : ""}`}
              onClick={() => void act({ type: "stage", boardOpen: !room.boardOpen })}
            >
              <span className="round-ico"><Icon name="board" /></span>
              Tahta
            </button>
          )}
          {(isTeacher || quizHost) && (
            <button
              type="button"
              className="bar-btn"
              onClick={() => {
                if (room.quiz.active || room.quiz.showingBoard) void act({ type: "quizSettings", presentation: "full" });
                else setPanel("quizsetup");
              }}
            >
              <span className="round-ico"><Icon name="quiz" /></span>
              Test
            </button>
          )}
          {!isTeacher && (
            <>
              <button type="button" className={`bar-btn ${me?.handRaised ? "on" : ""}`} onClick={() => void act({ type: "hand", raised: !me?.handRaised })}>
                <span className="round-ico"><Icon name="hand" /></span>
                Söz iste
              </button>
              <button type="button" className="bar-btn" data-anchor onClick={(event) => openMenu("react", event)}>
                <span className="round-ico"><Icon name="react" /></span>
                Tepkiler
              </button>
              {!phone && (
                <button type="button" className="bar-btn" data-anchor onClick={(event) => openMenu("chat", event)}>
                  <span className="round-ico"><Icon name="chat" /></span>
                  Sohbet
                </button>
              )}
            </>
          )}
          <button type="button" className="bar-btn" data-anchor onClick={(event) => openMenu("more", event)}>
            <span className="round-ico"><Icon name="more" /></span>
            Daha fazla
          </button>
        </div>
        <button
          type="button"
          className="bar-btn end"
          data-anchor
          onClick={(event) => {
            if (!isTeacher) {
              void leave(false);
              return;
            }
            openMenu("end", event);
          }}
        >
          <span className="round-ico end-ico"><Icon name="leave" /></span>
          {isTeacher ? "Ayrıl" : "Ayrıl"}
        </button>
      </footer>

      {panel === "react" && (
        <div className="menu compact" data-pop style={menuStyle}>
          <div className="react-row">
            {["👍", "👏", "❓", "🎉", "❤️", "😂"].map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => {
                  void act({ type: "react", emoji });
                  setPanel("none");
                }}
              >
                {emoji}
              </button>
            ))}
          </div>
        </div>
      )}
      {panel === "more" && (
        <div className="menu compact" data-pop style={menuStyle}>
          {(phone || isTeacher) && (
            <>
              <button type="button" onClick={(event) => openMenu("people", event)}>
                <Icon name="people" /> Katılımcılar
              </button>
              <button type="button" onClick={(event) => openMenu("chat", event)}>
                <Icon name="chat" /> Sohbet
              </button>
              <button type="button" onClick={(event) => openMenu("react", event)}>
                <Icon name="react" /> Tepki
              </button>
              {isTeacher && (
                <button
                  type="button"
                  onClick={() => {
                    setPanel("none");
                    if (!canShare) setToast("Ekran paylaşımı için bilgisayar kullanın.");
                    else void shareScreen();
                  }}
                >
                  <Icon name="share" /> {canShare ? "Paylaş" : "Paylaşım bilgisayarda"}
                </button>
              )}
              {isTeacher && (
                <button type="button" onClick={() => setPanel("quizsetup")}>
                  <Icon name="quiz" /> Test
                </button>
              )}
              {!isTeacher && (
                <button
                  type="button"
                  onClick={() => {
                    void act({ type: "hand", raised: !me?.handRaised });
                    setPanel("none");
                  }}
                >
                  <Icon name="hand" /> Söz
                </button>
              )}
            </>
          )}
          <button
            type="button"
            className={noiseOn ? "on" : ""}
            onClick={() => {
              void toggleNoise();
              setPanel("none");
            }}
          >
            <Icon name="noise" /> Gürültü engelleyici <em>{noiseOn ? "Açık" : "Kapalı"}</em>
          </button>
          <button
            type="button"
            className={blurOn ? "on" : ""}
            onClick={() => {
              void toggleBlur();
              setPanel("none");
            }}
          >
            <Icon name="blur" /> Arka planı bulanıklaştır <em>{blurOn ? "Açık" : "Kapalı"}</em>
          </button>
          <button
            type="button"
            className={captionsOn ? "on" : ""}
            onClick={() => {
              setCaptionsOn((v) => !v);
              setPanel("none");
            }}
          >
            <Icon name="captions" /> Canlı Türkçe altyazı <em>{captionsOn ? "Açık" : "Kapalı"}</em>
          </button>
          {isTeacher && (
            <>
              <button
                type="button"
                className={room.locked ? "on" : ""}
                onClick={() => {
                  void act({ type: "lock", locked: !room.locked });
                  setPanel("none");
                }}
              >
                <Icon name="lock" /> Odayı kilitle <em>{room.locked ? "Açık" : "Kapalı"}</em>
              </button>
              <button
                type="button"
                className={room.waitingRoom ? "on" : ""}
                onClick={() => {
                  void act({ type: "waitingRoom", enabled: !room.waitingRoom });
                  setPanel("none");
                }}
              >
                <Icon name="people" /> Bekleme odası <em>{room.waitingRoom ? "Açık" : "Kapalı"}</em>
              </button>
            </>
          )}
        </div>
      )}
      {panel === "invite" && isTeacher && (
        <div className="menu compact invite-pop" data-pop style={menuStyle}>
          <p>/k/{room.inviteCode}</p>
          <button type="button" onClick={() => void copyInvite()}>
            <Icon name="copy" /> Kopyala
          </button>
          <button type="button" onClick={() => void shareInvite()}>
            <Icon name="invite" /> Paylaş
          </button>
        </div>
      )}
      {panel === "view" && isTeacher && (
        <div className="menu compact view-pop" data-pop style={menuStyle} role="menu" aria-label="Görünüm">
          {(
            [
              ["side", "Yan yana"],
              ["gallery", "Galeri"],
              ["speaker", "Konuşmacı"],
              ["content", "Yalnızca içerik"],
            ] as [ViewMode, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="menuitemradio"
              aria-checked={view === id}
              className={view === id ? "on" : ""}
              onClick={() => {
                setLocalView(id);
                void act({ type: "view", mode: id, force: room.viewForced });
                setPanel("none");
              }}
            >
              <ViewGlyph mode={id} />
              <span>{label}</span>
              {view === id && <em aria-hidden>✓</em>}
            </button>
          ))}
          <button
            type="button"
            className={`view-force ${room.viewForced ? "on" : ""}`}
            aria-pressed={room.viewForced}
            onClick={() => void act({ type: "view", mode: localView, force: !room.viewForced })}
          >
            Herkese uygula
            <em>{room.viewForced ? "Açık" : "Kapalı"}</em>
          </button>
        </div>
      )}
      {panel === "layout" && isTeacher && (
        <div className="menu compact" data-pop style={{ left: "50%", top: 56, transform: "translateX(-50%)", width: 220 }}>
          {(
            [
              ["content", "Yalnızca içerik"],
              ["background", "Arka plan olarak"],
              ["shoulder", "Omuz üstü"],
              ["side", "Yan yana"],
            ] as [PresenterLayout, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                void act({ type: "layout", layout: id });
                setPanel("none");
              }}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {(panel === "micdev" || panel === "camdev" || panel === "outdev") && (
        <div className={`menu compact device-pop ${phone ? "device-sheet" : ""}`} data-pop style={phone ? undefined : menuStyle}>
          {panel === "micdev" && (
            <>
              <DeviceMenu
                kind="mic"
                devices={devices.filter((device) => device.kind === "audioinput")}
                currentId={micId}
                level={deviceLevel}
                onPick={(id) => {
                  void switchMic(id);
                  setPanel("none");
                }}
                onTest={() => setPanel("devtest")}
              />
              {canSink && (
                <DeviceMenu
                  kind="speaker"
                  devices={devices.filter((device) => device.kind === "audiooutput")}
                  currentId={sinkId}
                  onPick={(id) => {
                    switchSpeaker(id);
                    setPanel("none");
                  }}
                  onTest={() => setPanel("devtest")}
                />
              )}
            </>
          )}
          {panel === "outdev" && (
            <DeviceMenu
              kind="speaker"
              devices={devices.filter((device) => device.kind === "audiooutput")}
              currentId={sinkId}
              onPick={(id) => {
                switchSpeaker(id);
                setPanel("none");
              }}
              onTest={() => setPanel("devtest")}
            />
          )}
          {panel === "camdev" && (
            <>
              <DeviceMenu
                kind="camera"
                devices={devices.filter((device) => device.kind === "videoinput")}
                currentId={cameraId}
                onPick={(id) => {
                  void switchCamera(id);
                  setPanel("none");
                }}
                onTest={() => setPanel("devtest")}
              />
              <button type="button" className={blurOn ? "on" : ""} onClick={() => void toggleBlur()}>
                <Icon name="blur" /> Arka planı bulanıklaştır <em>{blurOn ? "Açık" : "Kapalı"}</em>
              </button>
            </>
          )}
        </div>
      )}
      {panel === "devtest" && (
        <div className="device-test-overlay" data-pop>
          <div className="device-test-card">
            <header>
              <h2>Cihazları test et</h2>
              <button type="button" className="icon-btn" onClick={() => setPanel("none")}>
                Kapat
              </button>
            </header>
            <DeviceTest
              stream={localStream}
              cameraId={cameraId}
              micId={micId}
              speakerId={sinkId}
              camOn={!me?.cameraOff}
              micOn={Boolean(me && (!me.muted || ptt))}
              tone="dark"
              onCamera={(id) => void switchCamera(id)}
              onMic={(id) => void switchMic(id)}
              onSpeaker={switchSpeaker}
            />
          </div>
        </div>
      )}
      {kickTarget && (
        <div className="device-test-overlay" data-pop>
          <div className="device-test-card kick-confirm">
            <h2>Dersten çıkar</h2>
            <p>{kickTarget.name} bu dersten çıkarılsın mı?</p>
            <label>
              <input type="checkbox" checked={kickBan} onChange={(event) => setKickBan(event.target.checked)} />
              Tekrar girmesin
            </label>
            <div className="device-row">
              <button type="button" className="btn" onClick={() => setKickTarget(null)}>
                Vazgeç
              </button>
              <button type="button" className="btn danger" onClick={() => void confirmKick()}>
                Dersten çıkar
              </button>
            </div>
          </div>
        </div>
      )}
      {panel === "end" && isTeacher && (
        <div className="menu compact leave-pop" data-pop style={menuStyle}>
          <p>Dersi bitirince herkes çıkar ve sohbet kapanır.</p>
          <button type="button" className="danger end-all" onClick={() => void leave(true)}>
            Dersi bitir ve ayrıl
          </button>
        </div>
      )}

      {(me?.micRequest || me?.cameraRequest) && (
        <div className="sound-prompt" data-pop>
          <p>
            Öğretmen {me.micRequest && me.cameraRequest ? "mikrofon ve kameranızı" : me.micRequest ? "mikrofonunuzu" : "kameranızı"} açmanızı istiyor.
          </p>
          <button
            type="button"
            onClick={() => {
              void unlockAudio();
              void act({ type: "acceptMedia", mic: me.micRequest, camera: me.cameraRequest });
            }}
          >
            Aç
          </button>
          <button type="button" onClick={() => void act({ type: "acceptMedia", decline: true })}>
            Şimdi değil
          </button>
        </div>
      )}

      {soundBlocked && (
        <div className="sound-prompt">
          <p>Sesi açmak için dokunun.</p>
          {brave && <p>Brave Shields açıksa kalkan simgesinden bu site için Shields’ı kapatın ve WebRTC’ye izin verin.</p>}
          <button
            type="button"
            onClick={() => {
              void unlockAudio().then(() => {
                playAllRemoteAudio();
                setSoundBlocked(false);
              });
            }}
          >
            Sesi aç
          </button>
        </div>
      )}

      {debugOn && (
        <pre className="media-debug" aria-label="Medya hata ayıklama">
          {debugText || "debug"}
        </pre>
      )}

      {toast && (
        <button type="button" className="toast" onClick={() => setToast("")}>
          {toast}
        </button>
      )}
    </div>
  );
}
