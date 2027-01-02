import type { Metadata } from "next";
import { ClassroomApp } from "@/components/ClassroomApp";
import { siteMetadata } from "@/lib/site-metadata";

export const metadata: Metadata = siteMetadata;

export default async function RoomPage({ params }: { params: Promise<{ roomId: string }> }) {
  const { roomId } = await params;
  return <ClassroomApp roomId={roomId} />;
}
