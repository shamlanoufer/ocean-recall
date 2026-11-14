/**
 * @fileoverview Procedural Web Audio API soundscape and SFX engine.
 * Synthesizes depth-aware underwater music, filtered pink-noise ocean currents,
 * and gameplay cues entirely in-browser without external audio asset dependencies,
 * smoothly cross-fading between tracks on level or game-state changes.
 */

/** Named soundscape presets mapped to routes, dive depth, countdown pressure, and finale state. */
export type SoundscapeMode =
  | 'title'
  | 'expedition'
  | 'level-1'
  | 'level-2'
  | 'level-3'
  | 'level-4'
  | 'level-5'
  | 'pressure'
  | 'finale-dormant'
  | 'finale-awakened';

/** Acoustic synthesis parameters defining each soundscape's mood and depth. */
interface SoundscapeProfile {
  chords: number[][];
  melody: number[];
  stepMs: number;
  filterFreq: number;
  padWave: OscillatorType;
  melodyWave: OscillatorType;
  padVolume: number;
  melodyVolume: number;
  hasPulse: boolean;
  oceanFloorFreq: number;
}

const SOUNDSCAPE_PROFILES: Record<SoundscapeMode, SoundscapeProfile> = {
  title: {
    // Warm pelagic Dmaj9 wash
    chords: [
      [146.83, 220.0, 293.66, 369.99],
      [123.47, 185.0, 246.94, 329.63],
      [196.0, 246.94, 293.66, 369.99],
      [164.81, 220.0, 246.94, 329.63],
    ],
    melody: [587.33, 659.25, 739.99, 880.0, 739.99, 659.25],
    stepMs: 4000,
    filterFreq: 760,
    padWave: 'triangle',
    melodyWave: 'sine',
    padVolume: 0.14,
    melodyVolume: 0.08,
    hasPulse: false,
    oceanFloorFreq: 380,
  },
  expedition: {
    // Buoyant explorer Lydian drift
    chords: [
      [130.81, 196.0, 246.94, 329.63],
      [146.83, 220.0, 293.66, 369.99],
      [164.81, 246.94, 329.63, 392.0],
      [146.83, 196.0, 246.94, 329.63],
    ],
    melody: [523.25, 587.33, 739.99, 783.99, 659.25, 587.33],
    stepMs: 3600,
    filterFreq: 880,
    padWave: 'sine',
    melodyWave: 'triangle',
    padVolume: 0.14,
    melodyVolume: 0.09,
    hasPulse: false,
    oceanFloorFreq: 420,
  },
  'level-1': {
    // Coastal Shallows: bright sunlit tropical shimmer
    chords: [
      [196.0, 246.94, 293.66, 369.99],
      [164.81, 246.94, 293.66, 392.0],
      [130.81, 196.0, 246.94, 329.63],
      [146.83, 220.0, 293.66, 369.99],
    ],
    melody: [783.99, 880.0, 987.77, 1174.66, 987.77, 783.99],
    stepMs: 3400,
    filterFreq: 1150,
    padWave: 'sine',
    melodyWave: 'sine',
    padVolume: 0.13,
    melodyVolume: 0.09,
    hasPulse: false,
    oceanFloorFreq: 480,
  },
  'level-2': {
    // Seagrass Meadow: calm swaying emerald currents
    chords: [
      [174.61, 220.0, 261.63, 329.63],
      [146.83, 220.0, 261.63, 349.23],
      [130.81, 196.0, 261.63, 329.63],
      [196.0, 246.94, 293.66, 349.23],
    ],
    melody: [523.25, 659.25, 698.46, 880.0, 659.25, 587.33],
    stepMs: 3800,
    filterFreq: 820,
    padWave: 'triangle',
    melodyWave: 'sine',
    padVolume: 0.14,
    melodyVolume: 0.08,
    hasPulse: false,
    oceanFloorFreq: 350,
  },
  'level-3': {
    // Coral Kingdom: lively rhythmic reef current
    chords: [
      [138.59, 207.65, 246.94, 329.63],
      [110.0, 164.81, 220.0, 277.18],
      [164.81, 246.94, 329.63, 415.3],
      [123.47, 185.0, 246.94, 311.13],
    ],
    melody: [554.37, 659.25, 830.61, 659.25, 493.88, 554.37],
    stepMs: 2800,
    filterFreq: 900,
    padWave: 'triangle',
    melodyWave: 'triangle',
    padVolume: 0.14,
    melodyVolume: 0.09,
    hasPulse: true,
    oceanFloorFreq: 320,
  },
  'level-4': {
    // Deep Trench: abyssal sub-bass and sparse sonar chimes
    chords: [
      [82.41, 123.47, 164.81, 196.0],
      [73.42, 110.0, 146.83, 174.61],
      [65.41, 98.0, 130.81, 164.81],
      [73.42, 110.0, 146.83, 196.0],
    ],
    melody: [329.63, 392.0, 440.0, 293.66, 329.63],
    stepMs: 4200,
    filterFreq: 440,
    padWave: 'sawtooth',
    melodyWave: 'sine',
    padVolume: 0.12,
    melodyVolume: 0.08,
    hasPulse: true,
    oceanFloorFreq: 210,
  },
  'level-5': {
    // Lost Ocean Sanctuary: ancient cathedral suspended fifths
    chords: [
      [98.0, 146.83, 220.0, 293.66],
      [87.31, 130.81, 196.0, 261.63],
      [110.0, 164.81, 246.94, 329.63],
      [98.0, 146.83, 196.0, 293.66],
    ],
    melody: [440.0, 587.33, 659.25, 880.0, 587.33, 493.88],
    stepMs: 3600,
    filterFreq: 620,
    padWave: 'triangle',
    melodyWave: 'sine',
    padVolume: 0.14,
    melodyVolume: 0.09,
    hasPulse: true,
    oceanFloorFreq: 260,
  },
  pressure: {
    // Timed Answer Countdown (Levels 3-5): urgent rhythmic sonar pulse
    chords: [
      [110.0, 164.81, 220.0, 261.63],
      [103.83, 155.56, 207.65, 261.63],
      [98.0, 146.83, 196.0, 246.94],
      [103.83, 155.56, 207.65, 246.94],
    ],
    melody: [440.0, 523.25, 659.25, 523.25, 440.0, 622.25],
    stepMs: 1800,
    filterFreq: 980,
    padWave: 'triangle',
    melodyWave: 'triangle',
    padVolume: 0.13,
    melodyVolume: 0.09,
    hasPulse: true,
    oceanFloorFreq: 300,
  },
  'finale-dormant': {
    // Quiet expectant temple stillness
    chords: [
      [98.0, 146.83, 220.0],
      [87.31, 130.81, 196.0],
    ],
    melody: [392.0, 440.0, 293.66],
    stepMs: 4600,
    filterFreq: 420,
    padWave: 'sine',
    melodyWave: 'sine',
    padVolume: 0.13,
    melodyVolume: 0.06,
    hasPulse: false,
    oceanFloorFreq: 200,
  },
  'finale-awakened': {
    // Luminous major-9 ocean restoration celebration
    chords: [
      [146.83, 220.0, 293.66, 369.99, 440.0],
      [196.0, 246.94, 293.66, 369.99, 440.0],
      [164.81, 220.0, 293.66, 369.99, 493.88],
      [220.0, 293.66, 369.99, 440.0, 587.33],
    ],
    melody: [587.33, 739.99, 880.0, 1174.66, 987.77, 880.0],
    stepMs: 3200,
    filterFreq: 1450,
    padWave: 'triangle',
    melodyWave: 'sine',
    padVolume: 0.15,
    melodyVolume: 0.11,
    hasPulse: false,
    oceanFloorFreq: 520,
  },
};

interface ActiveTrack {
  mode: SoundscapeMode;
  gainNode: GainNode;
  timerId: number | null;
  pulseTimerId: number | null;
  oceanSource: AudioBufferSourceNode | null;
  stopped: boolean;
}

const CROSSFADE_SECONDS = 1.4;

/**
 * Dynamic Web Audio API Soundscape & SFX Engine.
 * Cross-fades smoothly between region and game-state tracks using parallel GainNodes.
 */
class OceanAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private currentMode: SoundscapeMode = 'title';
  private activeTrack: ActiveTrack | null = null;
  private muted = false;

  constructor() {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem('ocean_recall_muted');
      this.muted = saved === 'true';
    }
  }

  /**
   * Lazily creates and resumes the Web Audio `AudioContext` and master/music/SFX gain bus
   * inside a user-gesture call stack to satisfy browser autoplay policies.
   */
  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.72;
      this.masterGain.connect(this.ctx.destination);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.34;
      this.musicGain.connect(this.masterGain);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.48;
      this.sfxGain.connect(this.masterGain);

      this.noiseBuffer = this.buildPinkNoiseBuffer(this.ctx);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  /** Generates a looping 3-second pink-noise buffer using Paul Kellet's filter approximation. */
  private buildPinkNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 3;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.06;
    }
    return buffer;
  }

  isMuted(): boolean {
    return this.muted;
  }

  getCurrentSoundscape(): SoundscapeMode {
    return this.currentMode;
  }

  setMuted(mute: boolean): void {
    this.muted = mute;
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('ocean_recall_muted', String(mute));
    }
    const ctx = this.ctx;
    if (ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(mute ? 0 : 0.72, ctx.currentTime, 0.08);
    }
    if (!mute && !this.activeTrack) {
      this.startTrack(this.currentMode, false);
    }
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  unlockAndStart(): void {
    this.ensureContext();
    if (!this.muted && !this.activeTrack) {
      this.startTrack(this.currentMode, false);
    }
  }

  /**
   * Transitions smoothly between dynamic soundscapes using Web Audio API GainNode cross-fades.
   */
  setSoundscape(mode: SoundscapeMode): void {
    if (mode === this.currentMode && this.activeTrack && !this.activeTrack.stopped) {
      return;
    }
    this.currentMode = mode;

    if (this.muted) {
      // Update target mode while muted; if an active track exists silently swap so unmuting plays the new mode.
      if (this.activeTrack) {
        this.fadeOutAndDispose(this.activeTrack, 0.25);
        this.activeTrack = null;
      }
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx) return;

    if (this.activeTrack) {
      this.fadeOutAndDispose(this.activeTrack, CROSSFADE_SECONDS);
    }
    this.startTrack(mode, true);
  }

  /**
   * Cancels scheduled timers on the outgoing track, ramps its dedicated `GainNode` down
   * over `durationSec`, and disconnects its Web Audio nodes once silent.
   */
  private fadeOutAndDispose(track: ActiveTrack, durationSec: number): void {
    track.stopped = true;
    if (track.timerId !== null) {
      window.clearTimeout(track.timerId);
      track.timerId = null;
    }
    if (track.pulseTimerId !== null) {
      window.clearInterval(track.pulseTimerId);
      track.pulseTimerId = null;
    }

    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    try {
      track.gainNode.gain.cancelScheduledValues(now);
      track.gainNode.gain.setValueAtTime(Math.max(0.0001, track.gainNode.gain.value), now);
      track.gainNode.gain.linearRampToValueAtTime(0.0001, now + durationSec);
    } catch {
      // Ignore already disposed gain node
    }

    window.setTimeout(() => {
      try {
        track.oceanSource?.stop();
        track.oceanSource?.disconnect();
        track.gainNode.disconnect();
      } catch {
        // Already stopped
      }
    }, (durationSec + 0.15) * 1000);
  }

  /**
   * Starts a new procedural soundscape track on its own `GainNode` bus and ramps it in,
   * running concurrently with any fading-out previous track for a seamless cross-fade.
   */
  private startTrack(mode: SoundscapeMode, crossFadeIn: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.musicGain) return;

    const profile = SOUNDSCAPE_PROFILES[mode];
    const trackGain = ctx.createGain();
    const now = ctx.currentTime;

    if (crossFadeIn) {
      trackGain.gain.setValueAtTime(0.0001, now);
      trackGain.gain.linearRampToValueAtTime(1.0, now + CROSSFADE_SECONDS);
    } else {
      trackGain.gain.setValueAtTime(0.0001, now);
      trackGain.gain.linearRampToValueAtTime(1.0, now + 0.6);
    }
    trackGain.connect(this.musicGain);

    // Subtle underwater ambient current layer filtered per depth
    let oceanSource: AudioBufferSourceNode | null = null;
    if (this.noiseBuffer) {
      oceanSource = ctx.createBufferSource();
      oceanSource.buffer = this.noiseBuffer;
      oceanSource.loop = true;

      const oceanFilter = ctx.createBiquadFilter();
      oceanFilter.type = 'lowpass';
      oceanFilter.frequency.setValueAtTime(profile.oceanFloorFreq, now);

      const oceanGain = ctx.createGain();
      oceanGain.gain.setValueAtTime(0.14, now);

      oceanSource.connect(oceanFilter);
      oceanFilter.connect(oceanGain);
      oceanGain.connect(trackGain);
      oceanSource.start(now);
    }

    const track: ActiveTrack = {
      mode,
      gainNode: trackGain,
      timerId: null,
      pulseTimerId: null,
      oceanSource,
      stopped: false,
    };
    this.activeTrack = track;

    let stepIndex = 0;
    const stepSec = profile.stepMs / 1000;

    const scheduleStep = () => {
      if (track.stopped || !this.ctx) return;
      const t = this.ctx.currentTime;
      const chord = profile.chords[stepIndex % profile.chords.length];

      // Ambient harmonic pad
      chord.forEach((freq, idx) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const filter = this.ctx.createBiquadFilter();
        const gain = this.ctx.createGain();

        osc.type = idx === 0 ? 'sine' : profile.padWave;
        osc.frequency.setValueAtTime(freq, t);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(profile.filterFreq * 0.85, t);
        filter.frequency.linearRampToValueAtTime(profile.filterFreq * 1.25, t + stepSec * 0.5);
        filter.frequency.linearRampToValueAtTime(profile.filterFreq * 0.75, t + stepSec);

        const peak = idx === 0 ? profile.padVolume : profile.padVolume * 0.45;
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(peak, t + stepSec * 0.25);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + stepSec + 0.15);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(track.gainNode);

        osc.start(t);
        osc.stop(t + stepSec + 0.25);
      });

      // Melodic underwater droplets
      const noteA = profile.melody[(stepIndex * 2) % profile.melody.length];
      const noteB = profile.melody[(stepIndex * 2 + 1) % profile.melody.length];
      this.playDropletOnTrack(
        track,
        t + stepSec * 0.15,
        noteA,
        profile.melodyVolume,
        profile.melodyWave
      );
      this.playDropletOnTrack(
        track,
        t + stepSec * 0.62,
        noteB,
        profile.melodyVolume * 0.8,
        profile.melodyWave
      );

      stepIndex += 1;
      track.timerId = window.setTimeout(scheduleStep, profile.stepMs);
    };

    scheduleStep();

    // Subtle sonar / oxygen pulse for timed or deep levels
    if (profile.hasPulse) {
      const intervalMs = mode === 'pressure' ? 750 : 1400;
      track.pulseTimerId = window.setInterval(() => {
        if (track.stopped || !this.ctx) return;
        const pt = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(mode === 'pressure' ? 520 : 280, pt);
        g.gain.setValueAtTime(0.0001, pt);
        g.gain.exponentialRampToValueAtTime(mode === 'pressure' ? 0.055 : 0.03, pt + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, pt + 0.18);
        osc.connect(g);
        g.connect(track.gainNode);
        osc.start(pt);
        osc.stop(pt + 0.22);
      }, intervalMs);
    }
  }

  private playDropletOnTrack(
    track: ActiveTrack,
    startTime: number,
    freq: number,
    peakGain: number,
    wave: OscillatorType
  ): void {
    if (!this.ctx || track.stopped) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(freq, startTime);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.01, startTime + 0.4);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.exponentialRampToValueAtTime(peakGain, startTime + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 1.25);

    osc.connect(gain);
    gain.connect(track.gainNode);
    osc.start(startTime);
    osc.stop(startTime + 1.35);
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    peakGain = 0.18,
    delay = 0
  ): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;

    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(peakGain, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(start);
    osc.stop(start + duration + 0.05);
  }

  playClick(): void {
    this.unlockAndStart();
    this.playTone(540, 0.09, 'sine', 0.12);
  }

  playDiveStart(): void {
    this.unlockAndStart();
    this.playTone(392, 0.18, 'triangle', 0.14, 0);
    this.playTone(523.25, 0.25, 'sine', 0.16, 0.09);
  }

  playObserveHide(): void {
    this.playTone(440, 0.14, 'sine', 0.12, 0);
    this.playTone(329.63, 0.2, 'sine', 0.12, 0.08);
  }

  playRoundSuccess(): void {
    this.playTone(523.25, 0.18, 'sine', 0.16, 0);
    this.playTone(659.25, 0.24, 'sine', 0.18, 0.1);
  }

  playLevelPassed(): void {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
      this.playTone(f, 0.35, 'triangle', 0.18, idx * 0.1);
    });
  }

  playLevelFailed(): void {
    this.playTone(329.63, 0.25, 'triangle', 0.16, 0);
    this.playTone(261.63, 0.38, 'triangle', 0.16, 0.14);
  }

  playOceanAwaken(): void {
    [293.66, 369.99, 440.0, 587.33, 739.99, 880.0, 1174.66].forEach((f, idx) => {
      this.playTone(f, 0.6, 'sine', 0.15, idx * 0.11);
    });
  }
}

export const oceanAudio = new OceanAudioEngine();
