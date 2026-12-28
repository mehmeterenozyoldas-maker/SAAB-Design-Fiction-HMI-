import {
  createDefaultWidgets,
  type HudWidget,
  type WidgetMode,
  type WidgetType,
} from './widgetTypes';

export const STORAGE_KEY_LAYOUT = 'saab_wad_v4_layout';
export const MIN_WIDGET_SCALE = 0.5;
export const MAX_WIDGET_SCALE = 2.5;

export function clampWidgetScale(scale: number): number {
  if (!Number.isFinite(scale)) return 1.0;
  return Math.max(MIN_WIDGET_SCALE, Math.min(MAX_WIDGET_SCALE, Math.round(scale * 100) / 100));
}

export function clampWidgetPosition(
  x: number,
  y: number,
  width: number,
  height: number,
  scale: number,
  vw: number,
  vh: number,
  limitToFrame: boolean
): { x: number; y: number } {
  if (!limitToFrame) {
    return { x: Math.round(x), y: Math.round(y) };
  }
  const scaledW = width * scale;
  const scaledH = height * scale;
  const maxX = Math.max(0, vw - scaledW);
  const maxY = Math.max(0, vh - scaledH);
  return {
    x: Math.round(Math.max(0, Math.min(maxX, x))),
    y: Math.round(Math.max(0, Math.min(maxY, y))),
  };
}

/**
 * Automatically reflows non-manually-dragged docked panels on viewport resize
 * so rails and docks never clip or collide on laptop or narrow embedded screens.
 */
export function autoFitWidgetsToViewport(
  widgets: HudWidget[],
  vw: number,
  vh: number,
  limitToFrame = true
): HudWidget[] {
  const defaults = createDefaultWidgets(vw, vh);
  const defaultById = new Map(defaults.map((d) => [d.id, d]));

  return widgets.map((w) => {
    const def = defaultById.get(w.id);
    if (def && !w.isManuallyPlaced) {
      return {
        ...w,
        x: def.x,
        y: def.y,
        width: def.width,
        height: def.height,
      };
    }
    const clamped = clampWidgetPosition(w.x, w.y, w.width, w.height, w.scale, vw, vh, limitToFrame);
    return { ...w, x: clamped.x, y: clamped.y };
  });
}

export function setWidgetMode(
  widgets: HudWidget[],
  id: string,
  mode: WidgetMode
): HudWidget[] {
  return widgets.map((w) => (w.id === id ? { ...w, mode } : w));
}

export function setAllWidgetsMode(
  widgets: HudWidget[],
  mode: WidgetMode
): HudWidget[] {
  return widgets.map((w) => ({ ...w, mode }));
}

export function toggleWidgetVisibility(
  widgets: HudWidget[],
  id: string,
  visible?: boolean
): HudWidget[] {
  return widgets.map((w) =>
    w.id === id ? { ...w, visible: visible !== undefined ? visible : !w.visible } : w
  );
}

export function resetWidgetScale(
  widgets: HudWidget[],
  id: string
): HudWidget[] {
  return widgets.map((w) => (w.id === id ? { ...w, scale: 1.0 } : w));
}

export function moveWidget(
  widgets: HudWidget[],
  id: string,
  nextX: number,
  nextY: number,
  vw: number,
  vh: number,
  limitToFrame: boolean
): HudWidget[] {
  return widgets.map((w) => {
    if (w.id !== id || w.mode === 'locked') return w;
    const clamped = clampWidgetPosition(nextX, nextY, w.width, w.height, w.scale, vw, vh, limitToFrame);
    return { ...w, x: clamped.x, y: clamped.y, isManuallyPlaced: true };
  });
}

export function scaleWidget(
  widgets: HudWidget[],
  id: string,
  nextScale: number,
  vw: number,
  vh: number,
  limitToFrame: boolean
): HudWidget[] {
  return widgets.map((w) => {
    if (w.id !== id || w.mode === 'locked') return w;
    const scale = clampWidgetScale(nextScale);
    const clamped = clampWidgetPosition(w.x, w.y, w.width, w.height, scale, vw, vh, limitToFrame);
    return { ...w, scale, x: clamped.x, y: clamped.y };
  });
}

export function spawnExtraWidget(
  widgets: HudWidget[],
  kind: 'extra_wheel' | 'extra_toggle' | 'extra_graph' | 'extra_note',
  vw: number,
  vh: number
): HudWidget[] {
  const index = widgets.filter((w) => w.type === kind).length + 1;
  const offset = (widgets.length % 5) * 24;
  const centerX = Math.round(Math.max(40, vw / 2 - 90 + offset));
  const centerY = Math.round(Math.max(80, vh / 2 - 60 + offset));

  const templates: Record<
    'extra_wheel' | 'extra_toggle' | 'extra_graph' | 'extra_note',
    { name: string; module: string; width: number; height: number; customTitle?: string; customBody?: string }
  > = {
    extra_wheel: {
      name: `Aux Wheel ${index}`,
      module: 'Wheels',
      width: 196,
      height: 100,
      customTitle: `AUX ${index}`,
    },
    extra_toggle: {
      name: `Aux Toggle ${index}`,
      module: 'Toggle',
      width: 156,
      height: 62,
      customTitle: `GATE 0${index}`,
    },
    extra_graph: {
      name: `Signal Plot ${index}`,
      module: 'Graph_Trace',
      width: 212,
      height: 108,
      customTitle: `CH 0${index} TRACE`,
    },
    extra_note: {
      name: `Note Plate ${index}`,
      module: 'Editorial_Plate',
      width: 216,
      height: 112,
      customTitle: `0${index + 7} / Annotation`,
      customBody: 'Custom HUD module placed in viewport. Drag in Rearrange mode or right-click for controls.',
    },
  };

  const tpl = templates[kind];
  const widget: HudWidget = {
    id: `w-${kind}-${Date.now()}-${index}`,
    name: tpl.name,
    module: tpl.module,
    type: kind as WidgetType,
    x: centerX,
    y: centerY,
    width: tpl.width,
    height: tpl.height,
    scale: 1.0,
    mode: 'interactive',
    visible: true,
    isManuallyPlaced: true,
    customValue: 0.5,
    customBool: false,
    customTitle: tpl.customTitle,
    customBody: tpl.customBody,
  };

  return [...widgets, widget];
}

export function formatHoverPill(w: HudWidget): string {
  const pct = `${Math.round(w.scale * 100)}%`;
  const modeLabel = w.mode.toUpperCase();
  return `${pct} | ${w.name} | ${w.module} | ${modeLabel} | (${Math.round(w.x)}, ${Math.round(w.y)})`;
}

export function loadPersistedWidgets(vw: number, vh: number): HudWidget[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_LAYOUT);
    if (!raw) return createDefaultWidgets(vw, vh);
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return createDefaultWidgets(vw, vh);
    }
    const valid = parsed.every(
      (item) =>
        item &&
        typeof item.id === 'string' &&
        typeof item.x === 'number' &&
        typeof item.y === 'number' &&
        typeof item.scale === 'number' &&
        typeof item.mode === 'string'
    );
    if (!valid) return createDefaultWidgets(vw, vh);
    return autoFitWidgetsToViewport(parsed as HudWidget[], vw, vh, true);
  } catch {
    return createDefaultWidgets(vw, vh);
  }
}

export function savePersistedWidgets(widgets: HudWidget[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY_LAYOUT, JSON.stringify(widgets));
  } catch {
    // Ignore quota/storage errors in private contexts
  }
}
