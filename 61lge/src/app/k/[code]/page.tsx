import { redirect } from "next/navigation";
import { lookupInviteApi } from "@/lib/rooms-api";

export const dynamic = "force-dynamic";

export default async function InvitePage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const found = await lookupInviteApi(code);
  if (!found) redirect("/?davet=yok");
  redirect(`/oda/${found.roomId}`);
}
