import { ClassroomApp } from "@/components/ClassroomApp";

export default async function RoomPage({ params }: { params: Promise<{ roomId: string }> }) {
  const { roomId } = await params;
  return <ClassroomApp roomId={roomId} />;
}
