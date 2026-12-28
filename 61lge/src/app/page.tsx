"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Logo } from "@/components/Logo";
import { KukulhocaLogin, type SignedInUser } from "@/components/KukulhocaLogin";

export default function HomePage() {
  const router = useRouter();
  const [name, setName] = useState("Öğretmen");
  const [pin, setPin] = useState("");
  const [roomCode, setRoomCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [realtime, setRealtime] = useState<boolean | null>(null);
  const [user, setUser] = useState<SignedInUser | null>(null);
  const [loginOpen, setLoginOpen] = useState(false);

  useEffect(() => {
    fetch("/api/config")
      .then((res) => res.json())
      .then((data: { realtime?: boolean }) => setRealtime(Boolean(data.realtime)))
      .catch(() => setRealtime(false));
    fetch("/api/auth/me")
      .then((res) => res.json())
      .then((data: { user?: SignedInUser | null }) => {
        if (data.user) {
          setUser(data.user);
          if (data.user.role === "teacher") setName(data.user.name);
        }
      })
      .catch(() => undefined);
    if (new URLSearchParams(window.location.search).get("giris") === "1") setLoginOpen(true);
  }, []);

  async function createRoom(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, pin }),
      });
      const data = (await res.json()) as { roomId?: string; error?: string };
      if (!res.ok || !data.roomId) throw new Error(data.error || "Oda açılamadı.");
      router.push(`/oda/${data.roomId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Oda açılamadı.");
      setBusy(false);
    }
  }

  function joinRoom(event: FormEvent) {
    event.preventDefault();
    const code = roomCode.trim().toLowerCase();
    if (!/^[a-f0-9]{32}$/.test(code)) {
      setError("Oda bağlantısındaki 32 karakterlik kodu girin.");
      return;
    }
    router.push(`/oda/${code}`);
  }

  async function signOut() {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setName("Öğretmen");
  }

  const studentAccount = user?.role === "student";

  return (
    <main className="mx-auto flex min-h-dvh max-w-6xl flex-col px-5 py-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <Logo />
        <div className="flex flex-wrap items-center gap-2">
          {user ? (
            <span className="rounded-full border border-[#243041] bg-[#10151d] px-3 py-1 text-xs text-[#d5deea]">
              {user.name} · {user.label}
            </span>
          ) : null}
          {user ? (
            <button type="button" onClick={() => void signOut()} className="rounded-full border border-[#243041] px-3 py-1 text-xs text-[#9aa8b8]">
              Çıkış
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setLoginOpen(true)}
              className="rounded-full border border-[#3ee0b2] px-3 py-1 text-xs font-semibold text-[#3ee0b2]"
            >
              kukulhoca.com Hesabı ile Giriş
            </button>
          )}
          <span className="rounded-full border border-[#243041] bg-[#10151d] px-3 py-1 text-xs text-[#9aa8b8]">
            {realtime === null ? "Bağlantı denetleniyor" : realtime ? "Canlı oda hazır" : "Önizleme kipi"}
          </span>
        </div>
      </header>

      <section className="mt-14 grid gap-8 lg:grid-cols-[1.2fr_0.8fr]">
        <div>
          <p className="text-sm font-medium tracking-[0.2em] text-[#3ee0b2]">BİLGE SINIF</p>
          <h1 className="mt-3 max-w-xl text-4xl font-semibold leading-tight sm:text-5xl">
            Ekranı paylaşın, birlikte çizin, canlı test yapın.
          </h1>
          <p className="mt-4 max-w-xl text-base leading-7 text-[#9aa8b8]">
            61lge; öğretmen için sade bir canlı ders odasıdır. Öğrenciler oda bağlantısıyla katılır.
            Bir odada en fazla bir öğretmen ve on öğrenci bulunur. Ders durumu yalnızca canlı oturumda tutulur.
          </p>
          <ul className="mt-8 grid gap-3 text-sm text-[#d5deea] sm:grid-cols-2">
            <li className="rounded-2xl border border-[#243041] bg-[#10151d] p-4">Ekran, sekme veya pencere paylaşımı ve ders sesi</li>
            <li className="rounded-2xl border border-[#243041] bg-[#10151d] p-4">Tahta üzerinde kalem, fosforlu kalem ve lazer</li>
            <li className="rounded-2xl border border-[#243041] bg-[#10151d] p-4">Cevap anahtarı olmadan canlı test ve skor tablosu</li>
            <li className="rounded-2xl border border-[#243041] bg-[#10151d] p-4">Bekleme odası, kilitleme ve söz isteme</li>
          </ul>
        </div>

        <div className="grid gap-4">
          <div className="rounded-3xl border border-[#243041] bg-[#10151d] p-5">
            <h2 className="text-lg font-semibold">kukulhoca.com hesabı</h2>
            <p className="mt-1 text-sm leading-6 text-[#9aa8b8]">
              Koç olarak giriş yapan öğretmen oda açabilir. Öğrenci hesabı gerçek adıyla derse katılır.
              Oda bağlantısıyla gelen misafir öğrenciler giriş yapmadan da katılabilir.
            </p>
            {user ? (
              <p className="mt-3 text-sm text-[#d5deea]">
                Giriş yapıldı: {user.name} · {user.label}
              </p>
            ) : (
              <button
                type="button"
                onClick={() => setLoginOpen(true)}
                className="mt-4 w-full rounded-xl bg-[#7aa2ff] px-4 py-2.5 font-semibold text-[#071226]"
              >
                kukulhoca.com Hesabı ile Giriş
              </button>
            )}
          </div>

          {studentAccount ? (
            <div className="rounded-3xl border border-[#243041] bg-[#10151d] p-5">
              <h2 className="text-lg font-semibold">Ders odası aç</h2>
              <p className="mt-1 text-sm leading-6 text-[#9aa8b8]">
                Öğrenci hesabı oda açamaz. Öğretmenin paylaştığı oda bağlantısıyla katılın.
              </p>
            </div>
          ) : (
            <form onSubmit={createRoom} className="rounded-3xl border border-[#243041] bg-[#10151d] p-5">
              <h2 className="text-lg font-semibold">Ders odası aç</h2>
              <p className="mt-1 text-sm text-[#9aa8b8]">
                {user?.role === "teacher" ? "Koç hesabınızla yeni bir oda oluşturun." : "Öğretmen olarak yeni bir oda oluşturun."}
              </p>
              <label className="mt-4 block text-sm">
                Görünen ad
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#243041] bg-[#07090d] px-3 py-2 outline-none focus:border-[#3ee0b2]"
                  maxLength={40}
                />
              </label>
              <label className="mt-3 block text-sm">
                Oda şifresi <span className="text-[#9aa8b8]">(isteğe bağlı, rakam)</span>
                <input
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 8))}
                  inputMode="numeric"
                  className="mt-1 w-full rounded-xl border border-[#243041] bg-[#07090d] px-3 py-2 outline-none focus:border-[#3ee0b2]"
                  placeholder="Örn. 6142"
                />
              </label>
              <button
                disabled={busy}
                className="mt-4 w-full rounded-xl bg-[#3ee0b2] px-4 py-2.5 font-semibold text-[#06231b] disabled:opacity-60"
              >
                {busy ? "Oda açılıyor…" : "Oda oluştur"}
              </button>
            </form>
          )}

          <form onSubmit={joinRoom} className="rounded-3xl border border-[#243041] bg-[#10151d] p-5">
            <h2 className="text-lg font-semibold">Derse katıl</h2>
            <p className="mt-1 text-sm text-[#9aa8b8]">Öğretmenin paylaştığı oda kodunu yazın.</p>
            <input
              value={roomCode}
              onChange={(e) => setRoomCode(e.target.value.trim())}
              className="mt-4 w-full rounded-xl border border-[#243041] bg-[#07090d] px-3 py-2 outline-none focus:border-[#7aa2ff]"
              placeholder="Oda kodu"
            />
            <button className="mt-3 w-full rounded-xl border border-[#7aa2ff] px-4 py-2.5 font-semibold text-[#dbe6ff]">
              Odaya gir
            </button>
          </form>
          {error && <p className="text-sm text-[#ff6b7a]">{error}</p>}
          {realtime === false && (
            <p className="rounded-2xl border border-[#243041] bg-[#10151d] px-4 py-3 text-sm leading-6 text-[#9aa8b8]">
              Cloudflare Realtime kimlik bilgileri henüz eklenmedi. Uygulama önizleme kipinde çalışır: kamera, ekran paylaşımı,
              tahta, canlı test ve güvenlik menüsü bu tarayıcıda denenebilir. Çok cihazlı canlı odalar için Secrets bölümüne
              CLOUDFLARE_REALTIME_APP_ID ve CLOUDFLARE_REALTIME_APP_SECRET ekleyin.
            </p>
          )}
        </div>
      </section>

      <KukulhocaLogin
        open={loginOpen}
        onClose={() => setLoginOpen(false)}
        onSignedIn={(next) => {
          setUser(next);
          setLoginOpen(false);
          if (next.role === "teacher") setName(next.name);
        }}
      />
    </main>
  );
}
