"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { Logo } from "@/components/Logo";
import { Icon } from "@/components/icons";
import { micLevel, unlockAudio } from "@/lib/audio";

export type JoinChoice = {
  name: string;
  pin: string;
  micOn: boolean;
  camOn: boolean;
  stream: MediaStream | null;
  cameraId: string;
  micId: string;
  speakerId: string;
};

export function PreJoin({
  title,
  hasPin,
  locked,
  accountName,
  defaultName,
  defaultMicOn = false,
  error,
  busy,
  onJoin,
  onRetry,
  onAccountLogin,
}: {
  title: string;
  hasPin: boolean;
  locked: boolean;
  accountName: string | null;
  defaultName: string;
  defaultMicOn?: boolean;
  error: string;
  busy: boolean;
  onJoin: (choice: JoinChoice) => void;
  onRetry?: () => void;
  onAccountLogin?: () => void;
}) {
  const [name, setName] = useState(accountName || defaultName || "Katılımcı");
  const [pin, setPin] = useState("");
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [cameraId, setCameraId] = useState("");
  const [micId, setMicId] = useState("");
  const [speakerId, setSpeakerId] = useState("");
  const [micOn, setMicOn] = useState(defaultMicOn);
  const [camOn, setCamOn] = useState(true);
  const [level, setLevel] = useState(0);
  const [localError, setLocalError] = useState("");
  const [stream, setStream] = useState<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const handed = useRef(false);

  useEffect(() => {
    const saved = localStorage.getItem("61lge-name");
    if (accountName) setName(accountName);
    else if (saved) setName(saved);
    else if (defaultName) setName(defaultName);
  }, [accountName, defaultName]);

  useEffect(() => {
    let stop = () => {};
    let cancelled = false;
    async function start() {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      try {
        const next = await navigator.mediaDevices.getUserMedia({
          video: {
            deviceId: cameraId ? { exact: cameraId } : undefined,
            width: { ideal: 1280 },
            height: { ideal: 720 },
            frameRate: { ideal: 24 },
          },
          audio: {
            deviceId: micId ? { exact: micId } : undefined,
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        if (cancelled) {
          next.getTracks().forEach((track) => track.stop());
          return;
        }
        next.getAudioTracks().forEach((track) => {
          track.enabled = micOn;
        });
        next.getVideoTracks().forEach((track) => {
          track.enabled = camOn;
        });
        streamRef.current = next;
        setStream(next);
        setDevices(await navigator.mediaDevices.enumerateDevices());
        stop = micLevel(next, setLevel);
        setLocalError("");
      } catch {
        setLocalError("Kamera veya mikrofon açılamadı. İzinleri kontrol edin; yalnızca sesle de katılabilirsiniz.");
        try {
          const audioOnly = await navigator.mediaDevices.getUserMedia({
            audio: { deviceId: micId ? { exact: micId } : undefined, echoCancellation: true },
          });
          if (cancelled) {
            audioOnly.getTracks().forEach((track) => track.stop());
            return;
          }
          streamRef.current = audioOnly;
          setStream(audioOnly);
          setCamOn(false);
          setDevices(await navigator.mediaDevices.enumerateDevices());
          stop = micLevel(audioOnly, setLevel);
        } catch {
          setStream(null);
        }
      }
    }
    void start();
    return () => {
      cancelled = true;
      stop();
      if (!handed.current) streamRef.current?.getTracks().forEach((track) => track.stop());
    };
    // micOn/camOn applied below without restarting devices
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cameraId, micId]);

  useEffect(() => {
    stream?.getAudioTracks().forEach((track) => {
      track.enabled = micOn;
    });
    stream?.getVideoTracks().forEach((track) => {
      track.enabled = camOn;
    });
  }, [stream, micOn, camOn]);

  useEffect(() => {
    if (videoRef.current) videoRef.current.srcObject = stream;
    const video = videoRef.current as (HTMLVideoElement & { setSinkId?: (id: string) => Promise<void> }) | null;
    if (video && speakerId && video.setSinkId) void video.setSinkId(speakerId).catch(() => undefined);
  }, [stream, speakerId, camOn]);

  function submit(event: FormEvent) {
    event.preventDefault();
    handed.current = true;
    void unlockAudio();
    localStorage.setItem("61lge-name", name);
    onJoin({
      name,
      pin,
      micOn,
      camOn,
      stream: streamRef.current,
      cameraId,
      micId,
      speakerId,
    });
  }

  const cameras = devices.filter((d) => d.kind === "videoinput");
  const mics = devices.filter((d) => d.kind === "audioinput");
  const speakers = devices.filter((d) => d.kind === "audiooutput");

  return (
    <main className="prejoin">
      <header className="prejoin-top">
        <Logo compact />
        <span className="muted">
          {title}
        </span>
      </header>
      <div className="prejoin-grid">
        <div className="preview-wrap">
          <video ref={videoRef} autoPlay muted playsInline />
          {!camOn && <div className="preview-off">Kamera kapalı</div>}
          <div className="pre-toggles">
            <button type="button" className={`round-toggle ${micOn ? "" : "off"}`} aria-label={micOn ? "Sesi kapat" : "Sesi aç"} onClick={() => setMicOn((v) => !v)}>
              <Icon name={micOn ? "mic" : "micOff"} />
            </button>
            <button type="button" className={`round-toggle ${camOn ? "" : "off"}`} aria-label={camOn ? "Kamerayı kapat" : "Kamerayı aç"} onClick={() => setCamOn((v) => !v)}>
              <Icon name={camOn ? "video" : "videoOff"} />
            </button>
          </div>
        </div>
        <form className="pre-card" onSubmit={submit}>
          <h1>Derse katıl</h1>
          <p className="muted">Kamera ve mikrofonu kontrol edip katılın.</p>
          <label className="field">
            Görünen ad
            <input className="inp" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} required readOnly={Boolean(accountName)} />
          </label>
          {hasPin && (
            <label className="field">
              Oda şifresi
              <input className="inp" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 8))} inputMode="numeric" />
            </label>
          )}
          <label className="field">
            Kamera
            <select className="inp" value={cameraId} onChange={(e) => setCameraId(e.target.value)}>
              <option value="">Varsayılan</option>
              {cameras.map((d) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label || "Kamera"}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            Mikrofon
            <select className="inp" value={micId} onChange={(e) => setMicId(e.target.value)}>
              <option value="">Varsayılan</option>
              {mics.map((d) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label || "Mikrofon"}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            Hoparlör
            <select className="inp" value={speakerId} onChange={(e) => setSpeakerId(e.target.value)}>
              <option value="">Varsayılan</option>
              {speakers.map((d) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label || "Hoparlör"}
                </option>
              ))}
            </select>
          </label>
          <div className="field">
            Mikrofon düzeyi
            <div className="meter">
              <span style={{ width: `${Math.round((micOn ? level : 0) * 100)}%` }} />
            </div>
          </div>
          {locked && <p className="err">Oda kilitli. Yeni girişler kapalı.</p>}
          {(error || localError) && <p className="err">{error || localError}</p>}
          <button className="join-btn" disabled={busy || locked}>
            {busy ? "Bağlanıyor…" : "Katıl"}
          </button>
          {onAccountLogin && (
            <button type="button" className="btn full pre-account" onClick={onAccountLogin}>
              kukulhoca hesabıyla gir
            </button>
          )}
          {(error || localError) && onRetry && (
            <button type="button" className="btn full" onClick={onRetry}>
              Tekrar dene
            </button>
          )}
        </form>
      </div>
    </main>
  );
}
