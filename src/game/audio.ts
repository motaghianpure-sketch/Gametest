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
 * Thick Big-Muff / Doom Fuzz Pedal Curve (woolly sustain + heavy sub-harmonic crunch for Radiohead, Anathema & Black Sabbath!)
 */
function makeFuzzCurve(drive = 118): Float32Array<ArrayBuffer> {
  const samples = 512;
  const buffer = new ArrayBuffer(samples * 4);
  const curve = new Float32Array(buffer);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    const k = drive * 0.22;
    const hard = Math.tanh((x + 0.14) * k) - Math.tanh(0.14 * k);
    const clip = Math.max(-0.88, Math.min(0.88, hard * 1.25));
    curve[i] = clip;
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
  private fuzzAmp: WaveShaperNode | null = null;
  private cleanDelayBus: GainNode | null = null;
  private bassBus: BiquadFilterNode | null = null;
  private toolBassBus: WaveShaperNode | null = null;
  private drumBus: GainNode | null = null;
  private drumRoomSend: GainNode | null = null;

  private noiseBuffer: AudioBuffer | null = null;
  private stringCache = new Map<string, AudioBuffer>();

  public musicMuted = false;
  public sfxMuted = false;
  public musicVolume = 0.72;
  public sfxVolume = 0.85;
  public vibrationEnabled = true;
  public trackIndex = 0; // 0..7 (8 distinct instrumental heavy-metal tracks)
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

      // Woolly Big-Muff / Doom Fuzz Stack (for Radiohead explosive fuzz, Anathema doom & Black Sabbath sludge!)
      {
        const fShaper = this.ctx.createWaveShaper();
        fShaper.curve = makeFuzzCurve(118);
        fShaper.oversample = '2x';
        const fHp = this.ctx.createBiquadFilter();
        fHp.type = 'highpass';
        fHp.frequency.value = 68;
        const fCab = this.ctx.createConvolver();
        fCab.buffer = cabIR;
        const fLowMid = this.ctx.createBiquadFilter();
        fLowMid.type = 'peaking';
        fLowMid.frequency.value = 340;
        fLowMid.Q.value = 0.9;
        fLowMid.gain.value = 4.5;
        const fLp = this.ctx.createBiquadFilter();
        fLp.type = 'lowpass';
        fLp.frequency.value = 3400;
        const fOut = this.ctx.createGain();
        fOut.gain.value = 0.54;
        fShaper
          .connect(fHp)
          .connect(fCab)
          .connect(fLowMid)
          .connect(fLp)
          .connect(fOut)
          .connect(this.musicBus);
        this.fuzzAmp = fShaper;
      }

      // Shimmering Atmospheric Clean Guitar + Stereo Tape Delay Bus (Metallica clean, Radiohead, Anathema, Opeth!)
      {
        const cleanIn = this.ctx.createGain();
        cleanIn.gain.value = 0.85;
        const cleanEq = this.ctx.createBiquadFilter();
        cleanEq.type = 'highshelf';
        cleanEq.frequency.value = 2400;
        cleanEq.gain.value = 3.2;
        const dryOut = this.ctx.createGain();
        dryOut.gain.value = 0.72;
        cleanIn.connect(cleanEq).connect(dryOut).connect(this.musicBus);

        // Dual stereo feedback delay taps (0.31s left, 0.44s right)
        const dL = this.ctx.createDelay(1.0);
        dL.delayTime.value = 0.31;
        const dR = this.ctx.createDelay(1.0);
        dR.delayTime.value = 0.44;
        const dLp = this.ctx.createBiquadFilter();
        dLp.type = 'lowpass';
        dLp.frequency.value = 2700;
        const fbL = this.ctx.createGain();
        fbL.gain.value = 0.34;
        const fbR = this.ctx.createGain();
        fbR.gain.value = 0.32;
        const panL = this.ctx.createStereoPanner();
        panL.pan.value = -0.58;
        const panR = this.ctx.createStereoPanner();
        panR.pan.value = 0.58;
        const wetOut = this.ctx.createGain();
        wetOut.gain.value = 0.42;

        cleanEq.connect(dLp);
        dLp.connect(dL);
        dLp.connect(dR);
        dL.connect(fbL).connect(dR);
        dR.connect(fbR).connect(dL);
        dL.connect(panL).connect(wetOut);
        dR.connect(panR).connect(wetOut);
        wetOut.connect(this.musicBus);
        this.cleanDelayBus = cleanIn;
      }

      // Electric Bass Guitar Bus (Warm punchy 8x10 Ampeg-style lowpass + presence)
      this.bassBus = this.ctx.createBiquadFilter();
      this.bassBus.type = 'lowpass';
      this.bassBus.frequency.value = 820;
      this.bassBus.Q.value = 0.9;
      const bassOut = this.ctx.createGain();
      bassOut.gain.value = 0.56;
      this.bassBus.connect(bassOut).connect(this.musicBus);

      // Tool-style Picked Prog-Metal Growl Bass Bus (Justin Chancellor metallic mid-bite!)
      {
        const tShaper = this.ctx.createWaveShaper();
        tShaper.curve = makeTubeAmpCurve(34);
        const tPeak = this.ctx.createBiquadFilter();
        tPeak.type = 'peaking';
        tPeak.frequency.value = 1320;
        tPeak.Q.value = 1.4;
        tPeak.gain.value = 7.5;
        const tLp = this.ctx.createBiquadFilter();
        tLp.type = 'lowpass';
        tLp.frequency.value = 2800;
        const tOut = this.ctx.createGain();
        tOut.gain.value = 0.58;
        tShaper.connect(tPeak).connect(tLp).connect(tOut).connect(this.musicBus);
        this.toolBassBus = tShaper;
      }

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
    this.trackIndex = Math.floor(Math.random() * ROCK_TRACK_NAMES.length);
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
        const trackStepDurs = [0.165, 0.258, 0.214, 0.234, 0.228, 0.288, 0.176, 0.224];
        const trackStepCounts = [64, 64, 56, 64, 48, 64, 64, 64];
        const idx = this.trackIndex % trackStepDurs.length;
        const stepDur = trackStepDurs[idx];
        const totalSteps = trackStepCounts[idx];

        this.nextNoteTime += stepDur;
        this.musicStep = (this.musicStep + 1) % totalSteps;
        if (this.musicStep === 0) {
          this.loopsOnCurrentTrack++;
          if (this.loopsOnCurrentTrack >= 2) {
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
   * 8 Distinct Instrumental Heavy-Metal Arrangements (NO VOCALS!)
   * Inspired by Metallica, Tool (7/8), Radiohead (clean-to-fuzz alt-metal),
   * Anathema (12/8 atmospheric doom), Black Sabbath (tritone doom),
   * System of a Down (Drop-C Hijaz chaos), and Opeth (dark progressive metal).
   */
  private scheduleMetalBandStep(step: number, track: number, t: number): void {
    if (track === 0) {
      // =========================================================================
      // TRACK 0: متالیکا · شلاق آذرخش — 182 BPM E-Minor Thrash Assault
      // Razor-sharp palm-muted chromatic spider riff + double-kick + twin-guitar harmony!
      // =========================================================================
      const bar = Math.floor(step / 16);
      const beat = step % 8;
      const isFill = step >= 60;

      const riff64 = [
        // Bar 0: Iconic relentless chromatic thrash downpick (E - F - F# - G - F# - F - E)
        82.41, -82.41, -82.41, 87.31, -82.41, -82.41, 92.5, -82.41,
        98.0, -82.41, 92.5, -82.41, 87.31, -82.41, 82.41, -82.41,
        // Bar 1: Climbing thrash power-chord sequence (E -> G -> A -> Bb -> A -> G)
        82.41, -82.41, 98.0, -82.41, 110.0, -82.41, 116.54, 0,
        110.0, -110.0, 98.0, -98.0, 92.5, 87.31, 82.41, -82.41,
        // Bar 2: Thrash Chorus — Open ringing chords + blazing chug pedal
        65.41, -65.41, -65.41, 65.41, 73.42, -73.42, -73.42, 73.42,
        82.41, -82.41, -82.41, 98.0, 110.0, -110.0, 123.47, 0,
        // Bar 3: Machine-gun E5 turnaround
        87.31, -82.41, 92.5, -82.41, 98.0, -82.41, 116.54, 110.0,
        98.0, -82.41, 87.31, -82.41, 82.41, -82.41, 82.41, 0,
      ];
      // Dual harmonized minor-3rd twin-guitar lead (Bar 2-3)!
      const lead64 = [
        0, 0, 0, 0, 0, 0, 0, 0,
        0, 0, 0, 0, 329.63, 349.23, 369.99, 392.0,
        0, 0, 0, 0, 0, 0, 0, 0,
        440.0, 466.16, 440.0, 392.0, 369.99, 349.23, 329.63, 0,
        // Bar 2: Twin-guitar thrash harmony!
        523.25, 0, 587.33, 659.25, 587.33, 0, 523.25, 493.88,
        659.25, 0, 783.99, 0, 880.0, 0, 987.77, 0,
        // Bar 3: Screaming wah-solo finale
        1046.5, 987.77, 932.33, 880.0, 783.99, 739.99, 659.25, 587.33,
        659.25, 0, 783.99, 0, 659.25, 0, 0, 0,
      ];

      if (isFill) {
        const fillToms = [235, 190, 148, 102];
        this.playTom(t, fillToms[step - 60], 0.84);
        this.playMetalKick(t, 0.92);
      } else {
        // Thrash double-kick steamroller!
        if (beat === 0 || beat === 1 || beat === 3 || beat === 4 || beat === 5 || (bar >= 2 && beat === 7)) {
          this.playMetalKick(t, beat === 0 || beat === 4 ? 0.95 : 0.72);
        }
        if (beat === 2 || beat === 6) {
          this.playMetalSnare(t, 0.92);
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
        this.playDoubleTrackedPowerChord(t, freq, muted ? 0.14 : 0.34, muted, muted ? 0.74 : 0.92);
        this.playElectricBass(t, freq * 0.5, muted ? 0.15 : 0.32, 0.8);
      }

      const lead = lead64[step];
      if (lead > 0) {
        if (bar === 2) {
          // Iconic Metallica harmonized twin-guitar minor 3rd!
          this.playHarmonizedLead(t, lead, lead * 1.1892, 0.38, 0.44);
        } else if (bar === 3) {
          this.playWahLeadNote(t, lead, 0.36, 0.52);
        } else {
          this.playLeadGuitarNote(t, lead, 0.32, 0.46);
        }
      }
    } else if (track === 1) {
      // =========================================================================
      // TRACK 1: متالیکا · طوفان سیاه — 116 BPM Heavy Stomp (Sandman / Bell Tolls vibe)
      // Bar 0: Haunting clean delayed tritone arpeggio + war toms!
      // Bars 1–3: Explodes into crushing mid-tempo heavy chug + CryBaby wah-pedal solo!
      // =========================================================================
      const bar = Math.floor(step / 16);
      const beat = step % 8;
      const isFill = step >= 60;

      if (bar === 0) {
        // Bar 0: Signature haunting clean-delay tritone arpeggio (E - E4 - G4 - Bb4 - A4 - E4)
        const cleanArp16 = [
          164.81, 329.63, 392.0, 233.08, 220.0, 329.63, 392.0, 233.08,
          164.81, 329.63, 392.0, 233.08, 220.0, 196.0, 185.0, 164.81,
        ];
        const note = cleanArp16[step];
        this.playCleanArpNote(t, note, 0.65, 0.72);
        // Rolling menacing floor-tom build + dark low E bass drone
        if (step % 4 === 0) {
          this.playElectricBass(t, 41.2, 0.95, 0.72);
          this.playMetalKick(t, 0.85);
        }
        if (step >= 8) {
          this.playTom(t, step % 2 === 0 ? 112 : 94, 0.56 + (step - 8) * 0.03);
        }
        if (step === 15) {
          this.playMetalSnare(t, 0.95);
          this.playBronzeCrash(t, 0.42);
        }
      } else {
        // Bars 1–3: Massive mid-tempo heavy metal stomp!
        const heavyRiff48 = [
          // Bar 1: Crushing stomp (E -> G -> F# -> E chug-chug)
          82.41, 0, -82.41, 98.0, 92.5, 0, 82.41, -82.41,
          82.41, 0, 116.54, 110.0, 98.0, 0, 92.5, 82.41,
          // Bar 2: Heavy stadium chorus (F# -> G -> A -> B -> E)
          92.5, 0, 98.0, 0, 110.0, -110.0, 123.47, 0,
          82.41, -82.41, 82.41, 0, 116.54, 110.0, 98.0, 0,
          // Bar 3: Half-time menacing breakdown
          82.41, 0, -82.41, -82.41, 116.54, 0, 110.0, 0,
          98.0, 0, 92.5, 0, 82.41, -82.41, 82.41, 0,
        ];
        const wahLead48 = [
          0, 0, 0, 0, 329.63, 0, 392.0, 440.0,
          466.16, 440.0, 392.0, 0, 329.63, 0, 0, 0,
          // Bar 2-3: Screaming CryBaby Wah-Pedal Solo!
          659.25, 0, 587.33, 523.25, 587.33, 659.25, 783.99, 0,
          659.25, 0, 587.33, 466.16, 440.0, 392.0, 329.63, 0,
          783.99, 0, 698.46, 659.25, 587.33, 0, 466.16, 440.0,
          392.0, 0, 440.0, 0, 659.25, 0, 0, 0,
        ];

        const idx = step - 16;
        if (isFill) {
          this.playTom(t, [175, 142, 115, 88][step - 60], 0.88);
          this.playMetalKick(t, 0.96);
        } else {
          if (beat === 0 || beat === 3 || beat === 4) {
            this.playMetalKick(t, 0.98);
          }
          if (beat === 2 || beat === 6) {
            this.playMetalSnare(t, 0.94);
          }
          if (step % 8 === 0) {
            this.playBronzeCrash(t, 0.38);
          } else {
            this.playBronzeHiHat(t, 0.22, beat === 5 || beat === 7);
          }
        }

        const r = heavyRiff48[idx];
        if (r !== 0) {
          const muted = r < 0;
          const freq = Math.abs(r);
          this.playDoubleTrackedPowerChord(t, freq, muted ? 0.24 : 0.62, muted, muted ? 0.72 : 0.96);
          this.playElectricBass(t, freq * 0.5, muted ? 0.24 : 0.58, 0.88);
        }

        const lead = wahLead48[idx];
        if (lead > 0) {
          this.playWahLeadNote(t, lead, 0.58, 0.58);
        }
      }
    } else if (track === 2) {
      // =========================================================================
      // TRACK 2: توول · مارپیچ ۷/۸ — TRUE 7/8 POLYMETRIC PROG-METAL (56 steps = 8 x 7)
      // Prominent Justin Chancellor growling bass + Danny Carey tribal tom polyrhythms
      // exploding into massive Drop-D syncopated spiral riffs!
      // =========================================================================
      const bar7 = Math.floor(step / 7); // 0..7 (8 bars of 7/8!)
      const beat7 = step % 7; // 0, 1, 2, 3, 4, 5, 6 (grouped 2 + 2 + 3 or 3 + 2 + 2)
      const isHeavyHalf = bar7 >= 4; // Bars 0-3: hypnotic bass+tribal build; Bars 4-7: crushing Drop-D eruption!

      // Iconic hypnotic D-minor / Phrygian 7/8 Tool bass ostinato (each bar = 7 eighth notes)
      const bassBarA = [73.42, 0, 87.31, 98.0, 110.0, 87.31, 82.41]; // D - F G A F E
      const bassBarB = [73.42, 82.41, 87.31, 0, 116.54, 110.0, 98.0]; // D E F - Bb A G
      const bassBarC = [73.42, 0, 110.0, 98.0, 87.31, 82.41, 65.41]; // D - A G F E C
      const bassBarD = [73.42, 73.42, 87.31, 98.0, 110.0, 116.54, 110.0]; // D D F G A Bb A
      const bassBars = [bassBarA, bassBarB, bassBarA, bassBarC, bassBarA, bassBarB, bassBarD, bassBarC];
      const bassFreq = bassBars[bar7][beat7];

      // Always drive with prominent growling Tool prog-bass!
      if (bassFreq > 0) {
        this.playToolBassNote(t, bassFreq, 0.34, isHeavyHalf ? 0.88 : 0.96);
      }

      // Danny Carey Polymetric Tribal Drum Kit in 7/8!
      if (bar7 === 7 && beat7 >= 4) {
        // Polyrhythmic 7/8 tom fill into loop reset
        const tomPitches = [220, 165, 118];
        this.playTom(t, tomPitches[beat7 - 4], 0.86);
        if (beat7 === 4 || beat7 === 6) this.playMetalKick(t, 0.92);
      } else if (!isHeavyHalf) {
        // Bars 0–3: Hypnotic tribal toms, rim-clicks & syncopated kick (2+2+3 pulse)
        if (beat7 === 0 || beat7 === 4) this.playMetalKick(t, 0.84);
        if (beat7 === 2) this.playRimClick(t, 0.64);
        if (beat7 === 5) this.playGhostSnare(t, 0.48);
        if (beat7 === 1 || beat7 === 3 || beat7 === 6) {
          this.playTom(t, beat7 === 1 ? 195 : beat7 === 3 ? 142 : 98, 0.66);
        }
        if (beat7 === 0 && bar7 % 2 === 0) {
          this.playRideBell(t, 0.42);
        } else {
          this.playBronzeHiHat(t, 0.14, beat7 === 6);
        }
      } else {
        // Bars 4–7: Heavy 7/8 Prog-Metal Explosion!
        if (beat7 === 0 || beat7 === 2 || beat7 === 4 || beat7 === 6) {
          this.playMetalKick(t, beat7 === 0 || beat7 === 4 ? 0.98 : 0.78);
        }
        if (beat7 === 3 || (bar7 % 2 === 1 && beat7 === 5)) {
          this.playMetalSnare(t, 0.92);
        }
        if (beat7 === 1 || beat7 === 5) {
          this.playTom(t, beat7 === 1 ? 156 : 104, 0.68);
        }
        if (beat7 === 0) {
          this.playBronzeCrash(t, 0.36);
        } else {
          this.playRideBell(t, beat7 % 2 === 0 ? 0.34 : 0.2);
        }
      }

      if (!isHeavyHalf) {
        // Bars 0–3: Eerie delayed clean guitar harmonics & dark suspended swells
        const cleanHarmonics = [293.66, 0, 440.0, 0, 523.25, 0, 329.63];
        const ch = cleanHarmonics[beat7];
        if (ch > 0 && (bar7 >= 1 || beat7 === 0 || beat7 === 4)) {
          this.playCleanArpNote(t, ch, 0.72, 0.56);
        }
        if (beat7 === 0 && bar7 % 2 === 0) {
          this.playDarkPadChord(t, [146.83, 220.0, 261.63], 1.5, 0.22, 'strings');
        }
      } else {
        // Bars 4–7: Crushing Drop-D Heavy Syncopated Guitar Chugs locked to the 7/8 spiral!
        const heavyChug = beat7 === 0 || beat7 === 2 || beat7 === 4 || beat7 === 5;
        if (heavyChug && bassFreq > 0) {
          const muted = beat7 === 2 || beat7 === 5;
          this.playDoubleTrackedPowerChord(t, bassFreq, muted ? 0.19 : 0.44, muted, muted ? 0.76 : 0.96);
        }
        // Dark modal soaring Tool guitar lead on bars 6-7
        if (bar7 >= 6) {
          const modalLead = bar7 === 6
            ? [587.33, 0, 698.46, 659.25, 587.33, 523.25, 440.0]
            : [466.16, 0, 440.0, 392.0, 349.23, 329.63, 293.66];
          const ml = modalLead[beat7];
          if (ml > 0) {
            this.playWahLeadNote(t, ml, 0.46, 0.48);
          }
        }
      }
    } else if (track === 3) {
      // =========================================================================
      // TRACK 3: رادیوهد · پارانوید متال — 128 BPM Heavy Alt-Metal Remake
      // Bars 0–1: Eerie Radiohead clean chorus chromatic descent + dark Rhodes chimes!
      // Bars 2–3: Sudden violent explosion into thick Big-Muff Fuzz alt-metal chords!
      // =========================================================================
      const bar = Math.floor(step / 16);
      const beat = step % 8;
      const isFuzzExplosion = bar >= 2;
      const isFill = step >= 60;

      if (!isFuzzExplosion) {
        // Bars 0–1: Signature brooding C-minor chromatic descent (Cm -> Cm/B -> Cm/Bb -> A -> Ab -> G7)
        const cleanArp32 = [
          // Bar 0: Cm -> G/B -> Bb -> A half-dim
          261.63, 311.13, 392.0, 523.25, 246.94, 311.13, 392.0, 493.88,
          233.08, 311.13, 392.0, 466.16, 220.0, 311.13, 369.99, 440.0,
          // Bar 1: Abmaj7 -> G7b9 -> Cm -> tension climb!
          207.65, 261.63, 311.13, 392.0, 196.0, 246.94, 311.13, 392.0,
          261.63, 311.13, 392.0, 466.16, 493.88, 523.25, 587.33, 622.25,
        ];
        this.playCleanArpNote(t, cleanArp32[step], 0.56, 0.7);

        // Haunting dark electric Rhodes chord swells on chord changes
        if (step % 4 === 0) {
          const padRoots = [
            [130.81, 155.56, 196.0], // Cm
            [123.47, 155.56, 196.0], // Cm/B
            [116.54, 155.56, 196.0], // Cm/Bb
            [110.0, 155.56, 185.0], // Adim
            [103.83, 130.81, 155.56], // Ab
            [98.0, 123.47, 155.56], // G+
            [130.81, 155.56, 196.0], // Cm
            [98.0, 146.83, 185.0], // G7tension
          ];
          const chord = padRoots[Math.floor(step / 4)];
          this.playDarkPadChord(t, chord, 0.96, 0.34, 'rhodes');
          this.playElectricBass(t, chord[0] * 0.5, 0.85, 0.7);
        }

        // Crisp Phil Selway alt-rock groove (tight kick + rim/ghost snare + crisp hats)
        if (beat === 0 || beat === 3 || beat === 5) this.playMetalKick(t, 0.72);
        if (beat === 2 || beat === 6) this.playRimClick(t, 0.58);
        if (beat === 7) this.playGhostSnare(t, 0.42);
        this.playBronzeHiHat(t, beat % 2 === 0 ? 0.17 : 0.1, beat === 7);

        // Dramatic snare crescendo into the fuzz wall!
        if (step >= 28) {
          this.playMetalSnare(t, 0.55 + (step - 28) * 0.12);
          if (step === 31) this.playBronzeCrash(t, 0.45);
        }
      } else {
        // Bars 2–3: Explosive Paranoid-Android / Just Fuzz Alt-Metal Wall!
        const fuzzRiff32 = [
          // Bar 2: Huge chromatic angular alt-metal crunch
          65.41, 0, 65.41, 77.78, 92.5, 0, 98.0, 77.78,
          103.83, 0, 98.0, 0, 92.5, 77.78, 73.42, 65.41,
          // Bar 3: Crushing syncopated fuzz climax
          65.41, 65.41, 0, 98.0, 103.83, 0, 98.0, 92.5,
          77.78, 0, 73.42, 0, 98.0, 92.5, 77.78, 0,
        ];
        const angularLead32 = [
          523.25, 0, 622.25, 739.99, 783.99, 0, 622.25, 523.25,
          830.61, 783.99, 739.99, 622.25, 587.33, 0, 523.25, 0,
          1046.5, 0, 932.33, 830.61, 783.99, 739.99, 622.25, 523.25,
          783.99, 0, 739.99, 622.25, 523.25, 0, 0, 0,
        ];
        const idx = step - 32;

        if (isFill) {
          this.playMetalSnare(t, 0.88);
          this.playTom(t, [190, 150, 118, 90][step - 60], 0.84);
          this.playMetalKick(t, 0.94);
        } else {
          if (beat === 0 || beat === 2 || beat === 3 || beat === 5) this.playMetalKick(t, 0.95);
          if (beat === 2 || beat === 6) this.playMetalSnare(t, 0.92);
          if (step % 8 === 0 || beat === 4) {
            this.playBronzeCrash(t, 0.38);
          } else {
            this.playBronzeHiHat(t, 0.22, true);
          }
        }

        const f = fuzzRiff32[idx];
        if (f > 0) {
          this.playFuzzPowerChord(t, f, 0.56, 0.96);
          this.playDoubleTrackedPowerChord(t, f, 0.44, false, 0.58);
          this.playElectricBass(t, f * 0.5, 0.54, 0.9);
        }
        const al = angularLead32[idx];
        if (al > 0) {
          this.playLeadGuitarNote(t, al, 0.48, 0.54);
        }
      }
    } else if (track === 4) {
      // =========================================================================
      // TRACK 4: آناتما · غروب جاودان — SLOW 12/8 ATMOSPHERIC DOOM METAL (48 steps = 4 x 12)
      // Bars 0–1: Deeply emotional delayed clean arpeggios + dark melancholic piano/strings!
      // Bars 2–3: Towering, devastating slow heavy doom-metal fuzz chords + weeping lead!
      // =========================================================================
      const bar12 = Math.floor(step / 12); // 0, 1, 2, 3
      const beat12 = step % 12; // 0..11 (4 triplet groups: 0-1-2, 3-4-5, 6-7-8, 9-10-11)
      const isDoomDrop = bar12 >= 2;
      const isFill = step >= 45;

      if (!isDoomDrop) {
        // Bars 0–1: Emotional 12/8 atmospheric clean picking (Am -> Fmaj7 -> Dm -> E7)
        const arp24 = [
          // Bar 0: Am (0..5) -> Fmaj7 (6..11)
          220.0, 261.63, 329.63, 440.0, 329.63, 261.63,
          174.61, 220.0, 261.63, 329.63, 261.63, 220.0,
          // Bar 1: Dm9 (0..5) -> Em/E (6..11)
          146.83, 220.0, 261.63, 329.63, 293.66, 220.0,
          164.81, 207.65, 246.94, 329.63, 246.94, 207.65,
        ];
        this.playCleanArpNote(t, arp24[step], 0.85, 0.74);

        // Lush dark melancholic string & Rhodes pad chords every 6 eighth notes!
        if (beat12 === 0 || beat12 === 6) {
          const chords = [
            [110.0, 130.81, 164.81, 220.0], // Am
            [87.31, 130.81, 164.81, 220.0], // Fmaj7
            [73.42, 110.0, 146.83, 174.61], // Dm
            [82.41, 123.47, 164.81, 207.65], // E
          ];
          const ch = chords[bar12 * 2 + (beat12 === 6 ? 1 : 0)];
          this.playDarkPadChord(t, ch, 1.48, 0.36, 'strings');
          this.playDarkPadChord(t, ch.slice(1), 1.2, 0.24, 'rhodes');
          this.playElectricBass(t, ch[0] * 0.5, 1.35, 0.74);
        }

        // Slow dramatic 12/8 atmospheric pulse
        if (beat12 === 0 || beat12 === 8) this.playMetalKick(t, 0.76);
        if (beat12 === 6) this.playGhostSnare(t, 0.56);
        if (beat12 % 3 === 0) this.playRideBell(t, 0.26);
        if (step === 23) {
          this.playMetalSnare(t, 0.92);
          this.playBronzeCrash(t, 0.44);
        }
      } else {
        // Bars 2–3: Towering Anathema Slow-Heavy Doom Metal Climax!
        const doomRoots = [110.0, 87.31, 73.42, 82.41]; // A5 -> F5 -> D5 -> E5
        const chordIdx = (bar12 - 2) * 2 + (beat12 >= 6 ? 1 : 0);
        const root = doomRoots[chordIdx];

        if (isFill) {
          this.playTom(t, [160, 125, 90][step - 45], 0.9);
          this.playMetalKick(t, 0.96);
        } else {
          // Colossal slow 12/8 doom drums!
          if (beat12 === 0 || beat12 === 2 || beat12 === 6 || beat12 === 8) {
            this.playMetalKick(t, 0.98);
          }
          if (beat12 === 3 || beat12 === 9) {
            this.playMetalSnare(t, 0.96);
          }
          if (beat12 === 0 || beat12 === 6) {
            this.playBronzeCrash(t, 0.42);
          } else if (beat12 % 3 === 0) {
            this.playRideBell(t, 0.34);
          }
        }

        // Monolithic sustained fuzz + tube doom chords on heavy downbeats!
        if (beat12 === 0 || beat12 === 6 || beat12 === 11) {
          const isPickup = beat12 === 11;
          const dur = isPickup ? 0.26 : 1.32;
          this.playFuzzPowerChord(t, root, dur, isPickup ? 0.72 : 0.96);
          this.playDoubleTrackedPowerChord(t, root, dur, false, isPickup ? 0.56 : 0.84);
          this.playElectricBass(t, root * 0.5, dur, 0.92);
        }
        // Keep dark cathedral strings soaring behind the doom guitars!
        if (beat12 === 0 || beat12 === 6) {
          this.playDarkPadChord(t, [root, root * 1.1892, root * 1.5], 1.4, 0.28, 'strings');
        }

        // Weeping, soaring sustained emotional doom lead melody (24 steps)
        const weepLead24 = [
          // Bar 2 (Am -> F)
          659.25, 0, 0, 587.33, 0, 523.25,
          440.0, 0, 0, 523.25, 0, 659.25,
          // Bar 3 (Dm -> E)
          587.33, 0, 0, 523.25, 0, 440.0,
          415.3, 0, 0, 493.88, 0, 440.0,
        ];
        const wl = weepLead24[step - 24];
        if (wl > 0) {
          this.playLeadGuitarNote(t, wl, 0.88, 0.62);
        }
      }
    } else if (track === 5) {
      // =========================================================================
      // TRACK 5: بلک سبث · سایه آهنین — 104 BPM Slow Sludgy Tritone Doom (B-Minor)
      // Thick woolly fuzz + tube riffing, Bill Ward heavy tom-stomp, cathedral organ & blues wah solo!
      // =========================================================================
      const bar = Math.floor(step / 16);
      const beat = step % 8;
      const isFill = step >= 60;

      // Iconic slow doom tritone riff (B - D - E - F - E - D - B)
      const doomRiff64 = [
        // Bar 0: Iron-Man / Black Sabbath monolithic riff
        61.74, 0, 73.42, 0, 73.42, 0, 82.41, 82.41,
        98.0, 92.5, 98.0, 92.5, 73.42, 0, 82.41, 0,
        // Bar 1: Heavy doom answer with tritone menace (B -> F -> E -> D)
        61.74, 0, -61.74, 61.74, 87.31, 0, 82.41, 0,
        73.42, 0, 61.74, -61.74, 87.31, 82.41, 73.42, 0,
        // Bar 2: War-Pigs heavy halftime power-chord stomp
        61.74, 0, 0, 82.41, 61.74, 0, 0, 87.31,
        98.0, 0, 92.5, 0, 82.41, 0, 73.42, 0,
        // Bar 3: Crushing blues-doom turnaround
        61.74, -61.74, 73.42, 0, 82.41, 87.31, 82.41, 73.42,
        61.74, 0, 87.31, 0, 82.41, 73.42, 61.74, 0,
      ];
      const iommiLead64 = [
        0, 0, 0, 0, 0, 0, 0, 0,
        0, 0, 0, 0, 246.94, 293.66, 329.63, 0,
        0, 0, 0, 0, 349.23, 329.63, 293.66, 0,
        246.94, 0, 293.66, 329.63, 349.23, 329.63, 293.66, 0,
        // Bars 2–3: Fiery Tony Iommi blues-pentatonic wah-pedal solo!
        493.88, 0, 587.33, 659.25, 698.46, 659.25, 587.33, 0,
        493.88, 587.33, 659.25, 698.46, 739.99, 0, 659.25, 0,
        698.46, 659.25, 587.33, 493.88, 440.0, 493.88, 587.33, 0,
        659.25, 0, 587.33, 0, 493.88, 0, 0, 0,
      ];

      // Ominous dark Hammond organ drone on bar downbeats
      if (step % 16 === 0) {
        this.playDarkPadChord(t, [123.47, 174.61, 246.94], 2.2, 0.24, 'organ');
      }

      if (isFill) {
        this.playTom(t, [170, 136, 108, 82][step - 60], 0.92);
        this.playMetalKick(t, 0.98);
      } else {
        // Heavy Bill Ward swing-doom groove!
        if (beat === 0 || beat === 3 || beat === 4) this.playMetalKick(t, 0.98);
        if (beat === 2 || beat === 6) this.playMetalSnare(t, 0.94);
        if (beat === 5 || beat === 7) this.playTom(t, beat === 5 ? 128 : 96, 0.52);
        if (step % 8 === 0) {
          this.playBronzeCrash(t, 0.4);
        } else {
          this.playRideBell(t, beat % 2 === 0 ? 0.3 : 0.16);
        }
      }

      const r = doomRiff64[step];
      if (r !== 0) {
        const muted = r < 0;
        const freq = Math.abs(r);
        this.playFuzzPowerChord(t, freq, muted ? 0.24 : 0.72, muted ? 0.68 : 0.92);
        this.playDoubleTrackedPowerChord(t, freq, muted ? 0.22 : 0.65, muted, muted ? 0.6 : 0.74);
        this.playElectricBass(t, freq * 0.5, muted ? 0.24 : 0.68, 0.92);
      }

      const lead = iommiLead64[step];
      if (lead > 0) {
        this.playWahLeadNote(t, lead, 0.62, 0.56);
      }
    } else if (track === 6) {
      // =========================================================================
      // TRACK 6: سیستم آو ا داون · شورش — 170 BPM Drop-C Hijaz / Armenian Metal Chaos!
      // Bar 0: Hyper-fast staccato Phrygian-Dominant (C-Db-E-F-G-Ab) chug!
      // Bar 1: Sudden hypnotic clean Eastern halftime breakdown!
      // Bars 2–3: Explosive chaotic double-time assault with harmonized Hijaz lead!
      // =========================================================================
      const bar = Math.floor(step / 16);
      const beat = step % 8;
      const isFill = step >= 60;

      if (bar === 1) {
        // Bar 1: Signature SOAD sudden dramatic clean Eastern/Armenian arpeggio breakdown!
        const hijazArp16 = [
          261.63, 277.18, 329.63, 349.23, 392.0, 349.23, 329.63, 277.18,
          261.63, 329.63, 392.0, 415.3, 392.0, 349.23, 329.63, 277.18,
        ];
        this.playCleanArpNote(t, hijazArp16[step - 16], 0.48, 0.76);
        if (step === 16 || step === 24) {
          this.playElectricBass(t, 65.41, 0.95, 0.75);
          this.playMetalKick(t, 0.88);
        }
        if (step === 20 || step === 28) this.playRimClick(t, 0.62);
        if (step >= 30) {
          this.playMetalSnare(t, 0.92);
          this.playMetalKick(t, 0.94);
        }
      } else {
        // Bars 0, 2, 3: Blistering Drop-C Phrygian Dominant staccato metal!
        const hijazRiff = [
          // Bar 0
          65.41, -65.41, 69.3, -65.41, 82.41, -65.41, 87.31, 69.3,
          65.41, -65.41, 98.0, 103.83, 98.0, 87.31, 82.41, 69.3,
          // Bar 1 placeholder (unused)
          0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
          // Bar 2: Chaotic Drop-C Bounce Chorus
          65.41, 0, 69.3, 82.41, 87.31, 0, 103.83, 98.0,
          87.31, 82.41, 69.3, 65.41, 98.0, 0, 103.83, 98.0,
          // Bar 3: Frantic Staccato Finale
          65.41, -65.41, -65.41, 82.41, 69.3, -65.41, -65.41, 87.31,
          98.0, 103.83, 98.0, 87.31, 82.41, 69.3, 65.41, 0,
        ];
        const hijazLead = [
          // Bar 0 subtle accent
          0, 0, 0, 0, 0, 0, 0, 0,
          523.25, 554.37, 659.25, 698.46, 659.25, 554.37, 523.25, 0,
          // Bar 1 unused
          0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
          // Bar 2-3: Frantic Hijaz tremolo shredding!
          523.25, 554.37, 659.25, 698.46, 783.99, 830.61, 783.99, 698.46,
          659.25, 554.37, 523.25, 554.37, 659.25, 698.46, 783.99, 0,
          830.61, 783.99, 698.46, 659.25, 554.37, 523.25, 659.25, 698.46,
          783.99, 0, 830.61, 0, 1046.5, 0, 0, 0,
        ];

        if (isFill) {
          this.playTom(t, [245, 200, 155, 105][step - 60], 0.88);
          this.playMetalSnare(t, 0.84);
          this.playMetalKick(t, 0.94);
        } else {
          // Hyper-fast polka-thrash & blast-beat syncopation!
          if (beat === 0 || beat === 2 || beat === 4 || beat === 5 || (bar >= 2 && beat === 7)) {
            this.playMetalKick(t, 0.94);
          }
          if (beat === 1 || beat === 3 || beat === 6) {
            this.playMetalSnare(t, beat === 3 ? 0.94 : 0.78);
          }
          if (step % 8 === 0) {
            this.playBronzeCrash(t, 0.36);
          } else {
            this.playBronzeHiHat(t, 0.2, beat === 7);
          }
        }

        const r = hijazRiff[step];
        if (r !== 0) {
          const muted = r < 0;
          const freq = Math.abs(r);
          this.playDoubleTrackedPowerChord(t, freq, muted ? 0.14 : 0.34, muted, muted ? 0.78 : 0.94);
          this.playToolBassNote(t, freq * 0.5, muted ? 0.15 : 0.32, 0.82);
        }

        const hl = hijazLead[step];
        if (hl > 0) {
          this.playLeadGuitarNote(t, hl, 0.3, 0.52);
        }
      }
    } else {
      // =========================================================================
      // TRACK 7: اپث · تاریکی جنگل — 134 BPM Dark Progressive Metal (D-Harmonic Minor)
      // Bar 0: Haunted fingerpicked clean acoustic/dark arpeggio + eerie forest strings!
      // Bars 1–3: Violent explosion into dark progressive syncopated metal & twin-guitar harmony!
      // =========================================================================
      const bar = Math.floor(step / 16);
      const beat = step % 8;
      const isFill = step >= 60;

      if (bar === 0) {
        // Bar 0: Classic Mikael Åkerfeldt haunted clean-guitar passage (Dm -> Bbmaj7 -> Gm -> A7b9)
        const darkClean16 = [
          146.83, 220.0, 293.66, 349.23, 233.08, 293.66, 349.23, 440.0,
          196.0, 233.08, 293.66, 349.23, 220.0, 277.18, 329.63, 466.16,
        ];
        this.playCleanArpNote(t, darkClean16[step], 0.76, 0.76);
        if (step % 4 === 0) {
          const pads = [
            [146.83, 174.61, 220.0],
            [116.54, 174.61, 220.0],
            [98.0, 146.83, 174.61],
            [110.0, 138.59, 174.61],
          ];
          this.playDarkPadChord(t, pads[step / 4], 1.1, 0.32, 'strings');
          this.playElectricBass(t, pads[step / 4][0] * 0.5, 0.95, 0.68);
        }
        if (step === 14 || step === 15) {
          this.playTom(t, step === 14 ? 145 : 96, 0.85);
          this.playMetalKick(t, 0.95);
        }
      } else {
        // Bars 1–3: Crushing Opeth Dark Progressive Metal!
        const opethRiff48 = [
          // Bar 1: Angular D-harmonic minor dark prog riff (D -> F -> E -> C# -> D -> Bb -> A)
          73.42, -73.42, 87.31, 82.41, 69.3, -69.3, 73.42, 0,
          116.54, -116.54, 110.0, 87.31, 82.41, 69.3, 73.42, -73.42,
          // Bar 2: Syncopated Dark Forest March
          73.42, 0, -73.42, 116.54, 110.0, 0, 98.0, 87.31,
          82.41, -82.41, 69.3, 0, 73.42, -73.42, 87.31, 110.0,
          // Bar 3: Heavy Progressive Climax
          116.54, 0, 110.0, -110.0, 98.0, 0, 87.31, 82.41,
          69.3, 0, 73.42, -73.42, 110.0, 87.31, 73.42, 0,
        ];
        const opethLead48 = [
          0, 0, 0, 0, 277.18, 293.66, 349.23, 0,
          466.16, 440.0, 349.23, 329.63, 277.18, 0, 293.66, 0,
          // Bars 2–3: Melancholic harmonized dark harmonic-minor twin-guitar melody!
          587.33, 0, 698.46, 659.25, 554.37, 0, 587.33, 466.16,
          440.0, 0, 554.37, 587.33, 698.46, 0, 880.0, 0,
          932.33, 880.0, 698.46, 659.25, 587.33, 554.37, 466.16, 440.0,
          554.37, 0, 659.25, 0, 587.33, 0, 0, 0,
        ];
        const idx = step - 16;

        if (isFill) {
          this.playTom(t, [215, 172, 134, 94][step - 60], 0.88);
          this.playMetalKick(t, 0.94);
        } else {
          if (beat === 0 || beat === 1 || beat === 3 || beat === 4 || (bar === 3 && beat === 5)) {
            this.playMetalKick(t, beat === 0 || beat === 4 ? 0.96 : 0.78);
          }
          if (beat === 2 || beat === 6) {
            this.playMetalSnare(t, 0.9);
          }
          if (step % 8 === 0) {
            this.playBronzeCrash(t, 0.38);
          } else {
            this.playRideBell(t, beat % 2 === 0 ? 0.28 : 0.16);
          }
        }

        const r = opethRiff48[idx];
        if (r !== 0) {
          const muted = r < 0;
          const freq = Math.abs(r);
          this.playDoubleTrackedPowerChord(t, freq, muted ? 0.2 : 0.48, muted, muted ? 0.72 : 0.94);
          this.playToolBassNote(t, freq * 0.5, muted ? 0.22 : 0.46, 0.84);
        }

        const ol = opethLead48[idx];
        if (ol > 0) {
          if (bar >= 2) {
            this.playHarmonizedLead(t, ol, ol * 1.1892, 0.52, 0.44);
          } else {
            this.playLeadGuitarNote(t, ol, 0.48, 0.5);
          }
        }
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
   * Shimmering Stereo Clean Electric Guitar Arpeggio Note (Metallica clean, Radiohead, Anathema, Opeth)
   */
  private playCleanArpNote(t: number, freq: number, dur: number, vol: number): void {
    if (!this.ctx || !this.cleanDelayBus) return;
    const buf = this.getPluckedBuffer(freq, dur + 0.12, 'lead');
    if (!buf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    // Subtle shimmer chorus detune layer
    const src2 = this.ctx.createBufferSource();
    src2.buffer = buf;
    src2.detune.value = 9;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol * 0.58, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur + 0.1);

    src.connect(g);
    src2.connect(g);
    g.connect(this.cleanDelayBus);
    src.start(t);
    src2.start(t + 0.004);
  }

  /**
   * Woolly Sub-Heavy Big-Muff Fuzz Power Chord (Radiohead explosive chorus, Anathema doom, Black Sabbath)
   */
  private playFuzzPowerChord(t: number, rootFreq: number, dur: number, vol: number): void {
    if (!this.ctx || !this.fuzzAmp) return;
    const notes = [
      { freq: rootFreq, gain: vol * 0.58 },
      { freq: rootFreq * 1.4983, gain: vol * 0.42 },
      { freq: rootFreq * 2.0, gain: vol * 0.28 },
    ];
    for (let i = 0; i < notes.length; i++) {
      const n = notes[i];
      const buf = this.getPluckedBuffer(n.freq, dur + 0.1, 'open');
      if (!buf) continue;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.detune.value = i === 1 ? -5 : 4;
      const g = this.ctx.createGain();
      const startT = t + i * 0.003;
      g.gain.setValueAtTime(n.gain, startT);
      g.gain.exponentialRampToValueAtTime(0.001, startT + dur + 0.08);
      src.connect(g).connect(this.fuzzAmp);
      src.start(startT);
    }
  }

  /**
   * Justin Chancellor Picked Prog-Metal Growl Bass (Tool 7/8 & Opeth/SOAD punch!)
   */
  private playToolBassNote(t: number, freq: number, dur: number, vol: number): void {
    if (!this.ctx || !this.toolBassBus || !this.bassBus) return;
    const buf = this.getPluckedBuffer(freq, dur + 0.08, 'bass');
    if (buf) {
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(vol * 0.85, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur + 0.06);
      src.connect(g).connect(this.toolBassBus);
      src.start(t);
    }
    // Deep tight low-end lock
    const sub = this.ctx.createOscillator();
    const sg = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(freq, t);
    sg.gain.setValueAtTime(0.001, t);
    sg.gain.linearRampToValueAtTime(vol * 0.38, t + 0.008);
    sg.gain.exponentialRampToValueAtTime(0.001, t + dur);
    sub.connect(sg).connect(this.bassBus);
    sub.start(t);
    sub.stop(t + dur + 0.02);
  }

  /**
   * CryBaby Wah-Pedal Swept Lead Guitar (Metallica solos, Black Sabbath Tony Iommi, Tool modal lead)
   */
  private playWahLeadNote(t: number, freq: number, dur: number, vol: number): void {
    if (!this.ctx || !this.leadAmp) return;
    const buf = this.getPluckedBuffer(freq, dur + 0.1, 'lead');
    if (!buf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const wah = this.ctx.createBiquadFilter();
    wah.type = 'bandpass';
    wah.Q.value = 3.2;
    wah.frequency.setValueAtTime(460, t);
    wah.frequency.exponentialRampToValueAtTime(2150, t + Math.min(0.16, dur * 0.45));
    wah.frequency.exponentialRampToValueAtTime(680, t + dur);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol * 1.45, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur + 0.08);

    src.connect(wah).connect(g).connect(this.leadAmp);
    src.start(t);
  }

  /**
   * Dual Harmonized Twin-Guitar Lead (Metallica / Opeth signature minor-3rd harmony!)
   */
  private playHarmonizedLead(t: number, f1: number, f2: number, dur: number, vol: number): void {
    this.playLeadGuitarNote(t, f1, dur, vol);
    this.playLeadGuitarNote(t + 0.008, f2, dur, vol * 0.82);
  }

  /**
   * Atmospheric Dark Minor Rhodes / Strings / Cathedral Organ Pad Chord (NO VOCALS!)
   */
  private playDarkPadChord(
    t: number,
    freqs: number[],
    dur: number,
    vol: number,
    timbre: 'rhodes' | 'strings' | 'organ'
  ): void {
    if (!this.ctx || !this.musicBus) return;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = timbre === 'rhodes' ? 1850 : timbre === 'organ' ? 1400 : 1600;
    const outG = this.ctx.createGain();
    const atk = timbre === 'rhodes' ? 0.015 : 0.16;
    outG.gain.setValueAtTime(0.001, t);
    outG.gain.linearRampToValueAtTime(vol, t + atk);
    outG.gain.exponentialRampToValueAtTime(0.001, t + dur);
    lp.connect(outG).connect(this.musicBus);

    for (let i = 0; i < freqs.length; i++) {
      const f = freqs[i];
      const osc = this.ctx.createOscillator();
      osc.type = timbre === 'rhodes' ? 'triangle' : timbre === 'organ' ? 'sawtooth' : 'sawtooth';
      osc.frequency.setValueAtTime(f, t);
      osc.detune.value = (i % 2 === 0 ? -6 : 6) + (timbre === 'strings' ? 4 : 0);
      const ng = this.ctx.createGain();
      ng.gain.value = 1 / Math.max(2, freqs.length);
      osc.connect(ng).connect(lp);
      osc.start(t);
      osc.stop(t + dur + 0.03);
    }
  }

  /**
   * Metallic Ride Cymbal Bell Ping (Tool 7/8, Anathema 12/8, Black Sabbath, Opeth!)
   */
  private playRideBell(t: number, vol: number): void {
    if (!this.ctx || !this.drumBus) return;
    const dur = 0.28;
    const bellFreqs = [2280, 3490, 5120];
    for (let i = 0; i < bellFreqs.length; i++) {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = i === 0 ? 'triangle' : 'sine';
      o.frequency.setValueAtTime(bellFreqs[i], t);
      g.gain.setValueAtTime(vol * (0.28 / (i + 1)), t);
      g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
      o.connect(g).connect(this.drumBus);
      o.start(t);
      o.stop(t + dur + 0.01);
    }
  }

  /**
   * Soft Snare Ghost Note (Radiohead & Tool groove dynamics!)
   */
  private playGhostSnare(t: number, vol: number): void {
    if (!this.ctx || !this.drumBus || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2200;
    bp.Q.value = 1.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol * 0.34, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.065);
    src.connect(bp).connect(g).connect(this.drumBus);
    src.start(t);
    src.stop(t + 0.075);
  }

  /**
   * Woody Snare Rim-Click / Cross-Stick (Tool tribal 7/8, Radiohead eerie verse, SOAD clean breakdown!)
   */
  private playRimClick(t: number, vol: number): void {
    if (!this.ctx || !this.drumBus) return;
    const o = this.ctx.createOscillator();
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1580;
    bp.Q.value = 4.5;
    const g = this.ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(1480, t);
    o.frequency.exponentialRampToValueAtTime(520, t + 0.025);
    g.gain.setValueAtTime(vol * 0.52, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
    o.connect(bp).connect(g).connect(this.drumBus);
    o.start(t);
    o.stop(t + 0.055);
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

      if (this.vibrationEnabled) {
        this.hapticImpact(70, 180);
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

  /** Native Android hardware vibration first, with Web Vibration API fallback */
  public hapticImpact(durationMs = 35, amplitude = 175): void {
    if (!this.vibrationEnabled || typeof window === 'undefined') return;
    const nativeApp = (
      window as unknown as {
        NativeApp?: { hapticImpact?: (ms: number, amp: number) => void };
      }
    ).NativeApp;
    if (nativeApp && typeof nativeApp.hapticImpact === 'function') {
      try {
        nativeApp.hapticImpact(durationMs, amplitude);
        return;
      } catch {
        // fallback below
      }
    }
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(durationMs);
      } catch {
        // ignore
      }
    }
  }

  /** World War Air-Raid Warning Siren (آژیر حمله هوایی!) */
  public playAirRaidSiren(): void {
    if (!this.ctx || !this.sfxGain || this.sfxMuted) return;
    if (this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;

    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc2.type = 'triangle';
    osc1.frequency.setValueAtTime(340, t);
    osc1.frequency.linearRampToValueAtTime(760, t + 1.15);
    osc1.frequency.linearRampToValueAtTime(420, t + 2.25);
    osc2.frequency.setValueAtTime(343, t);
    osc2.frequency.linearRampToValueAtTime(766, t + 1.15);
    osc2.frequency.linearRampToValueAtTime(424, t + 2.25);

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(920, t);
    bp.Q.value = 1.9;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.32, t + 0.25);
    g.gain.setValueAtTime(0.28, t + 1.65);
    g.gain.exponentialRampToValueAtTime(0.001, t + 2.35);

    osc1.connect(bp);
    osc2.connect(bp);
    bp.connect(g).connect(this.sfxGain);
    osc1.start(t);
    osc2.start(t);
    osc1.stop(t + 2.4);
    osc2.stop(t + 2.4);
    this.hapticImpact(90, 200);
  }

  /** Low-flying Fighter Jet Turbine Roar (غرش جنگنده!) */
  public playJetFlyover(): void {
    if (!this.ctx || !this.sfxGain || this.sfxMuted || !this.noiseBuffer) return;
    if (this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;

    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    noise.loop = true;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(420, t);
    bp.frequency.exponentialRampToValueAtTime(1650, t + 1.8);
    bp.frequency.exponentialRampToValueAtTime(320, t + 3.8);
    bp.Q.value = 1.4;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.46, t + 1.55);
    g.gain.exponentialRampToValueAtTime(0.001, t + 3.9);

    noise.connect(bp).connect(g).connect(this.sfxGain);
    noise.start(t);
    noise.stop(t + 3.95);

    const turbine = this.ctx.createOscillator();
    const tg = this.ctx.createGain();
    turbine.type = 'sawtooth';
    turbine.frequency.setValueAtTime(240, t);
    turbine.frequency.linearRampToValueAtTime(410, t + 1.75);
    turbine.frequency.exponentialRampToValueAtTime(135, t + 3.6);
    tg.gain.setValueAtTime(0.001, t);
    tg.gain.linearRampToValueAtTime(0.11, t + 1.6);
    tg.gain.exponentialRampToValueAtTime(0.001, t + 3.65);
    turbine.connect(tg).connect(this.sfxGain);
    turbine.start(t);
    turbine.stop(t + 3.7);
  }

  /** Heavy Mortar / Airstrike Bomb Detonation with Ground Rumble */
  public playMortarExplosion(isAirstrike = false): void {
    if (!this.ctx || !this.sfxGain || this.sfxMuted || !this.noiseBuffer) return;
    if (this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const power = isAirstrike ? 1.15 : 0.92;

    // 1. Sub-bass shockwave thump
    const sub = this.ctx.createOscillator();
    const sg = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(isAirstrike ? 115 : 98, t);
    sub.frequency.exponentialRampToValueAtTime(26, t + 0.65);
    sg.gain.setValueAtTime(0.62 * power, t);
    sg.gain.exponentialRampToValueAtTime(0.001, t + 0.72);
    sub.connect(sg).connect(this.sfxGain);
    sub.start(t);
    sub.stop(t + 0.76);

    // 2. Concussive fiery explosion roar
    const blast = this.ctx.createBufferSource();
    blast.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(isAirstrike ? 2400 : 1850, t);
    lp.frequency.exponentialRampToValueAtTime(110, t + 0.95);
    const bg = this.ctx.createGain();
    bg.gain.setValueAtTime(0.58 * power, t);
    bg.gain.exponentialRampToValueAtTime(0.001, t + 1.0);
    blast.connect(lp).connect(bg).connect(this.sfxGain);
    blast.start(t);
    blast.stop(t + 1.04);

    this.hapticImpact(isAirstrike ? 85 : 55, isAirstrike ? 245 : 195);
  }

  /** Punchy Rocket Ball Strike */
  public playBallHit(power = 22): void {
    if (!this.ctx || !this.sfxGain || this.sfxMuted) return;
    if (this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const intensity = Math.min(1.25, Math.max(0.55, power / 26));

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(195 * intensity, t);
    osc.frequency.exponentialRampToValueAtTime(62, t + 0.16);
    g.gain.setValueAtTime(0.42 * intensity, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    osc.connect(g).connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.19);
  }

  /** Futuristic Rocket Boost Pad Pickup */
  public playBoostPickup(): void {
    if (!this.ctx || !this.sfxGain || this.sfxMuted) return;
    if (this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;

    const freqs = [523.25, 659.25, 880.0];
    freqs.forEach((f, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      const start = t + idx * 0.045;
      osc.frequency.setValueAtTime(f, start);
      osc.frequency.exponentialRampToValueAtTime(f * 1.18, start + 0.12);
      g.gain.setValueAtTime(0.24, start);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.15);
      osc.connect(g).connect(this.sfxGain);
      osc.start(start);
      osc.stop(start + 0.16);
    });
  }

  /** Rocket Aerial Jump Thruster Puff */
  public playRocketJump(): void {
    if (!this.ctx || !this.sfxGain || this.sfxMuted) return;
    if (this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, t);
    osc.frequency.exponentialRampToValueAtTime(420, t + 0.14);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1200, t);
    g.gain.setValueAtTime(0.22, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    osc.connect(lp).connect(g).connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.17);
  }

  /** Rocket League Supersonic Demolition Boom */
  public playSupersonicDemo(): void {
    if (!this.ctx || !this.sfxGain || this.sfxMuted || !this.noiseBuffer) return;
    if (this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;

    const sub = this.ctx.createOscillator();
    const sg = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(140, t);
    sub.frequency.exponentialRampToValueAtTime(34, t + 0.35);
    sg.gain.setValueAtTime(0.55, t);
    sg.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
    sub.connect(sg).connect(this.sfxGain);
    sub.start(t);
    sub.stop(t + 0.4);

    const blast = this.ctx.createBufferSource();
    blast.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1400, t);
    bp.frequency.exponentialRampToValueAtTime(220, t + 0.35);
    const bg = this.ctx.createGain();
    bg.gain.setValueAtTime(0.42, t);
    bg.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
    blast.connect(bp).connect(bg).connect(this.sfxGain);
    blast.start(t);
    blast.stop(t + 0.4);
    this.hapticImpact(65, 220);
  }

  /** Epic Rocket League Stadium Goal Explosion + Horn Fanfare */
  public playGoalExplosion(): void {
    if (!this.ctx || !this.sfxGain || this.sfxMuted || !this.noiseBuffer) return;
    if (this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;

    // 1. Massive Sub-Bass Explosion
    const sub = this.ctx.createOscillator();
    const sg = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(125, t);
    sub.frequency.exponentialRampToValueAtTime(28, t + 0.85);
    sg.gain.setValueAtTime(0.68, t);
    sg.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
    sub.connect(sg).connect(this.sfxGain);
    sub.start(t);
    sub.stop(t + 0.92);

    // 2. Shockwave Burst
    const blast = this.ctx.createBufferSource();
    blast.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2600, t);
    lp.frequency.exponentialRampToValueAtTime(160, t + 0.95);
    const bg = this.ctx.createGain();
    bg.gain.setValueAtTime(0.52, t);
    bg.gain.exponentialRampToValueAtTime(0.001, t + 1.0);
    blast.connect(lp).connect(bg).connect(this.sfxGain);
    blast.start(t);
    blast.stop(t + 1.04);

    // 3. Stadium Brass Goal Horn Chord (C4 - G4 - C5)
    [261.63, 392.0, 523.25].forEach((freq) => {
      if (!this.ctx || !this.sfxGain) return;
      const horn = this.ctx.createOscillator();
      const hg = this.ctx.createGain();
      const hlp = this.ctx.createBiquadFilter();
      horn.type = 'sawtooth';
      horn.frequency.setValueAtTime(freq, t + 0.08);
      hlp.type = 'lowpass';
      hlp.frequency.setValueAtTime(1450, t + 0.08);
      hg.gain.setValueAtTime(0.001, t + 0.08);
      hg.gain.linearRampToValueAtTime(0.16, t + 0.16);
      hg.gain.setValueAtTime(0.16, t + 0.95);
      hg.gain.exponentialRampToValueAtTime(0.001, t + 1.45);
      horn.connect(hlp).connect(hg).connect(this.sfxGain);
      horn.start(t + 0.08);
      horn.stop(t + 1.48);
    });

    this.hapticImpact(95, 255);
  }

  /** Capture the Flag: crisp triumphant pickup chime */
  public playFlagPickup(): void {
    if (!this.ctx || !this.sfxGain || this.sfxMuted) return;
    if (this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      const st = t + idx * 0.055;
      osc.frequency.setValueAtTime(freq, st);
      g.gain.setValueAtTime(0.001, st);
      g.gain.linearRampToValueAtTime(0.24, st + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, st + 0.22);
      osc.connect(g).connect(this.sfxGain);
      osc.start(st);
      osc.stop(st + 0.24);
    });
    this.hapticImpact(32, 160);
  }

  /** Capture the Flag: victorious capture fanfare chord */
  public playFlagCapture(): void {
    if (!this.ctx || !this.sfxGain || this.sfxMuted) return;
    if (this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    [392.0, 523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const lp = this.ctx.createBiquadFilter();
      osc.type = 'sawtooth';
      const st = t + idx * 0.045;
      osc.frequency.setValueAtTime(freq, st);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(2200, st);
      g.gain.setValueAtTime(0.001, st);
      g.gain.linearRampToValueAtTime(0.14, st + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, st + 0.72);
      osc.connect(lp).connect(g).connect(this.sfxGain);
      osc.start(st);
      osc.stop(st + 0.75);
    });
    this.hapticImpact(70, 230);
  }

  /** Capture the Flag: dropped/returned metallic thud */
  public playFlagDrop(): void {
    if (!this.ctx || !this.sfxGain || this.sfxMuted) return;
    if (this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(340, t);
    osc.frequency.exponentialRampToValueAtTime(140, t + 0.18);
    g.gain.setValueAtTime(0.22, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    osc.connect(g).connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.22);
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
