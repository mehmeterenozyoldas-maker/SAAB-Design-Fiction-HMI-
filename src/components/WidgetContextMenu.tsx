import React, { useEffect, useRef } from 'react';
import type { HudWidget, WidgetMode } from '../engine/widgetTypes';

interface WidgetContextMenuProps {
  widget: HudWidget;
  x: number;
  y: number;
  onClose: () => void;
  onSetMode: (id: string, mode: WidgetMode) => void;
  onToggleVisible: (id: string) => void;
  onResetScale: (id: string) => void;
  onRestoreValues: (id: string) => void;
  onSetAllMode: (mode: WidgetMode) => void;
}

export function WidgetContextMenu({
  widget,
  x,
  y,
  onClose,
  onSetMode,
  onToggleVisible,
  onResetScale,
  onRestoreValues,
  onSetAllMode,
}: WidgetContextMenuProps) {
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  const safeLeft = Math.min(x, window.innerWidth - 216);
  const safeTop = Math.min(y, window.innerHeight - 310);

  const itemClass = (active = false) =>
    `flex w-full items-center justify-between px-3 py-1.5 text-left font-mono text-[10px] tracking-wide transition-colors hover:bg-white/10 ${
      active ? 'text-[#c8a951]' : 'text-white/85'
    }`;

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label={`Widget options for ${widget.name}`}
      onPointerDown={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
      style={{ left: `${Math.max(8, safeLeft)}px`, top: `${Math.max(8, safeTop)}px` }}
      className="pointer-events-auto fixed z-50 w-[204px] border border-white/22 bg-[#0a0b0e]/96 py-1 shadow-2xl"
    >
      <div className="border-b border-white/12 px-3 py-1.5 font-mono text-[10px] text-white/50 truncate">
        {widget.name} · {widget.module}
      </div>

      <button
        type="button"
        role="menuitem"
        className={itemClass(widget.mode === 'locked')}
        onClick={() => { onSetMode(widget.id, 'locked'); onClose(); }}
      >
        <span>LOCKED</span>
        {widget.mode === 'locked' && <span>●</span>}
      </button>
      <button
        type="button"
        role="menuitem"
        className={itemClass(widget.mode === 'rearrange')}
        onClick={() => { onSetMode(widget.id, 'rearrange'); onClose(); }}
      >
        <span>REARRANGE</span>
        {widget.mode === 'rearrange' && <span className="text-emerald-400">●</span>}
      </button>
      <button
        type="button"
        role="menuitem"
        className={itemClass(widget.mode === 'interactive')}
        onClick={() => { onSetMode(widget.id, 'interactive'); onClose(); }}
      >
        <span>INTERACTIVE</span>
        {widget.mode === 'interactive' && <span>●</span>}
      </button>

      <div className="my-1 border-t border-white/10" />

      <button
        type="button"
        role="menuitem"
        className={itemClass()}
        onClick={() => { onToggleVisible(widget.id); onClose(); }}
      >
        <span>SHOW IN PANEL</span>
        <span className="text-white/50">{widget.visible ? 'ON' : 'OFF'}</span>
      </button>
      <button
        type="button"
        role="menuitem"
        className={itemClass()}
        onClick={() => { onResetScale(widget.id); onClose(); }}
      >
        <span>RESET SCALE</span>
        <span className="text-white/45">{Math.round(widget.scale * 100)}%</span>
      </button>
      <button
        type="button"
        role="menuitem"
        className={itemClass()}
        onClick={() => { onRestoreValues(widget.id); onClose(); }}
      >
        <span>RESTORE VALUES</span>
      </button>

      <div className="my-1 border-t border-white/10" />

      <button
        type="button"
        role="menuitem"
        className={itemClass()}
        onClick={() => { onSetAllMode('locked'); onClose(); }}
      >
        <span>LOCK ALL</span>
      </button>
      <button
        type="button"
        role="menuitem"
        className={itemClass()}
        onClick={() => { onSetAllMode('rearrange'); onClose(); }}
      >
        <span>REARRANGE ALL</span>
      </button>
      <button
        type="button"
        role="menuitem"
        className={itemClass()}
        onClick={() => { onSetAllMode('interactive'); onClose(); }}
      >
        <span>INTERACTIVE ALL</span>
      </button>
    </div>
  );
}
