import React, { useRef, useState } from 'react';
import { Lock } from 'lucide-react';
import type { EngineStyle, HudWidget } from '../engine/widgetTypes';

interface HudWidgetFrameProps {
  widget: HudWidget;
  styleConfig: EngineStyle;
  globalScale: number;
  transparentBody?: boolean;
  onMove: (id: string, x: number, y: number) => void;
  onScale: (id: string, nextScale: number) => void;
  onHover: (widget: HudWidget | null) => void;
  onContextMenu: (widget: HudWidget, clientX: number, clientY: number) => void;
  children: React.ReactNode;
}

export function HudWidgetFrame({
  widget,
  styleConfig,
  globalScale,
  transparentBody = false,
  onMove,
  onScale,
  onHover,
  onContextMenu,
  children,
}: HudWidgetFrameProps) {
  const [dragging, setDragging] = useState(false);
  const dragStateRef = useRef<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    origScale: number;
    mode: 'move' | 'scale';
  } | null>(null);

  if (!widget.visible) return null;

  const isRearrange = widget.mode === 'rearrange';
  const isLocked = widget.mode === 'locked';
  const radiusClass = styleConfig.cornerStyle === 'rounded' ? 'rounded-md' : 'rounded-none';

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Prevent OrbitControls from hijacking widget interactions
    e.stopPropagation();

    if (e.button === 1) {
      // Middle-click reveals widget metadata in top hover pill
      e.preventDefault();
      onHover(widget);
      return;
    }

    if (e.button !== 0 || isLocked) return;

    if (isRearrange) {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      setDragging(true);
      dragStateRef.current = {
        startX: e.clientX,
        startY: e.clientY,
        origX: widget.x,
        origY: widget.y,
        origScale: widget.scale,
        mode: e.shiftKey ? 'scale' : 'move',
      };
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || !dragStateRef.current) return;
    e.stopPropagation();
    const st = dragStateRef.current;
    const dx = e.clientX - st.startX;
    const dy = e.clientY - st.startY;
    if (st.mode === 'scale' || e.shiftKey) {
      const nextScale = st.origScale + (dx - dy) * 0.0045;
      onScale(widget.id, nextScale);
    } else {
      onMove(widget.id, st.origX + dx, st.origY + dy);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    e.stopPropagation();
    setDragging(false);
    dragStateRef.current = null;
  };

  const handleContextMenu = (e: React.MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    onContextMenu(widget, e.clientX, e.clientY);
  };

  const effectiveScale = widget.scale * globalScale;
  const bgStyle = transparentBody
    ? 'transparent'
    : `rgba(8, 14, 24, ${styleConfig.bgOpacity.toFixed(2)})`;

  const outlineColor = isRearrange
    ? '#22c55e'
    : isLocked
    ? 'rgba(255,255,255,0.14)'
    : 'rgba(255,255,255,0.18)';

  return (
    <div
      data-testid={`hud-widget-${widget.id}`}
      data-widget-mode={widget.mode}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onWheel={(e) => e.stopPropagation()}
      onPointerEnter={() => onHover(widget)}
      onPointerLeave={() => onHover(null)}
      onContextMenu={handleContextMenu}
      style={{
        left: `${widget.x}px`,
        top: `${widget.y}px`,
        width: `${widget.width}px`,
        height: `${widget.height}px`,
        transform: `scale(${effectiveScale})`,
        transformOrigin: 'top left',
        backgroundColor: bgStyle,
        borderColor: outlineColor,
        ['--ui-accent' as string]: styleConfig.primaryAccent,
      }}
      className={`pointer-events-auto absolute border transition-colors ${radiusClass} ${
        isRearrange
          ? 'cursor-move ring-1 ring-emerald-500/45'
          : isLocked
          ? 'cursor-default'
          : 'hover:border-[#22d3ee]/70'
      }`}
    >
      {/* Crisp architectural corner brackets */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -left-px -top-px h-2 w-2 border-l border-t"
        style={{ borderColor: isRearrange ? '#22c55e' : styleConfig.primaryAccent }}
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-px -top-px h-2 w-2 border-r border-t"
        style={{ borderColor: isRearrange ? '#22c55e' : styleConfig.primaryAccent }}
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-px -left-px h-2 w-2 border-b border-l"
        style={{ borderColor: isRearrange ? '#22c55e' : styleConfig.primaryAccent }}
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-px -right-px h-2 w-2 border-b border-r"
        style={{ borderColor: isRearrange ? '#22c55e' : styleConfig.primaryAccent }}
      />

      {/* Locked subtle badge */}
      {isLocked && (
        <div
          aria-label="Locked widget"
          className="pointer-events-none absolute right-1.5 top-1.5 z-20 flex items-center gap-0.5 bg-[#07080a]/90 px-1 py-0.5 font-mono text-[9px] text-white/55 border border-white/15"
        >
          <Lock className="h-2.5 w-2.5" aria-hidden="true" />
        </div>
      )}

      {/* Rearrange overlay banner preventing accidental inner clicks while moving/scaling */}
      {isRearrange && (
        <div className="pointer-events-none absolute -top-5 left-0 flex items-center gap-1.5 bg-emerald-600 px-1.5 py-0.5 font-mono text-[9px] font-medium text-black whitespace-nowrap">
          <span>{widget.name}</span>
          <span>·</span>
          <span>Shift+Drag scale</span>
        </div>
      )}

      {/* Content */}
      <div
        className={`h-full w-full ${
          isRearrange || isLocked ? 'pointer-events-none opacity-95' : ''
        }`}
      >
        {children}
      </div>
    </div>
  );
}
