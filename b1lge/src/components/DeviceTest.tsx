"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/icons";
import { micLevel } from "@/lib/audio";
import { enableBackgroundBlur, type BlurHandle } from "@/lib/blur";
import {
  deviceLabel,
  isSystemDefault,
  listDevices,
  mediaErrorMessage,
  sinkSupported,
  type DeviceKind,
} from "@/lib/devices";

type Checks = { camera: boolean; mic: boolean; speaker: boolean };

export function DeviceTest({
  stream,
  cameraId,
  micId,
  speakerId,
  camOn,
  micOn,
  tone,
  onCamera,
  onMic,
  onSpeaker,
  onCamOn,
  onMicOn,
  error,
}: {
  stream: MediaStream | null;
  cameraId: string;
  micId: string;
  speakerId: string;
  camOn: boolean;
  micOn: boolean;
  tone: "light" | "dark";
  onCamera: (id: string) => void;
  onMic: (id: string) => void;
  onSpeaker: (id: string) => void;
  onCamOn?: (on: boolean) => void;
  onMicOn?: (on: boolean) => void;
  error?: string;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const blurRef = useRef<BlurHandle | null>(null);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [blurOn, setBlurOn] = useState(false);
  const [level, setLevel] = useState(0);
  const [checks, setChecks] = useState<Checks>({ camera: false, mic: false, speaker: false });
  const [micBusy, setMicBusy] = useState(false);
  const [speakerBusy, setSpeakerBusy] = useState(false);
  const [localError, setLocalError] = useState("");
  const [preview, setPreview] = useState<MediaStream | null>(stream);
  const outputs = sinkSupported();

  useEffect(() => {
    const refresh = () => {
      void listDevices().then(setDevices);
    };
    refresh();
    navigator.mediaDevices?.addEventListener("devicechange", refresh);
    return () => navigator.mediaDevices?.removeEventListener("devicechange", refresh);
  }, [stream]);

  useEffect(() => {
    let stop = () => {};
    if (stream && micOn) stop = micLevel(stream, setLevel);
    else setLevel(0);
    return () => stop();
  }, [stream, micOn]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.srcObject = preview;
    if (preview && camOn) {
      const mark = () => {
        if (video.videoWidth > 0) setChecks((prev) => ({ ...prev, camera: true }));
      };
      video.addEventListener("loadeddata", mark);
      void video.play().then(mark).catch(() => undefined);
      return () => video.removeEventListener("loadeddata", mark);
    }
    return undefined;
  }, [preview, camOn]);

  useEffect(() => {
    let cancelled = false;
    async function applyBlur() {
      blurRef.current?.stop();
      blurRef.current = null;
      if (!blurOn || !stream || !camOn) {
        setPreview(stream);
        return;
      }
      try {
        const handle = await enableBackgroundBlur(stream);
        if (cancelled) {
          handle.stop();
          return;
        }
        blurRef.current = handle;
        setPreview(handle.stream);
      } catch (err) {
        if (!cancelled) {
          setBlurOn(false);
          setPreview(stream);
          setLocalError(err instanceof Error ? err.message : "Arka plan bulanıklaştırılamadı.");
        }
      }
    }
    void applyBlur();
    return () => {
      cancelled = true;
      blurRef.current?.stop();
      blurRef.current = null;
    };
  }, [blurOn, stream, camOn, cameraId]);

  async function playOnSpeaker(node: HTMLMediaElement) {
    const media = node as HTMLMediaElement & { setSinkId?: (id: string) => Promise<void> };
    if (speakerId && media.setSinkId) await media.setSinkId(speakerId);
    await media.play();
  }

  async function testMic() {
    const track = stream?.getAudioTracks()[0];
    if (!track) {
      setLocalError("Mikrofon açılamadı. İzinleri kontrol edin.");
      return;
    }
    if (typeof MediaRecorder === "undefined") {
      setLocalError("Bu tarayıcı mikrofon kaydını desteklemiyor.");
      return;
    }
    setMicBusy(true);
    setLocalError("");
    const chunks: BlobPart[] = [];
    const recorder = new MediaRecorder(new MediaStream([track]));
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    };
    const stopped = new Promise<void>((resolve) => {
      recorder.onstop = () => resolve();
    });
    try {
      recorder.start();
      await new Promise((resolve) => window.setTimeout(resolve, 5000));
      if (recorder.state !== "inactive") recorder.stop();
      await stopped;
      const blob = new Blob(chunks, { type: recorder.mimeType || "audio/webm" });
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      try {
        await playOnSpeaker(audio);
        await new Promise<void>((resolve) => {
          audio.onended = () => resolve();
          window.setTimeout(resolve, 8000);
        });
        setChecks((prev) => ({ ...prev, mic: true }));
      } finally {
        audio.pause();
        URL.revokeObjectURL(url);
      }
    } catch (err) {
      setLocalError(mediaErrorMessage(err));
    } finally {
      setMicBusy(false);
    }
  }

  async function testSpeaker() {
    setSpeakerBusy(true);
    setLocalError("");
    const context = new AudioContext();
    try {
      if (context.state === "suspended") await context.resume();
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const dest = context.createMediaStreamDestination();
      oscillator.frequency.value = 880;
      gain.gain.value = 0.08;
      oscillator.connect(gain);
      gain.connect(dest);
      const audio = new Audio();
      audio.srcObject = dest.stream;
      oscillator.start();
      await playOnSpeaker(audio);
      await new Promise((resolve) => window.setTimeout(resolve, 700));
      oscillator.stop();
      audio.pause();
      setChecks((prev) => ({ ...prev, speaker: true }));
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : "Hoparlör testi çalınamadı.");
    } finally {
      void context.close();
      setSpeakerBusy(false);
    }
  }

  const cameras = devices.filter((device) => device.kind === "videoinput");
  const mics = devices.filter((device) => device.kind === "audioinput");
  const speakers = devices.filter((device) => device.kind === "audiooutput");

  function options(list: MediaDeviceInfo[], fallback: string) {
    return list.map((device) => (
      <option key={device.deviceId || device.label} value={device.deviceId}>
        {deviceLabel(device, fallback)}
        {isSystemDefault(device) ? " — Sistem varsayılanı" : ""}
      </option>
    ));
  }

  return (
    <div className={`device-test ${tone}`}>
      <div className="device-preview">
        <video ref={videoRef} autoPlay muted playsInline />
        {!camOn && <div className="preview-off">Kamera kapalı</div>}
      </div>
      <label className="field">
        Kamera
        <select className="inp" value={cameraId} onChange={(event) => onCamera(event.target.value)}>
          <option value="">Sistem varsayılanı</option>
          {options(cameras, "Kamera")}
        </select>
      </label>
      <div className="device-row">
        {onCamOn && (
          <button type="button" className={`btn ${camOn ? "" : "off"}`} onClick={() => onCamOn(!camOn)}>
            <Icon name={camOn ? "video" : "videoOff"} /> {camOn ? "Kamerayı kapat" : "Kamerayı aç"}
          </button>
        )}
        <button type="button" className={`btn ${blurOn ? "on" : ""}`} onClick={() => setBlurOn((value) => !value)}>
          <Icon name="blur" /> Arka planı bulanıklaştır
        </button>
      </div>
      <label className="field">
        Mikrofon
        <select className="inp" value={micId} onChange={(event) => onMic(event.target.value)}>
          <option value="">Sistem varsayılanı</option>
          {options(mics, "Mikrofon")}
        </select>
      </label>
      <div className="meter" aria-label="Mikrofon düzeyi">
        <span style={{ width: `${Math.round((micOn ? level : 0) * 100)}%` }} />
      </div>
      <div className="device-row">
        {onMicOn && (
          <button type="button" className={`btn ${micOn ? "" : "off"}`} onClick={() => onMicOn(!micOn)}>
            <Icon name={micOn ? "mic" : "micOff"} /> {micOn ? "Sesi kapat" : "Sesi aç"}
          </button>
        )}
        <button type="button" className="btn" disabled={micBusy || !micOn} onClick={() => void testMic()}>
          {micBusy ? "Kaydediliyor…" : "Mikrofonu test et"}
        </button>
      </div>
      {outputs && (
        <label className="field">
          Hoparlör
          <select className="inp" value={speakerId} onChange={(event) => onSpeaker(event.target.value)}>
            <option value="">Sistem varsayılanı</option>
            {options(speakers, "Hoparlör")}
          </select>
        </label>
      )}
      <button type="button" className="btn" disabled={speakerBusy} onClick={() => void testSpeaker()}>
        {speakerBusy ? "Çalıyor…" : "Hoparlörü test et"}
      </button>
      <ul className="device-checks">
        <li className={checks.camera ? "ok" : ""}>Kamera {checks.camera ? "✓" : ""}</li>
        <li className={checks.mic ? "ok" : ""}>Mikrofon {checks.mic ? "✓" : ""}</li>
        <li className={checks.speaker ? "ok" : ""}>Hoparlör {checks.speaker ? "✓" : ""}</li>
      </ul>
      {(error || localError) && <p className="err">{error || localError}</p>}
    </div>
  );
}

export function DeviceMenu({
  kind,
  devices,
  currentId,
  level,
  onPick,
  onTest,
}: {
  kind: DeviceKind;
  devices: MediaDeviceInfo[];
  currentId: string;
  level?: number;
  onPick: (id: string) => void;
  onTest: () => void;
}) {
  const fallback = kind === "camera" ? "Kamera" : kind === "mic" ? "Mikrofon" : "Hoparlör";
  const selected = currentId || devices.find(isSystemDefault)?.deviceId || devices[0]?.deviceId || "";
  return (
    <div className="device-menu">
      {devices.map((device) => (
        <button
          key={device.deviceId || device.label}
          type="button"
          className={selected === device.deviceId ? "on" : ""}
          onClick={() => onPick(isSystemDefault(device) ? "" : device.deviceId)}
        >
          <span>
            {deviceLabel(device, fallback)}
            {isSystemDefault(device) && <small>Sistem varsayılanı</small>}
          </span>
          {selected === device.deviceId && <b>✓</b>}
        </button>
      ))}
      {kind === "mic" && (
        <div className="meter device-meter" aria-label="Mikrofon düzeyi">
          <span style={{ width: `${Math.round((level || 0) * 100)}%` }} />
        </div>
      )}
      <button type="button" className="device-test-link" onClick={onTest}>
        Cihazları test et
      </button>
    </div>
  );
}
