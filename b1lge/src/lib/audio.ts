export type NoiseHandle = {
  stream: MediaStream;
  stop: () => void;
};

export async function enableAiNoise(input: MediaStream): Promise<NoiseHandle> {
  const audioTrack = input.getAudioTracks()[0];
  if (!audioTrack) return { stream: input, stop: () => undefined };

  const context = new AudioContext();
  const source = context.createMediaStreamSource(new MediaStream([audioTrack]));
  const destination = context.createMediaStreamDestination();

  try {
    await context.audioWorklet.addModule("/noise-gate-processor.js");
    const gate = new AudioWorkletNode(context, "noise-gate-processor");
    const highpass = context.createBiquadFilter();
    highpass.type = "highpass";
    highpass.frequency.value = 140;
    source.connect(highpass);
    highpass.connect(gate);
    gate.connect(destination);
  } catch {
    const highpass = context.createBiquadFilter();
    highpass.type = "highpass";
    highpass.frequency.value = 160;
    const compressor = context.createDynamicsCompressor();
    compressor.threshold.value = -42;
    compressor.ratio.value = 8;
    source.connect(highpass);
    highpass.connect(compressor);
    compressor.connect(destination);
  }

  const mixed = new MediaStream([
    ...destination.stream.getAudioTracks(),
    ...input.getVideoTracks(),
  ]);

  return {
    stream: mixed,
    stop: () => {
      destination.stream.getTracks().forEach((track) => track.stop());
      void context.close();
    },
  };
}

let unlocked = false;

export function audioUnlocked() {
  return unlocked;
}

export async function unlockAudio(): Promise<void> {
  try {
    const context = new AudioContext();
    if (context.state === "suspended") {
      // Chrome leaves resume() pending until a user gesture. Typing a URL is not a gesture,
      // so this must not block joining the room.
      await Promise.race([
        context.resume(),
        new Promise<void>((resolve) => {
          window.setTimeout(resolve, 700);
        }),
      ]);
    }
    if (context.state === "running") {
      const buffer = context.createBuffer(1, 1, 22050);
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(context.destination);
      source.start(0);
      unlocked = true;
    } else {
      unlocked = false;
    }
    window.setTimeout(() => void context.close(), 400);
  } catch {
    unlocked = false;
  }
}

export function micLevel(stream: MediaStream, onLevel: (value: number) => void): () => void {
  const track = stream.getAudioTracks()[0];
  if (!track) return () => undefined;
  const context = new AudioContext();
  if (context.state === "suspended") void context.resume();
  const source = context.createMediaStreamSource(new MediaStream([track]));
  const analyser = context.createAnalyser();
  analyser.fftSize = 512;
  source.connect(analyser);
  const data = new Uint8Array(analyser.frequencyBinCount);
  let raf = 0;
  const tick = () => {
    analyser.getByteTimeDomainData(data);
    let sum = 0;
    for (const value of data) {
      const centered = (value - 128) / 128;
      sum += centered * centered;
    }
    onLevel(Math.min(1, Math.sqrt(sum / data.length) * 3));
    raf = requestAnimationFrame(tick);
  };
  tick();
  return () => {
    cancelAnimationFrame(raf);
    void context.close();
  };
}
