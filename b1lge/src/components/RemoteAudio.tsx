"use client";

import { useEffect, useRef } from "react";

export function RemoteAudio({
  stream,
  onBlocked,
}: {
  stream: MediaStream | null;
  onBlocked: () => void;
}) {
  const ref = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.srcObject = stream;
    el.muted = false;
    el.volume = 1;
    if (!stream || stream.getAudioTracks().length === 0) return;
    let cancelled = false;
    const tracks = stream.getAudioTracks();
    for (const track of tracks) track.enabled = true;
    const play = () => {
      if (cancelled) return;
      el.muted = false;
      void el.play().catch(() => {
        if (!cancelled) onBlocked();
      });
    };
    play();
    el.addEventListener("loadedmetadata", play);
    el.addEventListener("canplay", play);
    for (const track of tracks) track.addEventListener("unmute", play);
    return () => {
      cancelled = true;
      el.removeEventListener("loadedmetadata", play);
      el.removeEventListener("canplay", play);
      for (const track of tracks) track.removeEventListener("unmute", play);
    };
  }, [stream, onBlocked]);

  return <audio ref={ref} autoPlay playsInline className="remote-audio" />;
}

export function playAllRemoteAudio() {
  document.querySelectorAll<HTMLAudioElement>("audio.remote-audio").forEach((el) => {
    el.muted = false;
    void el.play().catch(() => undefined);
  });
}
