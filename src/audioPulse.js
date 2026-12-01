// Shared Web Audio API analyser for syncing background visuals to kicks, hits, and musical swells.
// Zero dependencies; reads a single pre-allocated buffer at render time.

let audioCtx = null;
let analyser = null;
let duckGain = null;
let freqData = null;
let isPlayingFlag = false;
let attachedAudio = null;

let baselineKick = 0;
let baselineMid = 0;
let baselineHit = 0;
let smoothPulse = 0;
let smoothEnergy = 0;

export function attachBgmAudio(audioEl) {
  if (!audioEl || typeof window === 'undefined') return;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return;

  if (!audioCtx) {
    audioCtx = new AudioCtx();
  }

  if (!analyser) {
    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.5;
    freqData = new Uint8Array(analyser.frequencyBinCount);

    duckGain = audioCtx.createGain();
    duckGain.gain.value = 1;

    analyser.connect(duckGain);
    duckGain.connect(audioCtx.destination);
  }

  if (attachedAudio !== audioEl) {
    const source = audioCtx.createMediaElementSource(audioEl);
    source.connect(analyser);
    attachedAudio = audioEl;
  }
}

/**
 * Briefly duck BGM with a short smooth fade when a UI sound plays (sidechain effect).
 * Placed after the AnalyserNode so background visuals do not dip.
 */
export function duckBgmForUiSound() {
  if (!audioCtx || !duckGain || !isPlayingFlag) return;
  const now = audioCtx.currentTime;
  const gain = duckGain.gain;
  gain.cancelScheduledValues(now);
  gain.setValueAtTime(gain.value, now);
  gain.linearRampToValueAtTime(0.32, now + 0.035);
  gain.setValueAtTime(0.32, now + 0.14);
  gain.linearRampToValueAtTime(1.0, now + 0.42);
}

export function resumeBgmAudioContext() {
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
}

export function setBgmPlaying(playing) {
  isPlayingFlag = Boolean(playing);
}

export function isBgmActive() {
  return isPlayingFlag || smoothPulse > 0.005 || smoothEnergy > 0.005;
}

function avgBins(data, start, end) {
  const clampedEnd = Math.min(end, data.length);
  if (clampedEnd <= start) return 0;
  let sum = 0;
  for (let i = start; i < clampedEnd; i++) {
    sum += data[i];
  }
  return sum / ((clampedEnd - start) * 255);
}

/**
 * Sample kick/hit-focused pulse + gentle melodic reaction in [0, 1].
 * @param {'off' | 'subtle' | 'strong'} mode
 */
export function sampleBgmPulse(mode = 'subtle') {
  if (mode === 'off' || !analyser || !freqData || !isPlayingFlag) {
    smoothPulse *= 0.82;
    smoothEnergy *= 0.82;
    if (smoothPulse < 0.002) smoothPulse = 0;
    if (smoothEnergy < 0.002) smoothEnergy = 0;
    return { bass: smoothPulse, energy: smoothEnergy };
  }

  analyser.getByteFrequencyData(freqData);

  // Kick (low sub/punch: bins 0..4), melody/pads (bins 5..18), percussive hits (bins 19..48)
  const rawKick = avgBins(freqData, 0, 5);
  const rawMid = avgBins(freqData, 5, 19);
  const rawHit = avgBins(freqData, 19, 49);

  // Rolling baselines filter out steady background volume
  baselineKick += (rawKick - baselineKick) * 0.05;
  baselineMid += (rawMid - baselineMid) * 0.04;
  baselineHit += (rawHit - baselineHit) * 0.06;

  const kickDelta = Math.max(0, rawKick - baselineKick - 0.015);
  const hitDelta = Math.max(0, rawHit - baselineHit - 0.012);
  const midDelta = Math.max(0, rawMid - baselineMid - 0.006);

  const kickFlux = Math.min(1, kickDelta / Math.max(0.04, baselineKick * 0.45));
  const hitFlux = Math.min(1, hitDelta / Math.max(0.03, baselineHit * 0.5));
  const midFlux = Math.min(1, midDelta / Math.max(0.04, baselineMid * 0.6));

  // Sensitive to kicks/hits with a gentle secondary breath from other musical parts
  const combined = Math.min(1, Math.max(kickFlux, hitFlux * 0.8) * 0.8 + midFlux * 0.2);
  const shaped = mode === 'strong' ? Math.pow(combined, 0.85) : Math.pow(combined, 1.05);

  const attack = 0.72;
  const release = 0.18;

  smoothPulse += (shaped - smoothPulse) * (shaped > smoothPulse ? attack : release);
  smoothEnergy += (Math.min(1, rawKick * 0.5 + rawMid * 0.3 + rawHit * 0.2) - smoothEnergy) * 0.18;

  return { bass: smoothPulse, energy: smoothEnergy };
}
