type ProxyResult = {
  sessionDescription?: { type: string; sdp: string };
  requiresImmediateRenegotiation?: boolean;
  tracks?: { mid?: string; trackName?: string; errorCode?: string }[];
  errorDescription?: string;
};

async function proxy(roomId: string, path: string, method: string, payload?: unknown): Promise<ProxyResult> {
  const res = await fetch("/api/realtime/proxy", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ roomId, path, method, payload }),
  });
  const data = (await res.json()) as ProxyResult & { error?: string };
  if (!res.ok) throw new Error(data.error || data.errorDescription || "SFU isteği başarısız.");
  return data;
}

async function waitForIce(pc: RTCPeerConnection) {
  if (pc.iceGatheringState === "complete") return;
  await new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, 1500);
    pc.addEventListener("icegatheringstatechange", () => {
      if (pc.iceGatheringState === "complete") {
        clearTimeout(timer);
        resolve();
      }
    });
  });
}

export async function connectPublisher(options: {
  roomId: string;
  stream: MediaStream;
  screen?: MediaStream | null;
  iceServers: RTCIceServer[];
  onRemote: (track: MediaStreamTrack, mid: string) => void;
}): Promise<{ pc: RTCPeerConnection; sessionId: string; tracks: Record<string, string> }> {
  const sessionRes = await fetch("/api/realtime/session", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ roomId: options.roomId }),
  });
  const sessionData = (await sessionRes.json()) as { sessionId?: string; error?: string };
  if (!sessionRes.ok || !sessionData.sessionId) throw new Error(sessionData.error || "Oturum açılamadı.");

  const pc = new RTCPeerConnection({ iceServers: options.iceServers });
  pc.addEventListener("track", (event) => {
    const mid = event.transceiver.mid || "";
    options.onRemote(event.track, mid);
  });

  const tracks: Record<string, string> = {};
  const named: { track: MediaStreamTrack; trackName: string }[] = [];

  const add = (track: MediaStreamTrack | undefined, trackName: string) => {
    if (!track) return;
    pc.addTransceiver(track, { direction: "sendonly" });
    tracks[trackName] = trackName;
    named.push({ track, trackName });
  };

  add(options.stream.getVideoTracks()[0], "camera");
  add(options.stream.getAudioTracks()[0], "mic");
  add(options.screen?.getVideoTracks()[0], "screen");
  add(options.screen?.getAudioTracks()[0], "screenAudio");

  const offer = await pc.createOffer();
  await pc.setLocalDescription(offer);
  await waitForIce(pc);

  const payloadTracks = pc
    .getTransceivers()
    .filter((item) => item.mid && item.sender.track)
    .map((item) => ({
      location: "local",
      mid: item.mid,
      trackName: named.find((entry) => entry.track === item.sender.track)?.trackName || "camera",
    }));

  const answer = await proxy(options.roomId, `/sessions/${sessionData.sessionId}/tracks/new`, "POST", {
    sessionDescription: pc.localDescription,
    tracks: payloadTracks,
  });
  if (answer.sessionDescription) {
    await pc.setRemoteDescription(answer.sessionDescription as RTCSessionDescriptionInit);
  }

  return { pc, sessionId: sessionData.sessionId, tracks };
}

export async function subscribeTracks(options: {
  roomId: string;
  sessionId: string;
  pc: RTCPeerConnection;
  remote: { sessionId: string; trackName: string }[];
}): Promise<void> {
  if (options.remote.length === 0) return;
  const offer = await proxy(options.roomId, `/sessions/${options.sessionId}/tracks/new`, "POST", {
    tracks: options.remote.map((item) => ({
      location: "remote",
      sessionId: item.sessionId,
      trackName: item.trackName,
    })),
  });
  if (!offer.sessionDescription) return;
  await options.pc.setRemoteDescription(offer.sessionDescription as RTCSessionDescriptionInit);
  const answer = await options.pc.createAnswer();
  await options.pc.setLocalDescription(answer);
  await waitForIce(options.pc);
  await proxy(options.roomId, `/sessions/${options.sessionId}/renegotiate`, "PUT", {
    sessionDescription: options.pc.localDescription,
  });
}
