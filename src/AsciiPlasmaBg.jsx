import { useEffect, useRef, useState } from 'react';
import { ASCII_PLASMA_CONFIG } from './asciiPlasmaConfig.js';
import { sampleAudioFrame } from './audioPulse.js';
import {
  createZoneEngine,
  DEFAULT_ZONES,
  DEFAULT_POPS_CONFIG,
  liveTuningStore,
} from './audioZonesConfig.js';
import { createPopPool } from './audioPops.js';
import './AsciiPlasmaBg.css';

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
const STILL_FRAME_TIME = 3.2;
const TOTAL_PATTERN_MODES = 9;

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
uniform float u_colorCount;
uniform float u_modeA;
uniform float u_modeB;
uniform float u_modeMix;
uniform float u_pulse;
uniform float u_pulseStrength;
uniform sampler2D u_zoneTex;

// Fixed 8-slot piano/key pop uniforms: vec4(x, y, radius, alpha), vec2(pitch, loudness)
uniform vec4 u_pop0;
uniform vec4 u_pop1;
uniform vec4 u_pop2;
uniform vec4 u_pop3;
uniform vec4 u_pop4;
uniform vec4 u_pop5;
uniform vec4 u_pop6;
uniform vec4 u_pop7;
uniform vec2 u_popMeta0;
uniform vec2 u_popMeta1;
uniform vec2 u_popMeta2;
uniform vec2 u_popMeta3;
uniform vec2 u_popMeta4;
uniform vec2 u_popMeta5;
uniform vec2 u_popMeta6;
uniform vec2 u_popMeta7;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

vec2 hash22(vec2 p) {
  vec3 a = fract(p.xyx * vec3(123.34, 234.34, 345.65));
  a += dot(a, a + 34.45);
  return fract(vec2(a.x * a.y, a.y * a.z));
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
  if (id < 0.5) return 1.0;
  if (id < 1.5) return length(p - vec2(0.0, -0.20)) - 0.055;
  if (id < 2.5) {
    return min(
      length(p - vec2(0.0, 0.13)) - 0.052,
      length(p - vec2(0.0, -0.15)) - 0.052
    );
  }
  if (id < 3.5) return sdBox(p, vec2(0.18, 0.038));
  if (id < 4.5) {
    return min(
      sdBox(p - vec2(0.0, 0.092), vec2(0.19, 0.034)),
      sdBox(p - vec2(0.0, -0.092), vec2(0.19, 0.034))
    );
  }
  if (id < 5.5) {
    return min(
      sdBox(p, vec2(0.20, 0.036)),
      sdBox(p, vec2(0.036, 0.20))
    );
  }
  if (id < 6.5) {
    float v = sdSegment(p, vec2(0.0, -0.20), vec2(0.0, 0.20));
    float d1 = sdSegment(p, vec2(-0.17, -0.10), vec2(0.17, 0.10));
    float d2 = sdSegment(p, vec2(-0.17, 0.10), vec2(0.17, -0.10));
    return min(v, min(d1, d2)) - 0.032;
  }
  if (id < 7.5) {
    float slash = sdSegment(p, vec2(-0.17, -0.21), vec2(0.17, 0.21)) - 0.030;
    float r1 = abs(length(p - vec2(-0.13, 0.15)) - 0.068) - 0.026;
    float r2 = abs(length(p - vec2(0.13, -0.15)) - 0.068) - 0.026;
    return min(slash, min(r1, r2));
  }
  if (id < 8.5) {
    float v1 = sdSegment(p, vec2(-0.10, -0.23), vec2(-0.06, 0.23)) - 0.030;
    float v2 = sdSegment(p, vec2(0.06, -0.23), vec2(0.10, 0.23)) - 0.030;
    float h1 = sdBox(p - vec2(0.0, 0.085), vec2(0.22, 0.030));
    float h2 = sdBox(p - vec2(0.0, -0.085), vec2(0.22, 0.030));
    return min(min(v1, v2), min(h1, h2));
  }
  float c = 0.43568;
  float s = -0.90010;
  vec2 pr = vec2(c * p.x - s * p.y, s * p.x + c * p.y);
  float outerArc = sdArc(pr, vec2(0.47203, -0.88158), 0.265, 0.030);
  float innerLoop = abs(length(p - vec2(-0.02, -0.01)) - 0.102) - 0.029;
  float innerStem = sdSegment(p, vec2(0.082, 0.095), vec2(0.092, -0.095)) - 0.029;
  float rightHook = sdSegment(p, vec2(0.092, -0.095), vec2(0.215, -0.075)) - 0.027;
  float rightConnect = sdSegment(p, vec2(0.215, -0.075), vec2(0.265, 0.005)) - 0.027;
  return min(min(outerArc, innerLoop), min(innerStem, min(rightHook, rightConnect)));
}

float levelToGlyphId(float levelIdx, float levels) {
  if (levelIdx < 0.5) return 0.0;
  if (levelIdx >= levels - 1.5) return 9.0;
  if (levels > 9.5) return levelIdx;
  if (levels > 8.5) {
    return levelIdx < 6.5 ? levelIdx : levelIdx + 1.0;
  }
  float t = levelIdx / max(levels - 1.0, 1.0);
  float idx = clamp(floor(t * 7.0 + 0.5), 1.0, 7.0);
  return idx > 6.5 ? 8.0 : idx;
}

// Mode 0: Original Organic Plasma (initial animation on load)
vec2 patternPlasma(vec2 p, float t) {
  vec2 q = p + 0.28 * vec2(
    sin(p.y * 1.45 + t * 0.55),
    cos(p.x * 1.35 - t * 0.45)
  );
  float v1 = sin(q.x * 1.4 + t * 0.9);
  float v2 = sin(q.y * 1.6 - t * 0.72 + 1.1);
  float v3 = sin((q.x * 0.95 + q.y * 1.05) + t * 0.6);
  vec2 c1 = q + 0.70 * vec2(sin(t * 0.41), cos(t * 0.35));
  float v4 = sin(length(c1) * 2.5 - t * 1.05);
  vec2 c2 = q - 0.80 * vec2(cos(t * 0.29), sin(t * 0.47));
  float v5 = cos(length(c2) * 2.0 + t * 0.8);

  float val = (v1 + v2 + v3 + v4 + v5) * 0.2 * 0.5 + 0.5;
  return vec2(val, fract(val * 0.65 + (q.x - q.y) * 0.12));
}

// Mode 1: Rangoli / Mandala
vec2 patternRangoli(vec2 p, float t) {
  float r = length(p);
  float a = atan(p.y, p.x) + t * 0.08;
  float foldMix = 0.5 + 0.5 * sin(t * 0.22);
  float sym6 = 0.5 + 0.5 * cos(a * 6.0);
  float sym12 = 0.5 + 0.5 * cos(a * 12.0);
  float sym = mix(sym6, sym12, foldMix);

  float lotus = 0.5 + 0.5 * sin(r * 5.2 - t * 0.75 + cos(a * 6.0 + t * 0.35) * 1.4);
  float dots = pow(max(0.0001, cos(r * 9.5 - t * 0.45) * cos(a * 12.0)), 3.0);
  float outerRing = smoothstep(0.15, 0.0, abs(fract(r * 1.35 - t * 0.12) - 0.5) - 0.06) * 0.35;

  float val = clamp(lotus * (0.35 + 0.65 * sym) + dots * 0.48 + outerRing, 0.0, 1.0);
  float colorHint = fract(r * 0.32 + sym * 0.35 + t * 0.04);
  return vec2(val, colorHint);
}

// Mode 2: Church Stained Glass
vec2 patternStainedGlass(vec2 p, float t) {
  vec2 sp = p * 1.35;
  vec2 n = floor(sp);
  vec2 f = fract(sp);

  float d1 = 8.0;
  float d2 = 8.0;
  float cellHash = 0.0;

  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 o = hash22(n + g);
      vec2 jitter = 0.5 + 0.38 * sin(t * 0.42 + 6.2831 * o);
      vec2 diff = g + jitter - f;
      float d = length(diff);
      if (d < d1) {
        d2 = d1;
        d1 = d;
        cellHash = o.x;
      } else if (d < d2) {
        d2 = d;
      }
    }
  }

  float edge = d2 - d1;
  float leadBorder = smoothstep(0.12, 0.025, edge);
  float paneGlow = mix(0.16, 0.56, 1.0 - smoothstep(0.0, 0.85, d1));
  float panePulse = 0.72 + 0.28 * sin(cellHash * 6.2831 + t * 0.55);

  float val = clamp(max(leadBorder * 0.96, paneGlow * panePulse), 0.0, 1.0);
  float colorHint = fract(cellHash + sp.y * 0.08 + leadBorder * 0.15);
  return vec2(val, colorHint);
}

// Mode 3: Kaleidoscope
vec2 patternKaleidoscope(vec2 p, float t) {
  float ca = cos(t * 0.18);
  float sa = sin(t * 0.18);
  vec2 rp = mat2(ca, -sa, sa, ca) * p;

  float sector = 1.04719755;
  float ang = mod(atan(rp.y, rp.x), sector) - 0.5 * sector;
  ang = abs(ang);
  vec2 kp = length(rp) * vec2(cos(ang), sin(ang));

  kp = abs(kp) - vec2(0.42, 0.28);
  kp = abs(vec2(kp.x - kp.y, kp.x + kp.y) * 0.70710678);

  float waveA = sin(kp.x * 5.6 + t * 0.85);
  float waveB = cos(kp.y * 5.6 - t * 0.65);
  float waveC = sin((kp.x + kp.y) * 4.2 + t * 0.5);
  float val = clamp(0.5 + 0.5 * (waveA * waveB * 0.7 + waveC * 0.35), 0.0, 1.0);
  float colorHint = fract(length(kp) * 0.45 + val * 0.35 + t * 0.05);
  return vec2(val, colorHint);
}

// Mode 4: Modern Art
vec2 patternModernArt(vec2 p, float t) {
  vec2 cPos = vec2(0.42 * sin(t * 0.38), 0.28 * cos(t * 0.31));
  float ring = smoothstep(0.06, -0.02, abs(length(p - cPos) - 0.58) - 0.07);
  float disc = smoothstep(0.04, -0.02, length(p + cPos * 0.8) - 0.34);

  float stripes = smoothstep(0.25, 0.78, 0.5 + 0.5 * sin((p.x + p.y) * 4.8 - t * 1.1));
  float moire = 0.5 + 0.5 * sin(length(p - vec2(-0.55, 0.35)) * 10.5 - t * 0.9)
                           * sin(length(p - vec2(0.55, -0.35)) * 10.5 + t * 0.75);

  vec2 blockCell = floor(p * 1.35 + vec2(0.2 * floor(t * 0.25), 0.0));
  float blockMask = step(0.62, hash21(blockCell));

  float val = clamp(max(max(ring, disc * 0.88), max(blockMask * stripes * 0.82, moire * 0.58)), 0.0, 1.0);
  float colorHint = fract(0.22 * (p.x - p.y) + ring * 0.35 + blockMask * 0.28 + t * 0.03);
  return vec2(val, colorHint);
}

// Mode 5: Aurora Borealis / Silk Ribbons
vec2 patternAurora(vec2 p, float t) {
  float wave1 = sin(p.x * 2.1 + sin(p.y * 1.5 + t * 0.45) * 1.7 - t * 0.35);
  float wave2 = sin(p.x * 3.4 - cos(p.y * 1.8 - t * 0.38) * 1.4 + t * 0.5);
  float curtain1 = exp(-abs(wave1) * 2.4);
  float curtain2 = exp(-abs(wave2) * 2.8);
  float shimmer = 0.65 + 0.35 * sin(p.y * 4.5 - t * 1.1 + p.x * 1.2);
  float val = clamp((curtain1 * 0.75 + curtain2 * 0.65) * shimmer, 0.0, 1.0);
  float colorHint = fract(p.y * 0.28 + curtain1 * 0.4 + t * 0.04);
  return vec2(val, colorHint);
}

// Mode 6: Celestial Spiral Galaxy
vec2 patternGalaxy(vec2 p, float t) {
  float r = length(p);
  float a = atan(p.y, p.x);
  float spiral = 0.5 + 0.5 * cos(a * 3.0 + log(r + 0.18) * 4.2 - t * 0.65);
  float arms = pow(max(0.0001, spiral), 1.8) * exp(-r * 0.65);
  float core = exp(-r * 2.6) * 0.85;
  float dust = pow(max(0.0001, hash21(floor(p * 6.0 + t * 0.15))), 5.0) * smoothstep(1.8, 0.2, r) * 0.7;
  float val = clamp(arms * 0.9 + core + dust, 0.0, 1.0);
  float colorHint = fract(r * 0.35 + spiral * 0.45 - t * 0.05);
  return vec2(val, colorHint);
}

// Mode 7: Sacred Flower of Life / Hexagonal Rings
vec2 patternSacredGeo(vec2 p, float t) {
  vec2 sp = p * 1.65;
  vec2 r = vec2(1.0, 1.7320508);
  vec2 h = r * 0.5;
  vec2 a = mod(sp, r) - h;
  vec2 b = mod(sp - h, r) - h;
  vec2 gv = dot(a, a) < dot(b, b) ? a : b;

  float ringR = 0.48 + 0.06 * sin(t * 0.55);
  float d = abs(length(gv) - ringR);
  float dNeighbor = abs(length(abs(gv) - h) - ringR);
  float lineDist = min(d, dNeighbor);

  float petals = smoothstep(0.14, 0.015, lineDist);
  float centerGlow = exp(-length(gv) * 4.2) * (0.5 + 0.5 * sin(t * 0.8 + length(p) * 2.0)) * 0.55;
  float val = clamp(petals * 0.9 + centerGlow, 0.0, 1.0);
  float colorHint = fract(length(p) * 0.3 + petals * 0.35 + t * 0.03);
  return vec2(val, colorHint);
}

// Mode 8: Underwater Caustic Ripples
vec2 patternCaustics(vec2 p, float t) {
  vec2 uv = p * 1.5;
  float w1 = sin(uv.x * 2.6 + sin(uv.y * 2.1 + t * 0.7) + t * 0.5);
  float w2 = sin(uv.y * 2.9 - cos(uv.x * 2.4 - t * 0.6) - t * 0.45);
  float w3 = sin((uv.x - uv.y) * 2.2 + sin((uv.x + uv.y) * 1.9 + t * 0.55));
  float ridge = abs(w1 + w2 + w3) / 3.0;
  float filament = pow(clamp(1.0 - ridge * 1.65, 0.0001, 1.0), 1.75);
  float val = clamp(filament * 1.05, 0.0, 1.0);
  float colorHint = fract(ridge * 0.5 + (uv.x + uv.y) * 0.14 + t * 0.04);
  return vec2(val, colorHint);
}

vec2 evalMode(float mode, vec2 p, float t) {
  if (mode < 0.5) return patternPlasma(p, t);
  if (mode < 1.5) return patternRangoli(p, t);
  if (mode < 2.5) return patternStainedGlass(p, t);
  if (mode < 3.5) return patternKaleidoscope(p, t);
  return patternModernArt(p, t);
  if (mode < 4.5) return patternModernArt(p, t);
  if (mode < 5.5) return patternAurora(p, t);
  if (mode < 6.5) return patternGalaxy(p, t);
  if (mode < 7.5) return patternSacredGeo(p, t);
  return patternCaustics(p, t);
}

vec3 samplePalette(float t) {
  t = clamp(t, 0.0, 1.0);
  if (u_colorCount < 1.5) return u_color0;
  if (u_colorCount < 2.5) return mix(u_color0, u_color1, t);
  if (u_colorCount < 3.5) {
    return t < 0.5 ? mix(u_color0, u_color1, t * 2.0) : mix(u_color1, u_color2, (t - 0.5) * 2.0);
  }
  if (t < 0.33333) return mix(u_color0, u_color1, t * 3.0);
  if (t < 0.66667) return mix(u_color1, u_color2, (t - 0.33333) * 3.0);
  return mix(u_color2, u_color3, (t - 0.66667) * 3.0);
}

float isCentralMode(float mode) {
  // Modes with central structures: 1 (Rangoli), 3 (Kaleidoscope), 6 (Galaxy)
  if (abs(mode - 1.0) < 0.5 || abs(mode - 3.0) < 0.5 || abs(mode - 6.0) < 0.5) {
    return 1.0;
  }
  return 0.0;
}

vec3 evalPop(vec2 uv, float aspect, vec4 pop, vec2 meta) {
  if (pop.w <= 0.002) return vec3(0.0);
  vec2 delta = vec2((uv.x - pop.x) * aspect, (1.0 - uv.y) - pop.y);
  float dist = length(delta);
  if (dist >= pop.z) return vec3(0.0);
  float falloff = smoothstep(pop.z, 0.0, dist) * pop.w;
  return vec3(falloff, meta.x, meta.y);
}

void main() {
  float cellPx = max(u_cellPx, 1.0);
  vec2 grid = gl_FragCoord.xy / cellPx;
  vec2 cellId = floor(grid);
  vec2 cellUV = fract(grid);
  vec2 cellCenterPx = (cellId + 0.5) * cellPx;
  vec2 screenUV = cellCenterPx / max(u_resolution, vec2(1.0));

  // Sample precomputed zone illumination texture (row 0 = top)
  vec4 zoneSample = texture2D(u_zoneTex, vec2(screenUV.x, 1.0 - screenUV.y));
  float zoneDensity = (zoneSample.r - 0.5) * 2.0;
  float zoneBright = zoneSample.g * 2.0 + zoneSample.b * 1.4;
  float zoneColor = zoneSample.a;

  float minRes = max(min(u_resolution.x, u_resolution.y), 1.0);
  vec2 p = (cellCenterPx - 0.5 * u_resolution) / minRes;
  p *= u_scale * 2.15;

  vec2 resA = evalMode(u_modeA, p, u_time);
  vec2 resB = evalMode(u_modeB, p, u_time);
  vec2 blended = mix(resA, resB, u_modeMix);

  float effContrast = u_contrast + u_pulse * 0.38 * u_pulseStrength;
  float val = clamp((blended.x - 0.5) * effContrast + 0.5 + zoneDensity * 0.42, 0.0, 1.0);
  val = smoothstep(0.02, 0.98, val);

  float globalFlicker = 1.0;
  float cellFlicker = 1.0;
  if (u_rawTime > 0.0 && u_flicker > 0.001) {
    globalFlicker = 1.0 - u_flicker * 0.06 * (0.5 + 0.5 * sin(u_rawTime * 27.0) * sin(u_rawTime * 8.3));
    float tick = floor(u_rawTime * 12.0);
    float cellNoise = hash21(cellId + vec2(tick * 0.13, tick * 0.37));
    float shimmerGate = step(0.84, hash21(cellId * 1.7 + tick * 0.07));
    cellFlicker = 1.0 + u_flicker * 0.20 * (cellNoise - 0.5) * shimmerGate;
    val = clamp(val + u_flicker * 0.02 * (cellNoise - 0.5) * shimmerGate, 0.0, 1.0);
  }

  // Evaluate piano/key note regions that illuminate existing pattern areas
  float aspect = u_resolution.x / max(u_resolution.y, 1.0);
  vec3 bestPop = vec3(0.0);
  vec3 p0 = evalPop(screenUV, aspect, u_pop0, u_popMeta0); if (p0.x > bestPop.x) bestPop = p0;
  vec3 p1 = evalPop(screenUV, aspect, u_pop1, u_popMeta1); if (p1.x > bestPop.x) bestPop = p1;
  vec3 p2 = evalPop(screenUV, aspect, u_pop2, u_popMeta2); if (p2.x > bestPop.x) bestPop = p2;
  vec3 p3 = evalPop(screenUV, aspect, u_pop3, u_popMeta3); if (p3.x > bestPop.x) bestPop = p3;
  vec3 p4 = evalPop(screenUV, aspect, u_pop4, u_popMeta4); if (p4.x > bestPop.x) bestPop = p4;
  vec3 p5 = evalPop(screenUV, aspect, u_pop5, u_popMeta5); if (p5.x > bestPop.x) bestPop = p5;
  vec3 p6 = evalPop(screenUV, aspect, u_pop6, u_popMeta6); if (p6.x > bestPop.x) bestPop = p6;
  vec3 p7 = evalPop(screenUV, aspect, u_pop7, u_popMeta7); if (p7.x > bestPop.x) bestPop = p7;

  // Disable random key pops during the 1st animation (Mode 0: Plasma)
  float activeModePos = mix(u_modeA, u_modeB, u_modeMix);
  float popsEnabled = smoothstep(0.25, 0.85, activeModePos);

  // Lower notes boost pattern density more heavily; higher notes give lighter emphasis
  float popWeight = bestPop.x * popsEnabled * (bestPop.y > 0.55 ? 0.20 : 0.36);
  float patternPresence = smoothstep(0.16, 0.55, val);
  float litVal = clamp(val + popWeight * patternPresence, 0.0, 1.0);

  float levelIdx = floor(clamp(litVal, 0.0, 0.9999) * u_levels);
  float normLevel = levelIdx / max(u_levels - 1.0, 1.0);
  float glyphId = levelToGlyphId(levelIdx, u_levels);

  float d = sdGlyph(cellUV - 0.5, glyphId);
  float aa = 1.15 / cellPx;
  float activeMask = levelIdx < 0.5 ? 0.0 : smoothstep(aa, -aa, d);

  // Illuminate ONLY existing pattern glyphs/shapes (never overlay dark/empty areas)
  float shapeMask = patternPresence * activeMask;
  float patternPop = bestPop.x * popsEnabled * shapeMask;
  float zoneGlyphGlow = zoneBright * shapeMask;
  float kickGlyphGlow = u_pulse * u_pulseStrength * shapeMask;

  // On central-structure animations (Rangoli, Kaleidoscope, Galaxy), add a true-circle low-end glow around center
  float centralWeight = mix(isCentralMode(u_modeA), isCentralMode(u_modeB), u_modeMix);
  float centerDist = length(vec2((screenUV.x - 0.5) * aspect, screenUV.y - 0.5));
  float centerCircleMask = smoothstep(0.42, 0.08, centerDist);
  float centralKickGlow = u_pulse * u_pulseStrength * centralWeight * centerCircleMask * shapeMask;

  float effGlow = clamp(u_glow + kickGlyphGlow * 0.45 + centralKickGlow * 0.65 + zoneGlyphGlow * 0.40 + patternPop * 0.75, 0.0, 1.6);
  float strokeGlow = levelIdx < 0.5
    ? 0.0
    : exp(-max(d, 0.0) * 8.0) * effGlow * (0.35 + 0.65 * normLevel);
  float bloom = pow(max(litVal, 0.0001), 2.2) * u_glow * 0.22;

  float spatialGrad = 0.5 + 0.5 * sin((p.x * 0.7 - p.y * 0.5) + u_time * 0.2);
  float colorCoord = fract(normLevel * 0.45 + blended.y * 0.35 + spatialGrad * 0.18 + zoneColor * 0.35 * patternPresence);
  vec3 paletteCol = samplePalette(colorCoord);

  float scanWave = 0.5 + 0.5 * sin(gl_FragCoord.y * 2.0943951 / max(u_dpr, 1.0));
  float scanFactor = 1.0 - u_scanlines * 0.40 * (1.0 - scanWave);

  vec3 baseBg = u_bg * scanFactor;
  float light = clamp(activeMask + strokeGlow * 0.7 + bloom * 0.45, 0.0, 1.0);
  float pulseBright = 1.0 + kickGlyphGlow * 0.35 + centralKickGlow * 0.60 + zoneGlyphGlow * 0.45 + patternPop * (0.50 + 0.55 * bestPop.z);
  vec3 litCol = paletteCol * (1.0 + 0.22 * u_glow * activeMask) * pulseBright * globalFlicker * cellFlicker * scanFactor;

  float outA = u_bgAlpha + (1.0 - u_bgAlpha) * light;
  vec3 outRGB = baseBg * u_bgAlpha * (1.0 - light) + litCol * light;
  gl_FragColor = vec4(clamp(outRGB, 0.0, outA), clamp(outA, 0.0, 1.0));
}
`;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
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

function parsePaletteStops(rawStops) {
  const stops = Array.isArray(rawStops) && rawStops.length > 0 ? rawStops.slice(0, 4) : ['#47ffdd'];
  const parsed = stops.map((c) => parseHexColor(c, [0.28, 1, 0.87]));
  while (parsed.length < 4) {
    parsed.push(parsed[parsed.length - 1]);
  }
  return { count: stops.length, stops: parsed };
}

function normalizeConfig(raw) {
  const rawPalettes =
    Array.isArray(raw.palettes) && raw.palettes.length > 0
      ? raw.palettes
      : [Array.isArray(raw.colors) && raw.colors.length > 0 ? raw.colors : ['#47ffdd']];

  const palettes = rawPalettes.map(parsePaletteStops);
  const patternCycleSeconds = Math.max(2, Number(raw.patternCycleSeconds ?? 20));
  const patternTransitionSeconds = clamp(
    Number(raw.patternTransitionSeconds ?? 2.5),
    0.2,
    patternCycleSeconds * 0.8
  );
  const paletteCycleSeconds = Math.max(2, Number(raw.paletteCycleSeconds ?? 22));
  const paletteTransitionSeconds = clamp(
    Number(raw.paletteTransitionSeconds ?? 3.0),
    0.2,
    paletteCycleSeconds * 0.8
  );

  return {
    palettes,
    patternCycleSeconds,
    patternTransitionSeconds,
    paletteCycleSeconds,
    paletteTransitionSeconds,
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

function getCycleState(elapsedSec, cycleSeconds, transitionSeconds, totalItems) {
  if (totalItems <= 1) return { indexA: 0, indexB: 0, mix: 0 };
  const phase = elapsedSec / cycleSeconds;
  const indexA = Math.floor(phase) % totalItems;
  const indexB = (indexA + 1) % totalItems;
  const localSec = (phase - Math.floor(phase)) * cycleSeconds;
  const holdSec = cycleSeconds - transitionSeconds;
  const mix = localSec <= holdSec ? 0 : smoothstep(holdSec, cycleSeconds, localSec);
  return { indexA, indexB, mix };
}

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.error('WebGL shader compile error:', gl.getShaderInfoLog(shader));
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
    console.error('WebGL program link error:', gl.getProgramInfoLog(program));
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
    let lastSimTime = performance.now();

    const zoneEngine = createZoneEngine();
    const popPool = createPopPool(liveTuningStore.pops || DEFAULT_POPS_CONFIG);
    let lastZonesRef = null;
    let lastPopsRef = null;

    const mixedColors = [
      new Float32Array(3),
      new Float32Array(3),
      new Float32Array(3),
      new Float32Array(3),
    ];
    let lastDotSyncMs = 0;

    const initGL = () => {
      const built = createProgram(gl, VERTEX_SHADER_SOURCE, FRAGMENT_SHADER_SOURCE);
      if (!built) {
        setWebglUnavailable(true);
        return false;
      }

      const buffer = gl.createBuffer();
      const zoneTex = gl.createTexture();
      if (!buffer || !zoneTex) {
        if (buffer) gl.deleteBuffer(buffer);
        if (zoneTex) gl.deleteTexture(zoneTex);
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

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, zoneTex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

      const popLocs = [];
      const popMetaLocs = [];
      for (let i = 0; i < 8; i++) {
        popLocs.push(gl.getUniformLocation(built.program, `u_pop${i}`));
        popMetaLocs.push(gl.getUniformLocation(built.program, `u_popMeta${i}`));
      }

      resources = {
        ...built,
        buffer,
        zoneTex,
        popLocs,
        popMetaLocs,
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
          colorCount: gl.getUniformLocation(built.program, 'u_colorCount'),
          modeA: gl.getUniformLocation(built.program, 'u_modeA'),
          modeB: gl.getUniformLocation(built.program, 'u_modeB'),
          modeMix: gl.getUniformLocation(built.program, 'u_modeMix'),
          pulse: gl.getUniformLocation(built.program, 'u_pulse'),
          pulseStrength: gl.getUniformLocation(built.program, 'u_pulseStrength'),
          zoneTex: gl.getUniformLocation(built.program, 'u_zoneTex'),
        },
      };

      const { uniforms } = resources;
      gl.uniform1f(uniforms.levels, cfg.levels);
      gl.uniform1f(uniforms.scale, cfg.scale);
      gl.uniform1f(uniforms.glow, cfg.glow);
      gl.uniform1f(uniforms.flicker, cfg.flicker);
      gl.uniform1f(uniforms.contrast, cfg.contrast);
      gl.uniform1f(uniforms.scanlines, cfg.scanlines);
      gl.uniform3fv(uniforms.bg, cfg.bgRgb);
      gl.uniform1f(uniforms.bgAlpha, cfg.bgAlpha);
      gl.uniform1i(uniforms.zoneTex, 0);
      const strengthMap = { off: 0, subtle: 0.42, strong: 1.0 };
      gl.uniform1f(uniforms.pulseStrength, strengthMap[cfg.bgmPulseMode] ?? 0.42);
      gl.uniform1f(uniforms.pulse, 0);

      return true;
    };

    const cleanupGL = () => {
      if (!resources) return;
      gl.deleteBuffer(resources.buffer);
      gl.deleteTexture(resources.zoneTex);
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

      const cols = Math.max(1, Math.ceil(rect.width / cfg.cellSize));
      const rows = Math.max(1, Math.ceil(rect.height / cfg.cellSize));
      zoneEngine.setZones(liveTuningStore.zones || DEFAULT_ZONES);
      zoneEngine.rebuildGrid(cols, rows);
      lastZonesRef = liveTuningStore.zones || DEFAULT_ZONES;

      if (resources) {
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, resources.zoneTex);
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGBA,
          cols,
          rows,
          0,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          zoneEngine.getTextureData()
        );
      }
    };

    const drawFrame = (tSim, tRaw, pulseVal = 0) => {
      if (!resources || isContextLost || isDisposed) return;
      const { uniforms, popLocs, popMetaLocs } = resources;
      gl.useProgram(resources.program);

      const pat = getCycleState(
        tRaw,
        cfg.patternCycleSeconds,
        cfg.patternTransitionSeconds,
        TOTAL_PATTERN_MODES
      );
      gl.uniform1f(uniforms.modeA, pat.indexA);
      gl.uniform1f(uniforms.modeB, pat.indexB);
      gl.uniform1f(uniforms.modeMix, pat.mix);

      const pal = getCycleState(
        tRaw,
        cfg.paletteCycleSeconds,
        cfg.paletteTransitionSeconds,
        cfg.palettes.length
      );
      const palA = cfg.palettes[pal.indexA];
      const palB = cfg.palettes[pal.indexB];
      for (let s = 0; s < 4; s++) {
        for (let ch = 0; ch < 3; ch++) {
          mixedColors[s][ch] = palA.stops[s][ch] + (palB.stops[s][ch] - palA.stops[s][ch]) * pal.mix;
        }
      }
      gl.uniform3fv(uniforms.color0, mixedColors[0]);
      gl.uniform3fv(uniforms.color1, mixedColors[1]);
      gl.uniform3fv(uniforms.color2, mixedColors[2]);
      gl.uniform3fv(uniforms.color3, mixedColors[3]);
      gl.uniform1f(uniforms.colorCount, Math.max(palA.count, palB.count));

      // Sync dot home button color to the active background palette (~6x/sec)
      const nowMs = performance.now();
      if (nowMs - lastDotSyncMs >= 160) {
        lastDotSyncMs = nowMs;
        const drift = 0.5 + 0.5 * Math.sin(tRaw * 0.45);
        const stopA = mixedColors[2];
        const stopB = mixedColors[3];
        const r = Math.round((stopA[0] + (stopB[0] - stopA[0]) * drift) * 255);
        const g = Math.round((stopA[1] + (stopB[1] - stopA[1]) * drift) * 255);
        const b = Math.round((stopA[2] + (stopB[2] - stopA[2]) * drift) * 255);
        document.documentElement.style.setProperty('--bg-dot-color', `rgb(${r}, ${g}, ${b})`);
      }

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, resources.zoneTex);
      gl.texSubImage2D(
        gl.TEXTURE_2D,
        0,
        0,
        0,
        zoneEngine.getCols(),
        zoneEngine.getRows(),
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        zoneEngine.getTextureData()
      );

      const popVecs = popPool.getPopVecs();
      const popMeta = popPool.getPopMeta();
      for (let i = 0; i < 8; i++) {
        const vb = i * 4;
        const mb = i * 2;
        gl.uniform4f(popLocs[i], popVecs[vb], popVecs[vb + 1], popVecs[vb + 2], popVecs[vb + 3]);
        gl.uniform2f(popMetaLocs[i], popMeta[mb], popMeta[mb + 1]);
      }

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

      // Recompute zone grid only when zones config reference changes from tuning panel
      const curZones = liveTuningStore.zones;
      if (curZones && curZones !== lastZonesRef) {
        zoneEngine.setZones(curZones);
        lastZonesRef = curZones;
      }
      const curPops = liveTuningStore.pops;
      if (curPops && curPops !== lastPopsRef) {
        popPool.setConfig(curPops);
        lastPopsRef = curPops;
      }

      const dt = Math.max(0.001, Math.min((now - lastSimTime) / 1000, 0.1));
      const dtMs = dt * 1000;

      // Read audio once per frame and share across zones and pops
      const audioFrame = sampleAudioFrame();
      zoneEngine.update(audioFrame, now, dt);
      popPool.update(audioFrame, now, dtMs);

      if (liveTuningStore.onDebugFrame) {
        liveTuningStore.onDebugFrame(audioFrame, zoneEngine.getZoneValues());
      }

      simTime += dt * cfg.speed;
      rawTime += dt;
      lastSimTime = now;

      drawFrame(simTime, rawTime, audioFrame.overallPulse);
      rafId = requestAnimationFrame(tick);
    };

    const updatePlayback = () => {
      if (isDisposed || isContextLost) return;
      if (prefersReducedMotion) {
        stopLoop();
        drawFrame(STILL_FRAME_TIME, 0, 0);
        return;
      }
      if (isTabVisible && isIntersecting) {
        if (rafId === null) {
          lastSimTime = performance.now();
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
    drawFrame(simTime, prefersReducedMotion ? 0 : rawTime, 0);
    updatePlayback();

    const handleResize = () => {
      if (isDisposed || isContextLost) return;
      syncCanvasSize();
      drawFrame(simTime, prefersReducedMotion ? 0 : rawTime, 0);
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
        drawFrame(simTime, prefersReducedMotion ? 0 : rawTime, 0);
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
      document.documentElement.style.removeProperty('--bg-dot-color');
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
