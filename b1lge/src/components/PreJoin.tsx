"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { DeviceTest } from "@/components/DeviceTest";
import { Logo } from "@/components/Logo";
import { unlockAudio } from "@/lib/audio";
import {
  audioConstraints,
  listDevices,
  mediaErrorMessage,
  readDeviceId,
  videoConstraints,
  writeDeviceId,
} from "@/lib/devices";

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
  const [cameraId, setCameraId] = useState("");
  const [micId, setMicId] = useState("");
  const [speakerId, setSpeakerId] = useState("");
  const [micOn, setMicOn] = useState(defaultMicOn);
  const [camOn, setCamOn] = useState(true);
  const [localError, setLocalError] = useState("");
  const [stream, setStream] = useState<MediaStream | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const handed = useRef(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem("61lge-name");
    if (accountName) setName(accountName);
    else if (saved) setName(saved);
    else if (defaultName) setName(defaultName);
    setCameraId(readDeviceId("camera"));
    setMicId(readDeviceId("mic"));
    setSpeakerId(readDeviceId("speaker"));
    setReady(true);
  }, [accountName, defaultName]);

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    async function start() {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      try {
        const next = await navigator.mediaDevices.getUserMedia({
          video: camOn ? videoConstraints(cameraId) : false,
          audio: audioConstraints(micId),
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
        setLocalError("");
        await listDevices();
      } catch (err) {
        setLocalError(mediaErrorMessage(err));
        try {
          const audioOnly = await navigator.mediaDevices.getUserMedia({
            audio: audioConstraints(micId),
          });
          if (cancelled) {
            audioOnly.getTracks().forEach((track) => track.stop());
            return;
          }
          streamRef.current = audioOnly;
          setStream(audioOnly);
          setCamOn(false);
        } catch (audioErr) {
          setStream(null);
          setLocalError(mediaErrorMessage(audioErr));
        }
      }
    }
    void start();
    const onChange = () => {
      void listDevices().then((devices) => {
        if (cameraId && !devices.some((device) => device.kind === "videoinput" && device.deviceId === cameraId)) {
          writeDeviceId("camera", "");
          setCameraId("");
        }
        if (micId && !devices.some((device) => device.kind === "audioinput" && device.deviceId === micId)) {
          writeDeviceId("mic", "");
          setMicId("");
        }
      });
    };
    navigator.mediaDevices?.addEventListener("devicechange", onChange);
    return () => {
      cancelled = true;
      navigator.mediaDevices?.removeEventListener("devicechange", onChange);
      if (!handed.current) streamRef.current?.getTracks().forEach((track) => track.stop());
    };
    // micOn/camOn applied below without restarting devices, except camera reopen when turning camera back on
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cameraId, micId, ready, camOn]);

  useEffect(() => {
    stream?.getAudioTracks().forEach((track) => {
      track.enabled = micOn;
    });
    stream?.getVideoTracks().forEach((track) => {
      track.enabled = camOn;
    });
  }, [stream, micOn, camOn]);

  function submit(event: FormEvent) {
    event.preventDefault();
    handed.current = true;
    void unlockAudio();
    localStorage.setItem("61lge-name", name);
    writeDeviceId("camera", cameraId);
    writeDeviceId("mic", micId);
    writeDeviceId("speaker", speakerId);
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

  return (
    <main className="prejoin">
      <header className="prejoin-top">
        <Logo compact />
        <span className="muted">{title}</span>
      </header>
      <div className="prejoin-grid">
        <form className="pre-card device-card" onSubmit={submit}>
          <h1>Cihazları test et</h1>
          <p className="muted">Kamera, mikrofon ve hoparlörü kontrol edip derse katılın.</p>
          <DeviceTest
            stream={stream}
            cameraId={cameraId}
            micId={micId}
            speakerId={speakerId}
            camOn={camOn}
            micOn={micOn}
            tone="light"
            error={localError}
            onCamera={(id) => {
              writeDeviceId("camera", id);
              setCameraId(id);
            }}
            onMic={(id) => {
              writeDeviceId("mic", id);
              setMicId(id);
            }}
            onSpeaker={(id) => {
              writeDeviceId("speaker", id);
              setSpeakerId(id);
            }}
            onCamOn={setCamOn}
            onMicOn={setMicOn}
          />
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
          {locked && <p className="err">Oda kilitli. Yeni girişler kapalı.</p>}
          {error && <p className="err">{error}</p>}
          <button className="join-btn" disabled={busy || locked}>
            {busy ? "Bağlanıyor…" : "Derse katıl"}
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
