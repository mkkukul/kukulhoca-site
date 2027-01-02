export type DeviceKind = "camera" | "mic" | "speaker";

const KEYS: Record<DeviceKind, string> = {
  camera: "61lge-camera",
  mic: "61lge-mic",
  speaker: "61lge-speaker",
};

export function readDeviceId(kind: DeviceKind): string {
  try {
    return localStorage.getItem(KEYS[kind]) || "";
  } catch {
    return "";
  }
}

export function writeDeviceId(kind: DeviceKind, id: string) {
  try {
    if (id) localStorage.setItem(KEYS[kind], id);
    else localStorage.removeItem(KEYS[kind]);
  } catch {
    /* private mode */
  }
}

export function sinkSupported(): boolean {
  return typeof HTMLMediaElement !== "undefined" && "setSinkId" in HTMLMediaElement.prototype;
}

export function isSystemDefault(device: MediaDeviceInfo): boolean {
  return device.deviceId === "default" || /^default\b/i.test(device.label) || /^varsayılan\b/i.test(device.label);
}

export function deviceLabel(device: MediaDeviceInfo, fallback: string): string {
  return device.label || fallback;
}

export async function listDevices(): Promise<MediaDeviceInfo[]> {
  if (!navigator.mediaDevices?.enumerateDevices) return [];
  return navigator.mediaDevices.enumerateDevices();
}

export function mediaErrorMessage(error: unknown): string {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError" || name === "PermissionDeniedError" || name === "SecurityError") {
    return "Kamera veya mikrofon izni verilmedi. Adres çubuğundaki kilit simgesinden bu site için kamera ve mikrofonu açın. Brave veya Opera kullanıyorsanız kalkan ya da site ayarlarından izinleri kontrol edin.";
  }
  if (name === "NotReadableError" || name === "TrackStartError" || name === "AbortError") {
    return "Kamera veya mikrofon başka bir uygulama tarafından kullanılıyor. O uygulamayı kapatıp tekrar deneyin.";
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError") {
    return "Kamera veya mikrofon bulunamadı. Cihazın bağlı olduğunu kontrol edin.";
  }
  if (name === "OverconstrainedError" || name === "ConstraintNotSatisfiedError") {
    return "Seçilen cihaz açılamadı. Sistem varsayılanını seçip tekrar deneyin.";
  }
  return "Kamera veya mikrofon açılamadı. İzinleri ve cihaz bağlantısını kontrol edin.";
}

export function audioConstraints(deviceId: string): MediaTrackConstraints {
  return {
    deviceId: deviceId ? { exact: deviceId } : undefined,
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true,
  };
}

export function videoConstraints(deviceId: string): MediaTrackConstraints {
  return {
    deviceId: deviceId ? { exact: deviceId } : undefined,
    width: { ideal: 1280 },
    height: { ideal: 720 },
    frameRate: { ideal: 24 },
  };
}
