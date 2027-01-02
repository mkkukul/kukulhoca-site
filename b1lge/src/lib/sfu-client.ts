type ProxyResult = {
  sessionDescription?: { type: string; sdp: string };
  requiresImmediateRenegotiation?: boolean;
  tracks?: { mid?: string; trackName?: string; sessionId?: string; errorCode?: string }[];
  errorDescription?: string;
  error?: string;
  code?: string;
};

export type RemoteMedia = {
  sessionId: string;
  trackName: string;
  track: MediaStreamTrack;
  stream: MediaStream;
};

export type SfuHttp = { status: number; error: string; path: string };

let lastHttp: SfuHttp = { status: 0, error: "", path: "" };

export function lastSfuHttp(): SfuHttp {
  return { ...lastHttp };
}

export function noteSfuHttp(status: number, error: string, path: string) {
  lastHttp = { status, error, path };
}

async function proxy(roomId: string, path: string, method: string, payload?: unknown, allowTrackErrors = false): Promise<ProxyResult> {
  const res = await fetch("/api/realtime/proxy", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ roomId, path, method, payload }),
  });
  const data = (await res.json().catch(() => ({}))) as ProxyResult & { errorCode?: string };
  const trackError = allowTrackErrors ? undefined : data.tracks?.find((track) => track.errorCode);
  const failed = !res.ok || Boolean(data.errorCode) || Boolean(trackError);
  noteSfuHttp(
    res.status,
    failed ? data.error || data.errorDescription || data.errorCode || trackError?.errorCode || "SFU isteği başarısız." : "",
    path,
  );
  if (failed) {
    const err = new Error(data.error || data.errorDescription || trackError?.errorCode || "SFU isteği başarısız.") as Error & {
      code?: string;
      status?: number;
    };
    err.code = data.code || data.errorCode || trackError?.errorCode || (res.status === 410 ? "session_error" : undefined);
    err.status = res.status;
    throw err;
  }
  return data;
}

function localDescription(pc: RTCPeerConnection) {
  const local = pc.localDescription;
  if (!local?.sdp) throw new Error("Yerel medya açıklaması hazır değil.");
  return { type: local.type, sdp: local.sdp };
}

function candidateCount(pc: RTCPeerConnection) {
  const sdp = pc.localDescription?.sdp || "";
  return (sdp.match(/^a=candidate:/gm) || []).length;
}

function hasRelayCandidate(pc: RTCPeerConnection) {
  const sdp = pc.localDescription?.sdp || "";
  return sdp.includes(" typ relay ");
}

async function waitForIce(pc: RTCPeerConnection, needRelay = false) {
  const started = Date.now();
  let lastCandidate = Date.now();
  const enough = () => {
    if (pc.iceGatheringState === "complete") return true;
    if (candidateCount(pc) === 0) return false;
    if (needRelay && !hasRelayCandidate(pc)) return false;
    return Date.now() - lastCandidate >= 300 && Date.now() - started >= 250;
  };
  if (!enough()) {
    await new Promise<void>((resolve) => {
      const finish = () => {
        clearTimeout(timer);
        clearInterval(idle);
        pc.removeEventListener("icegatheringstatechange", check);
        pc.removeEventListener("icecandidate", onCandidate);
        resolve();
      };
      const check = () => {
        if (enough()) finish();
      };
      const onCandidate = (event: RTCPeerConnectionIceEvent) => {
        if (event.candidate) lastCandidate = Date.now();
        check();
      };
      const timer = setTimeout(finish, needRelay ? 5000 : 2800);
      const idle = setInterval(check, 100);
      pc.addEventListener("icegatheringstatechange", check);
      pc.addEventListener("icecandidate", onCandidate);
    });
  }
  if (needRelay && !hasRelayCandidate(pc)) throw new Error("TURN adayı toplanamadı.");
  if (candidateCount(pc) === 0) throw new Error("ICE adayı toplanamadı.");
}

async function waitForConnected(pc: RTCPeerConnection, ms: number) {
  if (pc.connectionState === "connected") return;
  if (pc.connectionState === "failed" || pc.connectionState === "closed") {
    throw new Error("Medya bağlantısı kurulamadı.");
  }
  await new Promise<void>((resolve, reject) => {
    const finish = (error?: Error) => {
      clearTimeout(timer);
      pc.removeEventListener("connectionstatechange", check);
      if (error) reject(error);
      else resolve();
    };
    const check = () => {
      if (pc.connectionState === "connected") finish();
      else if (pc.connectionState === "failed" || pc.connectionState === "closed") {
        finish(new Error("Medya bağlantısı kurulamadı."));
      }
    };
    const timer = setTimeout(() => finish(new Error("Medya bağlantısı zaman aşımına uğradı.")), ms);
    pc.addEventListener("connectionstatechange", check);
  });
}

export class RoomConnection {
  sessionId: string | null = null;
  pc: RTCPeerConnection | null = null;
  remotes = new Map<string, RemoteMedia>();
  onChange: () => void = () => {};
  onState: (state: RTCPeerConnectionState) => void = () => {};
  private roomId = "";
  private gen = 0;
  private pending = new Map<string, { sessionId: string; trackName: string }>();
  private subscribed = new Set<string>();
  private localNames = new Map<MediaStreamTrack, string>();
  private published: Record<string, string> = {};
  private screenMids: string[] = [];
  private unmatched: RTCTrackEvent[] = [];
  private busy: Promise<void> = Promise.resolve();

  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = this.busy.then(task, task);
    this.busy = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  private midKey(mid: string | number | null | undefined) {
    if (mid === null || mid === undefined || mid === "") return "";
    return String(mid);
  }

  private attachRemote(event: RTCTrackEvent) {
    const mid = this.midKey(event.transceiver.mid);
    const meta = mid ? this.pending.get(mid) : undefined;
    if (!meta) {
      this.unmatched.push(event);
      return;
    }
    const key = this.remoteKey(meta.sessionId, meta.trackName);
    event.track.enabled = true;
    const stream = new MediaStream([event.track]);
    this.remotes.set(key, {
      sessionId: meta.sessionId,
      trackName: meta.trackName,
      track: event.track,
      stream,
    });
    event.track.addEventListener("ended", () => {
      this.remotes.delete(key);
      this.subscribed.delete(key);
      this.onChange();
    });
    this.onChange();
  }

  private flushUnmatched() {
    const waiting = this.unmatched;
    this.unmatched = [];
    for (const event of waiting) this.attachRemote(event);
    const pc = this.pc;
    if (!pc) return;
    for (const transceiver of pc.getTransceivers()) {
      const mid = this.midKey(transceiver.mid);
      const track = transceiver.receiver.track;
      if (!mid || !track || track.readyState === "ended") continue;
      if (!this.pending.has(mid)) continue;
      const meta = this.pending.get(mid)!;
      if (this.remotes.has(this.remoteKey(meta.sessionId, meta.trackName))) continue;
      this.attachRemote({ track, transceiver } as RTCTrackEvent);
    }
  }

  remoteKey(sessionId: string, trackName: string) {
    return `${sessionId}:${trackName}`;
  }

  async connect(options: {
    roomId: string;
    stream: MediaStream | null;
    screen?: MediaStream | null;
    iceServers: RTCIceServer[];
    iceTransportPolicy?: RTCIceTransportPolicy;
  }): Promise<Record<string, string>> {
    const gen = ++this.gen;
    this.closePc();
    this.roomId = options.roomId;
    this.subscribed.clear();
    this.pending.clear();
    this.remotes.clear();
    this.localNames.clear();
    this.published = {};
    this.screenMids = [];
    this.unmatched = [];

    if (!Array.isArray(options.iceServers) || options.iceServers.length === 0) {
      throw new Error("ICE sunucuları alınamadı.");
    }

    const pc = new RTCPeerConnection({
      iceServers: options.iceServers,
      iceTransportPolicy: options.iceTransportPolicy || "all",
    });
    this.pc = pc;
    pc.addEventListener("connectionstatechange", () => this.onState(pc.connectionState));
    pc.addEventListener("track", (event) => this.attachRemote(event));

    const tracks: Record<string, string> = {};
    const named: { track: MediaStreamTrack; trackName: string }[] = [];
    const add = (track: MediaStreamTrack | undefined, trackName: string) => {
      if (!track) return;
      pc.addTransceiver(track, { direction: "sendonly" });
      tracks[trackName] = trackName;
      named.push({ track, trackName });
      this.localNames.set(track, trackName);
    };
    add(options.stream?.getVideoTracks()[0], "camera");
    add(options.stream?.getAudioTracks()[0], "mic");
    add(options.screen?.getVideoTracks()[0], "screen");
    add(options.screen?.getAudioTracks()[0], "screenAudio");

    if (named.length === 0) {
      pc.addTransceiver("audio", { direction: "recvonly" });
    }

    await this.enqueue(async () => {
      if (gen !== this.gen || this.pc !== pc) throw new Error("Bağlantı yenilendi.");
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await waitForIce(pc, options.iceTransportPolicy === "relay");
      if (gen !== this.gen) {
        pc.close();
        throw new Error("Bağlantı yenilendi.");
      }

      const sessionRes = await fetch("/api/realtime/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roomId: options.roomId }),
      });
      const sessionData = (await sessionRes.json().catch(() => ({}))) as { sessionId?: string; error?: string };
      noteSfuHttp(sessionRes.status, sessionRes.ok && sessionData.sessionId ? "" : sessionData.error || "Oturum açılamadı.", "/api/realtime/session");
      if (!sessionRes.ok || !sessionData.sessionId) throw new Error(sessionData.error || "Oturum açılamadı.");
      if (gen !== this.gen) throw new Error("Bağlantı yenilendi.");
      this.sessionId = sessionData.sessionId;

      const payloadTracks = pc
        .getTransceivers()
        .filter((item) => this.midKey(item.mid) && item.sender.track)
        .map((item) => ({
          location: "local",
          mid: this.midKey(item.mid),
          trackName: named.find((entry) => entry.track === item.sender.track)?.trackName || "camera",
        }));

      if (payloadTracks.length > 0) {
        const answer = await proxy(options.roomId, `/sessions/${sessionData.sessionId}/tracks/new`, "POST", {
          sessionDescription: localDescription(pc),
          tracks: payloadTracks,
        });
        if (gen !== this.gen) {
          pc.close();
          throw new Error("Bağlantı yenilendi.");
        }
        if (!answer.sessionDescription) throw new Error("SFU yanıtı eksik.");
        await pc.setRemoteDescription(answer.sessionDescription as RTCSessionDescriptionInit);
        await waitForConnected(pc, 10000);
      }
    });

    this.published = { ...tracks };
    if (options.screen) {
      this.screenMids = pc
        .getTransceivers()
        .filter((item) => {
          const name = item.sender.track ? this.localNames.get(item.sender.track) : undefined;
          return name === "screen" || name === "screenAudio";
        })
        .map((item) => this.midKey(item.mid))
        .filter(Boolean);
    }
    return { ...this.published };
  }

  publishedTracks() {
    return { ...this.published };
  }

  async setScreen(screen: MediaStream | null): Promise<Record<string, string>> {
    const pc = this.pc;
    const sessionId = this.sessionId;
    const gen = this.gen;
    if (!pc || !sessionId) return { ...this.published };

    return this.enqueue(async () => {
      if (gen !== this.gen || this.pc !== pc || this.sessionId !== sessionId) return { ...this.published };

      if (this.screenMids.length > 0) {
        await proxy(this.roomId, `/sessions/${sessionId}/tracks/close`, "PUT", {
          tracks: this.screenMids.map((mid) => ({ mid })),
          force: true,
        }).catch(() => undefined);
        for (const sender of pc.getSenders()) {
          const name = sender.track ? this.localNames.get(sender.track) : undefined;
          if (name === "screen" || name === "screenAudio") {
            if (sender.track) this.localNames.delete(sender.track);
            await sender.replaceTrack(null).catch(() => undefined);
          }
        }
        this.screenMids = [];
        delete this.published.screen;
        delete this.published.screenAudio;
      }

      const video = screen?.getVideoTracks()[0];
      if (!video) return { ...this.published };

      const named: { track: MediaStreamTrack; trackName: string }[] = [];
      const add = (track: MediaStreamTrack | undefined, trackName: string) => {
        if (!track) return;
        pc.addTransceiver(track, { direction: "sendonly" });
        named.push({ track, trackName });
        this.localNames.set(track, trackName);
      };
      add(video, "screen");
      add(screen?.getAudioTracks()[0], "screenAudio");

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await waitForIce(pc, pc.getConfiguration().iceTransportPolicy === "relay");
      if (gen !== this.gen) throw new Error("Bağlantı yenilendi.");

      const payloadTracks = pc
        .getTransceivers()
        .filter((item) => this.midKey(item.mid) && item.sender.track && named.some((entry) => entry.track === item.sender.track))
        .map((item) => ({
          location: "local",
          mid: this.midKey(item.mid),
          trackName: named.find((entry) => entry.track === item.sender.track)?.trackName || "screen",
        }));
      if (payloadTracks.length === 0) return { ...this.published };

      const answer = await proxy(this.roomId, `/sessions/${sessionId}/tracks/new`, "POST", {
        sessionDescription: localDescription(pc),
        tracks: payloadTracks,
      });
      if (answer.sessionDescription) {
        await pc.setRemoteDescription(answer.sessionDescription as RTCSessionDescriptionInit);
      }
      this.screenMids = payloadTracks.map((item) => item.mid);
      for (const item of payloadTracks) this.published[item.trackName] = item.trackName;
      return { ...this.published };
    });
  }

  async subscribe(remote: { sessionId: string; trackName: string }[]): Promise<void> {
    const pc = this.pc;
    const sessionId = this.sessionId;
    if (!pc || !sessionId) return;
    const fresh = remote.filter((item) => {
      const key = this.remoteKey(item.sessionId, item.trackName);
      if (this.subscribed.has(key) || item.sessionId === sessionId) return false;
      this.subscribed.add(key);
      return true;
    });
    if (fresh.length === 0) return;

    try {
      await this.enqueue(async () => {
        if (this.pc !== pc || this.sessionId !== sessionId) throw new Error("Bağlantı yenilendi.");
        const offer = await proxy(
          this.roomId,
          `/sessions/${sessionId}/tracks/new`,
          "POST",
          {
            tracks: fresh.map((item) => ({
              location: "remote",
              sessionId: item.sessionId,
              trackName: item.trackName,
            })),
          },
          true,
        );
        const returned = offer.tracks || [];
        const failedNames: string[] = [];
        returned.forEach((track, index) => {
          if (track.errorCode) {
            failedNames.push(track.trackName || fresh[index]?.trackName || track.errorCode);
            return;
          }
          const mid = this.midKey(track.mid);
          if (!mid) return;
          const named = track.trackName
            ? fresh.find((item) => item.trackName === track.trackName && (!track.sessionId || item.sessionId === track.sessionId))
            : undefined;
          const match = named || (!track.trackName && returned.every((item) => !item.trackName) ? fresh[index] : undefined);
          if (!match) return;
          this.pending.set(mid, {
            sessionId: match.sessionId,
            trackName: match.trackName,
          });
        });
        this.flushUnmatched();
        if (offer.sessionDescription) {
          await pc.setRemoteDescription(offer.sessionDescription as RTCSessionDescriptionInit);
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          await waitForIce(pc, pc.getConfiguration().iceTransportPolicy === "relay");
          await proxy(this.roomId, `/sessions/${sessionId}/renegotiate`, "PUT", {
            sessionDescription: localDescription(pc),
          });
          if (pc.connectionState !== "connected") await waitForConnected(pc, 12000);
        }
        const deadline = Date.now() + 2500;
        while (Date.now() < deadline) {
          this.flushUnmatched();
          const missing = fresh.filter((item) => !this.remotes.has(this.remoteKey(item.sessionId, item.trackName)));
          if (missing.length === 0) break;
          await new Promise((resolve) => setTimeout(resolve, 50));
        }
        this.flushUnmatched();
        const missing = fresh.filter((item) => !this.remotes.has(this.remoteKey(item.sessionId, item.trackName)));
        if (missing.length > 0 || failedNames.length > 0) {
          const names = missing.map((item) => item.trackName).join(", ") || failedNames.join(", ");
          throw new Error(`Uzak medya bekleniyor: ${names}`);
        }
      });
    } catch (err) {
      for (const item of fresh) {
        const key = this.remoteKey(item.sessionId, item.trackName);
        if (!this.remotes.has(key)) this.subscribed.delete(key);
      }
      throw err;
    }
  }

  missingRemotes(remote: { sessionId: string; trackName: string }[]) {
    return remote.filter((item) => {
      if (!this.sessionId || item.sessionId === this.sessionId) return false;
      const key = this.remoteKey(item.sessionId, item.trackName);
      const current = this.remotes.get(key);
      return !current || current.track.readyState === "ended";
    });
  }

  async restartIce(): Promise<void> {
    const pc = this.pc;
    const sessionId = this.sessionId;
    if (!pc || !sessionId) throw new Error("Medya oturumu yok.");
    await this.enqueue(async () => {
      if (this.pc !== pc || this.sessionId !== sessionId) throw new Error("Bağlantı yenilendi.");
      pc.restartIce();
      const offer = await pc.createOffer({ iceRestart: true });
      await pc.setLocalDescription(offer);
      await waitForIce(pc, pc.getConfiguration().iceTransportPolicy === "relay");
      const answer = await proxy(this.roomId, `/sessions/${sessionId}/renegotiate`, "PUT", {
        sessionDescription: localDescription(pc),
      });
      if (answer.sessionDescription) {
        await pc.setRemoteDescription(answer.sessionDescription as RTCSessionDescriptionInit);
      }
      await waitForConnected(pc, 8000);
    });
  }

  async replaceLocal(kind: "camera" | "mic", track: MediaStreamTrack | null) {
    const pc = this.pc;
    if (!pc) return;
    const sender = pc.getSenders().find((item) => this.localNames.get(item.track as MediaStreamTrack) === kind || item.track?.kind === (kind === "mic" ? "audio" : "video"));
    if (sender) {
      if (sender.track) this.localNames.delete(sender.track);
      await sender.replaceTrack(track);
      if (track) this.localNames.set(track, kind);
    }
  }

  setTrackEnabled(kind: "camera" | "mic", enabled: boolean) {
    const pc = this.pc;
    if (!pc) return;
    for (const sender of pc.getSenders()) {
      const name = sender.track ? this.localNames.get(sender.track) : undefined;
      if (name === kind && sender.track) sender.track.enabled = enabled;
      if (!name && sender.track?.kind === (kind === "mic" ? "audio" : "video") && sender.track) {
        sender.track.enabled = enabled;
      }
    }
  }

  async setLowBandwidth(low: boolean) {
    const pc = this.pc;
    if (!pc) return;
    for (const sender of pc.getSenders()) {
      if (!sender.track || sender.track.kind !== "video") continue;
      const name = this.localNames.get(sender.track) || "camera";
      const params = sender.getParameters();
      if (!params.encodings || params.encodings.length === 0) params.encodings = [{}];
      if (name === "screen") {
        params.encodings[0].maxBitrate = low ? 700_000 : 2_000_000;
        params.encodings[0].maxFramerate = low ? 12 : 20;
      } else {
        params.encodings[0].maxBitrate = low ? 140_000 : 900_000;
        params.encodings[0].maxFramerate = low ? 8 : 24;
        params.encodings[0].scaleResolutionDownBy = low ? 2 : 1;
      }
      try {
        await sender.setParameters(params);
      } catch {
        /* encoder may reject until negotiated */
      }
    }
  }

  async debugSnapshot(): Promise<{
    sessionId: string;
    connectionState: string;
    iceConnectionState: string;
    iceGatheringState: string;
    policy: string;
    pair: string;
    pushed: string[];
    pulled: string[];
    http: SfuHttp;
  }> {
    const pc = this.pc;
    let pair = "";
    if (pc) {
      const stats = await pc.getStats();
      const byId = new Map<string, RTCStats & { candidateType?: string; protocol?: string }>();
      stats.forEach((report) => byId.set(report.id, report as RTCStats & { candidateType?: string; protocol?: string }));
      stats.forEach((report) => {
        const row = report as RTCStats & {
          state?: string;
          nominated?: boolean;
          localCandidateId?: string;
          remoteCandidateId?: string;
        };
        if (row.type !== "candidate-pair" || (row.state !== "succeeded" && !row.nominated)) return;
        const local = row.localCandidateId ? byId.get(row.localCandidateId) : undefined;
        const remote = row.remoteCandidateId ? byId.get(row.remoteCandidateId) : undefined;
        pair = `${local?.candidateType || "?"}/${remote?.candidateType || "?"} ${local?.protocol || ""}`.trim();
      });
    }
    return {
      sessionId: this.sessionId || "",
      connectionState: pc?.connectionState || "closed",
      iceConnectionState: pc?.iceConnectionState || "closed",
      iceGatheringState: pc?.iceGatheringState || "new",
      policy: pc?.getConfiguration().iceTransportPolicy || "",
      pair,
      pushed: Object.keys(this.published).map((name) => {
        const sender = pc?.getSenders().find((item) => item.track && this.localNames.get(item.track) === name);
        const track = sender?.track;
        return track ? `${name}:${track.readyState}${track.enabled ? "" : ":off"}${track.muted ? ":muted" : ""}` : `${name}:missing`;
      }),
      pulled: [...this.remotes.values()].map((item) => {
        const track = item.track;
        return `${item.trackName}:${track.readyState}${track.enabled ? "" : ":off"}${track.muted ? ":muted" : ""}`;
      }),
      http: lastSfuHttp(),
    };
  }

  async quality(): Promise<{ loss: number; rtt: number }> {
    const pc = this.pc;
    if (!pc) return { loss: 0, rtt: 0 };
    const stats = await pc.getStats();
    let lost = 0;
    let sent = 0;
    let rtt = 0;
    stats.forEach((report) => {
      const row = report as RTCStats & {
        packetsLost?: number;
        packetsSent?: number;
        currentRoundTripTime?: number;
        state?: string;
        kind?: string;
      };
      if (row.type === "outbound-rtp") {
        lost += row.packetsLost || 0;
        sent += row.packetsSent || 0;
      }
      if (row.type === "candidate-pair" && row.state === "succeeded") {
        rtt = Math.max(rtt, row.currentRoundTripTime || 0);
      }
    });
    const loss = sent > 40 ? lost / (sent + lost) : 0;
    return { loss, rtt };
  }

  close() {
    this.gen += 1;
    this.closePc();
  }

  private closePc() {
    this.pc?.close();
    this.pc = null;
    this.sessionId = null;
    this.remotes.clear();
    this.pending.clear();
    this.unmatched = [];
    this.screenMids = [];
    this.published = {};
  }
}

export async function connectPublisher(options: {
  roomId: string;
  stream: MediaStream;
  screen?: MediaStream | null;
  iceServers: RTCIceServer[];
  onRemote: (track: MediaStreamTrack, mid: string) => void;
}): Promise<{ pc: RTCPeerConnection; sessionId: string; tracks: Record<string, string> }> {
  const conn = new RoomConnection();
  conn.onChange = () => {
    for (const remote of conn.remotes.values()) options.onRemote(remote.track, remote.trackName);
  };
  const tracks = await conn.connect({
    roomId: options.roomId,
    stream: options.stream,
    screen: options.screen,
    iceServers: options.iceServers,
  });
  if (!conn.pc || !conn.sessionId) throw new Error("Oturum açılamadı.");
  return { pc: conn.pc, sessionId: conn.sessionId, tracks };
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
    sessionDescription: localDescription(options.pc),
  });
}
