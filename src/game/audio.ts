import { PERSIAN_CHEER_LINES, ROCK_TRACK_NAMES, ResourceKind, WeaponKind } from '../shared/types.ts';

/**
 * Asymmetric Warm Tube Overdrive curve (produces rich even + odd harmonics like a real 12AX7 tube amp!)
 */
function makeTubeAmpCurve(drive = 62): Float32Array<ArrayBuffer> {
  const samples = 512;
  const buffer = new ArrayBuffer(samples * 4);
  const curve = new Float32Array(buffer);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    // Slight asymmetry gives real vacuum-tube warmth instead of harsh digital buzz
    const shifted = x + 0.08;
    const k = drive * 0.14;
    const shaped = Math.tanh(shifted * k) - Math.tanh(0.08 * k);
    curve[i] = Math.max(-1, Math.min(1, shaped * 1.06));
  }
  return curve;
}

/**
 * Synthesizes a realistic 4x12 Guitar Speaker Cabinet Impulse Response (Celestion V30-style resonance).
 * Convolving a distorted electric guitar through this removes harsh fizz and gives authentic wooden cab punch!
 */
function createGuitarCabinetIR(ctx: AudioContext): AudioBuffer {
  const sr = ctx.sampleRate;
  const len = Math.floor(sr * 0.032); // 32ms tight speaker + close-mic cab impulse
  const buf = ctx.createBuffer(2, len, sr);

  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch);
    const phaseOffset = ch === 0 ? 0 : 0.35;
    let lp1 = 0;
    let lp2 = 0;
    for (let i = 0; i < len; i++) {
      const t = i / sr;
      // Sharp direct speaker cone attack + tight cab resonances (115Hz low thump, 950Hz mid bark, 2.7kHz bite)
      const env = Math.exp(-t * 165);
      const lowRes = Math.sin(2 * Math.PI * 115 * t + phaseOffset) * Math.exp(-t * 95) * 0.48;
      const midBark = Math.sin(2 * Math.PI * 960 * t + phaseOffset * 2) * Math.exp(-t * 210) * 0.32;
      const upperBite = Math.sin(2 * Math.PI * 2650 * t) * Math.exp(-t * 320) * 0.2;
      const cabAir = (Math.random() * 2 - 1) * Math.exp(-t * 260) * 0.28;
      const raw = (i === 0 ? 0.65 : 0) + (lowRes + midBark + upperBite + cabAir) * env;
      // Natural 2-pole speaker cone high-frequency rolloff around ~4.4kHz
      lp1 += 0.42 * (raw - lp1);
      lp2 += 0.42 * (lp1 - lp2);
      data[i] = lp2 * 1.45;
    }
  }
  return buf;
}

/**
 * Short Studio Drum Room Impulse Response for natural acoustic snare/tom/cymbal glue.
 */
function createStudioRoomIR(ctx: AudioContext): AudioBuffer {
  const sr = ctx.sampleRate;
  const len = Math.floor(sr * 0.42);
  const buf = ctx.createBuffer(2, len, sr);
  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const env = Math.exp(-t * 8.5);
      const n = (Math.random() * 2 - 1) * env;
      lp += 0.22 * (n - lp);
      data[i] = lp * 0.72;
    }
  }
  return buf;
}

/**
 * Karplus-Strong Physical Modeling Plucked String Buffer!
 * Simulates a real steel electric guitar or bass string plucked with a plectrum:
 * - Pick scrape noise excitation filtered by pick position
 * - Fractional-delay waveguide feedback loop for accurate tuning
 * - Frequency-dependent damping (tight for palm-mute chugs, bright & long for open/lead)
 */
function createPluckedStringBuffer(
  ctx: AudioContext,
  freq: number,
  durationSec: number,
  opts: {
    palmMute?: boolean;
    brightness?: number;
    isBass?: boolean;
    pickPos?: number;
  } = {}
): AudioBuffer {
  const sr = ctx.sampleRate;
  const totalSamples = Math.max(256, Math.floor(sr * durationSec));
  const buf = ctx.createBuffer(1, totalSamples, sr);
  const out = buf.getChannelData(0);

  const periodFloat = sr / Math.max(28, freq);
  const N = Math.max(2, Math.floor(periodFloat));
  const frac = periodFloat - N;

  const ring = new Float32Array(N + 2);
  const pickPos = opts.pickPos ?? (opts.isBass ? 0.24 : 0.16);
  const combDelay = Math.max(1, Math.floor(N * pickPos));

  // Initial pick excitation: shaped noise + comb filter for real pick-position harmonics
  const rawNoise = new Float32Array(N + 2);
  let lastN = 0;
  const excitAlpha = opts.isBass ? 0.34 : opts.palmMute ? 0.48 : 0.76;
  for (let i = 0; i < N; i++) {
    const white = Math.random() * 2 - 1;
    lastN += excitAlpha * (white - lastN);
    rawNoise[i] = lastN;
  }
  for (let i = 0; i < N; i++) {
    const delayed = i >= combDelay ? rawNoise[i - combDelay] : 0;
    ring[i] = rawNoise[i] - delayed * 0.72;
  }

  // String decay & lowpass bridge damping coefficients
  const decay = opts.palmMute
    ? 0.968
    : opts.isBass
      ? 0.9965
      : Math.min(0.9978, 0.994 + (opts.brightness ?? 0.5) * 0.0032);
  const damp = opts.palmMute ? 0.28 : opts.isBass ? 0.36 : 0.56;

  let idx = 0;
  let prevSample = 0;
  for (let i = 0; i < totalSamples; i++) {
    const nextIdx = (idx + 1) % N;
    const next2Idx = (idx + 2) % N;
    // Linear fractional interpolation for true concert pitch
    const s0 = ring[idx];
    const s1 = ring[nextIdx];
    const interp = s0 * (1 - frac) + s1 * frac;

    // Two-point weighted string damping filter
    const filtered = (interp * damp + prevSample * (1 - damp)) * decay;
    prevSample = interp;
    ring[idx] = filtered;

    // Soft pick attack & tail fade to guarantee click-free edges
    const envIn = i < 48 ? i / 48 : 1;
    const rem = totalSamples - i;
    const envOut = rem < 220 ? rem / 220 : 1;
    // Extra tight mute envelope for authentic chunky palm-mutes
    const muteEnv = opts.palmMute ? Math.exp(-(i / sr) * 10.5) : 1;
    out[i] = ring[next2Idx] * envIn * envOut * muteEnv * 1.35;

    idx = nextIdx;
  }

  return buf;
}

class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;

  // Real-Instrument Metal Band Audio Chains
  private rhythmAmpL: WaveShaperNode | null = null;
  private rhythmAmpR: WaveShaperNode | null = null;
  private leadAmp: WaveShaperNode | null = null;
  private bassBus: BiquadFilterNode | null = null;
  private drumBus: GainNode | null = null;
  private drumRoomSend: GainNode | null = null;

  private noiseBuffer: AudioBuffer | null = null;
  private stringCache = new Map<string, AudioBuffer>();

  public musicMuted = false;
  public sfxMuted = false;
  public musicVolume = 0.72;
  public sfxVolume = 0.85;
  public vibrationEnabled = true;
  public trackIndex = 0; // 0..5 (6 Hard Metal tracks)
  private musicRunning = false;
  private schedulerId: number | null = null;
  private nextNoteTime = 0;
  private musicStep = 0;
  private loopsOnCurrentTrack = 0;
  private cheerIndex = 0;

  // Low-HP heartbeat state
  private heartbeatPhase = 0;
  private lastBeatCycle = -1;
  private currentHeartPulse = 0;

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.78;
      this.masterGain.connect(this.ctx.destination);

      // Studio Master Bus Compressor for punchy, cohesive live metal band glue
      const busComp = this.ctx.createDynamicsCompressor();
      busComp.threshold.value = -16;
      busComp.knee.value = 14;
      busComp.ratio.value = 3.8;
      busComp.attack.value = 0.008;
      busComp.release.value = 0.16;

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.musicMuted ? 0 : 0.34;
      this.musicBus = this.ctx.createGain();
      this.musicBus.gain.value = 1.0;
      this.musicBus.connect(busComp);
      busComp.connect(this.musicGain);
      this.musicGain.connect(this.masterGain);

      // Synthesize 4x12 Speaker Cabinet IR & Studio Drum Room IR once
      const cabIR = createGuitarCabinetIR(this.ctx);
      const roomIR = createStudioRoomIR(this.ctx);

      // Build Double-Tracked Left & Right Rhythm Guitar Stacks (Tube Drive -> 4x12 Cab -> Mid Scoop EQ -> Stereo Pan)
      const buildGuitarStack = (panVal: number, drive: number, gainVal: number, midGainDb: number) => {
        if (!this.ctx || !this.musicBus) return null;
        const hp = this.ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 92; // Tight metal low-end before distortion (stops mud!)

        const shaper = this.ctx.createWaveShaper();
        shaper.curve = makeTubeAmpCurve(drive);
        shaper.oversample = '2x';

        const cab = this.ctx.createConvolver();
        cab.buffer = cabIR;

        const toneEq = this.ctx.createBiquadFilter();
        toneEq.type = 'peaking';
        toneEq.frequency.value = 780;
        toneEq.Q.value = 1.1;
        toneEq.gain.value = midGainDb;

        const cabLp = this.ctx.createBiquadFilter();
        cabLp.type = 'lowpass';
        cabLp.frequency.value = 4600;

        const pan = this.ctx.createStereoPanner();
        pan.pan.value = panVal;

        const outG = this.ctx.createGain();
        outG.gain.value = gainVal;

        // Note: callers connect to `shaper`? Even better: let's route shaper -> hp -> cab -> eq -> lp -> pan -> outG!
        shaper.connect(hp);
        hp.connect(cab);
        cab.connect(toneEq);
        toneEq.connect(cabLp);
        cabLp.connect(pan);
        pan.connect(outG);
        outG.connect(this.musicBus);
        return shaper;
      };

      this.rhythmAmpL = buildGuitarStack(-0.68, 74, 0.44, -2.5);
      this.rhythmAmpR = buildGuitarStack(0.68, 68, 0.44, -2.5);
      this.leadAmp = buildGuitarStack(0.08, 84, 0.42, 4.0); // Mid-boosted singing lead guitar!

      // Electric Bass Guitar Bus (Warm punchy 8x10 Ampeg-style lowpass + presence)
      this.bassBus = this.ctx.createBiquadFilter();
      this.bassBus.type = 'lowpass';
      this.bassBus.frequency.value = 820;
      this.bassBus.Q.value = 0.9;
      const bassOut = this.ctx.createGain();
      bassOut.gain.value = 0.56;
      this.bassBus.connect(bassOut).connect(this.musicBus);

      // Acoustic Studio Drum Kit Bus + Parallel Room Reverb
      this.drumBus = this.ctx.createGain();
      this.drumBus.gain.value = 0.85;
      this.drumBus.connect(this.musicBus);

      const roomConv = this.ctx.createConvolver();
      roomConv.buffer = roomIR;
      this.drumRoomSend = this.ctx.createGain();
      this.drumRoomSend.gain.value = 0.24;
      this.drumRoomSend.connect(roomConv);
      roomConv.connect(this.musicBus);

      // SFX Bus
      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.sfxMuted ? 0 : 0.7;
      this.sfxGain.connect(this.masterGain);

      // White noise buffer for snares, cymbals, gunshots, gusts & blasts
      const sr = this.ctx.sampleRate;
      const buf = this.ctx.createBuffer(1, sr * 1.4, sr);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }

    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private getPluckedBuffer(
    freq: number,
    dur: number,
    mode: 'open' | 'mute' | 'lead' | 'bass'
  ): AudioBuffer | null {
    if (!this.ctx) return null;
    const key = `${mode}_${Math.round(freq * 10)}_${Math.round(dur * 20)}`;
    let buf = this.stringCache.get(key);
    if (!buf) {
      buf = createPluckedStringBuffer(this.ctx, freq, Math.max(0.18, dur), {
        palmMute: mode === 'mute',
        isBass: mode === 'bass',
        brightness: mode === 'lead' ? 0.85 : 0.65,
        pickPos: mode === 'lead' ? 0.21 : mode === 'bass' ? 0.25 : 0.14,
      });
      this.stringCache.set(key, buf);
      if (this.stringCache.size > 220) {
        const first = this.stringCache.keys().next().value;
        if (first) this.stringCache.delete(first);
      }
    }
    return buf;
  }

  public setMusicMuted(muted: boolean): void {
    this.musicMuted = muted;
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(
        muted ? 0 : 0.36 * this.musicVolume,
        this.ctx.currentTime,
        0.08
      );
    }
  }

  public setSfxMuted(muted: boolean): void {
    this.sfxMuted = muted;
    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setTargetAtTime(
        muted ? 0 : 0.75 * this.sfxVolume,
        this.ctx.currentTime,
        0.05
      );
    }
  }

  public setMusicVolume(vol: number): void {
    this.musicVolume = Math.max(0, Math.min(1, vol));
    if (this.musicGain && this.ctx && !this.musicMuted) {
      this.musicGain.gain.setTargetAtTime(0.36 * this.musicVolume, this.ctx.currentTime, 0.06);
    }
  }

  public setSfxVolume(vol: number): void {
    this.sfxVolume = Math.max(0, Math.min(1, vol));
    if (this.sfxGain && this.ctx && !this.sfxMuted) {
      this.sfxGain.gain.setTargetAtTime(0.75 * this.sfxVolume, this.ctx.currentTime, 0.05);
    }
  }

  public setVibrationEnabled(enabled: boolean): void {
    this.vibrationEnabled = enabled;
  }

  public cycleTrack(): number {
    this.unlock();
    const total = ROCK_TRACK_NAMES.length;
    this.trackIndex = (this.trackIndex + 1) % total;
    this.musicStep = 0;
    this.loopsOnCurrentTrack = 0;
    if (this.musicMuted) {
      this.setMusicMuted(false);
    }
    if (!this.musicRunning) {
      this.startMusic();
    }
    return this.trackIndex;
  }

  public setTrack(idx: number): void {
    const total = ROCK_TRACK_NAMES.length;
    this.trackIndex = ((idx % total) + total) % total;
    this.musicStep = 0;
    this.loopsOnCurrentTrack = 0;
  }

  /**
   * High-precision Web Audio Lookahead Scheduler (zero timing jitter!)
   */
  public startMusic(): void {
    this.unlock();
    if (this.musicRunning || !this.ctx) return;
    this.musicRunning = true;
    this.musicStep = 0;
    this.loopsOnCurrentTrack = 0;
    this.nextNoteTime = this.ctx.currentTime + 0.06;

    const scheduleAheadTime = 0.14;
    const lookaheadMs = 28;

    const scheduler = () => {
      if (!this.musicRunning || !this.ctx) return;
      if (this.ctx.state !== 'running') {
        this.nextNoteTime = this.ctx.currentTime + 0.06;
        return;
      }
      // Prevent burst catch-up after background tab sleep
      if (this.nextNoteTime < this.ctx.currentTime - 0.15) {
        this.nextNoteTime = this.ctx.currentTime + 0.05;
      }

      while (this.nextNoteTime < this.ctx.currentTime + scheduleAheadTime) {
        if (!this.musicMuted) {
          this.scheduleMetalBandStep(this.musicStep, this.trackIndex, this.nextNoteTime);
        }
        // Step duration = 1/8th note per step for all 6 Hard Metal tracks:
        // 0: 146 BPM, 1: 124 BPM, 2: 158 BPM, 3: 172 BPM Thrash, 4: 134 BPM Groove, 5: 152 BPM Viking
        const trackStepDurs = [0.205, 0.242, 0.19, 0.174, 0.224, 0.197];
        const stepDur = trackStepDurs[this.trackIndex % trackStepDurs.length];
        this.nextNoteTime += stepDur;
        this.musicStep = (this.musicStep + 1) % 64;
        if (this.musicStep === 0) {
          this.loopsOnCurrentTrack++;
          if (this.loopsOnCurrentTrack >= 3) {
            this.loopsOnCurrentTrack = 0;
            this.trackIndex = (this.trackIndex + 1) % ROCK_TRACK_NAMES.length;
          }
        }
      }
    };

    this.schedulerId = window.setInterval(scheduler, lookaheadMs);
  }

  public stopMusic(): void {
    this.musicRunning = false;
    if (this.schedulerId !== null) {
      clearInterval(this.schedulerId);
      this.schedulerId = null;
    }
  }

  /**
   * 3 Natural-Instrument Heavy Metal Arrangements (64 steps = 4 full bars A/B/C/D per track!)
   * Features double-tracked Karplus-Strong guitars, electric bass, acoustic metal drums & fills.
   */
  private scheduleMetalBandStep(step: number, track: number, t: number): void {
    const bar = Math.floor(step / 16); // 0, 1, 2, 3
    const beat = step % 8;
    const isFill = step >= 60; // Authentic metal drum fill on final 4 eighth notes!

    if (track === 0) {
      // TRACK 1: راک یخ‌شکن — Classic E-Minor Heavy Metal / Maiden Gallop (146 BPM)
      // 0 = rest, negative = palm-muted chug, positive = open ringing power chord!
      const riff64 = [
        // Bar 0 (E5 Gallop Chug -> G5 -> A5)
        82.41, -82.41, -82.41, 82.41, -82.41, 98.0, 110.0, 0,
        82.41, -82.41, -82.41, 82.41, 123.47, 110.0, 98.0, -82.41,
        // Bar 1 (C5 -> D5 -> E5 Heroic Drive)
        65.41, -65.41, -65.41, 65.41, 73.42, -73.42, 82.41, 0,
        73.42, -73.42, 98.0, 0, 82.41, 73.42, 65.41, 73.42,
        // Bar 2 (Chorus Open Soaring Riff!)
        82.41, 0, 82.41, -82.41, 123.47, 0, 110.0, 98.0,
        65.41, 0, 65.41, -65.41, 73.42, 0, 98.0, 82.41,
        // Bar 3 (Turnaround + Heavy Breakdown)
        87.31, -87.31, 82.41, -82.41, 73.42, -73.42, 65.41, 0,
        73.42, 0, 82.41, 0, 98.0, 110.0, 123.47, 0,
      ];
      const lead64 = [
        // Bar 0-1: Let rhythm breathe, subtle melodic theme
        0, 0, 0, 0, 0, 0, 0, 0,
        329.63, 0, 392.0, 440.0, 493.88, 0, 440.0, 392.0,
        523.25, 0, 493.88, 440.0, 392.0, 0, 329.63, 0,
        293.66, 329.63, 392.0, 440.0, 493.88, 0, 0, 0,
        // Bar 2-3: Singing High-Gain Lead Solo!
        659.25, 0, 587.33, 493.88, 523.25, 0, 493.88, 440.0,
        392.0, 440.0, 493.88, 587.33, 659.25, 0, 783.99, 0,
        659.25, 587.33, 523.25, 493.88, 440.0, 493.88, 523.25, 440.0,
        493.88, 0, 587.33, 0, 659.25, 0, 0, 0,
      ];

      // Natural Acoustic Metal Drums
      if (isFill) {
        const fillToms = [210, 170, 132, 98];
        this.playTom(t, fillToms[step - 60], 0.72);
        if (step === 60 || step === 62) this.playMetalKick(t, 0.85);
      } else {
        if (beat === 0 || beat === 1 || beat === 4 || (bar >= 2 && beat === 5)) {
          this.playMetalKick(t, beat === 0 ? 0.92 : 0.74);
        }
        if (beat === 2 || beat === 6) {
          this.playMetalSnare(t, 0.82);
        }
        if (step % 16 === 0 || (bar === 2 && step % 8 === 0)) {
          this.playBronzeCrash(t, 0.34);
        } else {
          this.playBronzeHiHat(t, beat % 2 === 0 ? 0.22 : 0.13, beat === 7);
        }
      }

      const r = riff64[step];
      if (r !== 0) {
        const muted = r < 0;
        const freq = Math.abs(r);
        this.playDoubleTrackedPowerChord(t, freq, muted ? 0.19 : 0.44, muted, muted ? 0.65 : 0.88);
        this.playElectricBass(t, freq * 0.5, muted ? 0.2 : 0.42, 0.76);
      }

      const lead = lead64[step];
      if (lead > 0) {
        this.playLeadGuitarNote(t, lead, 0.48, 0.52);
      }
    } else if (track === 1) {
      // TRACK 2: متال آتشفشان — Drop-D Phrygian Heavy Metal Stomp (124 BPM)
      const riff64 = [
        // Bar 0 (Heavy Drop-D Phrygian Chug: D -> Eb -> F -> D)
        73.42, -73.42, 73.42, 77.78, 73.42, -73.42, 87.31, 77.78,
        73.42, -73.42, 73.42, 110.0, 103.83, 98.0, 87.31, 77.78,
        // Bar 1 (Crushing Half-Time Riff)
        73.42, 0, -73.42, -73.42, 87.31, 0, 77.78, 0,
        110.0, -110.0, 103.83, 98.0, 87.31, 77.78, 73.42, 0,
        // Bar 2 (Volcanic Chorus Power Chords)
        73.42, 0, 110.0, 0, 116.54, 0, 110.0, 98.0,
        87.31, 0, 77.78, 0, 73.42, -73.42, 87.31, 77.78,
        // Bar 3 (Heavy Syncopated Breakdown)
        73.42, -73.42, 0, 77.78, 73.42, -73.42, 0, 98.0,
        87.31, 0, 77.78, 0, 73.42, -73.42, 73.42, 0,
      ];
      const lead64 = [
        0, 0, 0, 0, 0, 0, 0, 0,
        293.66, 311.13, 293.66, 0, 440.0, 466.16, 440.0, 0,
        349.23, 311.13, 293.66, 0, 587.33, 0, 554.37, 466.16,
        440.0, 0, 349.23, 311.13, 293.66, 0, 0, 0,
        // Epic Phrygian Dominant Lead!
        587.33, 0, 622.25, 587.33, 466.16, 0, 440.0, 369.99,
        349.23, 311.13, 293.66, 0, 440.0, 466.16, 587.33, 0,
        622.25, 587.33, 466.16, 440.0, 369.99, 440.0, 466.16, 0,
        587.33, 0, 466.16, 440.0, 293.66, 0, 0, 0,
      ];

      if (isFill) {
        this.playMetalSnare(t, 0.78);
        if (step >= 62) this.playTom(t, step === 62 ? 140 : 102, 0.78);
        this.playMetalKick(t, 0.88);
      } else {
        if (beat === 0 || beat === 3 || beat === 4 || (step % 16 === 15)) {
          this.playMetalKick(t, 0.96);
        }
        if (beat === 2 || beat === 6) {
          this.playMetalSnare(t, 0.88);
        }
        if (step % 8 === 0) {
          this.playBronzeCrash(t, 0.36);
        } else {
          this.playBronzeHiHat(t, 0.18, beat === 5);
        }
      }

      const r = riff64[step];
      if (r !== 0) {
        const muted = r < 0;
        const freq = Math.abs(r);
        this.playDoubleTrackedPowerChord(t, freq, muted ? 0.22 : 0.54, muted, muted ? 0.7 : 0.92);
        this.playElectricBass(t, freq * 0.5, muted ? 0.24 : 0.5, 0.84);
      }

      const lead = lead64[step];
      if (lead > 0) {
        this.playLeadGuitarNote(t, lead, 0.56, 0.54);
      }
    } else if (track === 2) {
      // TRACK 3: طوفان گیتار — 158 BPM A-Minor Power-Metal Arena Shredder!
      const riff64 = [
        // Bar 0 (Fast A5 -> C5 -> D5 Power-Metal Gallop)
        110.0, -110.0, -110.0, 110.0, 130.81, -130.81, 146.83, 0,
        110.0, -110.0, 164.81, 0, 146.83, 130.81, 123.47, 98.0,
        // Bar 1 (F5 -> G5 -> A5 Anthemic Climb)
        87.31, -87.31, -87.31, 87.31, 98.0, -98.0, 110.0, 0,
        130.81, 146.83, 164.81, 146.83, 130.81, 123.47, 110.0, 98.0,
        // Bar 2 (Twin-Guitar Harmony Section)
        110.0, 0, 110.0, -110.0, 87.31, 0, 98.0, 0,
        130.81, 0, 146.83, 0, 164.81, -164.81, 146.83, 130.81,
        // Bar 3 (Thrash Finale)
        87.31, -87.31, 98.0, -98.0, 110.0, -110.0, 130.81, 0,
        146.83, 0, 164.81, 0, 110.0, -110.0, 110.0, 0,
      ];
      const lead64 = [
        440.0, 0, 523.25, 587.33, 659.25, 0, 587.33, 523.25,
        440.0, 0, 659.25, 783.99, 880.0, 0, 783.99, 659.25,
        698.46, 0, 659.25, 587.33, 523.25, 587.33, 659.25, 0,
        880.0, 783.99, 698.46, 659.25, 587.33, 523.25, 440.0, 0,
        // Soaring high-octave shred solo
        880.0, 0, 783.99, 659.25, 698.46, 0, 783.99, 0,
        523.25, 587.33, 659.25, 783.99, 880.0, 0, 987.77, 0,
        1046.5, 987.77, 880.0, 783.99, 698.46, 659.25, 587.33, 523.25,
        587.33, 0, 659.25, 0, 880.0, 0, 0, 0,
      ];

      if (isFill) {
        const fillFreqs = [225, 185, 145, 108];
        this.playTom(t, fillFreqs[step - 60], 0.75);
        this.playMetalKick(t, 0.82);
      } else {
        // Double-bass power-metal drive!
        if (beat === 0 || beat === 1 || beat === 4 || beat === 5) {
          this.playMetalKick(t, beat === 0 || beat === 4 ? 0.9 : 0.72);
        }
        if (beat === 2 || beat === 6) {
          this.playMetalSnare(t, 0.85);
        }
        if (step % 8 === 0) {
          this.playBronzeCrash(t, 0.34);
        } else {
          this.playBronzeHiHat(t, 0.19, beat === 3 || beat === 7);
        }
      }

      const r = riff64[step];
      if (r !== 0) {
        const muted = r < 0;
        const freq = Math.abs(r);
        this.playDoubleTrackedPowerChord(t, freq, muted ? 0.18 : 0.4, muted, muted ? 0.65 : 0.85);
        this.playElectricBass(t, freq * 0.5, muted ? 0.18 : 0.38, 0.74);
      }

      const lead = lead64[step];
      if (lead > 0) {
        this.playLeadGuitarNote(t, lead, 0.42, 0.48);
      }
    } else if (track === 3) {
      // TRACK 4: تندر فولادی — 172 BPM C#-Minor Blistering Thrash Hard Metal!
      const riff64 = [
        // Bar 0: Blazing palm-muted C# thrash chug -> D -> E -> G
        69.3, -69.3, -69.3, -69.3, 73.42, -69.3, 82.41, -69.3,
        69.3, -69.3, -69.3, 98.0, 92.5, 82.41, 73.42, -69.3,
        // Bar 1: Relentless chromatic thrash attack
        69.3, -69.3, 103.83, -69.3, 98.0, -69.3, 92.5, 0,
        82.41, -82.41, 73.42, -73.42, 69.3, -69.3, 61.74, 65.41,
        // Bar 2: Thrash Chorus Power-Chord Assault
        69.3, 0, 82.41, 0, 103.83, -103.83, 98.0, 92.5,
        82.41, 0, 73.42, 0, 69.3, -69.3, 82.41, 98.0,
        // Bar 3: Machine-Gun Breakdown
        69.3, -69.3, -69.3, 73.42, 69.3, -69.3, -69.3, 92.5,
        98.0, 0, 82.41, 0, 73.42, -69.3, 69.3, 0,
      ];
      const lead64 = [
        0, 0, 0, 0, 0, 0, 0, 0,
        554.37, 0, 659.25, 554.37, 739.99, 0, 659.25, 554.37,
        587.33, 554.37, 493.88, 0, 554.37, 659.25, 783.99, 0,
        830.61, 783.99, 739.99, 659.25, 587.33, 554.37, 493.88, 0,
        // Shredding thrash lead
        1108.73, 0, 987.77, 830.61, 880.0, 830.61, 739.99, 659.25,
        554.37, 659.25, 739.99, 830.61, 987.77, 0, 1108.73, 0,
        987.77, 830.61, 783.99, 739.99, 659.25, 587.33, 554.37, 493.88,
        554.37, 0, 659.25, 0, 830.61, 0, 0, 0,
      ];

      if (isFill) {
        const fillToms = [240, 195, 152, 108];
        this.playTom(t, fillToms[step - 60], 0.8);
        this.playMetalKick(t, 0.9);
      } else {
        // Relentless thrash double-kick!
        if (beat === 0 || beat === 1 || beat === 3 || beat === 4 || beat === 5) {
          this.playMetalKick(t, beat === 0 || beat === 4 ? 0.94 : 0.72);
        }
        if (beat === 2 || beat === 6) {
          this.playMetalSnare(t, 0.9);
        }
        if (step % 8 === 0) {
          this.playBronzeCrash(t, 0.36);
        } else {
          this.playBronzeHiHat(t, 0.21, beat === 7);
        }
      }

      const r = riff64[step];
      if (r !== 0) {
        const muted = r < 0;
        const freq = Math.abs(r);
        this.playDoubleTrackedPowerChord(t, freq, muted ? 0.16 : 0.36, muted, muted ? 0.72 : 0.9);
        this.playElectricBass(t, freq * 0.5, muted ? 0.17 : 0.35, 0.78);
      }

      const lead = lead64[step];
      if (lead > 0) {
        this.playLeadGuitarNote(t, lead, 0.38, 0.5);
      }
    } else if (track === 4) {
      // TRACK 5: خشم اژدها — 134 BPM Drop-C Crushing Groove Hard Metal!
      const riff64 = [
        // Bar 0: Huge Drop-C groove stomp (C -> Eb -> F -> Gb tritone menace!)
        65.41, 0, -65.41, 65.41, 77.78, 0, 87.31, -65.41,
        65.41, -65.41, 92.5, 87.31, 77.78, 0, 65.41, 0,
        // Bar 1: Syncopated Pantera-style chug bounce
        65.41, -65.41, 0, 65.41, 92.5, 0, 87.31, 77.78,
        65.41, -65.41, 77.78, -65.41, 87.31, 92.5, 98.0, 0,
        // Bar 2: Monolithic Chorus Riff
        65.41, 0, 98.0, 0, 92.5, 0, 87.31, 77.78,
        65.41, -65.41, 65.41, 0, 77.78, 0, 87.31, 0,
        // Bar 3: Heavy Half-Time Headbanger Breakdown
        65.41, 0, -65.41, -65.41, 92.5, 0, 0, 87.31,
        77.78, 0, 69.3, 0, 65.41, -65.41, 65.41, 0,
      ];
      const lead64 = [
        0, 0, 0, 0, 0, 0, 0, 0,
        261.63, 0, 311.13, 0, 369.99, 349.23, 311.13, 0,
        523.25, 0, 466.16, 392.0, 369.99, 349.23, 311.13, 0,
        261.63, 311.13, 349.23, 369.99, 392.0, 0, 0, 0,
        // Heavy blues-metal screaming lead
        523.25, 0, 622.25, 0, 698.46, 739.99, 698.46, 622.25,
        523.25, 0, 466.16, 392.0, 523.25, 0, 622.25, 0,
        739.99, 698.46, 622.25, 523.25, 466.16, 392.0, 369.99, 349.23,
        311.13, 0, 392.0, 0, 523.25, 0, 0, 0,
      ];

      if (isFill) {
        this.playMetalSnare(t, 0.86);
        if (step >= 61) this.playTom(t, step === 61 ? 165 : step === 62 ? 128 : 92, 0.85);
        this.playMetalKick(t, 0.95);
      } else {
        // Crushing syncopated groove kick & cannon snare!
        if (beat === 0 || beat === 2 || beat === 3 || beat === 5 || (step % 16 === 14)) {
          this.playMetalKick(t, 0.98);
        }
        if (beat === 4 || (bar === 1 && beat === 6) || (bar === 3 && beat === 4)) {
          this.playMetalSnare(t, 0.94);
        }
        if (step % 8 === 0 || (bar >= 2 && beat === 4)) {
          this.playBronzeCrash(t, 0.38);
        } else {
          this.playBronzeHiHat(t, 0.2, beat === 3 || beat === 7);
        }
      }

      const r = riff64[step];
      if (r !== 0) {
        const muted = r < 0;
        const freq = Math.abs(r);
        this.playDoubleTrackedPowerChord(t, freq, muted ? 0.22 : 0.56, muted, muted ? 0.74 : 0.96);
        this.playElectricBass(t, freq * 0.5, muted ? 0.24 : 0.52, 0.88);
      }

      const lead = lead64[step];
      if (lead > 0) {
        this.playLeadGuitarNote(t, lead, 0.54, 0.52);
      }
    } else {
      // TRACK 6: نبرد وایکینگ‌ها — 152 BPM B-Minor Melodic Viking Hard Metal Anthem!
      const riff64 = [
        // Bar 0: Galloping B5 -> G5 -> A5 -> D5 Viking March
        61.74, -61.74, -61.74, 61.74, 98.0, -98.0, 110.0, 0,
        73.42, -73.42, -73.42, 73.42, 92.5, 82.41, 73.42, 61.74,
        // Bar 1: Heroic Shield-Wall Climb
        98.0, -98.0, -98.0, 98.0, 110.0, -110.0, 123.47, 0,
        98.0, 0, 110.0, 0, 92.5, -92.5, 82.41, 73.42,
        // Bar 2: Soaring Melodic Viking Chorus!
        61.74, 0, 61.74, -61.74, 73.42, 0, 110.0, 98.0,
        98.0, 0, 98.0, -98.0, 110.0, 0, 92.5, 0,
        // Bar 3: Battle Horn Finale
        73.42, -73.42, 82.41, -82.41, 98.0, -98.0, 110.0, 0,
        123.47, 0, 110.0, 0, 92.5, 98.0, 61.74, 0,
      ];
      const lead64 = [
        493.88, 0, 587.33, 659.25, 739.99, 0, 659.25, 587.33,
        587.33, 0, 554.37, 493.88, 440.0, 0, 493.88, 0,
        392.0, 440.0, 493.88, 587.33, 659.25, 0, 739.99, 0,
        783.99, 739.99, 659.25, 587.33, 554.37, 493.88, 440.0, 0,
        // Twin-guitar anthem melody
        987.77, 0, 880.0, 739.99, 783.99, 0, 739.99, 659.25,
        587.33, 659.25, 739.99, 880.0, 987.77, 0, 1108.73, 0,
        1174.66, 1108.73, 987.77, 880.0, 783.99, 739.99, 659.25, 587.33,
        659.25, 0, 739.99, 0, 987.77, 0, 0, 0,
      ];

      if (isFill) {
        const fillToms = [215, 175, 138, 96];
        this.playTom(t, fillToms[step - 60], 0.84);
        this.playMetalKick(t, 0.9);
      } else {
        // War-drum tom accent + galloping double-kick
        if (beat === 0 || beat === 1 || beat === 4 || beat === 5) {
          this.playMetalKick(t, beat === 0 ? 0.94 : 0.74);
        }
        if (beat === 2 || beat === 6) {
          this.playMetalSnare(t, 0.86);
        }
        if (bar === 0 && (beat === 3 || beat === 7)) {
          this.playTom(t, beat === 3 ? 132 : 98, 0.62);
        }
        if (step % 8 === 0) {
          this.playBronzeCrash(t, 0.36);
        } else {
          this.playBronzeHiHat(t, 0.2, beat === 7);
        }
      }

      const r = riff64[step];
      if (r !== 0) {
        const muted = r < 0;
        const freq = Math.abs(r);
        this.playDoubleTrackedPowerChord(t, freq, muted ? 0.19 : 0.45, muted, muted ? 0.68 : 0.9);
        this.playElectricBass(t, freq * 0.5, muted ? 0.2 : 0.43, 0.8);
      }

      const lead = lead64[step];
      if (lead > 0) {
        this.playLeadGuitarNote(t, lead, 0.46, 0.52);
      }
    }
  }

  /**
   * Double-Tracked Real Electric Guitar Power Chord (Root + 5th + Octave)
   * Plays slightly humanized left & right stereo guitar tracks through dual 4x12 tube amps!
   */
  private playDoubleTrackedPowerChord(
    t: number,
    rootFreq: number,
    dur: number,
    palmMute: boolean,
    vol: number
  ): void {
    if (!this.ctx || !this.rhythmAmpL || !this.rhythmAmpR) return;
    const mode = palmMute ? 'mute' : 'open';
    const chordStrings = [
      { freq: rootFreq, gain: vol * 0.56 },
      { freq: rootFreq * 1.4983, gain: vol * 0.42 }, // Perfect 5th
      { freq: rootFreq * 2.0, gain: vol * 0.25 }, // Octave bite
    ];

    const stacks = [
      { amp: this.rhythmAmpL, delay: 0, detune: -4 },
      { amp: this.rhythmAmpR, delay: 0.007, detune: 5 }, // Realistic double-track human width!
    ];

    for (const st of stacks) {
      for (let i = 0; i < chordStrings.length; i++) {
        const cs = chordStrings[i];
        const buf = this.getPluckedBuffer(cs.freq, dur + 0.06, mode);
        if (!buf) continue;
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        src.detune.value = st.detune + (i === 1 ? 2 : 0);
        const g = this.ctx.createGain();
        // Realistic slight down-strum offset (2.5ms per string!)
        const startT = t + st.delay + i * 0.0025;
        g.gain.setValueAtTime(cs.gain, startT);
        src.connect(g).connect(st.amp);
        src.start(startT);
      }
    }
  }

  /**
   * Singing High-Gain Lead Guitar Note with Natural Finger Vibrato!
   */
  private playLeadGuitarNote(t: number, freq: number, dur: number, vol: number): void {
    if (!this.ctx || !this.leadAmp) return;
    const buf = this.getPluckedBuffer(freq, dur + 0.1, 'lead');
    if (!buf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    // Natural guitarist finger vibrato kicking in smoothly
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    lfo.frequency.value = 5.6;
    lfoGain.gain.setValueAtTime(0, t);
    lfoGain.gain.linearRampToValueAtTime(14, t + 0.14);
    lfo.connect(lfoGain).connect(src.detune);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur + 0.06);

    src.connect(g).connect(this.leadAmp);
    lfo.start(t);
    src.start(t);
    lfo.stop(t + dur + 0.08);
  }

  /**
   * Picked Electric Bass Guitar (Karplus-Strong low string + punchy sub foundation)
   */
  private playElectricBass(t: number, freq: number, dur: number, vol: number): void {
    if (!this.ctx || !this.bassBus) return;
    const buf = this.getPluckedBuffer(freq, dur + 0.08, 'bass');
    if (buf) {
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(vol * 0.72, t);
      src.connect(g).connect(this.bassBus);
      src.start(t);
    }
    // Tight low-end sub foundation to lock with the kick drum
    const sub = this.ctx.createOscillator();
    const sg = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(freq, t);
    sg.gain.setValueAtTime(0.001, t);
    sg.gain.linearRampToValueAtTime(vol * 0.34, t + 0.01);
    sg.gain.exponentialRampToValueAtTime(0.001, t + dur);
    sub.connect(sg).connect(this.bassBus);
    sub.start(t);
    sub.stop(t + dur + 0.02);
  }

  /**
   * Acoustic Studio Metal Kick Drum (Deep sub punch + crisp plastic beater click!)
   */
  private playMetalKick(t: number, vol: number): void {
    if (!this.ctx || !this.drumBus) return;
    // Sub punch body
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(162, t);
    osc.frequency.exponentialRampToValueAtTime(44, t + 0.085);
    osc.frequency.exponentialRampToValueAtTime(34, t + 0.16);
    g.gain.setValueAtTime(vol * 0.9, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    osc.connect(g).connect(this.drumBus);
    osc.start(t);
    osc.stop(t + 0.19);

    // Authentic metal beater click transient
    if (this.noiseBuffer) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 3100;
      bp.Q.value = 1.6;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(vol * 0.34, t);
      ng.gain.exponentialRampToValueAtTime(0.001, t + 0.018);
      n.connect(bp).connect(ng).connect(this.drumBus);
      n.start(t);
      n.stop(t + 0.025);
    }
  }

  /**
   * Acoustic Studio Metal Snare (Maple shell crack + crisp snare wires + studio room reverb!)
   */
  private playMetalSnare(t: number, vol: number): void {
    if (!this.ctx || !this.drumBus || !this.noiseBuffer) return;
    // Snare bottom wires rattle
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1150;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'peaking';
    bp.frequency.value = 2600;
    bp.gain.value = 5;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(vol * 0.62, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.17);
    src.connect(hp).connect(bp).connect(ng);
    ng.connect(this.drumBus);
    if (this.drumRoomSend) ng.connect(this.drumRoomSend);
    src.start(t);
    src.stop(t + 0.19);

    // Tuned Maple Shell Punch
    const shell = this.ctx.createOscillator();
    const sg = this.ctx.createGain();
    shell.type = 'triangle';
    shell.frequency.setValueAtTime(235, t);
    shell.frequency.exponentialRampToValueAtTime(142, t + 0.065);
    sg.gain.setValueAtTime(vol * 0.52, t);
    sg.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    shell.connect(sg);
    sg.connect(this.drumBus);
    if (this.drumRoomSend) sg.connect(this.drumRoomSend);
    shell.start(t);
    shell.stop(t + 0.12);
  }

  /**
   * Acoustic Rack / Floor Tom for authentic metal bar-4 drum fills!
   */
  private playTom(t: number, freq: number, vol: number): void {
    if (!this.ctx || !this.drumBus) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * 1.4, t);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.72, t + 0.18);
    g.gain.setValueAtTime(vol * 0.78, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    osc.connect(g);
    g.connect(this.drumBus);
    if (this.drumRoomSend) g.connect(this.drumRoomSend);
    osc.start(t);
    osc.stop(t + 0.26);
  }

  /**
   * Real Bronze-Partial Hi-Hat (6 inharmonic metallic partials + airy top sizzle)
   */
  private playBronzeHiHat(t: number, vol: number, open = false): void {
    if (!this.ctx || !this.drumBus || !this.noiseBuffer) return;
    const dur = open ? 0.22 : 0.055;
    const partials = [312, 467, 634, 811, 1043, 1387];
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 6400;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol * 0.55, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    hp.connect(g).connect(this.drumBus);

    for (let i = 0; i < partials.length; i++) {
      const o = this.ctx.createOscillator();
      o.type = 'square';
      o.frequency.value = partials[i] * 4.2;
      o.connect(hp);
      o.start(t);
      o.stop(t + dur + 0.01);
    }

    // Crisp stick air shimmer
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const nHp = this.ctx.createBiquadFilter();
    nHp.type = 'highpass';
    nHp.frequency.value = 8200;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(vol * 0.45, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + dur);
    n.connect(nHp).connect(ng).connect(this.drumBus);
    n.start(t);
    n.stop(t + dur + 0.01);
  }

  /**
   * Real Bronze Crash Cymbal with Shimmering Decay
   */
  private playBronzeCrash(t: number, vol: number): void {
    if (!this.ctx || !this.drumBus || !this.noiseBuffer) return;
    const dur = 0.72;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 5400;
    bp.Q.value = 0.65;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol * 0.75, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(bp).connect(g);
    g.connect(this.drumBus);
    if (this.drumRoomSend) g.connect(this.drumRoomSend);
    src.start(t);
    src.stop(t + dur + 0.02);

    // Metallic bronze bell sheen
    const partials = [1840, 2790, 3910];
    partials.forEach((f, idx) => {
      if (!this.ctx || !this.drumBus) return;
      const o = this.ctx.createOscillator();
      const og = this.ctx.createGain();
      o.type = 'square';
      o.frequency.value = f;
      og.gain.setValueAtTime(vol * (0.06 / (idx + 1)), t);
      og.gain.exponentialRampToValueAtTime(0.0005, t + dur * 0.85);
      o.connect(og).connect(this.drumBus);
      o.start(t);
      o.stop(t + dur);
    });
  }

  /**
   * Synchronized low-HP heartbeat sound + mobile vibration + pulse intensity (0..1) for red vignette!
   */
  public updateLowHpHeartbeat(hpRatio: number, alive: boolean, dt: number): number {
    if (!alive || hpRatio >= 0.36 || hpRatio <= 0) {
      this.currentHeartPulse = Math.max(0, this.currentHeartPulse - dt * 4);
      this.lastBeatCycle = -1;
      return this.currentHeartPulse;
    }

    const urgency = Math.min(1, (0.36 - hpRatio) / 0.28);
    const beatsPerSec = 1.25 + urgency * 1.05;
    this.heartbeatPhase += dt * beatsPerSec;
    const cycle = Math.floor(this.heartbeatPhase);
    const frac = this.heartbeatPhase - cycle;

    if (cycle !== this.lastBeatCycle) {
      this.lastBeatCycle = cycle;
      this.playHeartbeatLubDub(0.55 + urgency * 0.45);

      if (
        this.vibrationEnabled &&
        typeof navigator !== 'undefined' &&
        typeof navigator.vibrate === 'function'
      ) {
        try {
          navigator.vibrate([70, 95, 55]);
        } catch {
          // ignore
        }
      }
    }

    const lub = Math.exp(-Math.pow((frac - 0.08) / 0.075, 2));
    const dub = 0.72 * Math.exp(-Math.pow((frac - 0.25) / 0.07, 2));
    const baseGlow = 0.25 + urgency * 0.35;
    this.currentHeartPulse = Math.min(1, baseGlow + (lub + dub) * (0.45 + urgency * 0.35));
    return this.currentHeartPulse;
  }

  private playHeartbeatLubDub(intensity: number): void {
    if (!this.ctx || !this.sfxGain || this.sfxMuted) return;
    const t = this.ctx.currentTime;

    const thump = (offset: number, fStart: number, fEnd: number, gain: number) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(fStart, t + offset);
      osc.frequency.exponentialRampToValueAtTime(fEnd, t + offset + 0.14);
      g.gain.setValueAtTime(0.001, t + offset);
      g.gain.linearRampToValueAtTime(gain, t + offset + 0.018);
      g.gain.exponentialRampToValueAtTime(0.001, t + offset + 0.19);
      osc.connect(g).connect(this.sfxGain);
      osc.start(t + offset);
      osc.stop(t + offset + 0.21);
    };

    thump(0, 82, 34, 0.72 * intensity);
    thump(0.165, 68, 30, 0.52 * intensity);
  }

  public playSwing(combo = 0, weapon: WeaponKind = 'chogan'): void {
    if (!this.ctx || !this.sfxGain || this.sfxMuted || !this.noiseBuffer) return;
    if (weapon === 'pistol') {
      this.playPistolShot();
      return;
    }
    const t = this.ctx.currentTime;

    if (weapon === 'sword' || weapon === 'knife') {
      const isKnife = weapon === 'knife';
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'highpass';
      filt.frequency.setValueAtTime((isKnife ? 2600 : 1600) + combo * 240, t);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(isKnife ? 0.22 : 0.26, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + (isKnife ? 0.1 : 0.14));
      src.connect(filt).connect(g).connect(this.sfxGain);
      src.start(t);
      src.stop(t + 0.15);

      const osc = this.ctx.createOscillator();
      const og = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime((isKnife ? 2900 : 1950) + combo * 220, t);
      osc.frequency.exponentialRampToValueAtTime(isKnife ? 1450 : 860, t + 0.1);
      og.gain.setValueAtTime(0.14, t);
      og.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
      osc.connect(og).connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.13);
      return;
    }

    if (weapon === 'scissors') {
      // Crisp metallic twin-blade SNIP-SNAP!
      [0, 0.055].forEach((off, idx) => {
        if (!this.ctx || !this.sfxGain) return;
        const st = t + off;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sawtooth';
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = idx === 0 ? 3400 : 4200;
        bp.Q.value = 3.2;
        osc.frequency.setValueAtTime(idx === 0 ? 2800 : 3500, st);
        osc.frequency.exponentialRampToValueAtTime(1400, st + 0.06);
        g.gain.setValueAtTime(0.22, st);
        g.gain.exponentialRampToValueAtTime(0.001, st + 0.065);
        osc.connect(bp).connect(g).connect(this.sfxGain);
        osc.start(st);
        osc.stop(st + 0.075);
      });
      return;
    }

    if (weapon === 'mace' || weapon === 'cleaver') {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.setValueAtTime((weapon === 'cleaver' ? 420 : 280) + combo * 50, t);
      filt.frequency.exponentialRampToValueAtTime(weapon === 'cleaver' ? 980 : 620, t + 0.14);
      filt.Q.value = 1.8;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.4, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
      src.connect(filt).connect(g).connect(this.sfxGain);
      src.start(t);
      src.stop(t + 0.22);
      return;
    }

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    const base = 520 + combo * 110;
    filt.frequency.setValueAtTime(base, t);
    filt.frequency.exponentialRampToValueAtTime(base * 2.4, t + 0.11);
    filt.Q.value = 2.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.32, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    src.connect(filt).connect(g).connect(this.sfxGain);
    src.start(t);
    src.stop(t + 0.18);
  }

  public playPistolShot(): void {
    if (!this.ctx || !this.sfxGain || this.sfxMuted || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(1600, t);
    filt.frequency.exponentialRampToValueAtTime(340, t + 0.12);
    filt.Q.value = 0.8;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.55, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    src.connect(filt).connect(g).connect(this.sfxGain);
    src.start(t);
    src.stop(t + 0.16);

    const punch = this.ctx.createOscillator();
    const pg = this.ctx.createGain();
    punch.type = 'sine';
    punch.frequency.setValueAtTime(220, t);
    punch.frequency.exponentialRampToValueAtTime(48, t + 0.09);
    pg.gain.setValueAtTime(0.45, t);
    pg.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    punch.connect(pg).connect(this.sfxGain);
    punch.start(t);
    punch.stop(t + 0.11);
  }

  public playSmash(): void {
    if (!this.ctx || !this.sfxGain || this.sfxMuted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(210, t);
    osc.frequency.exponentialRampToValueAtTime(640, t + 0.14);
    osc.frequency.exponentialRampToValueAtTime(95, t + 0.36);
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.value = 1400;
    g.gain.setValueAtTime(0.28, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
    osc.connect(filt).connect(g).connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.4);

    if (this.noiseBuffer) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const nf = this.ctx.createBiquadFilter();
      nf.type = 'bandpass';
      nf.frequency.setValueAtTime(420, t);
      nf.frequency.exponentialRampToValueAtTime(1600, t + 0.25);
      nf.frequency.exponentialRampToValueAtTime(360, t + 0.65);
      nf.Q.value = 2.6;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.01, t);
      ng.gain.linearRampToValueAtTime(0.36, t + 0.15);
      ng.gain.exponentialRampToValueAtTime(0.001, t + 0.68);
      n.connect(nf).connect(ng).connect(this.sfxGain);
      n.start(t);
      n.stop(t + 0.7);
    }
  }

  public playHit(resourceKind?: ResourceKind): void {
    if (!this.ctx || !this.sfxGain || this.sfxMuted) return;
    const t = this.ctx.currentTime;

    if (resourceKind === 'iron') {
      [980, 1480, 2240].forEach((freq, i) => {
        if (!this.ctx || !this.sfxGain) return;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, t);
        g.gain.setValueAtTime(0.18 / (i + 1), t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
        osc.connect(g).connect(this.sfxGain);
        osc.start(t);
        osc.stop(t + 0.3);
      });
      return;
    }

    if (resourceKind === 'crystal') {
      [1318, 1760, 2637].forEach((freq, i) => {
        if (!this.ctx || !this.sfxGain) return;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t + i * 0.025);
        g.gain.setValueAtTime(0.17, t + i * 0.025);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.32 + i * 0.025);
        osc.connect(g).connect(this.sfxGain);
        osc.start(t + i * 0.025);
        osc.stop(t + 0.35 + i * 0.025);
      });
      return;
    }

    if (resourceKind === 'tree') {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(240, t);
      osc.frequency.exponentialRampToValueAtTime(88, t + 0.11);
      g.gain.setValueAtTime(0.36, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
      osc.connect(g).connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.15);
      return;
    }

    // Crisp physical melee impact crunch (no robotic voice groan!)
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(310 + Math.random() * 70, t);
    osc.frequency.exponentialRampToValueAtTime(75, t + 0.11);
    g.gain.setValueAtTime(0.48, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
    osc.connect(g).connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.17);

    if (this.noiseBuffer) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1250;
      bp.Q.value = 1.2;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.26, t);
      ng.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
      n.connect(bp).connect(ng).connect(this.sfxGain);
      n.start(t);
      n.stop(t + 0.09);
    }
  }

  public playDash(): void {
    if (!this.ctx || !this.sfxGain || this.sfxMuted || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'highpass';
    filt.frequency.setValueAtTime(2200, t);
    filt.frequency.exponentialRampToValueAtTime(700, t + 0.22);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.24, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    src.connect(filt).connect(g).connect(this.sfxGain);
    src.start(t);
    src.stop(t + 0.25);
  }

  public playSudoPickup(isSplit = false): void {
    if (!this.ctx || !this.sfxGain || this.sfxMuted) return;
    const t = this.ctx.currentTime;
    const notes = isSplit ? [784, 988, 1175, 1568] : [880, 1318];
    notes.forEach((f, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t + idx * 0.055);
      g.gain.setValueAtTime(0.18, t + idx * 0.055);
      g.gain.exponentialRampToValueAtTime(0.001, t + idx * 0.055 + 0.22);
      osc.connect(g).connect(this.sfxGain);
      osc.start(t + idx * 0.055);
      osc.stop(t + idx * 0.055 + 0.25);
    });
  }

  public playLevelUp(): void {
    if (!this.ctx || !this.sfxGain || this.sfxMuted) return;
    const t = this.ctx.currentTime;
    const fanfare = [523.25, 659.25, 783.99, 1046.5];
    fanfare.forEach((f, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = i === 3 ? 'sawtooth' : 'triangle';
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.value = 2600;
      const start = t + i * 0.09;
      osc.frequency.setValueAtTime(f, start);
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(0.24, start + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, start + (i === 3 ? 0.65 : 0.24));
      osc.connect(filt).connect(g).connect(this.sfxGain);
      osc.start(start);
      osc.stop(start + 0.7);
    });
  }

  public playKnockout(): void {
    if (!this.ctx || !this.sfxGain || this.sfxMuted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(620, t);
    osc.frequency.exponentialRampToValueAtTime(140, t + 0.34);
    g.gain.setValueAtTime(0.34, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
    osc.connect(g).connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.38);
  }

  public playYetiSlam(): void {
    if (!this.ctx || !this.sfxGain || this.sfxMuted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(125, t);
    osc.frequency.exponentialRampToValueAtTime(28, t + 0.45);
    g.gain.setValueAtTime(0.6, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.48);
    osc.connect(g).connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.5);
  }

  public playVictory(won: boolean): void {
    if (!this.ctx || !this.sfxGain || this.sfxMuted) return;
    const t = this.ctx.currentTime;
    const seq = won ? [440, 554.37, 659.25, 880, 1108.73] : [392, 369.99, 349.23, 293.66];
    seq.forEach((f, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      const st = t + i * 0.14;
      osc.frequency.setValueAtTime(f, st);
      g.gain.setValueAtTime(0.24, st);
      g.gain.exponentialRampToValueAtTime(0.001, st + 0.45);
      osc.connect(g).connect(this.sfxGain);
      osc.start(st);
      osc.stop(st + 0.48);
    });
  }

  /**
   * Comedic playful sparkle chime (Text-only callout, ZERO character voice!)
   */
  public playLaugh(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.sfxMuted) return;
    const t = this.ctx.currentTime;
    [523.25, 659.25, 587.33, 783.99].forEach((f, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const st = t + idx * 0.065;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, st);
      g.gain.setValueAtTime(0.16, st);
      g.gain.exponentialRampToValueAtTime(0.001, st + 0.12);
      osc.connect(g).connect(this.sfxGain);
      osc.start(st);
      osc.stop(st + 0.14);
    });
  }

  /**
   * Sequential Persian Cheers (Text-only callouts: ایول -> مرسی -> مشتی هستی -> دمت گرم + clean chime!)
   */
  public playPersianCheer(): string {
    this.unlock();
    const idx = this.cheerIndex % PERSIAN_CHEER_LINES.length;
    this.cheerIndex = (this.cheerIndex + 1) % PERSIAN_CHEER_LINES.length;
    const phrase = PERSIAN_CHEER_LINES[idx];

    if (this.ctx && this.sfxGain && !this.sfxMuted) {
      const t = this.ctx.currentTime;
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
        if (!this.ctx || !this.sfxGain) return;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        const st = t + i * 0.04;
        osc.frequency.setValueAtTime(freq, st);
        g.gain.setValueAtTime(0.001, st);
        g.gain.linearRampToValueAtTime(0.16, st + 0.03);
        g.gain.exponentialRampToValueAtTime(0.001, st + 0.34);
        osc.connect(g).connect(this.sfxGain);
        osc.start(st);
        osc.stop(st + 0.36);
      });
    }
    return phrase;
  }

  /**
   * Crisp SOS Rescue Horn (Text-only "کمکم کن!" callout, ZERO character voice!)
   */
  public playHelpMe(): void {
    this.unlock();
    if (this.ctx && this.sfxGain && !this.sfxMuted) {
      const t = this.ctx.currentTime;
      [440, 587.33, 659.25].forEach((f, i) => {
        if (!this.ctx || !this.sfxGain) return;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        const st = t + i * 0.1;
        osc.frequency.setValueAtTime(f, st);
        g.gain.setValueAtTime(0.2, st);
        g.gain.exponentialRampToValueAtTime(0.001, st + 0.22);
        osc.connect(g).connect(this.sfxGain);
        osc.start(st);
        osc.stop(st + 0.24);
      });
    }
  }

  /**
   * Mir-Gholi Special: Heavy brick toss whoosh (Text-only "جونِ مِنی!")
   */
  public playMirGholiSpecial(): void {
    this.unlock();
    if (this.ctx && this.sfxGain && !this.sfxMuted) {
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.value = 950;
      osc.frequency.setValueAtTime(190, t);
      osc.frequency.exponentialRampToValueAtTime(420, t + 0.16);
      osc.frequency.exponentialRampToValueAtTime(110, t + 0.3);
      g.gain.setValueAtTime(0.26, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
      osc.connect(filt).connect(g).connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.34);
    }
  }

  /**
   * Oghab-Ali Special: Piercing Golden Eagle Screech (صدای عقاب!) + Rapid 360° Revolver Barrage!
   */
  public playOghabAliSpecial(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.sfxMuted) return;
    const t = this.ctx.currentTime;

    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    const filt = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();

    osc1.type = 'sawtooth';
    osc2.type = 'triangle';
    osc1.frequency.setValueAtTime(2450, t);
    osc1.frequency.exponentialRampToValueAtTime(3450, t + 0.12);
    osc1.frequency.exponentialRampToValueAtTime(1650, t + 0.72);
    osc1.frequency.exponentialRampToValueAtTime(1150, t + 0.92);

    osc2.frequency.setValueAtTime(2475, t);
    osc2.frequency.exponentialRampToValueAtTime(3480, t + 0.12);
    osc2.frequency.exponentialRampToValueAtTime(1680, t + 0.72);

    lfo.frequency.value = 34;
    lfoGain.gain.value = 75;
    lfo.connect(lfoGain);
    lfoGain.connect(osc1.frequency);

    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(2600, t);
    filt.frequency.exponentialRampToValueAtTime(1500, t + 0.9);
    filt.Q.value = 3.2;

    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.46, t + 0.08);
    g.gain.setValueAtTime(0.4, t + 0.45);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.95);

    osc1.connect(filt);
    osc2.connect(filt);
    filt.connect(g).connect(this.sfxGain);

    lfo.start(t);
    osc1.start(t);
    osc2.start(t);
    lfo.stop(t + 0.96);
    osc1.stop(t + 0.96);
    osc2.stop(t + 0.96);

    for (let i = 0; i < 4; i++) {
      window.setTimeout(() => this.playPistolShot(), i * 85);
    }
  }

  /**
   * Peter Special: Whirlwind Chogan Gale SFX (Text-only "برو کنار بزار باد بیاد!")
   */
  public playPeterSpecial(): void {
    this.unlock();
    this.playSmash();
  }

  /**
   * Vosough-Ali Special: Launches Pigeon + 1-Second Chicken Cluck SFX ONLY (Text-only "داش ما خودمون اینکاره‌ایم!")
   */
  public playVosoughAliSpecial(): void {
    this.unlock();
    this.playChickenCluck1Sec();
  }

  /**
   * Commander Safir Special: Triple Tactical Knife Fan Shing-Shing-Shing!
   */
  public playSafirSpecial(): void {
    this.unlock();
    for (let i = 0; i < 3; i++) {
      window.setTimeout(() => this.playSwing(i, 'knife'), i * 65);
    }
  }

  /**
   * Butcher Special: Heavy Spinning Meat Cleaver Hurl!
   */
  public playButcherSpecial(): void {
    this.unlock();
    this.playSwing(2, 'cleaver');
    this.playMirGholiSpecial();
  }

  /**
   * Zoleikha Special: Lightning Twin-Blade Scissor Snip-Snap!
   */
  public playZoleikhaSpecial(): void {
    this.unlock();
    this.playSwing(0, 'scissors');
    window.setTimeout(() => this.playSwing(1, 'scissors'), 95);
  }

  /**
   * Comedic 1-Second Chicken Cluck/Squawk SFX ("قُد قُد قُد قُداااااک!")
   */
  public playChickenCluck1Sec(): void {
    if (!this.ctx || !this.sfxGain || this.sfxMuted) return;
    const t = this.ctx.currentTime;
    const clucks = [
      { off: 0.0, f0: 520, f1: 760, dur: 0.11 },
      { off: 0.15, f0: 560, f1: 840, dur: 0.11 },
      { off: 0.3, f0: 610, f1: 910, dur: 0.11 },
      { off: 0.45, f0: 640, f1: 980, dur: 0.13 },
      { off: 0.62, f0: 720, f1: 1280, dur: 0.36 },
    ];

    clucks.forEach((c, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const st = t + c.off;
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(c.f0, st);
      osc.frequency.exponentialRampToValueAtTime(c.f1, st + c.dur * 0.45);
      osc.frequency.exponentialRampToValueAtTime(c.f0 * 0.72, st + c.dur);

      const filt = this.ctx.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.setValueAtTime(idx === 4 ? 1450 : 1150, st);
      filt.Q.value = 4.5;

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, st);
      g.gain.linearRampToValueAtTime(idx === 4 ? 0.5 : 0.38, st + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, st + c.dur);

      osc.connect(filt).connect(g).connect(this.sfxGain);
      osc.start(st);
      osc.stop(st + c.dur + 0.02);
    });
  }

  public playHookCast(): void {
    if (!this.ctx || !this.sfxGain || this.sfxMuted) return;
    const t = this.ctx.currentTime;
    for (let i = 0; i < 6; i++) {
      const st = t + i * 0.028;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(1400 + i * 190, st);
      osc.frequency.exponentialRampToValueAtTime(620, st + 0.025);
      g.gain.setValueAtTime(0.14, st);
      g.gain.exponentialRampToValueAtTime(0.001, st + 0.028);
      osc.connect(g).connect(this.sfxGain);
      osc.start(st);
      osc.stop(st + 0.03);
    }
  }

  public playHookLatch(): void {
    if (!this.ctx || !this.sfxGain || this.sfxMuted) return;
    const t = this.ctx.currentTime;
    [820, 1240, 1860].forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.65, t + 0.22);
      g.gain.setValueAtTime(0.26 / (i + 1), t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
      osc.connect(g).connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.28);
    });
  }

  public playFireball(): void {
    if (!this.ctx || !this.sfxGain || this.sfxMuted || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(420, t);
    filt.frequency.exponentialRampToValueAtTime(1450, t + 0.14);
    filt.frequency.exponentialRampToValueAtTime(280, t + 0.32);
    filt.Q.value = 2.0;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.28, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
    src.connect(filt).connect(g).connect(this.sfxGain);
    src.start(t);
    src.stop(t + 0.36);
  }

  public playExplosion(): void {
    if (!this.ctx || !this.sfxGain || this.sfxMuted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, t);
    osc.frequency.exponentialRampToValueAtTime(24, t + 0.55);
    g.gain.setValueAtTime(0.75, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.58);
    osc.connect(g).connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.6);

    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(2200, t);
      filt.frequency.exponentialRampToValueAtTime(240, t + 0.52);
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.55, t);
      ng.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
      src.connect(filt).connect(ng).connect(this.sfxGain);
      src.start(t);
      src.stop(t + 0.58);
    }
  }

  /**
   * Massive Volcanic Trap Mine Detonation SFX (صدای انفجار تله!)
   * Metallic mine trigger click -> deep earth-shattering sub shockwave -> distorted crack & flying shrapnel roar!
   */
  public playTrapExplosion(): void {
    if (!this.ctx || !this.sfxGain || this.sfxMuted) return;
    const t = this.ctx.currentTime;

    // 1. Sharp metallic mine trigger snap (15ms before full blast)
    const clickOsc = this.ctx.createOscillator();
    const clickG = this.ctx.createGain();
    clickOsc.type = 'square';
    clickOsc.frequency.setValueAtTime(2800, t);
    clickOsc.frequency.exponentialRampToValueAtTime(920, t + 0.018);
    clickG.gain.setValueAtTime(0.28, t);
    clickG.gain.exponentialRampToValueAtTime(0.001, t + 0.02);
    clickOsc.connect(clickG).connect(this.sfxGain);
    clickOsc.start(t);
    clickOsc.stop(t + 0.024);

    const blastT = t + 0.015;

    // 2. Massive sub-bass shockwave boom
    const sub = this.ctx.createOscillator();
    const subG = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(180, blastT);
    sub.frequency.exponentialRampToValueAtTime(42, blastT + 0.22);
    sub.frequency.exponentialRampToValueAtTime(19, blastT + 0.85);
    subG.gain.setValueAtTime(0.001, blastT);
    subG.gain.linearRampToValueAtTime(0.95, blastT + 0.012);
    subG.gain.exponentialRampToValueAtTime(0.001, blastT + 0.88);
    sub.connect(subG).connect(this.sfxGain);
    sub.start(blastT);
    sub.stop(blastT + 0.92);

    // 3. Crunchy mid-low detonation punch (sawtooth through tube overdrive)
    const punch = this.ctx.createOscillator();
    const punchShaper = this.ctx.createWaveShaper();
    punchShaper.curve = makeTubeAmpCurve(95);
    const punchLp = this.ctx.createBiquadFilter();
    punchLp.type = 'lowpass';
    punchLp.frequency.setValueAtTime(720, blastT);
    punchLp.frequency.exponentialRampToValueAtTime(95, blastT + 0.45);
    const punchG = this.ctx.createGain();
    punch.type = 'sawtooth';
    punch.frequency.setValueAtTime(112, blastT);
    punch.frequency.exponentialRampToValueAtTime(26, blastT + 0.44);
    punchG.gain.setValueAtTime(0.62, blastT);
    punchG.gain.exponentialRampToValueAtTime(0.001, blastT + 0.48);
    punch.connect(punchShaper).connect(punchLp).connect(punchG).connect(this.sfxGain);
    punch.start(blastT);
    punch.stop(blastT + 0.5);

    // 4. Wide cracking blast roar + sizzling flying lava/rock debris
    if (this.noiseBuffer) {
      const roar = this.ctx.createBufferSource();
      roar.buffer = this.noiseBuffer;
      const roarLp = this.ctx.createBiquadFilter();
      roarLp.type = 'lowpass';
      roarLp.frequency.setValueAtTime(3800, blastT);
      roarLp.frequency.exponentialRampToValueAtTime(520, blastT + 0.3);
      roarLp.frequency.exponentialRampToValueAtTime(160, blastT + 0.85);
      const roarG = this.ctx.createGain();
      roarG.gain.setValueAtTime(0.88, blastT);
      roarG.gain.exponentialRampToValueAtTime(0.001, blastT + 0.86);
      roar.connect(roarLp).connect(roarG).connect(this.sfxGain);
      roar.start(blastT);
      roar.stop(blastT + 0.9);

      // Sharp crackle transient
      const crack = this.ctx.createBufferSource();
      crack.buffer = this.noiseBuffer;
      const crackBp = this.ctx.createBiquadFilter();
      crackBp.type = 'bandpass';
      crackBp.frequency.setValueAtTime(2200, blastT);
      crackBp.Q.value = 1.1;
      const crackG = this.ctx.createGain();
      crackG.gain.setValueAtTime(0.65, blastT);
      crackG.gain.exponentialRampToValueAtTime(0.001, blastT + 0.14);
      crack.connect(crackBp).connect(crackG).connect(this.sfxGain);
      crack.start(blastT);
      crack.stop(blastT + 0.16);
    }
  }

  /**
   * Dramatic Raw Arcade Death Scream / Battle Yell SFX (جیغ و فریاد موقع مردن!)
   * Synthesized dual-glottal vocal formants + intense shriek vibrato (ZERO robotic TTS!).
   */
  public playDeathScream(isHero = true): void {
    if (!this.ctx || !this.sfxGain || this.sfxMuted) return;
    const t = this.ctx.currentTime;
    const dur = isHero ? 0.68 : 0.42;
    const pitchJitter = 0.9 + Math.random() * 0.22;

    // Dual slightly-detuned glottal vocal chords (sawtooth -> raw human shriek harmonics)
    const v1 = this.ctx.createOscillator();
    const v2 = this.ctx.createOscillator();
    v1.type = 'sawtooth';
    v2.type = 'sawtooth';

    const fPeak = (isHero ? 640 : 450) * pitchJitter;
    const fMid = (isHero ? 470 : 320) * pitchJitter;
    const fEnd = (isHero ? 195 : 140) * pitchJitter;

    v1.frequency.setValueAtTime(fPeak * 0.82, t);
    v1.frequency.exponentialRampToValueAtTime(fPeak, t + 0.065);
    v1.frequency.exponentialRampToValueAtTime(fMid, t + dur * 0.42);
    v1.frequency.exponentialRampToValueAtTime(fEnd, t + dur);

    v2.frequency.setValueAtTime(fPeak * 0.82 * 1.018, t);
    v2.frequency.exponentialRampToValueAtTime(fPeak * 1.018, t + 0.065);
    v2.frequency.exponentialRampToValueAtTime(fMid * 1.022, t + dur * 0.42);
    v2.frequency.exponentialRampToValueAtTime(fEnd * 0.985, t + dur);

    // Frantic panic vocal vibrato (shaky yell!)
    const vib = this.ctx.createOscillator();
    const vibG = this.ctx.createGain();
    vib.frequency.value = isHero ? 21 : 17;
    vibG.gain.setValueAtTime(isHero ? 28 : 18, t);
    vibG.gain.linearRampToValueAtTime(10, t + dur);
    vib.connect(vibG);
    vibG.connect(v1.frequency);
    vibG.connect(v2.frequency);

    // Parallel "AAAHHH!" Open-Mouth Vocal Formant Filters (F1 ~900Hz, F2 ~2100Hz)
    const f1 = this.ctx.createBiquadFilter();
    f1.type = 'bandpass';
    f1.frequency.setValueAtTime(isHero ? 960 : 760, t);
    f1.frequency.exponentialRampToValueAtTime(isHero ? 520 : 410, t + dur);
    f1.Q.value = 3.2;

    const f2 = this.ctx.createBiquadFilter();
    f2.type = 'bandpass';
    f2.frequency.setValueAtTime(isHero ? 2250 : 1780, t);
    f2.frequency.exponentialRampToValueAtTime(isHero ? 1280 : 980, t + dur);
    f2.Q.value = 4.2;

    const g1 = this.ctx.createGain();
    const g2 = this.ctx.createGain();
    const peakGain = isHero ? 0.56 : 0.36;
    g1.gain.setValueAtTime(0.001, t);
    g1.gain.linearRampToValueAtTime(peakGain, t + 0.035);
    g1.gain.setValueAtTime(peakGain * 0.85, t + dur * 0.35);
    g1.gain.exponentialRampToValueAtTime(0.001, t + dur);

    g2.gain.setValueAtTime(0.001, t);
    g2.gain.linearRampToValueAtTime(peakGain * 0.72, t + 0.04);
    g2.gain.exponentialRampToValueAtTime(0.001, t + dur * 0.92);

    v1.connect(f1);
    v2.connect(f1);
    v1.connect(f2);
    v2.connect(f2);

    f1.connect(g1).connect(this.sfxGain);
    f2.connect(g2).connect(this.sfxGain);

    // Raw breathy scream rasp air layer
    if (this.noiseBuffer) {
      const air = this.ctx.createBufferSource();
      air.buffer = this.noiseBuffer;
      const airBp = this.ctx.createBiquadFilter();
      airBp.type = 'bandpass';
      airBp.frequency.setValueAtTime(isHero ? 2600 : 1950, t);
      airBp.frequency.exponentialRampToValueAtTime(1100, t + dur);
      airBp.Q.value = 2.0;
      const airG = this.ctx.createGain();
      airG.gain.setValueAtTime(0.001, t);
      airG.gain.linearRampToValueAtTime(isHero ? 0.24 : 0.14, t + 0.03);
      airG.gain.exponentialRampToValueAtTime(0.001, t + dur * 0.85);
      air.connect(airBp).connect(airG).connect(this.sfxGain);
      air.start(t);
      air.stop(t + dur + 0.02);
    }

    vib.start(t);
    v1.start(t);
    v2.start(t);
    vib.stop(t + dur + 0.04);
    v1.stop(t + dur + 0.04);
    v2.stop(t + dur + 0.04);
  }

  public playMachineGunShot(): void {
    if (!this.ctx || !this.sfxGain || this.sfxMuted || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1850 + Math.random() * 350, t);
    bp.Q.value = 1.1;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.42, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
    src.connect(bp).connect(g).connect(this.sfxGain);
    src.start(t);
    src.stop(t + 0.085);

    const thump = this.ctx.createOscillator();
    const tg = this.ctx.createGain();
    thump.type = 'triangle';
    thump.frequency.setValueAtTime(190, t);
    thump.frequency.exponentialRampToValueAtTime(52, t + 0.06);
    tg.gain.setValueAtTime(0.36, t);
    tg.gain.exponentialRampToValueAtTime(0.001, t + 0.065);
    thump.connect(tg).connect(this.sfxGain);
    thump.start(t);
    thump.stop(t + 0.075);
  }

  public playThunderStrike(): void {
    if (!this.ctx || !this.sfxGain || this.sfxMuted || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(3400, t);
    lp.frequency.exponentialRampToValueAtTime(220, t + 0.45);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.65, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.48);
    src.connect(lp).connect(g).connect(this.sfxGain);
    src.start(t);
    src.stop(t + 0.5);

    const zap = this.ctx.createOscillator();
    const zg = this.ctx.createGain();
    zap.type = 'sawtooth';
    zap.frequency.setValueAtTime(1400, t);
    zap.frequency.exponentialRampToValueAtTime(140, t + 0.22);
    zg.gain.setValueAtTime(0.28, t);
    zg.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    zap.connect(zg).connect(this.sfxGain);
    zap.start(t);
    zap.stop(t + 0.26);
  }

  public playLifesteal(): void {
    if (!this.ctx || !this.sfxGain || this.sfxMuted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(320, t);
    osc.frequency.exponentialRampToValueAtTime(760, t + 0.16);
    g.gain.setValueAtTime(0.18, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    osc.connect(g).connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.2);
  }

  /** Realistic rolling sky thunder rumble for rain & thunderstorms */
  public playThunderRoll(intensity = 1): void {
    if (!this.ctx || !this.sfxGain || this.sfxMuted || !this.noiseBuffer) return;
    if (this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const vol = Math.min(1, Math.max(0.35, intensity));

    // 1. Sharp sky crackle burst
    const crack = this.ctx.createBufferSource();
    crack.buffer = this.noiseBuffer;
    const crackBp = this.ctx.createBiquadFilter();
    crackBp.type = 'bandpass';
    crackBp.frequency.setValueAtTime(1400, t);
    crackBp.frequency.exponentialRampToValueAtTime(260, t + 0.35);
    crackBp.Q.value = 0.8;
    const crackG = this.ctx.createGain();
    crackG.gain.setValueAtTime(0.36 * vol, t);
    crackG.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
    crack.connect(crackBp).connect(crackG).connect(this.sfxGain);
    crack.start(t);
    crack.stop(t + 0.42);

    // 2. Deep echoing thunder rumble
    const rumble = this.ctx.createBufferSource();
    rumble.buffer = this.noiseBuffer;
    rumble.loop = true;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(240, t);
    lp.frequency.linearRampToValueAtTime(125, t + 0.65);
    lp.frequency.exponentialRampToValueAtTime(62, t + 2.1);
    const rg = this.ctx.createGain();
    rg.gain.setValueAtTime(0.001, t);
    rg.gain.linearRampToValueAtTime(0.55 * vol, t + 0.08);
    rg.gain.setValueAtTime(0.42 * vol, t + 0.45);
    rg.gain.linearRampToValueAtTime(0.48 * vol, t + 0.72);
    rg.gain.exponentialRampToValueAtTime(0.001, t + 2.15);
    rumble.connect(lp).connect(rg).connect(this.sfxGain);
    rumble.start(t);
    rumble.stop(t + 2.2);

    // 3. Sub-bass pressure wave
    const sub = this.ctx.createOscillator();
    const sg = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(68, t);
    sub.frequency.exponentialRampToValueAtTime(34, t + 0.95);
    sg.gain.setValueAtTime(0.3 * vol, t);
    sg.gain.exponentialRampToValueAtTime(0.001, t + 1.0);
    sub.connect(sg).connect(this.sfxGain);
    sub.start(t);
    sub.stop(t + 1.05);
  }

  /** Pause/resume AudioContext when app is backgrounded to save phone battery */
  public setBackgroundPaused(paused: boolean): void {
    if (!this.ctx) return;
    if (paused) {
      if (this.ctx.state === 'running') {
        void this.ctx.suspend().catch(() => {});
      }
    } else if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
  }
}

export const soundEngine = new SoundEngine();
