import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/Logo";
import { siteMetadata } from "@/lib/site-metadata";

export const metadata: Metadata = siteMetadata;

export default async function SsoErrorPage({
  searchParams,
}: {
  searchParams: Promise<{ neden?: string }>;
}) {
  const { neden } = await searchParams;
  const message = (neden || "Geçersiz veya süresi dolmuş SSO bileti.").slice(0, 180);
  return (
    <main className="center-screen">
      <div className="card" style={{ width: "min(420px, 100%)" }}>
        <div style={{ display: "flex", justifyContent: "center" }}>
          <Logo />
        </div>
        <h1 style={{ marginTop: 18 }}>Giriş tamamlanamadı</h1>
        <p className="muted">{message}</p>
        <Link href="/?giris=1" className="btn full" style={{ textDecoration: "none" }}>
          kukulhoca.com hesabıyla giriş yap
        </Link>
      </div>
    </main>
  );
}
