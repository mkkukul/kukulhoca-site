import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { InviteJoin } from "@/components/InviteJoin";
import { lookupInviteApi } from "@/lib/rooms-api";
import { siteMetadata } from "@/lib/site-metadata";

export const dynamic = "force-dynamic";

export const metadata: Metadata = siteMetadata;

export default async function InvitePage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const found = await lookupInviteApi(code);
  if (!found) redirect("/?davet=yok");
  return <InviteJoin code={code.trim().toUpperCase()} />;
}
