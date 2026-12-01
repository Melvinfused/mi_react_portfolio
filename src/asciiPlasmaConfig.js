/**
 * Configuration for the desktop-only ASCII Plasma WebGL background.
 * Edit these values to tune the appearance and animation.
 */
export const ASCII_PLASMA_CONFIG = {
  // 1-4 color stops from dim to bright, matched to the portfolio theme
  colors: ['#16102b', '#0f5c63', '#47ffdd', '#c7fff4'],

  // Alternate 1-4 color stops to smoothly transition toward and back (hot pink hues)
  altColors: ['#290e26', '#9e1966', '#ff2e93', '#ffd1eb'],

  // Near-black tint of the glyph color (also used as the non-WebGL fallback)
  bg: '#04090a',

  // Background opacity (0-1)
  bgAlpha: 1,

  // Animation speed multiplier (0.05-2)
  speed: 0.35,

  // Grid cell size in CSS pixels (8-36)
  cellSize: 16,

  // Number of quantized ASCII brightness levels (3-10)
  levels: 9,

  // Spatial plasma scale; lower = larger shapes (0.5-4)
  scale: 1.2,

  // Phosphor glow intensity (0-1)
  glow: 0.5,

  // Subtle idle-terminal flicker intensity (0-1)
  flicker: 0.25,

  // Plasma contrast (0.5-2.5)
  contrast: 1.3,

  // CRT scanlines intensity (0-1)
  scanlines: 0.25,

  // BGM audio pulse mode: 'off' | 'subtle' | 'strong'
  bgmPulse: 'subtle',
};
