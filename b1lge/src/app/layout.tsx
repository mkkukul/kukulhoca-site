import type { Metadata, Viewport } from "next";
import { Nunito } from "next/font/google";
import { siteMetadata } from "@/lib/site-metadata";
import "./globals.css";

const nunito = Nunito({
  subsets: ["latin", "latin-ext"],
  variable: "--font-nunito",
});

export const metadata: Metadata = siteMetadata;

export const viewport: Viewport = {
  themeColor: "#1678D0",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="tr">
      <body className={`${nunito.variable} antialiased`}>{children}</body>
    </html>
  );
}
