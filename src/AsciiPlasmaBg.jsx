import { useEffect, useRef, useState } from 'react';
import { ASCII_PLASMA_CONFIG } from './asciiPlasmaConfig.js';
import { sampleBgmPulse } from './audioPulse.js';
import './AsciiPlasmaBg.css';

const TARGET_FPS = 30;
const FRAME_INTERVAL_MS = 1000 / TARGET_FPS;
const FRAME_TOLERANCE_MS = FRAME_INTERVAL_MS - 1;
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
const STILL_FRAME_TIME = 3.2;

const VERTEX_SHADER_SOURCE = `
attribute vec2 a_position;
void main() {
  gl_Position = vec4(a_position, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER_SOURCE = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
  precision highp float;
#else
  precision mediump float;
#endif

uniform vec2 u_resolution;
uniform float u_dpr;
uniform float u_time;
uniform float u_rawTime;
uniform float u_cellPx;
uniform float u_levels;
uniform float u_scale;
uniform float u_glow;
uniform float u_flicker;
uniform float u_contrast;
uniform float u_scanlines;
uniform vec3 u_bg;
uniform float u_bgAlpha;
uniform vec3 u_color0;
uniform vec3 u_color1;
uniform vec3 u_color2;
uniform vec3 u_color3;
uniform vec3 u_altColor0;
uniform vec3 u_altColor1;
uniform vec3 u_altColor2;
uniform vec3 u_altColor3;
uniform float u_colorCount;
uniform float u_pulse;
uniform float u_pulseStrength;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float sdBox(vec2 p, vec2 b) {
  vec2 d = abs(p) - b;
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
}

float sdSegment(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  return length(pa - ba * h);
}

float sdArc(vec2 p, vec2 sc, float ra, float rb) {
  p.x = abs(p.x);
  return ((sc.y * p.x > sc.x * p.y) ? length(p - sc * ra) : abs(length(p) - ra)) - rb;
}

float sdGlyph(vec2 p, float id) {
  // 0: ' ' (empty)
  if (id < 0.5) {
    return 1.0;
  }
  // 1: '.'
  if (id < 1.5) {
    return length(p - vec2(0.0, -0.20)) - 0.055;
  }
  // 2: ':'
  if (id < 2.5) {
    return min(
      length(p - vec2(0.0, 0.13)) - 0.052,
      length(p - vec2(0.0, -0.15)) - 0.052
    );
  }
  // 3: '-'
  if (id < 3.5) {
    return sdBox(p, vec2(0.18, 0.038));
  }
  // 4: '='
  if (id < 4.5) {
    return min(
      sdBox(p - vec2(0.0, 0.092), vec2(0.19, 0.034)),
      sdBox(p - vec2(0.0, -0.092), vec2(0.19, 0.034))
    );
  }
  // 5: '+'
  if (id < 5.5) {
    return min(
      sdBox(p, vec2(0.20, 0.036)),
      sdBox(p, vec2(0.036, 0.20))
    );
  }
  // 6: '*'
  if (id < 6.5) {
    float v = sdSegment(p, vec2(0.0, -0.20), vec2(0.0, 0.20));
    float d1 = sdSegment(p, vec2(-0.17, -0.10), vec2(0.17, 0.10));
    float d2 = sdSegment(p, vec2(-0.17, 0.10), vec2(0.17, -0.10));
    return min(v, min(d1, d2)) - 0.032;
  }
  // 7: '%' (used when levels == 10)
  if (id < 7.5) {
    float slash = sdSegment(p, vec2(-0.17, -0.21), vec2(0.17, 0.21)) - 0.030;
    float r1 = abs(length(p - vec2(-0.13, 0.15)) - 0.068) - 0.026;
    float r2 = abs(length(p - vec2(0.13, -0.15)) - 0.068) - 0.026;
    return min(slash, min(r1, r2));
  }
  // 8: '#'
  if (id < 8.5) {
    float v1 = sdSegment(p, vec2(-0.10, -0.23), vec2(-0.06, 0.23)) - 0.030;
    float v2 = sdSegment(p, vec2(0.06, -0.23), vec2(0.10, 0.23)) - 0.030;
    float h1 = sdBox(p - vec2(0.0, 0.085), vec2(0.22, 0.030));
    float h2 = sdBox(p - vec2(0.0, -0.085), vec2(0.22, 0.030));
    return min(min(v1, v2), min(h1, h2));
  }
  // 9: '@'
  // Rotate so the outer ring gap opens on the bottom-right
  float c = 0.43568; // cos(-1.12)
  float s = -0.90010; // sin(-1.12)
  vec2 pr = vec2(c * p.x - s * p.y, s * p.x + c * p.y);
  // 2.65 rad half-aperture (~304 deg arc)
  float outerArc = sdArc(pr, vec2(0.47203, -0.88158), 0.265, 0.030);
  float innerLoop = abs(length(p - vec2(-0.02, -0.01)) - 0.102) - 0.029;
  float innerStem = sdSegment(p, vec2(0.082, 0.095), vec2(0.092, -0.095)) - 0.029;
  float rightHook = sdSegment(p, vec2(0.092, -0.095), vec2(0.215, -0.075)) - 0.027;
  float rightConnect = sdSegment(p, vec2(0.215, -0.075), vec2(0.265, 0.005)) - 0.027;
  return min(min(outerArc, innerLoop), min(innerStem, min(rightHook, rightConnect)));
}

float levelToGlyphId(float levelIdx, float levels) {
  if (levelIdx < 0.5) {
    return 0.0;
  }
  if (levelIdx >= levels - 1.5) {
    return 9.0;
  }
  if (levels > 9.5) {
    return levelIdx;
  }
  if (levels > 8.5) {
    // 9 levels: 0:' ', 1:'.', 2:':', 3:'-', 4:'=', 5:'+', 6:'*', 7:'#', 8:'@'
    return levelIdx < 6.5 ? levelIdx : levelIdx + 1.0;
  }
  // 3-8 levels: evenly sample intermediate glyphs 1..6 and 8
  float t = levelIdx / max(levels - 1.0, 1.0);
  float idx = floor(t * 7.0 + 0.5);
  idx = clamp(idx, 1.0, 7.0);
  return idx > 6.5 ? 8.0 : idx;
}

vec3 samplePalette(float t, float hueMix) {
  t = clamp(t, 0.0, 1.0);
  vec3 c0 = mix(u_color0, u_altColor0, hueMix);
  vec3 c1 = mix(u_color1, u_altColor1, hueMix);
  vec3 c2 = mix(u_color2, u_altColor2, hueMix);
  vec3 c3 = mix(u_color3, u_altColor3, hueMix);
  if (u_colorCount < 1.5) {
    return c0;
  }
  if (u_colorCount < 2.5) {
    return mix(c0, c1, t);
  }
  if (u_colorCount < 3.5) {
    if (t < 0.5) {
      return mix(c0, c1, t * 2.0);
    }
    return mix(c1, c2, (t - 0.5) * 2.0);
  }
  if (t < 0.33333) {
    return mix(c0, c1, t * 3.0);
  }
  if (t < 0.66667) {
    return mix(c1, c2, (t - 0.33333) * 3.0);
  }
  return mix(c2, c3, (t - 0.66667) * 3.0);
}

void main() {
  float cellPx = max(u_cellPx, 1.0);
  vec2 grid = gl_FragCoord.xy / cellPx;
  vec2 cellId = floor(grid);
  vec2 cellUV = fract(grid);
  vec2 cellCenterPx = (cellId + 0.5) * cellPx;

  float minRes = max(min(u_resolution.x, u_resolution.y), 1.0);
  vec2 p = (cellCenterPx - 0.5 * u_resolution) / minRes;
  float pulseZoom = 1.0 - u_pulse * 0.26 * u_pulseStrength;
  p *= u_scale * 2.4 * pulseZoom;

  // Domain-warped organic plasma field
  vec2 q = p + 0.28 * vec2(
    sin(p.y * 1.45 + u_time * 0.55),
    cos(p.x * 1.35 - u_time * 0.45)
  );
  float v1 = sin(q.x * 1.4 + u_time * 0.9);
  float v2 = sin(q.y * 1.6 - u_time * 0.72 + 1.1);
  float v3 = sin((q.x * 0.95 + q.y * 1.05) + u_time * 0.6);
  vec2 c1 = q + 0.70 * vec2(sin(u_time * 0.41), cos(u_time * 0.35));
  float v4 = sin(length(c1) * 2.5 - u_time * 1.05);
  vec2 c2 = q - 0.80 * vec2(cos(u_time * 0.29), sin(u_time * 0.47));
  float v5 = cos(length(c2) * 2.0 + u_time * 0.8);

  float rawPlasma = (v1 + v2 + v3 + v4 + v5) * 0.2 * 0.5 + 0.5;
  float ripple = sin(length(p) * 2.8 - u_time * 3.0) * 0.14 * u_pulse * u_pulseStrength;
  float effContrast = u_contrast + u_pulse * 0.45 * u_pulseStrength;
  float val = clamp((rawPlasma + ripple - 0.5) * effContrast + 0.5, 0.0, 1.0);
  val = smoothstep(0.02, 0.98, val);

  // Subtle idle-terminal flicker (disabled on still frame when u_rawTime == 0)
  float globalFlicker = 1.0;
  float cellFlicker = 1.0;
  if (u_rawTime > 0.0 && u_flicker > 0.001) {
    globalFlicker = 1.0 - u_flicker * 0.07 * (0.5 + 0.5 * sin(u_rawTime * 27.0) * sin(u_rawTime * 8.3));
    float tick = floor(u_rawTime * 12.0);
    float cellNoise = hash21(cellId + vec2(tick * 0.13, tick * 0.37));
    float shimmerGate = step(0.82, hash21(cellId * 1.7 + tick * 0.07));
    cellFlicker = 1.0 + u_flicker * 0.22 * (cellNoise - 0.5) * shimmerGate;
    val = clamp(val + u_flicker * 0.025 * (cellNoise - 0.5) * shimmerGate, 0.0, 1.0);
  }

  float levelIdx = floor(clamp(val, 0.0, 0.9999) * u_levels);
  float normLevel = levelIdx / max(u_levels - 1.0, 1.0);
  float glyphId = levelToGlyphId(levelIdx, u_levels);

  float d = sdGlyph(cellUV - 0.5, glyphId);
  float aa = 1.15 / cellPx;
  float glyphMask = levelIdx < 0.5 ? 0.0 : smoothstep(aa, -aa, d);

  // Phosphor glow: crisp stroke halo + live beat-reactive bloom, while color shifts as usual
  float effGlow = clamp(u_glow + u_pulse * 0.75 * u_pulseStrength, 0.0, 1.6);
  float strokeGlow = levelIdx < 0.5
    ? 0.0
    : exp(-max(d, 0.0) * 8.0) * effGlow * (0.35 + 0.65 * normLevel);
  float bloom = pow(val, 2.2) * effGlow * 0.25;

  float hueMix = u_rawTime > 0.0 ? (0.5 - 0.5 * cos(u_time * 0.32)) : 0.0;
  vec3 paletteCol = samplePalette(mix(normLevel, val, 0.25), hueMix);

  // CRT horizontal scanlines (3 CSS px pitch so it never strobes on 1x or 2x screens)
  float scanWave = 0.5 + 0.5 * sin(gl_FragCoord.y * 2.0943951 / max(u_dpr, 1.0));
  float scanFactor = 1.0 - u_scanlines * 0.42 * (1.0 - scanWave);

  vec3 baseBg = u_bg * scanFactor;
  float light = clamp(glyphMask + strokeGlow * 0.7 + bloom * 0.45, 0.0, 1.0);
  float pulseBright = 1.0 + u_pulse * 0.45 * u_pulseStrength;
  vec3 litCol = paletteCol * (1.0 + 0.25 * u_glow * glyphMask) * pulseBright * globalFlicker * cellFlicker * scanFactor;

  float outA = u_bgAlpha + (1.0 - u_bgAlpha) * light;
  vec3 outRGB = baseBg * u_bgAlpha * (1.0 - light) + litCol * light;
  gl_FragColor = vec4(clamp(outRGB, 0.0, outA), clamp(outA, 0.0, 1.0));
}
`;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function parseHexColor(hex, fallback = [0, 0, 0]) {
  if (typeof hex !== 'string') return fallback;
  let cleaned = hex.trim().replace(/^#/, '');
  if (cleaned.length === 3) {
    cleaned = cleaned
      .split('')
      .map((c) => c + c)
      .join('');
  }
  if (!/^[0-9a-fA-F]{6}$/.test(cleaned)) return fallback;
  const intVal = parseInt(cleaned, 16);
  return [
    ((intVal >> 16) & 255) / 255,
    ((intVal >> 8) & 255) / 255,
    (intVal & 255) / 255,
  ];
}

function normalizeConfig(raw) {
  const rawColors = Array.isArray(raw.colors) && raw.colors.length > 0
    ? raw.colors.slice(0, 4)
    : ['#47ffdd'];
  const parsedColors = rawColors.map((c) => parseHexColor(c, [0.28, 1, 0.87]));
  while (parsedColors.length < 4) {
    parsedColors.push(parsedColors[parsedColors.length - 1]);
  }

  const rawAltColors = Array.isArray(raw.altColors) && raw.altColors.length > 0
    ? raw.altColors.slice(0, 4)
    : rawColors;
  const parsedAltColors = rawAltColors.map((c, idx) =>
    parseHexColor(c, parsedColors[Math.min(idx, parsedColors.length - 1)])
  );
  while (parsedAltColors.length < 4) {
    parsedAltColors.push(parsedAltColors[parsedAltColors.length - 1]);
  }

  return {
    colorCount: rawColors.length,
    colorStops: rawColors,
    colors: parsedColors,
    altColors: parsedAltColors,
    bgHex: typeof raw.bg === 'string' ? raw.bg : '#04090a',
    bgRgb: parseHexColor(raw.bg, [0.015, 0.035, 0.04]),
    bgAlpha: clamp(Number(raw.bgAlpha ?? 1), 0, 1),
    speed: clamp(Number(raw.speed ?? 0.35), 0.05, 2),
    cellSize: clamp(Number(raw.cellSize ?? 16), 8, 36),
    levels: Math.round(clamp(Number(raw.levels ?? 9), 3, 10)),
    scale: clamp(Number(raw.scale ?? 1.2), 0.5, 4),
    glow: clamp(Number(raw.glow ?? 0.5), 0, 1),
    flicker: clamp(Number(raw.flicker ?? 0.25), 0, 1),
    contrast: clamp(Number(raw.contrast ?? 1.3), 0.5, 2.5),
    scanlines: clamp(Number(raw.scanlines ?? 0.25), 0, 1),
    bgmPulseMode: raw.bgmPulse === 'strong' || raw.bgmPulse === 'off' ? raw.bgmPulse : 'subtle',
  };
}

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function createProgram(gl, vsSource, fsSource) {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSource);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSource);
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    return null;
  }
  const program = gl.createProgram();
  if (!program) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }
  return { program, vs, fs };
}

const AsciiPlasmaBg = () => {
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const [webglUnavailable, setWebglUnavailable] = useState(false);

  const cfg = normalizeConfig(ASCII_PLASMA_CONFIG);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return undefined;

    const gl =
      canvas.getContext('webgl', {
        alpha: true,
        antialias: false,
        depth: false,
        stencil: false,
        powerPreference: 'low-power',
        premultipliedAlpha: true,
      }) || canvas.getContext('experimental-webgl');

    if (!gl) {
      setWebglUnavailable(true);
      return undefined;
    }

    let resources = null;
    let rafId = null;
    let isDisposed = false;
    let isContextLost = false;
    let isIntersecting = true;
    let isTabVisible = !document.hidden;

    const motionMql = window.matchMedia(REDUCED_MOTION_QUERY);
    let prefersReducedMotion = motionMql.matches;

    let dpr = Math.min(window.devicePixelRatio || 1, 3);
    let simTime = STILL_FRAME_TIME;
    let rawTime = prefersReducedMotion ? 0 : 0.016;
    let lastFrameTime = performance.now();
    let lastSimTime = performance.now();

    const initGL = () => {
      const built = createProgram(gl, VERTEX_SHADER_SOURCE, FRAGMENT_SHADER_SOURCE);
      if (!built) {
        setWebglUnavailable(true);
        return false;
      }

      const buffer = gl.createBuffer();
      if (!buffer) {
        gl.deleteProgram(built.program);
        gl.deleteShader(built.vs);
        gl.deleteShader(built.fs);
        setWebglUnavailable(true);
        return false;
      }

      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
        gl.STATIC_DRAW
      );

      gl.useProgram(built.program);
      const posLoc = gl.getAttribLocation(built.program, 'a_position');
      gl.enableVertexAttribArray(posLoc);
      gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

      resources = {
        ...built,
        buffer,
        uniforms: {
          resolution: gl.getUniformLocation(built.program, 'u_resolution'),
          dpr: gl.getUniformLocation(built.program, 'u_dpr'),
          time: gl.getUniformLocation(built.program, 'u_time'),
          rawTime: gl.getUniformLocation(built.program, 'u_rawTime'),
          cellPx: gl.getUniformLocation(built.program, 'u_cellPx'),
          levels: gl.getUniformLocation(built.program, 'u_levels'),
          scale: gl.getUniformLocation(built.program, 'u_scale'),
          glow: gl.getUniformLocation(built.program, 'u_glow'),
          flicker: gl.getUniformLocation(built.program, 'u_flicker'),
          contrast: gl.getUniformLocation(built.program, 'u_contrast'),
          scanlines: gl.getUniformLocation(built.program, 'u_scanlines'),
          bg: gl.getUniformLocation(built.program, 'u_bg'),
          bgAlpha: gl.getUniformLocation(built.program, 'u_bgAlpha'),
          color0: gl.getUniformLocation(built.program, 'u_color0'),
          color1: gl.getUniformLocation(built.program, 'u_color1'),
          color2: gl.getUniformLocation(built.program, 'u_color2'),
          color3: gl.getUniformLocation(built.program, 'u_color3'),
          altColor0: gl.getUniformLocation(built.program, 'u_altColor0'),
          altColor1: gl.getUniformLocation(built.program, 'u_altColor1'),
          altColor2: gl.getUniformLocation(built.program, 'u_altColor2'),
          altColor3: gl.getUniformLocation(built.program, 'u_altColor3'),
          colorCount: gl.getUniformLocation(built.program, 'u_colorCount'),
          pulse: gl.getUniformLocation(built.program, 'u_pulse'),
          pulseStrength: gl.getUniformLocation(built.program, 'u_pulseStrength'),
        },
      };

      // Static configuration uniforms
      const { uniforms } = resources;
      gl.uniform1f(uniforms.levels, cfg.levels);
      gl.uniform1f(uniforms.scale, cfg.scale);
      gl.uniform1f(uniforms.glow, cfg.glow);
      gl.uniform1f(uniforms.flicker, cfg.flicker);
      gl.uniform1f(uniforms.contrast, cfg.contrast);
      gl.uniform1f(uniforms.scanlines, cfg.scanlines);
      gl.uniform3fv(uniforms.bg, cfg.bgRgb);
      gl.uniform1f(uniforms.bgAlpha, cfg.bgAlpha);
      gl.uniform3fv(uniforms.color0, cfg.colors[0]);
      gl.uniform3fv(uniforms.color1, cfg.colors[1]);
      gl.uniform3fv(uniforms.color2, cfg.colors[2]);
      gl.uniform3fv(uniforms.color3, cfg.colors[3]);
      gl.uniform3fv(uniforms.altColor0, cfg.altColors[0]);
      gl.uniform3fv(uniforms.altColor1, cfg.altColors[1]);
      gl.uniform3fv(uniforms.altColor2, cfg.altColors[2]);
      gl.uniform3fv(uniforms.altColor3, cfg.altColors[3]);
      gl.uniform1f(uniforms.colorCount, cfg.colorCount);
      const strengthMap = { off: 0, subtle: 0.48, strong: 1.0 };
      gl.uniform1f(uniforms.pulseStrength, strengthMap[cfg.bgmPulseMode] ?? 0.48);
      gl.uniform1f(uniforms.pulse, 0);

      return true;
    };

    const cleanupGL = () => {
      if (!resources) return;
      gl.deleteBuffer(resources.buffer);
      gl.deleteProgram(resources.program);
      gl.deleteShader(resources.vs);
      gl.deleteShader(resources.fs);
      resources = null;
    };

    const syncCanvasSize = () => {
      const rect = container.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 3);
      const targetWidth = Math.max(1, Math.round(rect.width * dpr));
      const targetHeight = Math.max(1, Math.round(rect.height * dpr));
      if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
        canvas.width = targetWidth;
        canvas.height = targetHeight;
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
    };

    const drawFrame = (tSim, tRaw, pulseVal = 0) => {
      if (!resources || isContextLost || isDisposed) return;
      const { uniforms } = resources;
      gl.useProgram(resources.program);
      gl.uniform2f(uniforms.resolution, canvas.width, canvas.height);
      gl.uniform1f(uniforms.dpr, dpr);
      gl.uniform1f(uniforms.cellPx, cfg.cellSize * dpr);
      gl.uniform1f(uniforms.time, tSim);
      gl.uniform1f(uniforms.rawTime, tRaw);
      gl.uniform1f(uniforms.pulse, pulseVal);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };

    const stopLoop = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const tick = (now) => {
      rafId = null;
      if (isDisposed || isContextLost || !isTabVisible || !isIntersecting || prefersReducedMotion) {
        return;
      }

      const currentDpr = Math.min(window.devicePixelRatio || 1, 3);
      if (currentDpr !== dpr) {
        syncCanvasSize();
      }

      const elapsed = now - lastFrameTime;
      if (elapsed >= FRAME_TOLERANCE_MS) {
        const dt = Math.min((now - lastSimTime) / 1000, 0.1);
        const { bass } = sampleBgmPulse(cfg.bgmPulseMode);
        const pulseVal = bass;
        const speedBoost = cfg.bgmPulseMode === 'strong' ? 1 + bass * 1.4 : 1 + bass * 0.35;
        simTime += dt * cfg.speed * speedBoost;
        rawTime += dt;
        lastFrameTime = now - (elapsed % FRAME_INTERVAL_MS);
        lastSimTime = now;
        drawFrame(simTime, rawTime, pulseVal);
      }

      rafId = requestAnimationFrame(tick);
    };

    const updatePlayback = () => {
      if (isDisposed || isContextLost) return;
      if (prefersReducedMotion) {
        stopLoop();
        drawFrame(STILL_FRAME_TIME, 0);
        return;
      }
      if (isTabVisible && isIntersecting) {
        if (rafId === null) {
          const now = performance.now();
          lastFrameTime = now;
          lastSimTime = now;
          rafId = requestAnimationFrame(tick);
        }
      } else {
        stopLoop();
      }
    };

    if (!initGL()) {
      return undefined;
    }

    syncCanvasSize();
    drawFrame(simTime, prefersReducedMotion ? 0 : rawTime);
    updatePlayback();

    const handleResize = () => {
      if (isDisposed || isContextLost) return;
      syncCanvasSize();
      drawFrame(simTime, prefersReducedMotion ? 0 : rawTime);
    };

    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(handleResize)
        : null;
    if (resizeObserver) {
      resizeObserver.observe(container);
    }
    window.addEventListener('resize', handleResize);

    const intersectionObserver =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              const entry = entries[0];
              if (!entry) return;
              isIntersecting = entry.isIntersecting;
              updatePlayback();
            },
            { threshold: 0 }
          )
        : null;
    if (intersectionObserver) {
      intersectionObserver.observe(container);
    }

    const handleVisibilityChange = () => {
      isTabVisible = !document.hidden;
      updatePlayback();
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    const handleMotionChange = (event) => {
      prefersReducedMotion = event.matches;
      updatePlayback();
    };
    if (motionMql.addEventListener) {
      motionMql.addEventListener('change', handleMotionChange);
    } else if (motionMql.addListener) {
      motionMql.addListener(handleMotionChange);
    }

    const handleContextLost = (event) => {
      event.preventDefault();
      isContextLost = true;
      stopLoop();
    };
    const handleContextRestored = () => {
      isContextLost = false;
      cleanupGL();
      if (initGL()) {
        syncCanvasSize();
        drawFrame(simTime, prefersReducedMotion ? 0 : rawTime);
        updatePlayback();
      }
    };
    canvas.addEventListener('webglcontextlost', handleContextLost);
    canvas.addEventListener('webglcontextrestored', handleContextRestored);

    return () => {
      isDisposed = true;
      stopLoop();
      if (resizeObserver) resizeObserver.disconnect();
      if (intersectionObserver) intersectionObserver.disconnect();
      window.removeEventListener('resize', handleResize);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (motionMql.removeEventListener) {
        motionMql.removeEventListener('change', handleMotionChange);
      } else if (motionMql.removeListener) {
        motionMql.removeListener(handleMotionChange);
      }
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);
      cleanupGL();
    };
    // Config is a static module constant; re-initialize only on mount/unmount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (webglUnavailable) {
    return (
      <div
        className="ascii-plasma-bg"
        aria-hidden="true"
        style={{ backgroundColor: cfg.bgHex, opacity: cfg.bgAlpha }}
      />
    );
  }

  return (
    <div ref={containerRef} className="ascii-plasma-bg" aria-hidden="true">
      <canvas ref={canvasRef} className="ascii-plasma-canvas" />
      <div className="ascii-plasma-scrim" />
    </div>
  );
};

export default AsciiPlasmaBg;
