"use client";

import { useEffect, useRef, useState } from "react";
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
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ x: 8, y: 72 });
  const [styleOpen, setStyleOpen] = useState(false);
  const [clearOpen, setClearOpen] = useState(false);
  const drag = useRef<{ dx: number; dy: number } | null>(null);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setStyleOpen(false);
        setClearOpen(false);
        setOpen(false);
      }
    };
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (root.current?.contains(target)) return;
      setStyleOpen(false);
      setClearOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  if (!open) {
    return (
      <button type="button" className="draw-fab" aria-label="Çizim araçlarını aç" onClick={() => setOpen(true)}>
        <Icon name="pen" />
      </button>
    );
  }

  return (
    <div ref={root}>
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
              x: Math.max(4, Math.min(window.innerWidth - 52, event.clientX - drag.current.dx)),
              y: Math.max(4, Math.min(window.innerHeight - 80, event.clientY - drag.current.dy)),
            });
          }}
          onPointerUp={() => {
            drag.current = null;
          }}
        >
          ::
        </div>
        <button type="button" title="Daralt" aria-label="Daralt" onClick={() => setOpen(false)}>
          <Icon name="close" />
        </button>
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
          <button
            type="button"
            title="Toplu sil"
            aria-label="Toplu sil"
            onClick={() => {
              setClearOpen((v) => !v);
              setStyleOpen(false);
            }}
          >
            <Icon name="eraser" />
          </button>
        )}
        <button type="button" title="Tahtayı kapat" aria-label="Tahtayı kapat" onClick={onClose}>
          <Icon name="board" />
        </button>
      </div>
      {styleOpen && (
        <div className="popover" data-pop style={{ left: Math.min(pos.x + 52, window.innerWidth - 200), top: Math.min(pos.y + 180, window.innerHeight - 140) }}>
          <div className="swatches">
            {COLORS.map((item) => (
              <button
                key={item}
                type="button"
                className={color === item ? "on" : ""}
                style={{ background: item }}
                aria-label={item}
                onClick={() => {
                  onColor(item);
                  setStyleOpen(false);
                }}
              />
            ))}
          </div>
          <label className="field" style={{ color: "#d5dde6" }}>
            Kalınlık
            <input type="range" min={1} max={16} value={width} onChange={(e) => onWidth(Number(e.target.value))} />
          </label>
        </div>
      )}
      {clearOpen && teacher && (
        <div className="popover clear-pop" data-pop style={{ left: Math.min(pos.x + 52, window.innerWidth - 220), top: Math.min(pos.y + 220, window.innerHeight - 200) }}>
          {(
            [
              ["mine", "Çizimlerimi sil"],
              ["students", "Öğrenci çizimlerini sil"],
              ["text", "Metinleri sil"],
              ["all", "Tümünü sil"],
            ] as const
          ).map(([scope, label]) => (
            <button
              key={scope}
              type="button"
              className={scope === "all" ? "danger" : ""}
              onClick={() => {
                onClear(scope);
                setClearOpen(false);
              }}
            >
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
