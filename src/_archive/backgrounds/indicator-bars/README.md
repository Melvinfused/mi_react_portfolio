# Archived Background: Indicator Bars (`Bg`)

This folder contains an exact backup of the original animated background (`src/bg.jsx` and `src/bg.css`) before introducing the desktop-only ASCII Plasma background.

## What was archived
- `bg.jsx` — React component rendering 10 `.indicator` bars inside `.indicator-wrapper` and toggling `.rotate` after 30 seconds.
- `bg.css` — CSS keyframes and layout rules:
  - **Desktop (> 768px)**: 10 vertical blurred bars (`3cm × 200vh`) sweeping horizontally (`fadeInOut`) while cycling `cyan → teal → hotpink → purple` (`colorChange`), with `slowRotate` starting after 30s.
  - **Mobile (≤ 768px)**: 10 radial fan blades (`2cm × 100vmax`) spinning continuously (`mobileSpin`) with `fanSwing`, `mobileFade`, and `mobileColorCycle`.

## Note
The working originals remain in `src/bg.jsx` and `src/bg.css` and continue to power mobile/tablet viewports unchanged.

## How to restore on desktop
1. Open `src/App.jsx`.
2. Replace `<BackgroundSwitcher />` (and its import) with:
   ```jsx
   import Bg from "./bg.jsx";
   // ...
   <Bg />
   ```
3. (Optional) Remove `src/BackgroundSwitcher.jsx`, `src/AsciiPlasmaBg.jsx`, `src/AsciiPlasmaBg.css`, and `src/asciiPlasmaConfig.js` if no longer needed.
