"use client";

import { useRef, useState } from "react";
import { Icon } from "@/components/icons";
import type { Tool } from "@/components/AnnotationCanvas";

const COLORS = ["#111827", "#f8fafc", "#ef4444", "#f59e0b", "#22c55e", "#3b82f6", "#a855f7"];

const TOOLS: { id: Tool; icon: string; label: string }[] = [
  { id: "pen", icon: "pen", label: "Kalem" },
  { id: "highlighter", icon: "highlight", label: "Fosforlu" },
  { id: "eraser", icon: "eraser", label: "Silgi" },
  { id: "text", icon: "text", label: "Metin" },
  { id: "laser", icon: "laser", label: "Lazer" },
  { id: "line", icon: "line", label: "Çizgi" },
  { id: "arrow", icon: "arrow", label: "Ok" },
  { id: "rect", icon: "rect", label: "Dikdörtgen" },
  { id: "ellipse", icon: "ellipse", label: "Daire" },
];

export function DrawBar({
  tool,
  color,
  width,
  stamp,
  canDraw,
  teacher,
  onTool,
  onColor,
  onWidth,
  onStamp,
  onUndo,
  onRedo,
  onClear,
  onClose,
}: {
  tool: Tool;
  color: string;
  width: number;
  stamp: "check" | "cross" | "star";
  canDraw: boolean;
  teacher: boolean;
  onTool: (tool: Tool) => void;
  onColor: (color: string) => void;
  onWidth: (width: number) => void;
  onStamp: (stamp: "check" | "cross" | "star") => void;
  onUndo: () => void;
  onRedo: () => void;
  onClear: (scope: "mine" | "students" | "text" | "all") => void;
  onClose: () => void;
}) {
  const [pos, setPos] = useState({ x: 10, y: 12 });
  const [styleOpen, setStyleOpen] = useState(false);
  const [clearOpen, setClearOpen] = useState(false);
  const drag = useRef<{ dx: number; dy: number } | null>(null);

  return (
    <>
      <div className="drawbar" style={{ left: pos.x, top: pos.y }} role="toolbar" aria-label="Çizim araçları">
        <div
          className="handle"
          title="Sürükle"
          onPointerDown={(event) => {
            drag.current = { dx: event.clientX - pos.x, dy: event.clientY - pos.y };
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={(event) => {
            if (!drag.current) return;
            setPos({
              x: Math.max(4, event.clientX - drag.current.dx),
              y: Math.max(4, event.clientY - drag.current.dy),
            });
          }}
          onPointerUp={() => {
            drag.current = null;
          }}
        >
          ::
        </div>
        {TOOLS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={tool === item.id ? "on" : ""}
            title={item.label}
            aria-label={item.label}
            disabled={!canDraw && item.id !== "laser"}
            onClick={() => onTool(item.id)}
          >
            <Icon name={item.icon} />
          </button>
        ))}
        {(["check", "cross", "star"] as const).map((id) => (
          <button
            key={id}
            type="button"
            className={tool === "stamp" && stamp === id ? "on" : ""}
            title={id === "check" ? "Onay" : id === "cross" ? "Çarpı" : "Yıldız"}
            aria-label={id === "check" ? "Onay" : id === "cross" ? "Çarpı" : "Yıldız"}
            onClick={() => {
              onStamp(id);
              onTool("stamp");
            }}
          >
            {id === "check" ? "✓" : id === "cross" ? "✗" : "★"}
          </button>
        ))}
        <button type="button" title="Renk ve kalınlık" aria-label="Renk ve kalınlık" onClick={() => setStyleOpen((v) => !v)}>
          <span style={{ width: 16, height: 16, borderRadius: 99, background: color, display: "block", border: "2px solid #fff" }} />
        </button>
        <button type="button" title="Geri al" aria-label="Geri al" onClick={onUndo}>
          <Icon name="undo" />
        </button>
        <button type="button" title="İleri al" aria-label="İleri al" onClick={onRedo}>
          <Icon name="redo" />
        </button>
        {teacher && (
          <button type="button" title="Toplu sil" aria-label="Toplu sil" onClick={() => setClearOpen((v) => !v)}>
            <Icon name="eraser" />
          </button>
        )}
        <button type="button" title="Tahtayı kapat" aria-label="Tahtayı kapat" onClick={onClose}>
          <Icon name="close" />
        </button>
      </div>
      {styleOpen && (
        <div className="popover" style={{ left: pos.x + 54, top: pos.y + 220 }}>
          <div className="swatches">
            {COLORS.map((item) => (
              <button key={item} type="button" className={color === item ? "on" : ""} style={{ background: item }} aria-label={item} onClick={() => onColor(item)} />
            ))}
          </div>
          <label className="field" style={{ color: "#d5dde6" }}>
            Kalınlık
            <input type="range" min={1} max={16} value={width} onChange={(e) => onWidth(Number(e.target.value))} />
          </label>
        </div>
      )}
      {clearOpen && teacher && (
        <div className="popover" style={{ left: pos.x + 54, top: pos.y + 280 }}>
          <button type="button" className="btn ghost full" onClick={() => onClear("mine")}>
            Çizimlerimi sil
          </button>
          <button type="button" className="btn ghost full" onClick={() => onClear("students")}>
            Öğrenci çizimlerini sil
          </button>
          <button type="button" className="btn ghost full" onClick={() => onClear("text")}>
            Metinleri sil
          </button>
          <button type="button" className="btn red full" onClick={() => onClear("all")}>
            Tümünü sil
          </button>
        </div>
      )}
    </>
  );
}
