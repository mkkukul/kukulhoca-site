"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnnotationCanvas, type Tool } from "@/components/AnnotationCanvas";
import { DrawBar } from "@/components/DrawBar";
import { Icon } from "@/components/icons";
import { Logo } from "@/components/Logo";
import { QuizStage } from "@/components/QuizStage";
import { enableAiNoise, micLevel, type NoiseHandle } from "@/lib/audio";
import { enableBackgroundBlur, type BlurHandle } from "@/lib/blur";
import { speechSupported, startTurkishCaptions } from "@/lib/captions";
import { RoomConnection } from "@/lib/sfu-client";
import type { Choice, Participant, PresenterLayout, RoomPublic, ViewMode } from "@/lib/types";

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
}: {
  person: Participant;
  stream: MediaStream | null;
  level: number;
  self: boolean;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.srcObject = stream;
  }, [stream]);
  const showVideo = Boolean(stream && stream.getVideoTracks().length > 0 && !person.cameraOff);
  return (
    <div className={`tile ${person.speaking || level > 0.08 ? "speaking" : ""}`}>
      {showVideo ? <video ref={ref} autoPlay playsInline muted={self} /> : <div className="avatar">{person.name.slice(0, 1)}</div>}
      {!showVideo && stream ? <video ref={ref} autoPlay playsInline muted={self} style={{ display: "none" }} /> : null}
      <div className="nameplate">
        <Level value={level} on={person.speaking || level > 0.08} />
        <span>{person.name}</span>
        {person.muted && <span>Sessiz</span>}
        {person.handRaised && <span>Söz</span>}
      </div>
    </div>
  );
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
  const [panel, setPanel] = useState<"none" | "chat" | "people" | "more" | "react" | "view" | "layout" | "end" | "quizsetup">("none");
  const [tool, setTool] = useState<Tool>("pen");
  const [color, setColor] = useState("#ef4444");
  const [strokeWidth, setStrokeWidth] = useState(3);
  const [stamp, setStamp] = useState<"check" | "cross" | "star">("check");
  const [chatText, setChatText] = useState("");
  const [toast, setToast] = useState("");
  const [screen, setScreen] = useState<MediaStream | null>(null);
  const [localView, setLocalView] = useState<ViewMode>("gallery");
  const [boardHiddenRev, setBoardHiddenRev] = useState<number | null>(null);
  const [quizCount, setQuizCount] = useState(5);
  const [quizTimer, setQuizTimer] = useState<0 | 30 | 60>(30);
  const [levels, setLevels] = useState<Record<string, number>>({});
  const [lowBw, setLowBw] = useState(false);
  const [captionsOn, setCaptionsOn] = useState(false);
  const [blurOn, setBlurOn] = useState(false);
  const [noiseOn, setNoiseOn] = useState(false);
  const [ptt, setPtt] = useState(false);
  const [remoteTick, setRemoteTick] = useState(0);
  const [mediaGen, setMediaGen] = useState(0);
  const connRef = useRef<RoomConnection | null>(null);
  const publishStream = useRef<MediaStream | null>(localStream);
  const blurRef = useRef<BlurHandle | null>(null);
  const noiseRef = useRef<NoiseHandle | null>(null);
  const screenVideo = useRef<HTMLVideoElement>(null);
  const lastPointer = useRef(0);
  const lastSpeaking = useRef(false);
  const silentSince = useRef(0);
  const lastLevelPaint = useRef(0);
  const roomRef = useRef(room);
  roomRef.current = room;

  const boardVisible = room.boardOpen && boardHiddenRev !== room.boardRev;
  const view: ViewMode = room.viewForced && !isTeacher ? room.viewMode : localView;
  const canDraw = Boolean(isTeacher || me?.canDraw || room.classPen);
  const admitted = room.participants.filter((p) => p.admitted);
  const teacher = room.participants.find((p) => p.role === "teacher");

  const act = useCallback(
    async (body: Record<string, unknown>) => {
      const type = String(body.type || "");
      if (type === "cursor" || type === "laser" || type === "erase") {
        const stampMs = Date.now();
        if (stampMs - lastPointer.current < 80) return;
        lastPointer.current = stampMs;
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
    if (room.demo) return;
    let cancelled = false;
    const conn = new RoomConnection();
    connRef.current = conn;
    conn.onChange = () => setRemoteTick((n) => n + 1);
    conn.onState = (state) => {
      if (state === "failed") {
        setToast("Bağlantı koptu, yeniden bağlanılıyor…");
        window.setTimeout(() => setMediaGen((n) => n + 1), 800);
      }
    };
    async function start() {
      try {
        const ice = (await fetch(`/api/realtime/ice?roomId=${encodeURIComponent(roomId)}`).then((res) => res.json())) as {
          iceServers: RTCIceServer[];
        };
        if (cancelled) return;
        const tracks = await conn.connect({
          roomId,
          stream: publishStream.current,
          screen,
          iceServers: ice.iceServers,
        });
        if (cancelled) return;
        await act({ type: "tracks", sessionId: conn.sessionId, tracks });
      } catch (err) {
        if (!cancelled) setToast(err instanceof Error ? err.message : "Canlı medya bağlanamadı.");
      }
    }
    void start();
    return () => {
      cancelled = true;
      conn.close();
      if (connRef.current === conn) connRef.current = null;
    };
  }, [room.demo, roomId, screen, act, mediaGen]);

  useEffect(() => {
    const conn = connRef.current;
    if (!conn || room.demo) return;
    const remotes = room.participants
      .filter((p) => p.id !== you.id && p.publishSessionId && p.admitted)
      .flatMap((p) => {
        const names = [p.tracks.camera, p.tracks.mic, p.tracks.screen, p.tracks.screenAudio].filter(Boolean) as string[];
        return names.map((trackName) => ({ sessionId: p.publishSessionId as string, trackName }));
      });
    void conn.subscribe(remotes).catch((err: unknown) => {
      setToast(err instanceof Error ? err.message : "Uzak görüntü alınamadı.");
    });
  }, [room.participants, room.demo, you.id, remoteTick]);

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
    if (screenVideo.current) {
      const remoteScreen = room.participants.find((p) => p.tracks.screen && p.publishSessionId);
      const remote = remoteScreen?.publishSessionId
        ? connRef.current?.remotes.get(`${remoteScreen.publishSessionId}:screen`)?.stream || null
        : null;
      screenVideo.current.srcObject = screen || remote;
    }
  }, [screen, room.participants, remoteTick, room.screenSharing]);

  useEffect(() => {
    document.querySelectorAll("video, audio").forEach((node) => {
      const media = node as HTMLMediaElement & { setSinkId?: (id: string) => Promise<void> };
      if (speakerId && media.setSinkId) void media.setSinkId(speakerId).catch(() => undefined);
    });
  }, [speakerId, remoteTick]);

  const streamFor = (person: Participant): MediaStream | null => {
    if (person.id === you.id) return localStream;
    if (!person.publishSessionId) return null;
    const cam = connRef.current?.remotes.get(`${person.publishSessionId}:camera`)?.stream;
    const mic = connRef.current?.remotes.get(`${person.publishSessionId}:mic`)?.stream;
    if (!cam && !mic) return null;
    return new MediaStream([...(cam?.getTracks() || []), ...(mic?.getTracks() || [])]);
  };

  async function shareScreen() {
    if (screen) {
      screen.getTracks().forEach((track) => track.stop());
      setScreen(null);
      await act({ type: "stage", screenSharing: false });
      return;
    }
    try {
      const media = await navigator.mediaDevices.getDisplayMedia({ video: { width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: true });
      setScreen(media);
      media.getVideoTracks()[0]?.addEventListener("ended", () => {
        setScreen(null);
        void act({ type: "stage", screenSharing: false });
      });
      await act({ type: "stage", screenSharing: true });
      setPanel("layout");
    } catch {
      setToast("Ekran paylaşımı başlatılamadı.");
    }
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

  const contentOn = room.screenSharing || boardVisible;
  const layout: PresenterLayout = room.presenterLayout;
  const showAnnotate = boardVisible || room.screenSharing;

  function renderCameras() {
    if (view === "speaker" && speaker) {
      return (
        <div className="speaker-layout">
          <Tile person={speaker} stream={streamFor(speaker)} level={levels[speaker.id] || 0} self={speaker.id === you.id} />
          <div className="filmstrip">
            {admitted
              .filter((p) => p.id !== speaker.id)
              .map((person) => (
                <Tile key={person.id} person={person} stream={streamFor(person)} level={levels[person.id] || 0} self={person.id === you.id} />
              ))}
          </div>
        </div>
      );
    }
    const count = admitted.length;
    const cls = count <= 1 ? "n1" : count <= 4 ? `n${count}` : count <= 6 ? "n6" : "more";
    return (
      <div className={`gallery ${cls}`}>
        {admitted.map((person) => (
          <Tile key={person.id} person={person} stream={streamFor(person)} level={levels[person.id] || 0} self={person.id === you.id} />
        ))}
      </div>
    );
  }

  function renderContent() {
    const boardClass = room.boardMode === "dark" ? "dark" : room.boardMode === "grid" ? "grid" : "light";
    return (
      <div className="content-stage">
        {room.screenSharing ? (
          <video ref={screenVideo} autoPlay playsInline muted={Boolean(screen)} />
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

  return (
    <div className="meet">
      <header className="meet-top">
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <Logo compact />
          <span className="meta">Ders süresi {formatClock(room.startedAt, now)}</span>
          {room.locked && <span className="meta">Kilitli</span>}
          {lowBw && <span className="meta">Düşük bant</span>}
          {room.demo && <span className="meta">Önizleme</span>}
        </div>
        <div className="top-actions">
          <button type="button" className="view-btn" onClick={() => setPanel(panel === "view" ? "none" : "view")}>
            <Icon name="view" /> Görünüm
          </button>
        </div>
      </header>

      <div className="meet-body">
        <section className="stage">
          {reconnecting && <div className="banner">Yeniden bağlanılıyor…</div>}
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

          {!contentOn && view !== "side" && view !== "content" && renderCameras()}
          {!contentOn && view === "content" && (
            <div style={{ height: "100%", display: "grid", placeItems: "center", color: "#b7c0c9" }}>Paylaşılan içerik yok</div>
          )}
          {!contentOn && view === "side" && (
            <div className="side-layout">
              <div style={{ display: "grid", placeItems: "center", color: "#b7c0c9", fontWeight: 800 }}>Paylaşılan içerik yok</div>
              <div style={{ overflow: "auto", padding: 8, display: "grid", gap: 8, alignContent: "start" }}>
                {admitted.map((person) => (
                  <Tile key={person.id} person={person} stream={streamFor(person)} level={levels[person.id] || 0} self={person.id === you.id} />
                ))}
              </div>
            </div>
          )}

          {contentOn && layout === "content" && renderContent()}
          {contentOn && layout === "side" && (
            <div className="side-layout">
              {renderContent()}
              <div style={{ overflow: "auto", padding: 8, display: "grid", gap: 8 }}>
                {admitted.map((person) => (
                  <Tile key={person.id} person={person} stream={streamFor(person)} level={levels[person.id] || 0} self={person.id === you.id} />
                ))}
              </div>
            </div>
          )}
          {contentOn && layout === "shoulder" && (
            <>
              {renderContent()}
              {teacher && (
                <div className="shoulder-cam">
                  <Tile person={teacher} stream={streamFor(teacher)} level={levels[teacher.id] || 0} self={teacher.id === you.id} />
                </div>
              )}
            </>
          )}
          {contentOn && layout === "background" && (
            <div className="bg-layout">
              {renderContent()}
              {teacher && (
                <div className="bg-speaker">
                  <Tile person={teacher} stream={streamFor(teacher)} level={levels[teacher.id] || 0} self={teacher.id === you.id} />
                </div>
              )}
            </div>
          )}
          {contentOn && !boardVisible && view === "gallery" && layout === "content" && (
            <div className="filmstrip" style={{ position: "absolute", left: 0, right: 0, bottom: 0 }}>
              {admitted.map((person) => (
                <Tile key={person.id} person={person} stream={streamFor(person)} level={levels[person.id] || 0} self={person.id === you.id} />
              ))}
            </div>
          )}

          {boardVisible && (
            <button type="button" className="icon-btn board-close" onClick={() => (isTeacher ? void act({ type: "stage", boardOpen: false }) : setBoardHiddenRev(room.boardRev))}>
              Tahtayı kapat
            </button>
          )}
          {boardVisible && isTeacher && (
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

          {showAnnotate && (
            <DrawBar
              tool={tool}
              color={color}
              width={strokeWidth}
              stamp={stamp}
              canDraw={canDraw}
              teacher={isTeacher}
              onTool={setTool}
              onColor={setColor}
              onWidth={setStrokeWidth}
              onStamp={setStamp}
              onUndo={() => void act({ type: "undo" })}
              onRedo={() => void act({ type: "redo" })}
              onClear={(scope) => void act({ type: "clear", scope })}
              onClose={() => (isTeacher && boardVisible ? void act({ type: "stage", boardOpen: false }) : setBoardHiddenRev(room.boardRev))}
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
              count={quizCount}
              timer={quizTimer}
              onCount={setQuizCount}
              onTimer={setQuizTimer}
              onStart={() => {
                setPanel("none");
                void act({ type: "quizStart", count: quizCount, timer: quizTimer, speedBonus: true });
              }}
              onAnswer={(choice: Choice) => void act({ type: "quizAnswer", choice })}
              onLock={() => void act({ type: "quizLock" })}
              onCorrect={(choice) => void act({ type: "quizCorrect", choice })}
              onNext={() => void act({ type: "quizNext", timer: quizTimer })}
              onFinish={() => void act({ type: "quizFinish" })}
              onDismiss={() => {
                setPanel("none");
                if (isTeacher) void act({ type: "quizDismiss" });
              }}
            />
          )}
        </section>

        {panel === "people" && (
          <aside className="panel">
            <header>
              <h2>Katılımcılar</h2>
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
                    <label style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 12 }}>
                      Kalem
                      <input
                        type="checkbox"
                        checked={person.canDraw}
                        onChange={(e) => void act({ type: "pen", participantId: person.id, enabled: e.target.checked })}
                      />
                    </label>
                  )}
                </div>
              ))}
              {isTeacher && (
                <button type="button" className="btn ghost full" onClick={() => void act({ type: "pen", scope: "none" })}>
                  Tüm kalemleri al
                </button>
              )}
            </div>
          </aside>
        )}

        {panel === "chat" && (
          <aside className="panel">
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

      <footer className="meet-bar">
        <div className="bar-scroll">
          <button type="button" className={`bar-btn ${me?.muted && !ptt ? "hot" : ""}`} onClick={() => void act({ type: "mute", muted: !me?.muted })}>
            <Icon name={me?.muted && !ptt ? "micOff" : "mic"} />
            Ses
          </button>
          <button type="button" className={`bar-btn ${me?.cameraOff ? "hot" : ""}`} onClick={() => void act({ type: "camera", cameraOff: !me?.cameraOff })}>
            <Icon name={me?.cameraOff ? "videoOff" : "video"} />
            Video
          </button>
          <button type="button" className={`bar-btn ${panel === "people" ? "on" : ""}`} onClick={() => setPanel(panel === "people" ? "none" : "people")}>
            <Icon name="people" />
            Katılımcılar
          </button>
          <button type="button" className={`bar-btn ${panel === "chat" ? "on" : ""}`} onClick={() => setPanel(panel === "chat" ? "none" : "chat")}>
            <Icon name="chat" />
            Sohbet
          </button>
          <button type="button" className="bar-btn" onClick={() => setPanel(panel === "react" ? "none" : "react")}>
            <Icon name="react" />
            Tepki
          </button>
          {isTeacher && (
            <button type="button" className={`bar-btn ${screen ? "on" : ""}`} onClick={() => void shareScreen()}>
              <Icon name="share" />
              Paylaş
            </button>
          )}
          <button
            type="button"
            className={`bar-btn ${boardVisible ? "on" : ""}`}
            onClick={() => {
              if (isTeacher) void act({ type: "stage", boardOpen: !room.boardOpen });
              else if (boardVisible) setBoardHiddenRev(room.boardRev);
              else setBoardHiddenRev(null);
            }}
          >
            <Icon name="board" />
            Tahta
          </button>
          {isTeacher && (
            <button type="button" className="bar-btn" onClick={() => setPanel("quizsetup")}>
              <Icon name="quiz" />
              Test
            </button>
          )}
          {!isTeacher && (
            <button type="button" className={`bar-btn ${me?.handRaised ? "on" : ""}`} onClick={() => void act({ type: "hand", raised: !me?.handRaised })}>
              <Icon name="hand" />
              Söz
            </button>
          )}
          <button type="button" className="bar-btn" onClick={() => setPanel(panel === "more" ? "none" : "more")}>
            <Icon name="more" />
            Daha fazla
          </button>
        </div>
        <button type="button" className="bar-btn end" onClick={() => setPanel(panel === "end" ? "none" : "end")}>
          <Icon name="end" />
          Sonlandır
        </button>
      </footer>

      {panel === "react" && (
        <div className="menu" style={{ right: 90, bottom: 78 }}>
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
      )}
      {panel === "more" && (
        <div className="menu" style={{ right: 90, bottom: 78 }}>
          <button type="button" onClick={() => void toggleNoise()}>
            {noiseOn ? "Gürültü engelleyiciyi kapat" : "Gürültü engelleyici"}
          </button>
          <button type="button" onClick={() => void toggleBlur()}>
            {blurOn ? "Arka planı normale al" : "Arka planı bulanıklaştır"}
          </button>
          <button type="button" onClick={() => setCaptionsOn((v) => !v)}>
            {captionsOn ? "Altyazıyı kapat" : "Canlı Türkçe altyazı"}
          </button>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard.writeText(`${window.location.origin}/oda/${room.id}`);
              setToast("Bağlantı kopyalandı.");
              setPanel("none");
            }}
          >
            Bağlantıyı kopyala
          </button>
          {isTeacher && (
            <>
              <button type="button" onClick={() => void act({ type: "lock", locked: !room.locked })}>
                {room.locked ? "Kilidi aç" : "Odayı kilitle"}
              </button>
              <button type="button" onClick={() => void act({ type: "muteAll" })}>
                Tümünü sessize al
              </button>
              <button type="button" onClick={() => void act({ type: "waitingRoom", enabled: !room.waitingRoom })}>
                {room.waitingRoom ? "Bekleme odasını kapat" : "Bekleme odasını aç"}
              </button>
            </>
          )}
        </div>
      )}
      {panel === "view" && (
        <div className="menu" style={{ right: 12, top: 52 }}>
          {(
            [
              ["speaker", "Konuşmacı"],
              ["gallery", "Galeri"],
              ["content", "Yalnızca içerik"],
              ["side", "Yan yana"],
            ] as [ViewMode, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setLocalView(id);
                if (isTeacher) void act({ type: "view", mode: id, force: room.viewForced });
                setPanel("none");
              }}
            >
              {label}
            </button>
          ))}
          {isTeacher && (
            <button type="button" onClick={() => void act({ type: "view", mode: localView, force: !room.viewForced })}>
              {room.viewForced ? "Zorunlu görünümü kaldır" : "Bu görünümü herkese uygula"}
            </button>
          )}
        </div>
      )}
      {panel === "layout" && isTeacher && (
        <div className="menu" style={{ left: "50%", top: 56, transform: "translateX(-50%)" }}>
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
      {panel === "end" && (
        <div className="menu" style={{ right: 8, bottom: 78 }}>
          <button type="button" onClick={() => void leave(false)}>
            Toplantıdan ayrıl
          </button>
          {isTeacher && (
            <button type="button" className="danger" onClick={() => void leave(true)}>
              Herkes için sonlandır
            </button>
          )}
        </div>
      )}

      {toast && (
        <button type="button" className="toast" onClick={() => setToast("")}>
          {toast}
        </button>
      )}
    </div>
  );
}
