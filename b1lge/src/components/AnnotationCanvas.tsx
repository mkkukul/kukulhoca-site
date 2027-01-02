"use client";

import { useEffect, useRef } from "react";
import type { CursorBadge, Laser, Point, Stroke } from "@/lib/types";

export type Tool = "pen" | "highlighter" | "line" | "arrow" | "rect" | "ellipse" | "stamp" | "text" | "eraser" | "laser" | "ruler";

type Props = {
  strokes: Stroke[];
  lasers: Laser[];
  cursors: CursorBadge[];
  enabled: boolean;
  tool: Tool;
  color: string;
  width: number;
  stamp: "check" | "cross" | "star";
  authorName: string;
  onStroke: (stroke: Omit<Stroke, "authorId" | "authorName">) => void;
  onErase: (point: Point) => void;
  onLaser: (point: Point) => void;
  onCursor: (point: Point) => void;
};

function drawStroke(ctx: CanvasRenderingContext2D, stroke: Stroke, w: number, h: number) {
  if (stroke.points.length === 0) return;
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = stroke.color;
  ctx.fillStyle = stroke.color;
  ctx.lineWidth = stroke.tool === "highlighter" ? stroke.width * 3.2 : stroke.width;
  ctx.globalAlpha = stroke.tool === "highlighter" ? 0.35 : 1;

  const pts = stroke.points.map((p) => ({ x: p.x * w, y: p.y * h }));

  if (stroke.tool === "text" && stroke.text) {
    ctx.globalAlpha = 1;
    ctx.font = `${Math.max(16, stroke.width * 6)}px Manrope, sans-serif`;
    ctx.fillText(stroke.text, pts[0].x, pts[0].y);
    ctx.restore();
    return;
  }

  if (stroke.tool === "stamp") {
    const mark = stroke.stamp === "cross" ? "✗" : stroke.stamp === "star" ? "★" : "✓";
    ctx.globalAlpha = 1;
    ctx.font = `${Math.max(22, stroke.width * 8)}px sans-serif`;
    ctx.fillText(mark, pts[0].x, pts[0].y);
    ctx.restore();
    return;
  }

  if (stroke.tool === "line" || stroke.tool === "arrow" || stroke.tool === "rect" || stroke.tool === "ellipse" || stroke.tool === "ruler") {
    const a = pts[0];
    const b = pts[pts.length - 1];
    ctx.beginPath();
    if (stroke.tool === "ruler") {
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      const len = Math.round(Math.hypot(b.x - a.x, b.y - a.y));
      ctx.font = "700 13px Nunito, sans-serif";
      ctx.fillText(`${len}`, (a.x + b.x) / 2 + 6, (a.y + b.y) / 2 - 6);
      ctx.restore();
      return;
    }
    if (stroke.tool === "rect") ctx.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y);
    else if (stroke.tool === "ellipse") {
      ctx.ellipse((a.x + b.x) / 2, (a.y + b.y) / 2, Math.abs(b.x - a.x) / 2, Math.abs(b.y - a.y) / 2, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      if (stroke.tool === "arrow") {
        const angle = Math.atan2(b.y - a.y, b.x - a.x);
        ctx.beginPath();
        ctx.moveTo(b.x, b.y);
        ctx.lineTo(b.x - 14 * Math.cos(angle - 0.4), b.y - 14 * Math.sin(angle - 0.4));
        ctx.lineTo(b.x - 14 * Math.cos(angle + 0.4), b.y - 14 * Math.sin(angle + 0.4));
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();
    return;
  }

  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length - 1; i += 1) {
    const midX = (pts[i].x + pts[i + 1].x) / 2;
    const midY = (pts[i].y + pts[i + 1].y) / 2;
    ctx.quadraticCurveTo(pts[i].x, pts[i].y, midX, midY);
  }
  const last = pts[pts.length - 1];
  ctx.lineTo(last.x, last.y);
  ctx.stroke();
  ctx.restore();
}

export function AnnotationCanvas(props: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const points = useRef<Point[]>([]);
  const live = useRef<Stroke | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const parent = canvas.parentElement;
    if (!parent) return;

    const paint = () => {
      const rect = parent.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      canvas.style.width = `${rect.width}px`;
      canvas.style.height = `${rect.height}px`;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, rect.width, rect.height);
      for (const stroke of props.strokes) drawStroke(ctx, stroke, rect.width, rect.height);
      if (live.current) drawStroke(ctx, live.current, rect.width, rect.height);
    };

    paint();
    const observer = new ResizeObserver(paint);
    observer.observe(parent);
    return () => observer.disconnect();
  }, [props.strokes]);

  function localPoint(event: React.PointerEvent<HTMLCanvasElement>): Point {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) / rect.width,
      y: (event.clientY - rect.top) / rect.height,
    };
  }

  function redrawLive() {
    const canvas = canvasRef.current;
    const parent = canvas?.parentElement;
    if (!canvas || !parent) return;
    const rect = parent.getBoundingClientRect();
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, rect.width, rect.height);
    for (const stroke of props.strokes) drawStroke(ctx, stroke, rect.width, rect.height);
    if (live.current) drawStroke(ctx, live.current, rect.width, rect.height);
  }

  return (
    <div className="pointer-events-none absolute inset-0">
      <canvas
        ref={canvasRef}
        className={`annotate-canvas tool-${props.tool} absolute inset-0 h-full w-full ${props.enabled ? "pointer-events-auto" : "pointer-events-none"}`}
        onPointerDown={(event) => {
          if (!props.enabled) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          const point = localPoint(event);
          drawing.current = true;
          points.current = [point];
          if (props.tool !== "eraser") props.onCursor(point);
          if (props.tool === "laser") {
            props.onLaser(point);
            return;
          }
          if (props.tool === "eraser") {
            props.onErase(point);
            return;
          }
          if (props.tool === "text") {
            const text = window.prompt("Metin kutusu");
            drawing.current = false;
            if (!text) return;
            props.onStroke({
              id: crypto.randomUUID(),
              tool: "text",
              color: props.color,
              width: props.width,
              points: [point],
              text: text.slice(0, 180),
            });
            return;
          }
          if (props.tool === "stamp") {
            drawing.current = false;
            props.onStroke({
              id: crypto.randomUUID(),
              tool: "stamp",
              color: props.color,
              width: props.width,
              points: [point],
              stamp: props.stamp,
            });
            return;
          }
          const pressure = event.pointerType === "pen" && event.pressure > 0 ? event.pressure : 0.5;
          live.current = {
            id: "live",
            authorId: "me",
            authorName: props.authorName,
            tool: props.tool === "highlighter" ? "highlighter" : props.tool === "pen" ? "pen" : props.tool === "ruler" ? "ruler" : props.tool,
            color: props.color,
            width: Math.max(1, props.width * (0.6 + pressure)),
            points: [point],
          };
        }}
        onPointerMove={(event) => {
          if (!props.enabled) return;
          const point = localPoint(event);
          if (drawing.current && props.tool !== "eraser") props.onCursor(point);
          if (!drawing.current) return;
          if (props.tool === "laser") {
            props.onLaser(point);
            return;
          }
          if (props.tool === "eraser") {
            props.onErase(point);
            return;
          }
          points.current.push(point);
          if (live.current) {
            live.current = { ...live.current, points: [...points.current] };
            redrawLive();
          }
        }}
        onPointerUp={() => {
          if (!drawing.current) return;
          drawing.current = false;
          if (props.tool === "laser" || props.tool === "eraser" || props.tool === "text" || props.tool === "stamp") {
            live.current = null;
            return;
          }
          if (points.current.length > 0) {
            props.onStroke({
              id: crypto.randomUUID(),
              tool: props.tool === "highlighter" ? "highlighter" : props.tool === "pen" ? "pen" : props.tool === "ruler" ? "ruler" : props.tool,
              color: props.color,
              width: live.current?.width || props.width,
              points: points.current.slice(0, 2500),
            });
          }
          live.current = null;
          points.current = [];
        }}
        onPointerCancel={() => {
          drawing.current = false;
          live.current = null;
          points.current = [];
        }}
      />
      {props.lasers.map((laser) => (
        <div
          key={laser.authorId}
          className="laser-dot absolute"
          style={{ left: `${laser.x * 100}%`, top: `${laser.y * 100}%`, transform: "translate(-50%, -50%)" }}
          title={laser.authorName}
        >
          <span className="laser-name">{laser.authorName}</span>
        </div>
      ))}
      {props.cursors.map((cursor) => (
        <div
          key={cursor.authorId}
          className="absolute rounded-full bg-[#10151d]/90 px-2 py-0.5 text-[11px] text-white"
          style={{ left: `${cursor.x * 100}%`, top: `${cursor.y * 100}%`, transform: "translate(10px, -18px)" }}
        >
          {cursor.authorName}
        </div>
      ))}
    </div>
  );
}
