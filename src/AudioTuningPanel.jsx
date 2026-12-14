import { useEffect, useRef, useState } from 'react';
import { BAND_KEYS } from './audioPulse.js';
import { DEFAULT_POPS_CONFIG, DEFAULT_ZONES, liveTuningStore } from './audioZonesConfig.js';
import './AudioTuningPanel.css';

const BAND_SHORT_LABELS = {
  subBass: 'Sub',
  bass: 'Bass',
  lowMid: 'LMid',
  mid: 'Mid',
  highMid: 'HMid',
  treble: 'Treb',
};

const EFFECTS = ['density', 'brightness', 'color', 'displacement', 'ripple', 'speed'];

function getOutlineBox(area) {
  if (!area) return { left: 0, top: 0, width: 100, height: 100, isCircle: false };
  if (area.type === 'circle') {
    const r = area.radius ?? 25;
    return {
      left: (area.cx ?? 50) - r,
      top: (area.cy ?? 50) - r,
      width: r * 2,
      height: r * 2,
      isCircle: true,
    };
  }
  if (area.type === 'edge') {
    const sz = area.size ?? 25;
    if (area.edge === 'top') return { left: 0, top: 0, width: 100, height: sz, isCircle: false };
    if (area.edge === 'bottom') return { left: 0, top: 100 - sz, width: 100, height: sz, isCircle: false };
    if (area.edge === 'left') return { left: 0, top: 0, width: sz, height: 100, isCircle: false };
    return { left: 100 - sz, top: 0, width: sz, height: 100, isCircle: false };
  }
  return {
    left: area.x ?? 0,
    top: area.y ?? 0,
    width: area.width ?? 40,
    height: area.height ?? 40,
    isCircle: false,
  };
}

const AudioTuningPanel = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [zones, setZones] = useState(() => DEFAULT_ZONES);
  const [pops, setPops] = useState(() => DEFAULT_POPS_CONFIG);
  const [selectedId, setSelectedId] = useState(() => DEFAULT_ZONES[0]?.id || null);
  const [copied, setCopied] = useState(false);
  const [bandLevels, setBandLevels] = useState({
    subBass: 0, bass: 0, lowMid: 0, mid: 0, highMid: 0, treble: 0,
  });

  const dragRef = useRef(null);

  // Sync changes to shared live store
  useEffect(() => {
    liveTuningStore.zones = zones;
  }, [zones]);

  useEffect(() => {
    liveTuningStore.pops = pops;
  }, [pops]);

  // Toggle panel with D key (dev-only)
  useEffect(() => {
    const onKeyDown = (e) => {
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'd' || e.key === 'D') {
        setIsOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Poll live spectrum levels only while panel is open
  useEffect(() => {
    if (!isOpen) {
      liveTuningStore.onDebugFrame = null;
      return undefined;
    }
    let lastUiUpdate = 0;
    liveTuningStore.onDebugFrame = (frame) => {
      const now = performance.now();
      if (now - lastUiUpdate < 50) return;
      lastUiUpdate = now;
      setBandLevels({ ...frame.bands });
    };
    return () => {
      liveTuningStore.onDebugFrame = null;
    };
  }, [isOpen]);

  // Drag / resize handlers for zone outlines
  useEffect(() => {
    if (!isOpen) return undefined;
    const onPointerMove = (e) => {
      const drag = dragRef.current;
      if (!drag) return;
      const dxPct = ((e.clientX - drag.startX) / window.innerWidth) * 100;
      const dyPct = ((e.clientY - drag.startY) / window.innerHeight) * 100;

      setZones((prev) =>
        prev.map((z) => {
          if (z.id !== drag.zoneId) return z;
          const a = { ...drag.startArea };
          if (drag.mode === 'move') {
            if (a.type === 'circle') {
              a.cx = Math.round(Math.max(0, Math.min(100, a.cx + dxPct)));
              a.cy = Math.round(Math.max(0, Math.min(100, a.cy + dyPct)));
            } else if (a.type === 'rect') {
              a.x = Math.round(Math.max(0, Math.min(100 - a.width, a.x + dxPct)));
              a.y = Math.round(Math.max(0, Math.min(100 - a.height, a.y + dyPct)));
            }
          } else if (drag.mode === 'resize') {
            if (a.type === 'circle') {
              a.radius = Math.round(Math.max(5, Math.min(70, a.radius + (dxPct + dyPct) * 0.5)));
            } else if (a.type === 'edge') {
              const delta =
                a.edge === 'top' ? dyPct : a.edge === 'bottom' ? -dyPct : a.edge === 'left' ? dxPct : -dxPct;
              a.size = Math.round(Math.max(5, Math.min(90, a.size + delta)));
            } else {
              a.width = Math.round(Math.max(5, Math.min(100 - a.x, a.width + dxPct)));
              a.height = Math.round(Math.max(5, Math.min(100 - a.y, a.height + dyPct)));
            }
          }
          return { ...z, area: a };
        })
      );
    };
    const onPointerUp = () => {
      dragRef.current = null;
    };
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const selectedZone = zones.find((z) => z.id === selectedId) || zones[0];

  const updateZone = (patch) => {
    if (!selectedZone) return;
    setZones((prev) => prev.map((z) => (z.id === selectedZone.id ? { ...z, ...patch } : z)));
  };

  const updateZoneArea = (areaPatch) => {
    if (!selectedZone) return;
    updateZone({ area: { ...selectedZone.area, ...areaPatch } });
  };

  const addZone = () => {
    const id = `zone-${Date.now()}`;
    const newZone = {
      id,
      name: `Zone ${zones.length + 1}`,
      enabled: true,
      area: { type: 'rect', x: 30, y: 30, width: 40, height: 40, feather: 10 },
      band: 'mid',
      threshold: 0.12,
      sensitivity: 1.8,
      attack: 0.5,
      release: 0.2,
      mode: 'level',
      cooldown: 160,
      effect: 'brightness',
      intensity: 1.0,
    };
    setZones((prev) => [...prev, newZone]);
    setSelectedId(id);
  };

  const duplicateZone = () => {
    if (!selectedZone) return;
    const id = `zone-${Date.now()}`;
    const copy = {
      ...selectedZone,
      id,
      name: `${selectedZone.name} Copy`,
      area: { ...selectedZone.area },
      band: typeof selectedZone.band === 'object' ? { ...selectedZone.band } : selectedZone.band,
    };
    setZones((prev) => [...prev, copy]);
    setSelectedId(id);
  };

  const deleteZone = () => {
    if (!selectedZone || zones.length <= 1) return;
    const remaining = zones.filter((z) => z.id !== selectedZone.id);
    setZones(remaining);
    setSelectedId(remaining[0]?.id || null);
  };

  const copyConfig = () => {
    const payload = JSON.stringify({ zones, pops }, null, 2);
    navigator.clipboard?.writeText(payload).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    });
  };

  const isCustomBand = selectedZone && typeof selectedZone.band === 'object';

  return (
    <>
      <div className="tuning-outlines-layer">
        {zones.map((z) => {
          const box = getOutlineBox(z.area);
          return (
            <div
              key={z.id}
              className={`tuning-zone-outline${z.id === selectedZone?.id ? ' is-selected' : ''}${box.isCircle ? ' is-circle' : ''}`}
              style={{
                left: `${box.left}%`,
                top: `${box.top}%`,
                width: `${box.width}%`,
                height: `${box.height}%`,
                opacity: z.enabled ? 1 : 0.35,
              }}
              onPointerDown={(e) => {
                e.stopPropagation();
                setSelectedId(z.id);
                dragRef.current = {
                  mode: 'move',
                  zoneId: z.id,
                  startX: e.clientX,
                  startY: e.clientY,
                  startArea: { ...z.area },
                };
              }}
            >
              <span className="tuning-zone-label">{z.name}</span>
              <div
                className="tuning-zone-resize"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  setSelectedId(z.id);
                  dragRef.current = {
                    mode: 'resize',
                    zoneId: z.id,
                    startX: e.clientX,
                    startY: e.clientY,
                    startArea: { ...z.area },
                  };
                }}
              />
            </div>
          );
        })}
      </div>

      <aside className="tuning-panel">
        <div className="tuning-header">
          <h3>Audio Tuning (D)</h3>
          <div className="tuning-actions">
            <button type="button" className="tuning-btn" onClick={copyConfig}>
              {copied ? 'Copied!' : 'Copy config'}
            </button>
            <button type="button" className="tuning-btn" onClick={() => setIsOpen(false)}>
              Close
            </button>
          </div>
        </div>

        <div className="tuning-spectrum">
          {BAND_KEYS.map((key) => {
            const level = bandLevels[key] || 0;
            const showThresh = selectedZone && selectedZone.band === key;
            return (
              <div key={key} className="spectrum-col">
                <div className="spectrum-bar-wrap">
                  <div className="spectrum-bar-fill" style={{ height: `${Math.round(level * 100)}%` }} />
                  {showThresh && (
                    <div
                      className="spectrum-thresh"
                      style={{ bottom: `${Math.round((selectedZone.threshold ?? 0) * 100)}%` }}
                    />
                  )}
                </div>
                <span className="spectrum-label">{BAND_SHORT_LABELS[key]}</span>
              </div>
            );
          })}
        </div>

        <div className="tuning-tabs">
          {zones.map((z) => (
            <button
              key={z.id}
              type="button"
              className={`tuning-tab${z.id === selectedZone?.id ? ' active' : ''}`}
              onClick={() => setSelectedId(z.id)}
            >
              {z.name}
            </button>
          ))}
        </div>

        <div className="tuning-actions" style={{ marginBottom: 8 }}>
          <button type="button" className="tuning-btn" onClick={addZone}>+ Add</button>
          <button type="button" className="tuning-btn" onClick={duplicateZone}>Duplicate</button>
          <button type="button" className="tuning-btn danger" onClick={deleteZone}>Delete</button>
        </div>

        {selectedZone && (
          <div className="tuning-section">
            <div className="tuning-row">
              <label>Name</label>
              <input
                type="text"
                value={selectedZone.name}
                onChange={(e) => updateZone({ name: e.target.value })}
              />
              <input
                type="checkbox"
                checked={selectedZone.enabled}
                onChange={(e) => updateZone({ enabled: e.target.checked })}
              />
            </div>

            <div className="tuning-row">
              <label>Shape</label>
              <select
                value={selectedZone.area.type}
                onChange={(e) => {
                  const t = e.target.value;
                  if (t === 'circle') updateZone({ area: { type: 'circle', cx: 50, cy: 50, radius: 28, feather: 12 } });
                  else if (t === 'edge') updateZone({ area: { type: 'edge', edge: 'bottom', size: 25, feather: 10 } });
                  else updateZone({ area: { type: 'rect', x: 25, y: 25, width: 50, height: 50, feather: 10 } });
                }}
              >
                <option value="rect">Rectangle</option>
                <option value="circle">Circle</option>
                <option value="edge">Edge Strip</option>
              </select>
              {selectedZone.area.type === 'edge' && (
                <select
                  value={selectedZone.area.edge}
                  onChange={(e) => updateZoneArea({ edge: e.target.value })}
                >
                  <option value="top">Top</option>
                  <option value="bottom">Bottom</option>
                  <option value="left">Left</option>
                  <option value="right">Right</option>
                </select>
              )}
            </div>

            <div className="tuning-row">
              <label>Band</label>
              <select
                value={isCustomBand ? 'custom' : selectedZone.band}
                onChange={(e) => {
                  const v = e.target.value;
                  updateZone({ band: v === 'custom' ? { minHz: 100, maxHz: 600 } : v });
                }}
              >
                {BAND_KEYS.map((k) => (
                  <option key={k} value={k}>{k}</option>
                ))}
                <option value="custom">Custom Hz</option>
              </select>
            </div>

            {isCustomBand && (
              <div className="tuning-row">
                <label>Hz</label>
                <input
                  type="number"
                  value={selectedZone.band.minHz}
                  onChange={(e) => updateZone({ band: { ...selectedZone.band, minHz: Number(e.target.value) } })}
                  style={{ width: 64 }}
                />
                <input
                  type="number"
                  value={selectedZone.band.maxHz}
                  onChange={(e) => updateZone({ band: { ...selectedZone.band, maxHz: Number(e.target.value) } })}
                  style={{ width: 64 }}
                />
              </div>
            )}

            <div className="tuning-row">
              <label>Mode / Effect</label>
              <select value={selectedZone.mode} onChange={(e) => updateZone({ mode: e.target.value })}>
                <option value="level">level</option>
                <option value="beat">beat</option>
              </select>
              <select value={selectedZone.effect} onChange={(e) => updateZone({ effect: e.target.value })}>
                {EFFECTS.map((ef) => (
                  <option key={ef} value={ef}>{ef}</option>
                ))}
              </select>
            </div>

            {[
              ['threshold', 0, 0.8, 0.01],
              ['sensitivity', 0.2, 5, 0.1],
              ['attack', 0.05, 1, 0.05],
              ['release', 0.02, 1, 0.02],
              ['intensity', 0, 2, 0.05],
              ['cooldown', 40, 1000, 10],
            ].map(([field, min, max, step]) => (
              <div key={field} className="tuning-row">
                <label>{field}</label>
                <input
                  type="range"
                  min={min}
                  max={max}
                  step={step}
                  value={selectedZone[field]}
                  onChange={(e) => updateZone({ [field]: Number(e.target.value) })}
                />
                <span className="tuning-val">{selectedZone[field]}</span>
              </div>
            ))}
          </div>
        )}

        <div className="tuning-section">
          <div className="tuning-row">
            <label>Piano / Key Pops</label>
            <input
              type="checkbox"
              checked={pops.enabled}
              onChange={(e) => setPops((p) => ({ ...p, enabled: e.target.checked }))}
            />
          </div>
          {[
            ['chance', 0, 1, 0.05],
            ['sensitivity', 0.3, 4, 0.1],
            ['cooldown', 40, 600, 10],
            ['size', 0.4, 2.5, 0.1],
            ['fadeMs', 300, 800, 20],
          ].map(([field, min, max, step]) => (
            <div key={field} className="tuning-row">
              <label>{field}</label>
              <input
                type="range"
                min={min}
                max={max}
                step={step}
                value={pops[field]}
                onChange={(e) => setPops((p) => ({ ...p, [field]: Number(e.target.value) }))}
              />
              <span className="tuning-val">{pops[field]}</span>
            </div>
          ))}
          <div className="tuning-row">
            <label>Area % (x/y/w/h)</label>
            {['x', 'y', 'width', 'height'].map((k) => (
              <input
                key={k}
                type="number"
                min={0}
                max={100}
                value={pops.area[k]}
                onChange={(e) =>
                  setPops((p) => ({ ...p, area: { ...p.area, [k]: Number(e.target.value) } }))
                }
                style={{ width: 42 }}
              />
            ))}
          </div>
        </div>
      </aside>
    </>
  );
};

export default AudioTuningPanel;
