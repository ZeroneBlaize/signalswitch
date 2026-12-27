import { useEffect, useRef } from 'react';
import {
  beamColorHex,
  type LevelDefinition,
  type PlacedPiece,
  type PlaceableType,
  type TraceResult,
} from '../engine/types.ts';

interface CanvasBoardProps {
  level: LevelDefinition;
  placed: PlacedPiece[];
  trace: TraceResult;
  dark: boolean;
  cursor: { x: number; y: number } | null;
  selectedTool: PlaceableType | 'erase';
  onCellClick: (x: number, y: number) => void;
  onCellHover?: (pos: { x: number; y: number } | null) => void;
}

export function CanvasBoard({
  level,
  placed,
  trace,
  dark,
  cursor,
  selectedTool,
  onCellClick,
  onCellHover,
}: CanvasBoardProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssSize = 448;
    canvas.width = cssSize * dpr;
    canvas.height = cssSize * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let rafId = 0;

    const render = (timeMs: number) => {
      const pad = 16;
      const cellSize = Math.min(
        (cssSize - pad * 2) / level.width,
        (cssSize - pad * 2) / level.height,
      );
      const offsetX = (cssSize - cellSize * level.width) / 2;
      const offsetY = (cssSize - cellSize * level.height) / 2;

      const bg = dark ? '#0f172a' : '#f1f0eb';
      const tile = dark ? '#1e293b' : '#ffffff';
      const tileBorder = dark ? '#334155' : '#e2e8f0';
      const wallFill = dark ? '#475569' : '#1e293b';
      const ink = dark ? '#f8fafc' : '#0f172a';

      ctx.clearRect(0, 0, cssSize, cssSize);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, cssSize, cssSize);

      // Draw ceramic tiles
      for (let y = 0; y < level.height; y += 1) {
        for (let x = 0; x < level.width; x += 1) {
          const tx = offsetX + x * cellSize + 3;
          const ty = offsetY + y * cellSize + 3;
          const tw = cellSize - 6;
          ctx.fillStyle = tile;
          ctx.strokeStyle = tileBorder;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.roundRect(tx, ty, tw, tw, 9);
          ctx.fill();
          ctx.stroke();
        }
      }

      // Hover/keyboard cursor highlight
      if (cursor) {
        const tx = offsetX + cursor.x * cellSize + 2;
        const ty = offsetY + cursor.y * cellSize + 2;
        ctx.strokeStyle = selectedTool === 'erase' ? '#f43f5e' : '#0ea5e9';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(tx, ty, cellSize - 4, cellSize - 4, 10);
        ctx.stroke();
      }

      const cx = (gx: number) => offsetX + (gx + 0.5) * cellSize;
      const cy = (gy: number) => offsetY + (gy + 0.5) * cellSize;

      // Draw optical beams with soft glow
      const pulsePhase = reducedMotion ? 0 : (timeMs * 0.04) % 24;
      for (const seg of trace.segments) {
        const col = beamColorHex(seg.color);
        ctx.save();
        ctx.strokeStyle = col;
        ctx.lineCap = 'round';
        ctx.lineWidth = 8;
        ctx.globalAlpha = 0.22;
        ctx.beginPath();
        ctx.moveTo(cx(seg.x1), cy(seg.y1));
        ctx.lineTo(cx(seg.x2), cy(seg.y2));
        ctx.stroke();

        ctx.globalAlpha = 0.96;
        ctx.lineWidth = 3.6;
        ctx.beginPath();
        ctx.moveTo(cx(seg.x1), cy(seg.y1));
        ctx.lineTo(cx(seg.x2), cy(seg.y2));
        ctx.stroke();

        if (!reducedMotion) {
          ctx.strokeStyle = '#ffffff';
          ctx.globalAlpha = 0.65;
          ctx.lineWidth = 1.6;
          ctx.setLineDash([5, 19]);
          ctx.lineDashOffset = -pulsePhase;
          ctx.beginPath();
          ctx.moveTo(cx(seg.x1), cy(seg.y1));
          ctx.lineTo(cx(seg.x2), cy(seg.y2));
          ctx.stroke();
        }
        ctx.restore();
      }

      // Draw fixed cells
      const recMap = new Map(trace.receiverStates.map((r) => [`${r.x},${r.y}`, r]));
      for (const cell of level.fixed) {
        const px = cx(cell.x);
        const py = cy(cell.y);
        const r = cellSize * 0.3;

        if (cell.type === 'wall') {
          ctx.fillStyle = wallFill;
          ctx.beginPath();
          ctx.roundRect(offsetX + cell.x * cellSize + 5, offsetY + cell.y * cellSize + 5, cellSize - 10, cellSize - 10, 8);
          ctx.fill();
        } else if (cell.type === 'emitter') {
          const col = beamColorHex(cell.color ?? 1);
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.arc(px, py, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2.5;
          ctx.stroke();
          // Direction chevron
          const dx = cell.dir === 'E' ? 1 : cell.dir === 'W' ? -1 : 0;
          const dy = cell.dir === 'S' ? 1 : cell.dir === 'N' ? -1 : 0;
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(px + dx * (r * 0.52), py + dy * (r * 0.52), 4, 0, Math.PI * 2);
          ctx.fill();
        } else if (cell.type === 'receiver') {
          const rs = recMap.get(`${cell.x},${cell.y}`);
          const col = beamColorHex(cell.color ?? 1);
          ctx.save();
          if (rs?.powered) {
            ctx.fillStyle = col;
            ctx.globalAlpha = 0.25;
            ctx.beginPath();
            ctx.arc(px, py, r * 1.4, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.globalAlpha = 1;
          ctx.fillStyle = rs?.powered ? col : dark ? '#0f172a' : '#f8fafc';
          ctx.strokeStyle = col;
          ctx.lineWidth = rs?.powered ? 4 : 3;
          ctx.beginPath();
          ctx.arc(px, py, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          // Target core ring
          ctx.fillStyle = rs?.powered ? '#ffffff' : col;
          ctx.beginPath();
          ctx.arc(px, py, r * 0.34, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else if (cell.type === 'portal') {
          ctx.strokeStyle = '#8b5cf6';
          ctx.lineWidth = 3;
          ctx.setLineDash([4, 3]);
          ctx.beginPath();
          ctx.arc(px, py, r * 0.95, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = '#8b5cf6';
          ctx.font = '700 13px JetBrains Mono, monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(cell.portalId ?? 'A', px, py);
        }
      }

      // Draw placed optical pieces
      for (const piece of placed) {
        const px = cx(piece.x);
        const py = cy(piece.y);
        const half = cellSize * 0.29;
        ctx.save();
        ctx.strokeStyle = ink;
        ctx.lineCap = 'round';
        if (piece.type === 'mirror_slash') {
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.moveTo(px - half, py + half);
          ctx.lineTo(px + half, py - half);
          ctx.stroke();
        } else if (piece.type === 'mirror_backslash') {
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.moveTo(px - half, py - half);
          ctx.lineTo(px + half, py + half);
          ctx.stroke();
        } else if (piece.type === 'splitter') {
          ctx.fillStyle = dark ? '#334155' : '#e0f2fe';
          ctx.strokeStyle = '#0ea5e9';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(px, py - half);
          ctx.lineTo(px + half, py);
          ctx.lineTo(px, py + half);
          ctx.lineTo(px - half, py);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else {
          const fcol =
            piece.type === 'filter_amber' ? '#f59e0b' : piece.type === 'filter_cyan' ? '#0ea5e9' : '#ec4899';
          ctx.fillStyle = fcol;
          ctx.globalAlpha = 0.25;
          ctx.beginPath();
          ctx.roundRect(px - half, py - half, half * 2, half * 2, 7);
          ctx.fill();
          ctx.globalAlpha = 1;
          ctx.strokeStyle = fcol;
          ctx.lineWidth = 3;
          ctx.stroke();
        }
        ctx.restore();
      }

      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(render);
      }
    };

    render(0);
    if (!reducedMotion) {
      rafId = window.requestAnimationFrame(render);
    }
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [level, placed, trace, dark, cursor, selectedTool]);

  const toGridCoords = (clientX: number, clientY: number): { x: number; y: number } | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const cssSize = 448;
    const sx = ((clientX - rect.left) / rect.width) * cssSize;
    const sy = ((clientY - rect.top) / rect.height) * cssSize;
    const pad = 16;
    const cellSize = Math.min((cssSize - pad * 2) / level.width, (cssSize - pad * 2) / level.height);
    const offsetX = (cssSize - cellSize * level.width) / 2;
    const offsetY = (cssSize - cellSize * level.height) / 2;
    const gx = Math.floor((sx - offsetX) / cellSize);
    const gy = Math.floor((sy - offsetY) / cellSize);
    if (gx < 0 || gy < 0 || gx >= level.width || gy >= level.height) return null;
    return { x: gx, y: gy };
  };

  return (
    <canvas
      ref={canvasRef}
      className="board-canvas"
      width={448}
      height={448}
      aria-label={`${level.title} optical puzzle grid`}
      onClick={(e) => {
        const pt = toGridCoords(e.clientX, e.clientY);
        if (pt) onCellClick(pt.x, pt.y);
      }}
      onMouseMove={(e) => {
        if (!onCellHover) return;
        onCellHover(toGridCoords(e.clientX, e.clientY));
      }}
      onMouseLeave={() => onCellHover?.(null)}
    />
  );
}
