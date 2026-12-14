/**
 * Configuration for the desktop-only ASCII Generative WebGL background.
 * Edit these values to tune pattern timing, color palettes, and rendering.
 */
export const ASCII_PLASMA_CONFIG = {
  // Pattern cycle timing (seconds): starts with original Plasma, then cycles Rangoli, Stained Glass, Kaleidoscope, Modern Art
  patternCycleSeconds: 20,
  patternTransitionSeconds: 2.5,

  // Palette cycle timing (seconds): starts with site cyan-teal, then cycles curated palettes
  paletteCycleSeconds: 22,
  paletteTransitionSeconds: 3.0,

  // Curated 4-stop color palettes interpolated smoothly across cycles
  palettes: [
    // Original Portfolio Cyan-Teal
    ['#16102b', '#0f5c63', '#47ffdd', '#c7fff4'],
    // Jewel Stained Glass (ruby, sapphire, emerald, gold)
    ['#6b1026', '#16468c', '#118a62', '#f4c430'],
    // Festive Rangoli (marigold, magenta, turquoise, saffron)
    ['#d95300', '#d81b60', '#00acc1', '#ffca28'],
    // Bauhaus Primary (crimson, cobalt, ochre, cream)
    ['#b71c1c', '#1565c0', '#d49b1a', '#f5efe0'],
    // Iridescent Neon (violet, teal, cyan, hot pink)
    ['#3b1245', '#0f6e75', '#47ffdd', '#ff2e93'],
  ],

  // Fallback 1-4 color stops if `palettes` is empty
  colors: ['#16102b', '#0f5c63', '#47ffdd', '#c7fff4'],

  // Near-black tint of the glyph color (also used as the non-WebGL fallback)
  bg: '#04090a',

  // Background opacity (0-1)
  bgAlpha: 1,

  // Animation speed multiplier (0.05-2)
  speed: 0.48,

  // Grid cell size in CSS pixels (8-36)
  cellSize: 16,

  // Number of quantized ASCII brightness levels (3-10)
  levels: 9,

  // Spatial pattern scale; lower = larger shapes (0.5-4)
  scale: 1.2,

  // Phosphor glow intensity (0-1)
  glow: 0.5,

  // Subtle idle-terminal flicker intensity (0-1)
  flicker: 0.25,

  // Pattern contrast (0.5-2.5)
  contrast: 1.3,

  // CRT scanlines intensity (0-1)
  scanlines: 0.25,

  // BGM audio pulse mode: 'off' | 'subtle' | 'strong'
  bgmPulse: 'subtle',
};
