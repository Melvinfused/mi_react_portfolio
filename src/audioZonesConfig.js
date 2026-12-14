import { sampleCustomBand } from './audioPulse.js';

export const DEFAULT_ZONES = [
  {
    id: 'zone-bottom-bass',
    name: 'Bottom Bass Lift',
    enabled: true,
    area: { type: 'edge', edge: 'bottom', size: 28, feather: 12 },
    band: 'bass',
    threshold: 0.14,
    sensitivity: 1.8,
    attack: 0.55,
    release: 0.16,
    mode: 'level',
    cooldown: 160,
    effect: 'displacement',
    intensity: 1.0,
  },
  {
    id: 'zone-center-sub',
    name: 'Center Sub-Bass Pulse',
    enabled: true,
    area: { type: 'circle', cx: 50, cy: 50, radius: 42, feather: 22 },
    band: 'subBass',
    threshold: 0.18,
    sensitivity: 2.0,
    attack: 0.85,
    release: 0.14,
    mode: 'beat',
    cooldown: 260,
    effect: 'brightness',
    intensity: 1.0,
  },
  {
    id: 'zone-left-mid',
    name: 'Left Mid Density',
    enabled: true,
    area: { type: 'edge', edge: 'left', size: 22, feather: 10 },
    band: 'mid',
    threshold: 0.10,
    sensitivity: 1.9,
    attack: 0.5,
    release: 0.18,
    mode: 'level',
    cooldown: 160,
    effect: 'density',
    intensity: 0.9,
  },
  {
    id: 'zone-right-mid',
    name: 'Right Mid Density',
    enabled: true,
    area: { type: 'edge', edge: 'right', size: 22, feather: 10 },
    band: 'mid',
    threshold: 0.10,
    sensitivity: 1.9,
    attack: 0.5,
    release: 0.18,
    mode: 'level',
    cooldown: 160,
    effect: 'density',
    intensity: 0.9,
  },
  {
    id: 'zone-top-treble',
    name: 'Top Treble Sparkles',
    enabled: true,
    area: { type: 'edge', edge: 'top', size: 24, feather: 10 },
    band: 'treble',
    threshold: 0.06,
    sensitivity: 2.4,
    attack: 0.75,
    release: 0.22,
    mode: 'beat',
    cooldown: 140,
    effect: 'brightness',
    intensity: 1.0,
  },
];

export const DEFAULT_POPS_CONFIG = {
  enabled: true,
  chance: 0.4, // 40%
  sensitivity: 1.4,
  cooldown: 120, // ms
  maxActive: 8,
  size: 1.0,
  fadeMs: 520,
  area: { x: 0, y: 0, width: 100, height: 100 },
};

// Shared live store so dev tuning panel updates zones/pops without re-mounting WebGL
export const liveTuningStore = {
  zones: DEFAULT_ZONES,
  pops: DEFAULT_POPS_CONFIG,
  onDebugFrame: null,
};

function clamp(v, min, max) {
  return Math.min(max, Math.max(min, v));
}

function smoothstep01(t) {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}

/**
 * Compute normalized soft-falloff weight in [0, 1] for a viewport point (xPct, yPct).
 * Circles use `aspect` (width / height) so they stay geometrically circular on all screens.
 */
export function computeZoneWeight(area, xPct, yPct, aspect = 1) {
  if (!area) return 0;
  const feather = Math.max(0.5, Number(area.feather ?? 10));

  if (area.type === 'circle') {
    const cx = Number(area.cx ?? 50);
    const cy = Number(area.cy ?? 50);
    const r = Math.max(1, Number(area.radius ?? 25));
    let dx = xPct - cx;
    let dy = yPct - cy;
    if (aspect >= 1) {
      dx *= aspect;
    } else if (aspect > 0) {
      dy /= aspect;
    }
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist >= r) return 0;
    if (dist <= r - feather) return 1;
    return smoothstep01((r - dist) / feather);
  }

  let rx = Number(area.x ?? 0);
  let ry = Number(area.y ?? 0);
  let rw = Number(area.width ?? 100);
  let rh = Number(area.height ?? 100);

  if (area.type === 'edge') {
    const sz = clamp(Number(area.size ?? 25), 2, 100);
    if (area.edge === 'top') {
      rx = 0; ry = 0; rw = 100; rh = sz;
    } else if (area.edge === 'bottom') {
      rx = 0; ry = 100 - sz; rw = 100; rh = sz;
    } else if (area.edge === 'left') {
      rx = 0; ry = 0; rw = sz; rh = 100;
    } else {
      rx = 100 - sz; ry = 0; rw = sz; rh = 100;
    }
  }

  const distLeft = xPct - rx;
  const distRight = rx + rw - xPct;
  const distTop = yPct - ry;
  const distBottom = ry + rh - yPct;
  const minDist = Math.min(distLeft, distRight, distTop, distBottom);

  if (minDist <= 0) return 0;
  if (minDist >= feather) return 1;
  return smoothstep01(minDist / feather);
}

export function getZoneCenterPct(area) {
  if (!area) return { cx: 50, cy: 50 };
  if (area.type === 'circle') return { cx: area.cx ?? 50, cy: area.cy ?? 50 };
  if (area.type === 'edge') {
    const sz = area.size ?? 25;
    if (area.edge === 'top') return { cx: 50, cy: sz * 0.5 };
    if (area.edge === 'bottom') return { cx: 50, cy: 100 - sz * 0.5 };
    if (area.edge === 'left') return { cx: sz * 0.5, cy: 50 };
    return { cx: 100 - sz * 0.5, cy: 50 };
  }
  return {
    cx: (area.x ?? 0) + (area.width ?? 100) * 0.5,
    cy: (area.y ?? 0) + (area.height ?? 100) * 0.5,
  };
}

/**
 * Precomputes cell-to-zone weights on resize/edit and updates per-frame RGBA texture
 * with zero heap allocations inside the animation loop.
 */
export function createZoneEngine() {
  const MAX_ZONES = 16;
  const zoneValues = new Float32Array(MAX_ZONES);
  const zonePrevSignal = new Float32Array(MAX_ZONES);
  const zoneLastBeatTime = new Float64Array(MAX_ZONES);
  const zoneBeatAge = new Float32Array(MAX_ZONES);

  let zones = DEFAULT_ZONES;
  let cols = 0;
  let rows = 0;
  let texData = new Uint8Array(4);

  // Flat precomputed mapping: activeCellIndices -> offsets into cellEntries
  let activeCount = 0;
  let activeCellIdx = new Int32Array(0);
  let activeEntryStart = new Int32Array(0);
  let activeEntryLen = new Uint8Array(0);
  let entryZoneIdx = new Uint8Array(0);
  let entryWeight = new Float32Array(0);
  let entryDistFromCenter = new Float32Array(0);

  const rebuildGrid = (newCols, newRows) => {
    cols = Math.max(1, newCols);
    rows = Math.max(1, newRows);
    const totalCells = cols * rows;
    if (texData.length !== totalCells * 4) {
      texData = new Uint8Array(totalCells * 4);
    }

    const activeZonesCount = Math.min(zones.length, MAX_ZONES);
    const maxEntries = totalCells * Math.max(1, activeZonesCount);

    if (activeCellIdx.length < totalCells) {
      activeCellIdx = new Int32Array(totalCells);
      activeEntryStart = new Int32Array(totalCells);
      activeEntryLen = new Uint8Array(totalCells);
    }
    if (entryZoneIdx.length < maxEntries) {
      entryZoneIdx = new Uint8Array(maxEntries);
      entryWeight = new Float32Array(maxEntries);
      entryDistFromCenter = new Float32Array(maxEntries);
    }

    activeCount = 0;
    let entryCursor = 0;
    const aspect = cols / Math.max(1, rows);

    for (let r = 0; r < rows; r++) {
      const yPct = ((r + 0.5) / rows) * 100;
      for (let c = 0; c < cols; c++) {
        const xPct = ((c + 0.5) / cols) * 100;
        const cellIdx = r * cols + c;
        const startCursor = entryCursor;
        let countForCell = 0;

        for (let z = 0; z < activeZonesCount; z++) {
          const zone = zones[z];
          if (!zone || !zone.enabled) continue;
          const w = computeZoneWeight(zone.area, xPct, yPct, aspect);
          if (w > 0.005) {
            const center = getZoneCenterPct(zone.area);
            const dx = (xPct - center.cx) / 100;
            const dy = (yPct - center.cy) / 100;
            entryZoneIdx[entryCursor] = z;
            entryWeight[entryCursor] = w;
            entryDistFromCenter[entryCursor] = Math.sqrt(dx * dx + dy * dy);
            entryCursor++;
            countForCell++;
          }
        }

        if (countForCell > 0) {
          activeCellIdx[activeCount] = cellIdx;
          activeEntryStart[activeCount] = startCursor;
          activeEntryLen[activeCount] = countForCell;
          activeCount++;
        }
      }
    }

    // Reset neutral defaults in texture buffer (R=128 neutral density, G/B/A=0)
    for (let i = 0; i < totalCells; i++) {
      const base = i * 4;
      texData[base] = 128;
      texData[base + 1] = 0;
      texData[base + 2] = 0;
      texData[base + 3] = 0;
    }
  };

  const setZones = (nextZones) => {
    zones = Array.isArray(nextZones) ? nextZones : DEFAULT_ZONES;
    if (cols > 0 && rows > 0) {
      rebuildGrid(cols, rows);
    }
  };

  const update = (audioFrame, nowMs, dtSec) => {
    const count = Math.min(zones.length, MAX_ZONES);
    for (let z = 0; z < count; z++) {
      const zone = zones[z];
      if (!zone || !zone.enabled) {
        zoneValues[z] = 0;
        continue;
      }

      let raw = 0;
      if (audioFrame && audioFrame.active) {
        if (typeof zone.band === 'string') {
          raw = audioFrame.bands[zone.band] ?? 0;
        } else if (zone.band && typeof zone.band === 'object') {
          raw = sampleCustomBand(zone.band.minHz ?? 60, zone.band.maxHz ?? 250);
        }
      }

      const threshold = Number(zone.threshold ?? 0.1);
      const sensitivity = Number(zone.sensitivity ?? 1.5);
      const above = Math.max(0, raw - threshold) * sensitivity;
      const clampedSignal = Math.min(1, above);

      if (zone.mode === 'beat') {
        const spike = clampedSignal - zonePrevSignal[z];
        zonePrevSignal[z] += (clampedSignal - zonePrevSignal[z]) * 0.25;
        const cooldown = Number(zone.cooldown ?? 200);
        if (spike > 0.08 && clampedSignal > 0.15 && nowMs - zoneLastBeatTime[z] >= cooldown) {
          zoneLastBeatTime[z] = nowMs;
          zoneValues[z] = Math.max(zoneValues[z], clampedSignal);
          zoneBeatAge[z] = 0;
        } else {
          const rel = clamp(Number(zone.release ?? 0.15), 0.02, 1);
          zoneValues[z] *= 1 - rel * 0.5;
          if (zoneValues[z] < 0.003) zoneValues[z] = 0;
          zoneBeatAge[z] += dtSec;
        }
      } else {
        const atk = clamp(Number(zone.attack ?? 0.5), 0.02, 1);
        const rel = clamp(Number(zone.release ?? 0.2), 0.02, 1);
        const rate = clampedSignal > zoneValues[z] ? atk : rel;
        zoneValues[z] += (clampedSignal - zoneValues[z]) * rate;
        if (zoneValues[z] < 0.003) zoneValues[z] = 0;
      }
    }

    // Write active cells into pre-allocated RGBA texture buffer
    for (let a = 0; a < activeCount; a++) {
      const cellIdx = activeCellIdx[a];
      const start = activeEntryStart[a];
      const len = activeEntryLen[a];

      let densitySum = 0;
      let brightSum = 0;
      let dispSum = 0;
      let colorSum = 0;

      for (let e = 0; e < len; e++) {
        const idx = start + e;
        const z = entryZoneIdx[idx];
        const zone = zones[z];
        const val = zoneValues[z] * entryWeight[idx] * Number(zone.intensity ?? 1);
        if (val <= 0.002) continue;

        const effect = zone.effect;
        if (effect === 'density') {
          densitySum += val;
        } else if (effect === 'brightness') {
          brightSum += val;
        } else if (effect === 'displacement') {
          dispSum += val;
        } else if (effect === 'ripple') {
          const dist = entryDistFromCenter[idx];
          const wave = Math.max(0, Math.sin(dist * 28.0 - zoneBeatAge[z] * 12.0));
          dispSum += val * wave;
          brightSum += val * wave * 0.65;
        } else if (effect === 'color') {
          colorSum += val;
        } else if (effect === 'speed') {
          colorSum += val * 0.4;
          brightSum += val * 0.35;
        }
      }

      const base = cellIdx * 4;
      texData[base] = Math.min(255, Math.max(0, Math.round(128 + clamp(densitySum, -1, 1) * 127)));
      texData[base + 1] = Math.min(255, Math.round(clamp(brightSum, 0, 2) * 127.5));
      texData[base + 2] = Math.min(255, Math.round(clamp(dispSum, 0, 2) * 127.5));
      texData[base + 3] = Math.min(255, Math.round(clamp(colorSum, 0, 1) * 255));
    }
  };

  return {
    rebuildGrid,
    setZones,
    update,
    getTextureData: () => texData,
    getCols: () => cols,
    getRows: () => rows,
    getZoneValues: () => zoneValues,
  };
}
