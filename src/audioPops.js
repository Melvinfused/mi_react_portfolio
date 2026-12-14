import { DEFAULT_POPS_CONFIG } from './audioZonesConfig.js';

const POOL_SIZE = 12;

function clamp(v, min, max) {
  return Math.min(max, Math.max(min, v));
}

/**
 * Manages a fixed pool of piano/key note pop bursts with zero per-frame allocations.
 */
export function createPopPool(initialConfig = DEFAULT_POPS_CONFIG) {
  let config = { ...DEFAULT_POPS_CONFIG, ...initialConfig };

  const pool = [];
  for (let i = 0; i < POOL_SIZE; i++) {
    pool.push({
      active: false,
      x: 0.5, // normalized 0..1 (left to right)
      y: 0.5, // normalized 0..1 (top to bottom)
      ageMs: 0,
      fadeMs: 520,
      radius: 0.08,
      loudness: 0.5,
      pitch: 0.5, // 0 = low note (# @), 1 = high note (. * +)
      alpha: 0,
    });
  }

  let lastPopTimeMs = 0;
  let prevX = -1;
  let prevY = -1;

  // Flat uniform arrays (zero allocation per frame)
  const popVecs = new Float32Array(POOL_SIZE * 4); // x, y, radius, alpha
  const popMeta = new Float32Array(POOL_SIZE * 2); // pitch, loudness

  const setConfig = (nextConfig) => {
    if (!nextConfig) return;
    config = {
      ...config,
      ...nextConfig,
      area: { ...config.area, ...(nextConfig.area || {}) },
    };
  };

  const countActive = () => {
    let n = 0;
    for (let i = 0; i < POOL_SIZE; i++) {
      if (pool[i].active) n++;
    }
    return n;
  };

  const pickPosition = () => {
    const area = config.area || { x: 0, y: 0, width: 100, height: 100 };
    const xMin = clamp(Number(area.x ?? 0) / 100, 0, 1);
    const yMin = clamp(Number(area.y ?? 0) / 100, 0, 1);
    const xSpan = clamp(Number(area.width ?? 100) / 100, 0.05, 1 - xMin);
    const ySpan = clamp(Number(area.height ?? 100) / 100, 0.05, 1 - yMin);

    let bestX = xMin + Math.random() * xSpan;
    let bestY = yMin + Math.random() * ySpan;

    if (prevX >= 0) {
      const minDistSq = 0.14 * 0.14;
      for (let attempt = 0; attempt < 5; attempt++) {
        const dx = bestX - prevX;
        const dy = bestY - prevY;
        if (dx * dx + dy * dy >= minDistSq) break;
        bestX = xMin + Math.random() * xSpan;
        bestY = yMin + Math.random() * ySpan;
      }
    }

    prevX = bestX;
    prevY = bestY;
    return { x: bestX, y: bestY };
  };

  const spawnPop = (loudness, pitch) => {
    const maxActive = Math.min(POOL_SIZE, Math.max(1, Math.round(config.maxActive ?? 8)));
    if (countActive() >= maxActive) return;

    let slot = null;
    for (let i = 0; i < POOL_SIZE; i++) {
      if (!pool[i].active) {
        slot = pool[i];
        break;
      }
    }
    if (!slot) return;

    const pos = pickPosition();
    const sizeScale = clamp(Number(config.size ?? 1.0), 0.3, 3.0);
    slot.active = true;
    slot.x = pos.x;
    slot.y = pos.y;
    slot.ageMs = 0;
    slot.fadeMs = clamp(Number(config.fadeMs ?? 520), 300, 800);
    slot.loudness = clamp(loudness, 0.15, 1);
    slot.pitch = clamp(pitch, 0, 1);
    slot.radius = (0.045 + slot.loudness * 0.065) * sizeScale;
    slot.alpha = 0;
  };

  const update = (audioFrame, nowMs, dtMs) => {
    // 1. Check for note onset using adaptive threshold on 250-4000 Hz spectral flux
    if (config.enabled && audioFrame && audioFrame.active) {
      const sens = clamp(Number(config.sensitivity ?? 1.4), 0.3, 4);
      const adaptiveThresh = Math.max(0.012, audioFrame.avgFlux * (2.2 / sens));
      const cooldown = clamp(Number(config.cooldown ?? 120), 40, 1000);
      const chance = clamp(Number(config.chance ?? 0.4), 0, 1);

      if (
        audioFrame.flux > adaptiveThresh &&
        nowMs - lastPopTimeMs >= cooldown &&
        Math.random() <= chance
      ) {
        lastPopTimeMs = nowMs;
        const loudness = clamp(
          (audioFrame.flux - adaptiveThresh) * 5.0 * sens + audioFrame.onsetLoudness * 0.5,
          0.2,
          1
        );
        spawnPop(loudness, audioFrame.onsetPitch);
      }
    }

    // 2. Advance active pop blooms/fades and pack into flat Float32Arrays
    const bloomMs = 65;
    for (let i = 0; i < POOL_SIZE; i++) {
      const p = pool[i];
      if (p.active) {
        p.ageMs += dtMs;
        const totalMs = bloomMs + p.fadeMs;
        if (p.ageMs >= totalMs) {
          p.active = false;
          p.alpha = 0;
        } else if (p.ageMs < bloomMs) {
          p.alpha = p.ageMs / bloomMs;
        } else {
          const fadeT = (p.ageMs - bloomMs) / p.fadeMs;
          p.alpha = (1 - fadeT) * (1 - fadeT);
        }
      }

      const vBase = i * 4;
      popVecs[vBase] = p.x;
      popVecs[vBase + 1] = p.y;
      popVecs[vBase + 2] = p.radius;
      popVecs[vBase + 3] = p.active ? p.alpha : 0;

      const mBase = i * 2;
      popMeta[mBase] = p.pitch;
      popMeta[mBase + 1] = p.loudness;
    }
  };

  return {
    setConfig,
    update,
    getPool: () => pool,
    getPopVecs: () => popVecs,
    getPopMeta: () => popMeta,
    getPoolSize: () => POOL_SIZE,
  };
}
