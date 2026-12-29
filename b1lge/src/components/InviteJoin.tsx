"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ClassroomApp } from "@/components/ClassroomApp";
import { Logo } from "@/components/Logo";

export function InviteJoin({ code }: { code: string }) {
  const [roomId, setRoomId] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/invite/${encodeURIComponent(code)}/claim`, { method: "POST" })
      .then(async (res) => {
        const data = (await res.json()) as { roomId?: string; error?: string };
        if (!res.ok || !data.roomId) throw new Error(data.error || "Davet bulunamadı veya ders sona erdi.");
        if (!cancelled) setRoomId(data.roomId);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Davet bulunamadı veya ders sona erdi.");
      });
    return () => {
      cancelled = true;
    };
  }, [code]);

  if (error) {
    return (
      <main className="center-screen room-status">
        <div className="status-card">
          <Logo compact />
          <p>{error}</p>
          <Link href="/" className="status-home">
            Ana sayfa
          </Link>
        </div>
      </main>
    );
  }

  if (!roomId) {
    return (
      <main className="center-screen room-status">
        <Logo compact />
        <p>Davet kontrol ediliyor…</p>
      </main>
    );
  }

  return <ClassroomApp roomId={roomId} invite />;
}
