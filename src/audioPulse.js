// Shared Web Audio API analyzer for multi-band frequency analysis, zone reactivity,
// note-onset spectral flux, and UI sound sidechain ducking.
// Zero per-frame allocations; reuses the existing Audio element and AudioContext.

export const AUDIO_BANDS = {
  subBass: { label: 'Sub-Bass (20-60 Hz)', minHz: 20, maxHz: 60 },
  bass: { label: 'Bass (60-250 Hz)', minHz: 60, maxHz: 250 },
  lowMid: { label: 'Low-Mid (250-500 Hz)', minHz: 250, maxHz: 500 },
  mid: { label: 'Mid (500-2k Hz)', minHz: 500, maxHz: 2000 },
  highMid: { label: 'High-Mid (2k-4k Hz)', minHz: 2000, maxHz: 4000 },
  treble: { label: 'Treble (4k-16k Hz)', minHz: 4000, maxHz: 16000 },
};

export const BAND_KEYS = ['subBass', 'bass', 'lowMid', 'mid', 'highMid', 'treble'];

const FFT_SIZE = 2048;

let audioCtx = null;
let analyser = null;
let duckGain = null;
let freqData = null;
let prevFreqData = null;
let isPlayingFlag = false;
let attachedAudio = null;

// Precomputed bin ranges for the 6 preset bands using real sampleRate
let cachedSampleRate = 0;
const presetBinRanges = {
  subBass: [1, 3],
  bass: [3, 11],
  lowMid: [11, 22],
  mid: [22, 86],
  highMid: [86, 171],
  treble: [171, 683],
};
let fluxBinStart = 11;
let fluxBinEnd = 171;

// Pre-allocated shared frame state (zero per-frame allocations)
const audioFrame = {
  active: false,
  sampleRate: 48000,
  fftSize: FFT_SIZE,
  bands: {
    subBass: 0,
    bass: 0,
    lowMid: 0,
    mid: 0,
    highMid: 0,
    treble: 0,
  },
  flux: 0,
  avgFlux: 0,
  onsetPitch: 0.5,
  onsetLoudness: 0,
  overallPulse: 0,
};

let baselineKick = 0;
let smoothPulse = 0;
let smoothEnergy = 0;

export function hzToBin(hz, sampleRate, fftSize = FFT_SIZE, maxBin = FFT_SIZE / 2 - 1) {
  if (!sampleRate || sampleRate <= 0) return 0;
  const bin = Math.round((hz * fftSize) / sampleRate);
  return Math.max(0, Math.min(maxBin, bin));
}

function updateBinRanges(sampleRate) {
  if (!sampleRate || sampleRate === cachedSampleRate) return;
  cachedSampleRate = sampleRate;
  audioFrame.sampleRate = sampleRate;
  const maxBin = FFT_SIZE / 2 - 1;

  for (let i = 0; i < BAND_KEYS.length; i++) {
    const key = BAND_KEYS[i];
    const def = AUDIO_BANDS[key];
    const start = hzToBin(def.minHz, sampleRate, FFT_SIZE, maxBin);
    const end = Math.max(start + 1, hzToBin(def.maxHz, sampleRate, FFT_SIZE, maxBin));
    presetBinRanges[key][0] = start;
    presetBinRanges[key][1] = Math.min(maxBin + 1, end);
  }

  // Note onset detection window: ~250-4000 Hz
  fluxBinStart = hzToBin(250, sampleRate, FFT_SIZE, maxBin);
  fluxBinEnd = Math.max(fluxBinStart + 1, hzToBin(4000, sampleRate, FFT_SIZE, maxBin) + 1);
}

export function attachBgmAudio(audioEl) {
  if (!audioEl || typeof window === 'undefined') return;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return;

  if (!audioCtx) {
    audioCtx = new AudioCtx();
  }

  if (!analyser) {
    analyser = audioCtx.createAnalyser();
    analyser.fftSize = FFT_SIZE;
    analyser.smoothingTimeConstant = 0.6;
    freqData = new Uint8Array(analyser.frequencyBinCount);
    prevFreqData = new Uint8Array(analyser.frequencyBinCount);

    duckGain = audioCtx.createGain();
    duckGain.gain.value = 1;

    analyser.connect(duckGain);
    duckGain.connect(audioCtx.destination);
    updateBinRanges(audioCtx.sampleRate);
  }

  if (attachedAudio !== audioEl) {
    const source = audioCtx.createMediaElementSource(audioEl);
    source.connect(analyser);
    attachedAudio = audioEl;
  }
}

/**
 * Briefly duck BGM with a short smooth fade when a UI sound plays (sidechain effect).
 * Placed after AnalyserNode so background visuals do not dip.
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
  return (
    isPlayingFlag ||
    smoothPulse > 0.005 ||
    smoothEnergy > 0.005 ||
    audioFrame.bands.bass > 0.005 ||
    audioFrame.bands.subBass > 0.005
  );
}

function avgRange(data, start, end) {
  if (end <= start) return 0;
  let sum = 0;
  for (let i = start; i < end; i++) {
    sum += data[i];
  }
  return sum / ((end - start) * 255);
}

/**
 * Measure a custom Hz range [minHz, maxHz] from the current frame's FFT data.
 */
export function sampleCustomBand(minHz, maxHz) {
  if (!freqData || !isPlayingFlag) return 0;
  const maxBin = freqData.length - 1;
  const start = hzToBin(minHz, cachedSampleRate || 48000, FFT_SIZE, maxBin);
  const end = Math.max(start + 1, hzToBin(maxHz, cachedSampleRate || 48000, FFT_SIZE, maxBin) + 1);
  return avgRange(freqData, start, Math.min(freqData.length, end));
}

/**
 * Read FFT data once per frame and update all 6 bands + 250-4000 Hz spectral flux.
 * Returns the shared pre-allocated `audioFrame` object.
 */
export function sampleAudioFrame() {
  if (!analyser || !freqData || !prevFreqData || !isPlayingFlag) {
    // Smoothly decay bands to idle when paused or muted
    let anyActive = false;
    for (let i = 0; i < BAND_KEYS.length; i++) {
      const k = BAND_KEYS[i];
      audioFrame.bands[k] *= 0.84;
      if (audioFrame.bands[k] < 0.002) {
        audioFrame.bands[k] = 0;
      } else {
        anyActive = true;
      }
    }
    audioFrame.flux *= 0.8;
    audioFrame.onsetLoudness *= 0.8;
    smoothPulse *= 0.82;
    smoothEnergy *= 0.82;
    if (smoothPulse < 0.002) smoothPulse = 0;
    if (smoothEnergy < 0.002) smoothEnergy = 0;
    audioFrame.overallPulse = smoothPulse;
    audioFrame.active = anyActive || smoothPulse > 0;
    return audioFrame;
  }

  updateBinRanges(audioCtx.sampleRate);
  analyser.getByteFrequencyData(freqData);
  audioFrame.active = true;

  for (let i = 0; i < BAND_KEYS.length; i++) {
    const key = BAND_KEYS[i];
    const range = presetBinRanges[key];
    const level = avgRange(freqData, range[0], range[1]);
    // Slight smoothing to prevent jitter while preserving transient punch
    audioFrame.bands[key] += (level - audioFrame.bands[key]) * 0.55;
  }

  // Spectral flux across 250-4000 Hz for piano / key note onset detection
  let positiveFlux = 0;
  let weightedBinSum = 0;
  let fluxWeightSum = 0;
  let peakBinVal = 0;

  for (let b = fluxBinStart; b < fluxBinEnd; b++) {
    const curr = freqData[b];
    const diff = curr - prevFreqData[b];
    if (diff > 0) {
      positiveFlux += diff;
      weightedBinSum += b * diff;
      fluxWeightSum += diff;
    }
    if (curr > peakBinVal) peakBinVal = curr;
    prevFreqData[b] = curr;
  }

  const binCount = Math.max(1, fluxBinEnd - fluxBinStart);
  const normFlux = positiveFlux / (binCount * 255);
  audioFrame.flux = normFlux;
  audioFrame.avgFlux += (normFlux - audioFrame.avgFlux) * 0.08;
  audioFrame.onsetPitch =
    fluxWeightSum > 0
      ? Math.max(0, Math.min(1, (weightedBinSum / fluxWeightSum - fluxBinStart) / binCount))
      : 0.5;
  audioFrame.onsetLoudness = peakBinVal / 255;

  // Overall kick/bass pulse for legacy pulse compatibility
  const rawKick = audioFrame.bands.subBass * 0.55 + audioFrame.bands.bass * 0.45;
  baselineKick += (rawKick - baselineKick) * 0.05;
  const kickDelta = Math.max(0, rawKick - baselineKick - 0.015);
  const kickFlux = Math.min(1, kickDelta / Math.max(0.04, baselineKick * 0.45));
  smoothPulse += (kickFlux - smoothPulse) * (kickFlux > smoothPulse ? 0.72 : 0.18);
  smoothEnergy += (rawKick - smoothEnergy) * 0.2;
  audioFrame.overallPulse = smoothPulse;

  return audioFrame;
}

/**
 * Legacy helper preserved for backward compatibility.
 */
export function sampleBgmPulse(mode = 'subtle') {
  if (mode === 'off') {
    return { bass: 0, energy: 0 };
  }
  const frame = sampleAudioFrame();
  return {
    bass: mode === 'strong' ? Math.min(1, frame.overallPulse * 1.3) : frame.overallPulse,
    energy: smoothEnergy,
  };
}
