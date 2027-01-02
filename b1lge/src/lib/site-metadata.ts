import type { Metadata } from "next";

export const SITE_URL = "https://b1lge.kukulhoca.com";
export const OG_IMAGE_URL = `${SITE_URL}/og-b1lge-v2.png`;

const title = "b1lge — Canlı ders";
const description = "Kukul Hoca canlı ders sınıfı.";

export const siteMetadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title,
  description,
  applicationName: "b1lge",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: "/apple-touch-icon.png",
  },
  appleWebApp: {
    capable: true,
    title: "b1lge",
    statusBarStyle: "default",
  },
  openGraph: {
    type: "website",
    locale: "tr_TR",
    url: SITE_URL,
    siteName: "b1lge",
    title: "b1lge",
    description,
    images: [
      {
        url: OG_IMAGE_URL,
        width: 1200,
        height: 630,
        alt: "b1lge — Kukul Hoca canlı ders sınıfı",
        type: "image/png",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "b1lge",
    description,
    images: [OG_IMAGE_URL],
  },
};
