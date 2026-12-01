import { useEffect, useRef, useState } from 'react';
import { ASCII_PLASMA_CONFIG } from './asciiPlasmaConfig.js';
import { isBgmActive, sampleBgmPulse } from './audioPulse.js';
import './bg.css';

const FRAME_INTERVAL_MS = 1000 / 30;

const Bg = () => {
  const [rotate, setRotate] = useState(false);
  const bgRef = useRef(null);

  useEffect(() => {
    const timer = setTimeout(() => setRotate(true), 30000);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    const el = bgRef.current;
    if (!el || ASCII_PLASMA_CONFIG.bgmPulse === 'off') return undefined;

    const motionMql = window.matchMedia('(prefers-reduced-motion: reduce)');
    let rafId = null;
    let lastTime = 0;

    const tick = (now) => {
      rafId = requestAnimationFrame(tick);
      if (document.hidden || motionMql.matches) return;
      if (now - lastTime < FRAME_INTERVAL_MS) return;
      lastTime = now;

      if (!isBgmActive()) {
        el.style.removeProperty('--bgm-pulse');
        return;
      }

      const mode = ASCII_PLASMA_CONFIG.bgmPulse;
      const { bass, energy } = sampleBgmPulse(mode);
      const pulse = Math.min(1, bass * 0.75 + energy * 0.25);
      const mult = mode === 'strong' ? 1 : 0.65;
      el.style.setProperty('--bgm-pulse', (pulse * mult).toFixed(4));
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      el.style.removeProperty('--bgm-pulse');
    };
  }, []);

  return (
    <div ref={bgRef} className="background">
      <div className={`indicator-wrapper ${rotate ? 'rotate' : ''}`}>
        {Array.from({ length: 10 }).map((_, i) => (
          <div className="indicator" key={i}></div>
        ))}
      </div>
    </div>
  );
};

export default Bg;
