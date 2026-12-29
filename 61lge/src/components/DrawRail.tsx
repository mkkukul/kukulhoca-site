"use client";

import { useState } from "react";
import { Icon } from "@/components/icons";
import type { Tool } from "@/components/AnnotationCanvas";

const TOOLS: { id: Tool; icon: string; label: string }[] = [
  { id: "pen", icon: "pen", label: "Kalem" },
  { id: "highlighter", icon: "highlight", label: "Fosforlu" },
  { id: "text", icon: "text", label: "Metin" },
  { id: "rect", icon: "shapes", label: "Şekiller" },
  { id: "ruler", icon: "ruler", label: "Cetvel" },
  { id: "stamp", icon: "stamp", label: "Damga" },
  { id: "eraser", icon: "eraser", label: "Silgi" },
  { id: "laser", icon: "laser", label: "Lazer" },
];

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
  const [stamps, setStamps] = useState(false);
  const [clear, setClear] = useState(false);
  const items = horizontal ? TOOLS.filter((item) => item.id !== "ruler" && item.id !== "laser" && item.id !== "stamp") : TOOLS;

  return (
    <div className={`draw-rail ${horizontal ? "horizontal" : ""}`} role="toolbar" aria-label="Çizim araçları">
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          className={tool === item.id || (item.id === "rect" && (tool === "ellipse" || tool === "line" || tool === "arrow")) ? "on" : ""}
          title={item.label}
          disabled={!canDraw && item.id !== "laser"}
          onClick={() => {
            if (item.id === "rect") {
              setShapes((v) => !v);
              setStamps(false);
              setClear(false);
              onTool("rect");
              return;
            }
            if (item.id === "stamp") {
              setStamps((v) => !v);
              setShapes(false);
              onTool("stamp");
              return;
            }
            setShapes(false);
            setStamps(false);
            onTool(item.id);
          }}
        >
          <Icon name={item.icon} size={20} />
          {!horizontal && <span>{item.label}</span>}
        </button>
      ))}
      {horizontal && (
        <button type="button" className={tool === "stamp" ? "on" : ""} title="Damga" disabled={!canDraw} onClick={() => onTool("stamp")}>
          <Icon name="stamp" size={20} />
        </button>
      )}
      <button type="button" title="Geri al" disabled={!canDraw} onClick={onUndo}>
        <Icon name="undo" size={20} />
        {!horizontal && <span>Geri al</span>}
      </button>
      <button
        type="button"
        title="Temizle"
        onClick={() => {
          setClear((v) => !v);
          setShapes(false);
        }}
      >
        <Icon name="clear" size={20} />
        {!horizontal && <span>Temizle</span>}
      </button>
      {teacher && !horizontal && (
        <>
          <button type="button" className={frozen ? "on" : ""} title="Dondur" onClick={onFreeze}>
            <Icon name="freeze" size={20} />
            <span>Dondur</span>
          </button>
          <button type="button" className={penOpen ? "on" : ""} title="Kalem izni" onClick={onPenLock}>
            <Icon name={penOpen ? "unlock" : "lock"} size={20} />
            <span>Kalem izni</span>
          </button>
        </>
      )}
      {shapes && (
        <div className="rail-pop" data-pop>
          {(
            [
              ["rect", "Dikdörtgen"],
              ["ellipse", "Daire"],
              ["line", "Çizgi"],
              ["arrow", "Ok"],
            ] as const
          ).map(([id, label]) => (
            <button key={id} type="button" className={tool === id ? "on" : ""} onClick={() => { onTool(id); setShapes(false); }}>
              {label}
            </button>
          ))}
        </div>
      )}
      {stamps && (
        <div className="rail-pop" data-pop>
          {(
            [
              ["check", "✓"],
              ["cross", "✗"],
              ["star", "★"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={stamp === id ? "on" : ""}
              onClick={() => {
                onStamp(id);
                onTool("stamp");
                setStamps(false);
              }}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {clear && (
        <div className="rail-pop" data-pop>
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
                setClear(false);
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
