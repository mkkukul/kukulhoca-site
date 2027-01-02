type Segmenter = {
  setOptions: (options: { modelSelection: number }) => void;
  onResults: (cb: (results: { image: CanvasImageSource; segmentationMask: CanvasImageSource }) => void) => void;
  send: (input: { image: HTMLVideoElement }) => Promise<void>;
  close?: () => void;
};

declare global {
  interface Window {
    SelfieSegmentation?: new (config: { locateFile: (file: string) => string }) => Segmenter;
  }
}

function loadScript(src: string): Promise<void> {
  const existing = document.querySelector(`script[data-src="${src}"]`);
  if (existing) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    script.dataset.src = src;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Arka plan modeli yüklenemedi."));
    document.head.appendChild(script);
  });
}

export type BlurHandle = {
  stream: MediaStream;
  stop: () => void;
};

export async function enableBackgroundBlur(input: MediaStream): Promise<BlurHandle> {
  const videoTrack = input.getVideoTracks()[0];
  if (!videoTrack) return { stream: input, stop: () => undefined };

  await loadScript("https://cdn.jsdelivr.net/npm/@mediapipe/selfie_segmentation/selfie_segmentation.js");
  if (!window.SelfieSegmentation) throw new Error("Arka plan modeli bu tarayıcıda çalışmadı.");

  const video = document.createElement("video");
  video.playsInline = true;
  video.muted = true;
  video.srcObject = new MediaStream([videoTrack]);
  await video.play();

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Tuval açılamadı.");

  const segmenter = new window.SelfieSegmentation({
    locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/selfie_segmentation/${file}`,
  });
  segmenter.setOptions({ modelSelection: 1 });

  let stopped = false;
  segmenter.onResults((results) => {
    if (stopped) return;
    const width = video.videoWidth || 640;
    const height = video.videoHeight || 360;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    ctx.save();
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(results.segmentationMask, 0, 0, width, height);
    ctx.globalCompositeOperation = "source-in";
    ctx.drawImage(results.image, 0, 0, width, height);
    ctx.globalCompositeOperation = "destination-over";
    ctx.filter = "blur(16px)";
    ctx.drawImage(results.image, 0, 0, width, height);
    ctx.restore();
  });

  const tick = async () => {
    if (stopped) return;
    if (video.readyState >= 2) {
      try {
        await segmenter.send({ image: video });
      } catch {
        /* keep last frame */
      }
    }
    if (!stopped) requestAnimationFrame(() => void tick());
  };
  void tick();

  const blurred = canvas.captureStream(20);
  const stream = new MediaStream([...blurred.getVideoTracks(), ...input.getAudioTracks()]);
  return {
    stream,
    stop: () => {
      stopped = true;
      blurred.getTracks().forEach((track) => track.stop());
      video.pause();
      video.srcObject = null;
      segmenter.close?.();
    },
  };
}
