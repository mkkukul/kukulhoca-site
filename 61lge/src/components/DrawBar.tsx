"use client";

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { Icon } from "@/components/icons";
import type { Tool } from "@/components/AnnotationCanvas";

const COLORS = ["#111827", "#f8fafc", "#ef4444", "#f59e0b", "#22c55e", "#3b82f6", "#a855f7"];

const TOOLS: { id: Tool; icon: string; label: string }[] = [
  { id: "pen", icon: "pen", label: "Kalem" },
  { id: "highlighter", icon: "highlight", label: "Fosforlu kalem" },
  { id: "eraser", icon: "eraser", label: "Silgi" },
  { id: "text", icon: "text", label: "Yazı" },
  { id: "line", icon: "line", label: "Çizgi" },
  { id: "arrow", icon: "arrow", label: "Ok" },
  { id: "laser", icon: "laser", label: "Lazer" },
];

const TOOL_LABEL: Record<Tool, string> = {
  pen: "Kalem",
  highlighter: "Fosforlu kalem",
  eraser: "Silgi",
  text: "Yazı",
  line: "Çizgi",
  arrow: "Ok",
  rect: "Şekiller",
  ellipse: "Şekiller",
  stamp: "Şekiller",
  laser: "Lazer",
  ruler: "Cetvel",
};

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
  const [shapesOpen, setShapesOpen] = useState(false);
  const [tip, setTip] = useState("");
  const drag = useRef<{ dx: number; dy: number } | null>(null);
  const hold = useRef<number | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const shapeOn = tool === "rect" || tool === "ellipse" || tool === "stamp";

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setStyleOpen(false);
        setClearOpen(false);
        setShapesOpen(false);
        setOpen(false);
      }
    };
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (root.current?.contains(target)) return;
      setStyleOpen(false);
      setClearOpen(false);
      setShapesOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  function holdLabel(label: string) {
    return {
      onPointerDown: (event: ReactPointerEvent) => {
        if (event.pointerType === "mouse") return;
        hold.current = window.setTimeout(() => setTip(label), 420);
      },
      onPointerUp: () => {
        if (hold.current) window.clearTimeout(hold.current);
        hold.current = null;
        window.setTimeout(() => setTip(""), 900);
      },
      onPointerCancel: () => {
        if (hold.current) window.clearTimeout(hold.current);
        hold.current = null;
        setTip("");
      },
    };
  }

  if (!open) {
    return (
      <button type="button" className="draw-fab" aria-label="Çizim araçlarını aç" title="Çizim araçları" onClick={() => setOpen(true)}>
        <Icon name="pen" size={24} />
      </button>
    );
  }

  return (
    <div ref={root}>
      <div className="drawbar" style={{ left: pos.x, top: pos.y }} role="toolbar" aria-label="Çizim araçları">
        <div className="draw-active">{TOOL_LABEL[tool]}</div>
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
              x: Math.max(4, Math.min(window.innerWidth - 72, event.clientX - drag.current.dx)),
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
          <Icon name="close" size={24} />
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
            {...holdLabel(item.label)}
          >
            <Icon name={item.icon} size={24} />
          </button>
        ))}
        <button
          type="button"
          className={shapeOn ? "on" : ""}
          title="Şekiller"
          aria-label="Şekiller"
          disabled={!canDraw}
          onClick={() => {
            setShapesOpen((v) => !v);
            setStyleOpen(false);
            setClearOpen(false);
          }}
          {...holdLabel("Şekiller")}
        >
          <Icon name="shapes" size={24} />
        </button>
        <button type="button" title="Renk ve kalınlık" aria-label="Renk ve kalınlık" onClick={() => setStyleOpen((v) => !v)} {...holdLabel("Renk ve kalınlık")}>
          <span style={{ width: 16, height: 16, borderRadius: 99, background: color, display: "block", border: "2px solid #fff" }} />
        </button>
        <button type="button" title="Geri al" aria-label="Geri al" onClick={onUndo} {...holdLabel("Geri al")}>
          <Icon name="undo" size={24} />
        </button>
        <button type="button" title="İleri al" aria-label="İleri al" onClick={onRedo} {...holdLabel("İleri al")}>
          <Icon name="redo" size={24} />
        </button>
        {teacher && (
          <button
            type="button"
            title="Toplu sil"
            aria-label="Toplu sil"
            onClick={() => {
              setClearOpen((v) => !v);
              setStyleOpen(false);
              setShapesOpen(false);
            }}
            {...holdLabel("Toplu sil")}
          >
            <Icon name="clear" size={24} />
          </button>
        )}
        <button type="button" title="Tahtayı kapat" aria-label="Tahtayı kapat" onClick={onClose} {...holdLabel("Tahtayı kapat")}>
          <Icon name="board" size={24} />
        </button>
      </div>
      {tip && (
        <div className="tool-tip" style={{ left: pos.x + 78, top: pos.y + 8 }}>
          {tip}
        </div>
      )}
      {shapesOpen && (
        <div className="popover" data-pop style={{ left: Math.min(pos.x + 78, window.innerWidth - 200), top: Math.min(pos.y + 160, window.innerHeight - 180) }}>
          {(
            [
              ["rect", "Dikdörtgen"],
              ["ellipse", "Daire"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={tool === id ? "on" : ""}
              onClick={() => {
                onTool(id);
                setShapesOpen(false);
              }}
            >
              {label}
            </button>
          ))}
          {(["check", "cross", "star"] as const).map((id) => (
            <button
              key={id}
              type="button"
              className={tool === "stamp" && stamp === id ? "on" : ""}
              onClick={() => {
                onStamp(id);
                onTool("stamp");
                setShapesOpen(false);
              }}
            >
              {id === "check" ? "Onay" : id === "cross" ? "Çarpı" : "Yıldız"}
            </button>
          ))}
        </div>
      )}
      {styleOpen && (
        <div className="popover" data-pop style={{ left: Math.min(pos.x + 78, window.innerWidth - 200), top: Math.min(pos.y + 180, window.innerHeight - 140) }}>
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
        <div className="popover clear-pop" data-pop style={{ left: Math.min(pos.x + 78, window.innerWidth - 220), top: Math.min(pos.y + 220, window.innerHeight - 200) }}>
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
