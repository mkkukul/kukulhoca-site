"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/icons";
import type { Tool } from "@/components/AnnotationCanvas";

const TOOLS: { id: Tool; icon: string; label: string }[] = [
  { id: "pen", icon: "pen", label: "Kalem" },
  { id: "highlighter", icon: "highlight", label: "Fosforlu" },
  { id: "text", icon: "text", label: "Metin" },
  { id: "rect", icon: "shapes", label: "Şekiller" },
  { id: "eraser", icon: "eraser", label: "Silgi" },
  { id: "laser", icon: "laser", label: "Lazer" },
];

const SHAPE_TOOLS: Tool[] = ["rect", "ellipse", "line", "arrow", "ruler", "stamp"];

export function DrawRail({
  tool,
  stamp,
  canDraw,
  teacher,
  penOpen,
  frozen,
  horizontal,
  onTool,
  onStamp,
  onUndo,
  onClear,
  onFreeze,
  onPenLock,
}: {
  tool: Tool;
  stamp: "check" | "cross" | "star";
  canDraw: boolean;
  teacher: boolean;
  penOpen: boolean;
  frozen: boolean;
  horizontal?: boolean;
  onTool: (tool: Tool) => void;
  onStamp: (stamp: "check" | "cross" | "star") => void;
  onUndo: () => void;
  onClear: (scope: "mine" | "students" | "text" | "all") => void;
  onFreeze: () => void;
  onPenLock: () => void;
}) {
  const [shapes, setShapes] = useState(false);
  const [more, setMore] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const items = horizontal ? TOOLS.filter((item) => item.id !== "laser") : TOOLS;

  function closePops() {
    setShapes(false);
    setMore(false);
  }

  useEffect(() => {
    const onPointer = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) closePops();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closePops();
    };
    window.addEventListener("pointerdown", onPointer);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  return (
    <div ref={root} className={`draw-rail ${horizontal ? "horizontal" : ""}`} role="toolbar" aria-label="Çizim araçları">
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          className={tool === item.id || (item.id === "rect" && SHAPE_TOOLS.includes(tool)) ? "on" : ""}
          title={item.label}
          aria-label={item.label}
          disabled={!canDraw && item.id !== "laser"}
          onClick={() => {
            if (item.id === "rect") {
              setShapes((v) => !v);
              setMore(false);
              return;
            }
            closePops();
            onTool(item.id);
          }}
        >
          <Icon name={item.icon} size={18} />
          {!horizontal && <span>{item.label}</span>}
        </button>
      ))}
      <button type="button" title="Geri al" aria-label="Geri al" disabled={!canDraw} onClick={onUndo}>
        <Icon name="undo" size={18} />
        {!horizontal && <span>Geri al</span>}
      </button>
      <button
        type="button"
        title="Diğer"
        aria-label="Diğer"
        className={more || frozen ? "on" : ""}
        onClick={() => {
          setMore((v) => !v);
          setShapes(false);
        }}
      >
        <Icon name="more" size={18} />
        {!horizontal && <span>Diğer</span>}
      </button>
      {teacher && (
        <button
          type="button"
          className={`pen-lock ${penOpen ? "on" : ""}`}
          title={penOpen ? "Herkes yazabilir" : "Yazma kapalı"}
          aria-label="Kalem izni"
          aria-pressed={penOpen}
          onClick={onPenLock}
        >
          <Icon name={penOpen ? "unlock" : "lock"} size={18} />
          <span>Kalem izni</span>
        </button>
      )}
      {shapes && (
        <div className="rail-pop" data-pop>
          {(
            [
              ["rect", "Dikdörtgen"],
              ["ellipse", "Daire"],
              ["line", "Çizgi"],
              ["arrow", "Ok"],
              ["ruler", "Cetvel"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={tool === id ? "on" : ""}
              onClick={() => {
                onTool(id);
                setShapes(false);
              }}
            >
              {label}
            </button>
          ))}
          {(
            [
              ["check", "Damga ✓"],
              ["cross", "Damga ✗"],
              ["star", "Damga ★"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={tool === "stamp" && stamp === id ? "on" : ""}
              onClick={() => {
                onStamp(id);
                onTool("stamp");
                setShapes(false);
              }}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {more && (
        <div className="rail-pop more-pop" data-pop>
          {(teacher
            ? ([
                ["mine", "Çizimlerimi sil"],
                ["students", "Öğrenci çizimlerini sil"],
                ["all", "Tümünü sil"],
              ] as const)
            : ([["mine", "Çizimlerimi sil"]] as const)
          ).map(([scope, label]) => (
            <button
              key={scope}
              type="button"
              onClick={() => {
                onClear(scope);
                setMore(false);
              }}
            >
              {label}
            </button>
          ))}
          {teacher && (
            <button
              type="button"
              className={frozen ? "on" : ""}
              onClick={() => {
                onFreeze();
                setMore(false);
              }}
            >
              {frozen ? "Dondurmayı kaldır" : "Dondur"}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
