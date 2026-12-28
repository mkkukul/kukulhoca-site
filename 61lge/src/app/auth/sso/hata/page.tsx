import Link from "next/link";
import { Logo } from "@/components/Logo";

export default async function SsoErrorPage({
  searchParams,
}: {
  searchParams: Promise<{ neden?: string }>;
}) {
  const { neden } = await searchParams;
  const message = (neden || "Geçersiz veya süresi dolmuş SSO bileti.").slice(0, 180);
  return (
    <main className="grid min-h-dvh place-items-center px-6">
      <div className="w-full max-w-md rounded-3xl border border-[#243041] bg-[#10151d] p-8 text-center">
        <div className="flex justify-center">
          <Logo />
        </div>
        <h1 className="mt-6 text-2xl font-semibold">Giriş tamamlanamadı</h1>
        <p className="mt-3 text-sm leading-6 text-[#9aa8b8]">{message}</p>
        <Link
          href="/?giris=1"
          className="mt-6 inline-block rounded-xl bg-[#3ee0b2] px-4 py-2.5 font-semibold text-[#06231b]"
        >
          kukulhoca.com hesabıyla giriş yap
        </Link>
      </div>
    </main>
  );
}
