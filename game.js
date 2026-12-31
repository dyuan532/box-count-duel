/**
 * Box Counter Duel — 2-Player Local Phone Game Engine
 * - Plays ALL 8 distinct levels TWICE each (16 rounds total) — never stops early
 * - Birds swoop & perch on the Swinging Crane Pallet ('sway') rounds
 * - Rats scurry around the floor on the Human Movers ('carriers') rounds
 * - Ship rounds ('ship'): cargo boat turning & rolling on ocean waves with 3D water splashes
 * - Conveyor Belt rounds ('conveyor'): non-grid scattered boxes emerging one batch at a time
 *   after a flashing Red Siren, automatically replaying whenever a pass finishes
 * - Clean center 3D view with 4-direction (0° / 90° / 180° / 270°) flip button
 *   and in-stage Easy / Medium / Hard start buttons
 */

(function () {
  'use strict';

  const DIFFICULTY_PRESETS = {
    easy: { min: 5, max: 9, grid: 4, maxH: 2 },
    medium: { min: 8, max: 15, grid: 4, maxH: 3 },
    hard: { min: 13, max: 22, grid: 5, maxH: 4 },
  };

  // Every level plays TWICE back-to-back (8 levels x 2 = 16 rounds total)
  const BASE_LEVELS = [
    'still',    // Rounds 1–2: Basic still tabletop
    'rotate',   // Rounds 3–4: Rotating 360° turntable
    'slide',    // Rounds 5–6: Sliding boxes
    'truck',    // Rounds 7–8: Bumpy road truck
    'carriers', // Rounds 9–10: Human movers stacking/carrying boxes + Scurrying rats
    'ship',     // Rounds 11–12: Cargo boat turning on ocean waves + Water splashing
    'conveyor', // Rounds 13–14: Non-grid conveyor belt + Red Siren start & auto-replay
    'sway',     // Rounds 15–16: Swinging crane pallet + Swooping & perching birds
  ];
  const ROUNDS_PER_LEVEL = 2;
  const TOTAL_ROUNDS = BASE_LEVELS.length * ROUNDS_PER_LEVEL;

  const CONVEYOR_CENTER_Y = 2.5;
  const CONVEYOR_ENTRY_X = -0.8;
  const CONVEYOR_EXIT_X = 5.15;
  const CONVEYOR_HOOD_H = 3.32;

  // Daylight Postal Parcel Palettes (Corrugated Kraft, Priority Mailer, Manila & Airmail Tan)
  const CUBE_PALETTES = [
    {
      top: '#e3b578',
      left: '#c89252',
      right: '#9f6c32',
      stroke: '#543513',
      tape: 'rgba(247, 233, 200, 0.72)',
      accent: '#1d4f91',
    },
    {
      top: '#f4efe6',
      left: '#ddd5c5',
      right: '#bcb19d',
      stroke: '#4f4639',
      tape: 'rgba(29, 79, 145, 0.5)',
      accent: '#c8372d',
    },
    {
      top: '#ebd09a',
      left: '#cfa866',
      right: '#a47d3c',
      stroke: '#543c14',
      tape: 'rgba(255, 248, 230, 0.74)',
      accent: '#c8372d',
    },
    {
      top: '#dfa974',
      left: '#c2864f',
      right: '#99602e',
      stroke: '#4f2e10',
      tape: 'rgba(245, 228, 194, 0.68)',
      accent: '#1d4f91',
    },
  ];

  const BIRD_STYLES = [
    { body: '#2563eb', wing: '#1d4ed8' },
    { body: '#c8372d', wing: '#991b1b' },
    { body: '#64748b', wing: '#475569' },
    { body: '#d97706', wing: '#b45309' },
  ];

  // Postal Carrier Uniforms (Sky-blue postal shirt, navy cap/pith helmet, leather mail satchel)
  const MOVER_OUTFITS = [
    { shirt: '#5b9bd5', pants: '#1b365d', hat: '#1b365d', band: '#c8372d', bag: '#7c4a1e', skin: '#f1c27d' },
    { shirt: '#4a8bc6', pants: '#1e3a5f', hat: '#f8fafc', band: '#1d4f91', bag: '#6b3f19', skin: '#e0ac69' },
    { shirt: '#68a6de', pants: '#172e4f', hat: '#1d4f91', band: '#facc15', bag: '#78451b', skin: '#c68642' },
  ];

  const SIN_PITCH = 0.56;
  const COS_PITCH = 0.83;
  const BASE_YAW = Math.PI / 4;

  const isInitiallyLandscape = window.matchMedia(
    '(orientation: landscape) and (min-width: 560px)'
  ).matches;

  const state = {
    totalRounds: TOTAL_ROUNDS,
    difficulty: 'medium',
    activeLevelId: 'still',
    centerRotation: 0, // 0 | 90 | 180 | 270
    centerRotStep: 0,

    round: 0,
    phase: 'start', // 'start' | 'playing' | 'reveal' | 'gameover'
    cubes: [],
    gridSize: 4,
    targetCount: 0,
    paletteIndex: 0,

    levelClockStartMs: 0,
    lastFrameMs: 0,
    spawnAnimStartMs: 0,
    revealStartMs: 0,

    activeSlides: [],
    nextSlideAtMs: 0,
    rats: [],
    birds: [],
    movers: [],
    splashes: [],
    splashRipples: [],
    nextSplashAtSec: 0,

    conveyor: {
      streamSpan: 11.5,
      sirenDuration: 1.45,
      beltSpeed: 2.65,
      pauseAfterPass: 0.55,
      passDuration: 7.5,
      cycleDuration: 9.5,
      totalTravel: 19.0,
      revealDurationMs: 2600,
      cycleIndex: -1,
      sirenActive: false,
      beltScroll: 0,
      startX0: -1.42,
    },

    sway: {
      phase: 'swinging',
      platformZ: 0,
      lowerTargetZ: -13.5,
      phaseT: 0,
      swingPhase: 0,
      yawPhase: 0,
      swingAmp: 1,
      ampAtPhaseStart: 1,
      lastDropSide: 0,
      droppedCount: 0,
      dropQuota: 4,
      nextDropAtSec: 1.75,
      swingStopAtSec: 7.2,
    },

    truck: {
      yaw: BASE_YAW,
      startYaw: BASE_YAW,
      targetYaw: BASE_YAW,
      steerAngle: 0,
      bodyRoll3D: 0,
      phase: 'cruise',
      phaseTimer: 0.25,
      turnSide: 'right',
      autoSeq: ['right', 'left', 'left', 'right'],
      autoIdx: 0,
      slidThisTurn: false,
      columnSlides: [],
      occluders: [],
      lastVisibleActiveCount: 0,
    },

    ship: {
      dir: 1,
      u: 0,
      passDuration: 5.8,
      pauseDuration: 0.22,
      pauseTimer: 0,
      inPause: false,
      chanAng: 0.26,
      travelHalf: 11.5,
      s: -11.5,
      heading: 0.26,
      heaveZ: 0,
      roll3D: 0,
      pitch3D: 0,
      hornPlayedThisRound: false,
    },

    vanDrivingOff: false,
    vanDriveOffTimerId: null,
    muted: false,
    nextRatSqueakAtSec: 3.0,
    nextBirdChirpAtSec: 1.5,
    nextSeagullAtSec: 1.4,

    players: {
      1: { score: 0, count: 0, penaltyUntilMs: 0, flipped: false },
      2: { score: 0, count: 0, penaltyUntilMs: 0, flipped: !isInitiallyLandscape },
    },
  };

  // Web Audio Mechanical Foley Synthesizer (Hand-Tally Clickers & Bates Rubber Stamp)
  let audioCtx = null;
  let masterOutGain = null;
  let noiseBuffer = null;

  function getAudioDestination(ctx) {
    if (!ctx) return null;
    if (!masterOutGain || masterOutGain.context !== ctx) {
      masterOutGain = ctx.createGain();
      masterOutGain.gain.setValueAtTime(state.muted ? 0 : 1, ctx.currentTime);
      masterOutGain.connect(ctx.destination);
    }
    return masterOutGain;
  }

  function ensureAudio() {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) audioCtx = new Ctx();
    }
    if (audioCtx) {
      getAudioDestination(audioCtx);
      if (audioCtx.state === 'suspended' && !state.muted) {
        audioCtx.resume().catch(() => {});
      }
    }
    return audioCtx;
  }

  function setMuted(nextMuted) {
    state.muted = Boolean(nextMuted);
    if (state.muted) {
      if (masterOutGain && audioCtx) {
        const now = audioCtx.currentTime;
        try {
          masterOutGain.gain.cancelScheduledValues(now);
          setAudioParamSmooth(masterOutGain.gain, 0, now, 0.012);
        } catch (_) {
          masterOutGain.gain.value = 0;
        }
      }
      stopAmbientAudio();
    } else {
      const ctx = ensureAudio();
      if (ctx && masterOutGain) {
        const now = ctx.currentTime;
        try {
          masterOutGain.gain.cancelScheduledValues(now);
          setAudioParamSmooth(masterOutGain.gain, 1, now, 0.02);
        } catch (_) {
          masterOutGain.gain.value = 1;
        }
      }
    }
    syncPlayerUI();
  }

  function getNoiseBuffer(ctx) {
    if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) return noiseBuffer;
    const len = Math.floor(ctx.sampleRate * 0.25);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    noiseBuffer = buf;
    return buf;
  }

  function createPlayerOutput(ctx, playerNum) {
    const dest = getAudioDestination(ctx);
    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.value = playerNum === 1 ? -0.25 : playerNum === 2 ? 0.25 : 0;
      panner.connect(dest);
      return panner;
    }
    return dest;
  }

  function fireNoiseTransient(ctx, out, t0, duration, filterType, freq, q, peakGain) {
    const src = ctx.createBufferSource();
    src.buffer = getNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freq, t0);
    filter.Q.setValueAtTime(q, t0);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(peakGain, t0 + 0.0012);
    gain.gain.exponentialRampToValueAtTime(0.0008, t0 + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(out);

    const offset = Math.random() * 0.12;
    src.start(t0, offset, duration + 0.005);
    src.stop(t0 + duration + 0.008);
  }

  function fireModalKnock(ctx, out, t0, duration, oscType, startFreq, endFreq, peakGain) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = oscType;
    osc.frequency.setValueAtTime(startFreq, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(28, endFreq), t0 + duration);

    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(peakGain, t0 + 0.001);
    gain.gain.exponentialRampToValueAtTime(0.0008, t0 + duration + 0.003);

    osc.connect(gain);
    gain.connect(out);
    osc.start(t0);
    osc.stop(t0 + duration + 0.006);
  }

  function playClickTone(playerNum, count, isMinus, isReset) {
    if (state.muted) return;
    const ctx = ensureAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = createPlayerOutput(ctx, playerNum);
    const isP1 = playerNum === 1;

    // Distinct physical counter characters:
    // P1 (Postal Navy) = Heavy cast-brass bench tally ("CLACK-tuk": deep 240Hz body knock + 1.55kHz/2.35kHz brass pawl, 17ms escapement)
    // P2 (Stamp Crimson) = Crisp chrome pocket tally ("SNICK-tik": tight 880Hz chrome shell + 3.7kHz/5.1kHz leaf-spring pawl, 11ms escapement)
    if (isReset) {
      // Rapid 3-tooth odometer drum spin-back ratchet ("trr-trr-CLUNK") to 00
      const ticks = [0, 0.016, 0.032];
      ticks.forEach((dt, idx) => {
        const t = now + dt;
        fireNoiseTransient(
          ctx,
          out,
          t,
          0.009,
          'bandpass',
          isP1 ? 1750 + idx * 180 : 3800 + idx * 260,
          3.8,
          0.2
        );
        fireModalKnock(
          ctx,
          out,
          t,
          0.01,
          'triangle',
          isP1 ? 780 : 1850,
          isP1 ? 260 : 760,
          0.12
        );
      });
      // Final zero-stop mechanical detent lock
      const tStop = now + 0.05;
      fireNoiseTransient(ctx, out, tStop, 0.014, 'bandpass', isP1 ? 1350 : 3100, 3.0, 0.28);
      fireModalKnock(ctx, out, tStop, 0.018, 'triangle', isP1 ? 540 : 1320, isP1 ? 185 : 540, 0.2);
      return;
    }

    if (isMinus) {
      // Reverse detent release ("tik-CLUCK": high pawl release -> lower step-down stop)
      fireNoiseTransient(ctx, out, now, 0.009, 'bandpass', isP1 ? 2200 : 4500, 4.0, 0.22);
      fireModalKnock(ctx, out, now, 0.01, 'triangle', isP1 ? 920 : 2100, isP1 ? 380 : 960, 0.12);

      const tStep = now + (isP1 ? 0.014 : 0.01);
      fireNoiseTransient(ctx, out, tStep, 0.012, 'bandpass', isP1 ? 1280 : 2850, 3.2, 0.24);
      fireModalKnock(ctx, out, tStep, 0.015, 'triangle', isP1 ? 520 : 1240, isP1 ? 195 : 520, 0.18);
      return;
    }

    // Primary +1 Mechanical Hand-Tally Advance ("ka-CHICK"):
    // Subtle micro-tension shift with count so rapid clicking feels alive without turning into a tonal synth melody
    const tension = 1 + Math.min(count, 30) * 0.0035;

    if (isP1) {
      // P1 Stage 1 (t = 0ms): Heavy brass plunger strike + low-mid cast housing knock
      fireNoiseTransient(ctx, out, now, 0.013, 'bandpass', 1520 * tension, 3.2, 0.36);
      fireModalKnock(ctx, out, now, 0.016, 'triangle', 740 * tension, 225, 0.25);
      fireModalKnock(ctx, out, now, 0.009, 'sine', 1240, 460, 0.11);

      // P1 Stage 2 (t = +17ms): Secondary odometer wheel ratchet-pawl catch
      const tLock = now + 0.017;
      fireNoiseTransient(ctx, out, tLock, 0.01, 'bandpass', 2380 * tension, 4.1, 0.24);
      fireModalKnock(ctx, out, tLock, 0.011, 'triangle', 1080, 390, 0.13);
    } else {
      // P2 Stage 1 (t = 0ms): Crisp high-tension chrome leaf-spring snap + metallic shell ping
      fireNoiseTransient(ctx, out, now, 0.01, 'bandpass', 3750 * tension, 4.3, 0.34);
      fireModalKnock(ctx, out, now, 0.011, 'triangle', 2250 * tension, 890, 0.17);
      fireModalKnock(ctx, out, now, 0.013, 'sine', 3320, 1680, 0.075);

      // P2 Stage 2 (t = +11ms): Tight high-precision chrome escapement tooth lock
      const tLock = now + 0.011;
      fireNoiseTransient(ctx, out, tLock, 0.008, 'bandpass', 5250 * tension, 4.8, 0.26);
      fireModalKnock(ctx, out, tLock, 0.008, 'triangle', 2800, 1220, 0.11);
    }

    // Mechanical tens-pinion carry clack when rolling over 09->10, 19->20, etc.
    if (count > 0 && count % 10 === 0) {
      const tCarry = now + (isP1 ? 0.027 : 0.021);
      fireNoiseTransient(ctx, out, tCarry, 0.011, 'bandpass', isP1 ? 1880 : 4150, 3.6, 0.2);
      fireModalKnock(ctx, out, tCarry, 0.012, 'triangle', isP1 ? 660 : 1640, isP1 ? 260 : 720, 0.12);
    }
  }

  function playStampPressSound(playerNum) {
    if (state.muted) return;
    const ctx = ensureAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = createPlayerOutput(ctx, playerNum || 0);
    const thudBias = playerNum === 2 ? 1.07 : 0.96;

    // 1. Chrome guide-rod slide & coil-spring compression as die flips downward (t = 0ms)
    const slideSrc = ctx.createBufferSource();
    slideSrc.buffer = getNoiseBuffer(ctx);
    const slideFilter = ctx.createBiquadFilter();
    slideFilter.type = 'bandpass';
    slideFilter.frequency.setValueAtTime(2500, now);
    slideFilter.frequency.exponentialRampToValueAtTime(4300, now + 0.018);
    slideFilter.Q.setValueAtTime(3.6, now);
    const slideGain = ctx.createGain();
    slideGain.gain.setValueAtTime(0.001, now);
    slideGain.gain.linearRampToValueAtTime(0.14, now + 0.004);
    slideGain.gain.exponentialRampToValueAtTime(0.001, now + 0.02);
    slideSrc.connect(slideFilter);
    slideFilter.connect(slideGain);
    slideGain.connect(out);
    slideSrc.start(now, 0.02, 0.024);
    slideSrc.stop(now + 0.025);

    fireModalKnock(ctx, out, now + 0.003, 0.009, 'triangle', 2350, 920, 0.08);

    // 2. Heavy rubber stamp die slamming onto paper & wooden postal counter ("THWACK!", t = +18ms)
    const tHit = now + 0.018;

    // 2a. Deep wooden counter thump (physical table weight)
    fireModalKnock(ctx, out, tHit, 0.088, 'sine', 162 * thudBias, 42 * thudBias, 0.42);
    fireModalKnock(ctx, out, tHit, 0.052, 'triangle', 245 * thudBias, 58 * thudBias, 0.24);

    // 2b. Flat rubber-die-on-paper ink slap ("SMACK")
    fireNoiseTransient(ctx, out, tHit, 0.044, 'bandpass', 1020 * thudBias, 1.15, 0.38);
    fireNoiseTransient(ctx, out, tHit, 0.014, 'highpass', 2450, 0.9, 0.2);

    // 3. Subtle Bates return-spring & metal yoke rebound settle ("ch-k", t = +86ms)
    const tRebound = now + 0.086;
    fireNoiseTransient(ctx, out, tRebound, 0.014, 'bandpass', 3450, 5.2, 0.085);
    fireModalKnock(ctx, out, tRebound, 0.015, 'sine', 1960, 1420, 0.035);
  }

  function playResultChime(success) {
    if (state.muted) return;
    const ctx = ensureAudio();
    if (!ctx) return;
    const dest = getAudioDestination(ctx);
    // Offset slightly so the physical Bates stamp "ka-THWACK!" lands cleanly before the verdict tone
    const baseT = ctx.currentTime + 0.068;
    const notes = success ? [523.25, 659.25, 783.99] : [240, 195];
    notes.forEach((freq, idx) => {
      const t0 = baseT + idx * 0.075;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = success ? 'sine' : 'sawtooth';
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(success ? 0.11 : 0.065, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.18);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(t0);
      osc.stop(t0 + 0.19);
    });
  }

  function playSirenTone() {
    if (state.muted || !audioCtx || audioCtx.state !== 'running') return;
    const dest = getAudioDestination(audioCtx);
    const now = audioCtx.currentTime;
    for (let w = 0; w < 2; w++) {
      const t0 = now + w * 0.48;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(480, t0);
      osc.frequency.linearRampToValueAtTime(740, t0 + 0.22);
      osc.frequency.linearRampToValueAtTime(500, t0 + 0.42);
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(0.05, t0 + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.43);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(t0);
      osc.stop(t0 + 0.44);
    }
  }

  let loopNoiseBuffer = null;
  let lastFootstepAudioTime = 0;

  function getLoopNoiseBuffer(ctx) {
    if (loopNoiseBuffer && loopNoiseBuffer.sampleRate === ctx.sampleRate) return loopNoiseBuffer;
    const len = Math.floor(ctx.sampleRate * 2.0);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    // Smooth 1024-sample endpoint crossfade so looping has zero seam click
    const fade = Math.min(1024, Math.floor(len * 0.1));
    for (let i = 0; i < fade; i++) {
      const a = i / fade;
      data[i] = data[i] * a + data[len - fade + i] * (1 - a);
    }
    loopNoiseBuffer = buf;
    return buf;
  }

  function setAudioParamSmooth(param, value, now, tau) {
    if (!param || !Number.isFinite(value) || !Number.isFinite(now)) return;
    const safeTau = Number.isFinite(tau) && tau > 0 ? tau : 0.04;
    if (typeof param.setTargetAtTime === 'function') {
      param.setTargetAtTime(value, now, safeTau);
    } else if (typeof param.setValueAtTime === 'function') {
      param.setValueAtTime(value, now);
    }
  }

  // 0. Mail-Van Pull-Away Sound when Difficulty Is Selected (~0.72s warm purr, exhaust puff & tire roll-off)
  function playVanDriveAwaySound() {
    if (state.muted) return;
    const ctx = ensureAudio();
    if (!ctx) return;

    const trigger = () => {
      if (state.muted || !ctx || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      const dur = 0.72;
      let out = getAudioDestination(ctx);

      if (typeof ctx.createStereoPanner === 'function') {
        const pan = ctx.createStereoPanner();
        pan.pan.setValueAtTime(-0.08, now);
        pan.pan.linearRampToValueAtTime(0.45, now + dur);
        pan.connect(out);
        out = pan;
      }

      // Initial tailpipe exhaust chuff as van accelerates
      fireNoiseTransient(ctx, out, now + 0.015, 0.06, 'bandpass', 290, 1.3, 0.075);

      // Warm low-passed engine pull-away purr
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(250, now);
      lp.frequency.linearRampToValueAtTime(420, now + 0.36);
      lp.frequency.linearRampToValueAtTime(230, now + dur);

      const engGain = ctx.createGain();
      engGain.gain.setValueAtTime(0.0005, now);
      engGain.gain.linearRampToValueAtTime(0.095, now + 0.1);
      engGain.gain.setValueAtTime(0.082, now + 0.3);
      engGain.gain.exponentialRampToValueAtTime(0.0005, now + dur);

      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      osc1.type = 'triangle';
      osc2.type = 'sawtooth';
      osc1.frequency.setValueAtTime(64, now);
      osc1.frequency.exponentialRampToValueAtTime(108, now + dur * 0.85);
      osc2.frequency.setValueAtTime(128, now);
      osc2.frequency.exponentialRampToValueAtTime(216, now + dur * 0.85);

      const g2 = ctx.createGain();
      g2.gain.setValueAtTime(0.36, now);
      osc1.connect(lp);
      osc2.connect(g2);
      g2.connect(lp);
      lp.connect(engGain);
      engGain.connect(out);

      // Tire & tailpipe roll-off
      const tireSrc = ctx.createBufferSource();
      tireSrc.buffer = getLoopNoiseBuffer(ctx);
      tireSrc.loop = true;
      const tireBp = ctx.createBiquadFilter();
      tireBp.type = 'bandpass';
      tireBp.frequency.setValueAtTime(340, now);
      tireBp.frequency.linearRampToValueAtTime(560, now + dur * 0.8);
      tireBp.Q.setValueAtTime(1.2, now);
      const tireGain = ctx.createGain();
      tireGain.gain.setValueAtTime(0.0004, now);
      tireGain.gain.linearRampToValueAtTime(0.055, now + 0.13);
      tireGain.gain.exponentialRampToValueAtTime(0.0004, now + dur);

      tireSrc.connect(tireBp);
      tireBp.connect(tireGain);
      tireGain.connect(out);

      osc1.start(now);
      osc2.start(now);
      tireSrc.start(now, Math.random() * 0.6, dur + 0.03);
      osc1.stop(now + dur + 0.03);
      osc2.stop(now + dur + 0.03);
      tireSrc.stop(now + dur + 0.03);
    };

    if (ctx.state === 'running') {
      trigger();
    } else if (typeof ctx.resume === 'function') {
      ctx.resume().then(trigger).catch(() => {});
    }
  }

  // 1. Cardboard Box Friction Slide Sound (used on 'slide' storage floor & 'sway' pallet slide-offs)
  function playBoxSlideSound(durationSec, pitchMult) {
    if (state.muted || !audioCtx || audioCtx.state !== 'running') return;
    const dest = getAudioDestination(audioCtx);
    const now = audioCtx.currentTime;
    const dur = Math.max(0.18, durationSec || 0.46);
    const p = pitchMult || 1;

    const src = audioCtx.createBufferSource();
    src.buffer = getLoopNoiseBuffer(audioCtx);
    src.loop = true;

    const fLow = audioCtx.createBiquadFilter();
    fLow.type = 'bandpass';
    fLow.frequency.setValueAtTime(420 * p, now);
    fLow.frequency.linearRampToValueAtTime(780 * p, now + dur * 0.45);
    fLow.frequency.linearRampToValueAtTime(460 * p, now + dur);
    fLow.Q.setValueAtTime(1.6, now);

    const fPaper = audioCtx.createBiquadFilter();
    fPaper.type = 'bandpass';
    fPaper.frequency.setValueAtTime(1480 * p, now);
    fPaper.frequency.linearRampToValueAtTime(1920 * p, now + dur * 0.5);
    fPaper.Q.setValueAtTime(2.4, now);

    const gLow = audioCtx.createGain();
    const gPaper = audioCtx.createGain();
    gLow.gain.setValueAtTime(0.0005, now);
    gLow.gain.linearRampToValueAtTime(0.11, now + dur * 0.36);
    gLow.gain.exponentialRampToValueAtTime(0.0008, now + dur);

    gPaper.gain.setValueAtTime(0.0005, now);
    gPaper.gain.linearRampToValueAtTime(0.055, now + dur * 0.4);
    gPaper.gain.exponentialRampToValueAtTime(0.0008, now + dur);

    src.connect(fLow);
    src.connect(fPaper);
    fLow.connect(gLow);
    fPaper.connect(gPaper);
    gLow.connect(dest);
    gPaper.connect(dest);

    const offset = Math.random() * 1.1;
    src.start(now, offset, dur + 0.02);
    src.stop(now + dur + 0.025);

    // Subtle cardboard stop-settle tap at end of floor slide
    if (dur >= 0.44) {
      fireModalKnock(
        audioCtx,
        dest,
        now + dur - 0.03,
        0.032,
        'triangle',
        135 * p,
        58,
        0.065
      );
    }
  }

  // 3. Moving Van Synced Turn-Signal Relay Click-Clack & Road Bump Foley
  function playTruckBlinkerClick(isOn) {
    if (state.muted || !audioCtx || audioCtx.state !== 'running') return;
    const dest = getAudioDestination(audioCtx);
    const now = audioCtx.currentTime;
    // Classic bimetallic dashboard flasher relay: sharp "TICK" on lamp-on, lower "TOCK" on lamp-off
    fireNoiseTransient(
      audioCtx,
      dest,
      now,
      0.008,
      'bandpass',
      isOn ? 2980 : 2120,
      4.5,
      isOn ? 0.16 : 0.13
    );
    fireModalKnock(
      audioCtx,
      dest,
      now,
      0.009,
      'triangle',
      isOn ? 1440 : 1020,
      isOn ? 640 : 450,
      isOn ? 0.095 : 0.08
    );
  }

  function playTruckRoadBumpSound() {
    if (state.muted || !audioCtx || audioCtx.state !== 'running') return;
    const dest = getAudioDestination(audioCtx);
    const now = audioCtx.currentTime;
    // Front axle bump -> rear dual-axle bump -> stacked cardboard cargo settle
    fireModalKnock(audioCtx, dest, now, 0.075, 'sine', 96, 38, 0.19);
    fireNoiseTransient(audioCtx, dest, now, 0.04, 'bandpass', 240, 1.3, 0.1);

    const tRear = now + 0.095;
    fireModalKnock(audioCtx, dest, tRear, 0.082, 'sine', 110, 42, 0.17);
    fireNoiseTransient(audioCtx, dest, tRear + 0.025, 0.055, 'bandpass', 380, 1.6, 0.09);
  }

  // 4. Movers Level: Parcel Put-Down Thud, Postal Worker Footsteps & Occasional Subtle Rat Squeak
  function playBoxPutDownSound(stackZ) {
    if (state.muted || !audioCtx || audioCtx.state !== 'running') return;
    const dest = getAudioDestination(audioCtx);
    const now = audioCtx.currentTime;
    const onBox = (stackZ || 0) >= 1;
    fireModalKnock(
      audioCtx,
      dest,
      now,
      0.068,
      'sine',
      onBox ? 185 : 152,
      onBox ? 68 : 50,
      0.2
    );
    fireModalKnock(
      audioCtx,
      dest,
      now,
      0.042,
      'triangle',
      onBox ? 290 : 230,
      86,
      0.1
    );
    fireNoiseTransient(
      audioCtx,
      dest,
      now,
      0.032,
      'bandpass',
      onBox ? 860 : 680,
      1.4,
      0.12
    );
  }

  function playFootstepSound(stepIdx, moverId) {
    if (state.muted || !audioCtx || audioCtx.state !== 'running') return;
    const dest = getAudioDestination(audioCtx);
    const now = audioCtx.currentTime;
    if (now - lastFootstepAudioTime < 0.055) return;
    lastFootstepAudioTime = now;

    const parity = (stepIdx || 0) % 2 === 0 ? 1.0 : 0.93;
    const workerBias = (moverId || 0) % 2 === 0 ? 1.0 : 1.08;
    const pitch = parity * workerBias;

    fireModalKnock(
      audioCtx,
      dest,
      now,
      0.022,
      'triangle',
      330 * pitch,
      115,
      0.055
    );
    fireNoiseTransient(
      audioCtx,
      dest,
      now,
      0.015,
      'bandpass',
      1120 * pitch,
      2.0,
      0.034
    );
  }

  function playSubtleRatSqueak() {
    if (state.muted || !audioCtx || audioCtx.state !== 'running') return;
    const dest = getAudioDestination(audioCtx);
    const now = audioCtx.currentTime;
    // Gentle, sparse tiny 2-chirp mouse squeak (kept very light so it never gets annoying)
    [0, 0.058].forEach((dt, idx) => {
      const t0 = now + dt;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      const base = idx === 0 ? 3150 : 3380;
      osc.frequency.setValueAtTime(base, t0);
      osc.frequency.linearRampToValueAtTime(base + 480, t0 + 0.016);
      osc.frequency.exponentialRampToValueAtTime(base - 240, t0 + 0.036);
      gain.gain.setValueAtTime(0.0005, t0);
      gain.gain.linearRampToValueAtTime(0.022, t0 + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0005, t0 + 0.038);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(t0);
      osc.stop(t0 + 0.042);
    });
  }

  // 5. Ship & Sway Discrete Sounds: Round-Start Harbor Horn, Ocean Seagulls, Conveyor Seam Tick, Bird Chirp & Winch Latch
  function playShipRoundStartHorn() {
    if (state.muted || !audioCtx || audioCtx.state !== 'running') return;
    const dest = getAudioDestination(audioCtx);
    const now = audioCtx.currentTime;
    let out = dest;
    if (typeof audioCtx.createStereoPanner === 'function') {
      const pan = audioCtx.createStereoPanner();
      pan.pan.value = -0.4;
      pan.connect(dest);
      out = pan;
    }

    const lp = audioCtx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(520, now);
    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(0.0005, now);
    gain.gain.linearRampToValueAtTime(0.048, now + 0.05);
    gain.gain.setValueAtTime(0.044, now + 0.26);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.44);
    lp.connect(gain);
    gain.connect(out);

    [185, 233.08].forEach((freq) => {
      const osc = audioCtx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      osc.connect(lp);
      osc.start(now);
      osc.stop(now + 0.46);
    });
  }

  function playSeagullCallSound() {
    if (state.muted || !audioCtx || audioCtx.state !== 'running') return;
    const dest = getAudioDestination(audioCtx);
    const now = audioCtx.currentTime;
    let out = dest;
    if (typeof audioCtx.createStereoPanner === 'function') {
      const pan = audioCtx.createStereoPanner();
      pan.pan.value = (Math.random() * 2 - 1) * 0.55;
      pan.connect(dest);
      out = pan;
    }

    // Nasal coastal gull vocal-tract formant filter
    const formant = audioCtx.createBiquadFilter();
    formant.type = 'bandpass';
    formant.frequency.setValueAtTime(1580, now);
    formant.Q.setValueAtTime(2.4, now);
    formant.connect(out);

    const multiCry = Math.random() < 0.5;
    if (!multiCry) {
      // Soaring coastal gull cry ("keee-yahhh")
      const osc = audioCtx.createOscillator();
      const vib = audioCtx.createOscillator();
      const vibGain = audioCtx.createGain();
      const gain = audioCtx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(1280, now);
      osc.frequency.linearRampToValueAtTime(1920, now + 0.055);
      osc.frequency.exponentialRampToValueAtTime(920, now + 0.31);

      vib.type = 'sine';
      vib.frequency.setValueAtTime(24, now);
      vibGain.gain.setValueAtTime(26, now);
      vib.connect(vibGain);
      vibGain.connect(osc.frequency);

      gain.gain.setValueAtTime(0.0005, now);
      gain.gain.linearRampToValueAtTime(0.048, now + 0.042);
      gain.gain.exponentialRampToValueAtTime(0.0006, now + 0.33);

      osc.connect(gain);
      gain.connect(formant);
      osc.start(now);
      vib.start(now);
      osc.stop(now + 0.35);
      vib.stop(now + 0.35);
    } else {
      // Harbor gull triple call ("kyah-kyah-kyow")
      [0, 0.16, 0.32].forEach((dt, idx) => {
        const t0 = now + dt;
        const dur = idx === 2 ? 0.19 : 0.12;
        const peakF = 1860 - idx * 140;
        const endF = 1180 - idx * 130;

        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(peakF * 0.82, t0);
        osc.frequency.linearRampToValueAtTime(peakF, t0 + 0.026);
        osc.frequency.exponentialRampToValueAtTime(endF, t0 + dur);

        gain.gain.setValueAtTime(0.0005, t0);
        gain.gain.linearRampToValueAtTime(0.042 - idx * 0.005, t0 + 0.022);
        gain.gain.exponentialRampToValueAtTime(0.0006, t0 + dur + 0.01);

        osc.connect(gain);
        gain.connect(formant);
        osc.start(t0);
        osc.stop(t0 + dur + 0.02);
      });
    }
  }

  let lastConveyorDropAudioTime = 0;
  let conveyorTickParity = 0;

  function playConveyorRollerTick(fast) {
    if (state.muted || !audioCtx || audioCtx.state !== 'running') return;
    const dest = getAudioDestination(audioCtx);
    const now = audioCtx.currentTime;
    conveyorTickParity = (conveyorTickParity + 1) % 2;
    const accent = conveyorTickParity === 0 ? 1.0 : 0.88;

    // Crisp, quiet mechanical steel roller-bearing & chain-sprocket click (no tonal hum)
    fireNoiseTransient(
      audioCtx,
      dest,
      now,
      0.008,
      'bandpass',
      (fast ? 2750 : 2280) * accent,
      4.2,
      0.025
    );
    fireModalKnock(
      audioCtx,
      dest,
      now,
      0.013,
      'triangle',
      (fast ? 440 : 350) * accent,
      155,
      0.022
    );
  }

  function playConveyorDropThud() {
    if (state.muted || !audioCtx || audioCtx.state !== 'running') return;
    const now = audioCtx.currentTime;
    if (now - lastConveyorDropAudioTime < 0.085) return;
    lastConveyorDropAudioTime = now;
    const dest = getAudioDestination(audioCtx);

    // Soft muffled cardboard-parcel drop into the lower sorting hopper chute
    fireModalKnock(audioCtx, dest, now, 0.065, 'sine', 138, 46, 0.085);
    fireNoiseTransient(audioCtx, dest, now, 0.032, 'bandpass', 540, 1.5, 0.045);
  }

  function playBirdChirpSound() {
    if (state.muted || !audioCtx || audioCtx.state !== 'running') return;
    const dest = getAudioDestination(audioCtx);
    const now = audioCtx.currentTime;
    const gull = Math.random() < 0.42;
    if (gull) {
      // Soft distant coastal gull call
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1420, now);
      osc.frequency.linearRampToValueAtTime(1740, now + 0.045);
      osc.frequency.exponentialRampToValueAtTime(1060, now + 0.21);
      gain.gain.setValueAtTime(0.0005, now);
      gain.gain.linearRampToValueAtTime(0.034, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0006, now + 0.22);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(now);
      osc.stop(now + 0.23);
    } else {
      // Cheerful two-note daylight songbird chirp
      [0, 0.075].forEach((dt, idx) => {
        const t0 = now + dt;
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sine';
        const f0 = idx === 0 ? 2050 : 2420;
        osc.frequency.setValueAtTime(f0, t0);
        osc.frequency.exponentialRampToValueAtTime(f0 * 1.28, t0 + 0.052);
        gain.gain.setValueAtTime(0.0005, t0);
        gain.gain.linearRampToValueAtTime(0.032, t0 + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0006, t0 + 0.062);
        osc.connect(gain);
        gain.connect(dest);
        osc.start(t0);
        osc.stop(t0 + 0.066);
      });
    }
  }

  function playCraneHoistLatchSound() {
    if (state.muted || !audioCtx || audioCtx.state !== 'running') return;
    const dest = getAudioDestination(audioCtx);
    const now = audioCtx.currentTime;
    fireNoiseTransient(audioCtx, dest, now, 0.016, 'bandpass', 1850, 3.5, 0.12);
    fireModalKnock(audioCtx, dest, now, 0.028, 'triangle', 460, 165, 0.11);
  }

  // 6. Zero-Leak Continuous Level Ambience Engine ('truck', 'ship', 'conveyor', 'sway')
  const ambientAudio = {
    mode: 'none',
    master: null,
    sources: [],
    nodes: {},
  };

  function stopAmbientAudio() {
    if (ambientAudio.mode === 'none' && !ambientAudio.master) return;
    const oldMaster = ambientAudio.master;
    const oldSources = ambientAudio.sources.slice();
    ambientAudio.mode = 'none';
    ambientAudio.master = null;
    ambientAudio.sources = [];
    ambientAudio.nodes = {};

    if (oldMaster && audioCtx) {
      const now = audioCtx.currentTime;
      try {
        setAudioParamSmooth(oldMaster.gain, 0.0001, now, 0.025);
      } catch (_) {}
      setTimeout(() => {
        oldSources.forEach((s) => {
          try {
            s.stop();
          } catch (_) {}
          try {
            s.disconnect();
          } catch (_) {}
        });
        try {
          oldMaster.disconnect();
        } catch (_) {}
      }, 95);
    }
  }

  function startAmbientAudioMode(mode) {
    stopAmbientAudio();
    if (state.muted || mode === 'none' || !audioCtx || audioCtx.state !== 'running') return;

    const ctx = audioCtx;
    const dest = getAudioDestination(ctx);
    const now = ctx.currentTime;
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, now);
    setAudioParamSmooth(master.gain, 1.0, now, 0.06);
    master.connect(dest);

    const sources = [];
    const nodes = {};

    if (mode === 'truck') {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(240, now);
      const engGain = ctx.createGain();
      engGain.gain.setValueAtTime(0.055, now);

      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc2.type = 'triangle';
      osc1.frequency.setValueAtTime(62, now);
      osc2.frequency.setValueAtTime(124, now);
      osc1.connect(lp);
      osc2.connect(lp);
      lp.connect(engGain);
      engGain.connect(master);

      const roadSrc = ctx.createBufferSource();
      roadSrc.buffer = getLoopNoiseBuffer(ctx);
      roadSrc.loop = true;
      const roadFilter = ctx.createBiquadFilter();
      roadFilter.type = 'bandpass';
      roadFilter.frequency.setValueAtTime(320, now);
      roadFilter.Q.setValueAtTime(1.1, now);
      const roadGain = ctx.createGain();
      roadGain.gain.setValueAtTime(0.038, now);
      roadSrc.connect(roadFilter);
      roadFilter.connect(roadGain);
      roadGain.connect(master);

      osc1.start(now);
      osc2.start(now);
      roadSrc.start(now);
      sources.push(osc1, osc2, roadSrc);
      nodes.osc1 = osc1;
      nodes.osc2 = osc2;
      nodes.engGain = engGain;
      nodes.roadGain = roadGain;
      nodes.roadFilter = roadFilter;
    } else if (mode === 'ship') {
      // Layer A: Continuous Ocean Waves & Surf Wash
      const seaSrc = ctx.createBufferSource();
      seaSrc.buffer = getLoopNoiseBuffer(ctx);
      seaSrc.loop = true;

      const swellLp = ctx.createBiquadFilter();
      swellLp.type = 'lowpass';
      swellLp.frequency.setValueAtTime(250, now);
      const swellGain = ctx.createGain();
      swellGain.gain.setValueAtTime(0.068, now);

      const surfBp = ctx.createBiquadFilter();
      surfBp.type = 'bandpass';
      surfBp.frequency.setValueAtTime(920, now);
      surfBp.Q.setValueAtTime(0.85, now);
      const surfGain = ctx.createGain();
      surfGain.gain.setValueAtTime(0.022, now);

      seaSrc.connect(swellLp);
      swellLp.connect(swellGain);
      swellGain.connect(master);

      seaSrc.connect(surfBp);
      surfBp.connect(surfGain);
      surfGain.connect(master);

      // Layer B: Passing Mail-Boat Chugging Diesel + Bow Wake (panned & proximity-scaled by sh.s!)
      let boatOut = master;
      let boatPan = null;
      if (typeof ctx.createStereoPanner === 'function') {
        boatPan = ctx.createStereoPanner();
        boatPan.pan.setValueAtTime(-0.5, now);
        boatPan.connect(master);
        boatOut = boatPan;
      }

      const boatGain = ctx.createGain();
      boatGain.gain.setValueAtTime(0.0001, now);
      boatGain.connect(boatOut);

      const boatLp = ctx.createBiquadFilter();
      boatLp.type = 'lowpass';
      boatLp.frequency.setValueAtTime(270, now);
      boatLp.connect(boatGain);

      const boatOsc = ctx.createOscillator();
      boatOsc.type = 'sawtooth';
      boatOsc.frequency.setValueAtTime(48, now);

      const chugGain = ctx.createGain();
      chugGain.gain.setValueAtTime(0.55, now);
      const chugLfo = ctx.createOscillator();
      chugLfo.type = 'sine';
      chugLfo.frequency.setValueAtTime(12.5, now);
      const chugDepth = ctx.createGain();
      chugDepth.gain.setValueAtTime(0.32, now);
      chugLfo.connect(chugDepth);
      chugDepth.connect(chugGain.gain);

      boatOsc.connect(chugGain);
      chugGain.connect(boatLp);

      const wakeBp = ctx.createBiquadFilter();
      wakeBp.type = 'bandpass';
      wakeBp.frequency.setValueAtTime(660, now);
      wakeBp.Q.setValueAtTime(1.2, now);
      const wakeGain = ctx.createGain();
      wakeGain.gain.setValueAtTime(0.45, now);
      seaSrc.connect(wakeBp);
      wakeBp.connect(wakeGain);
      wakeGain.connect(boatGain);

      seaSrc.start(now);
      boatOsc.start(now);
      chugLfo.start(now);
      sources.push(seaSrc, boatOsc, chugLfo);
      nodes.swellLp = swellLp;
      nodes.surfGain = surfGain;
      nodes.boatGain = boatGain;
      nodes.boatOsc = boatOsc;
      nodes.chugLfo = chugLfo;
      nodes.boatPan = boatPan;
    } else if (mode === 'conveyor') {
      // Zero oscillator drone/hum — only a whisper-soft highpassed rubber-on-roller friction texture
      const beltSrc = ctx.createBufferSource();
      beltSrc.buffer = getLoopNoiseBuffer(ctx);
      beltSrc.loop = true;

      const beltHp = ctx.createBiquadFilter();
      beltHp.type = 'highpass';
      beltHp.frequency.setValueAtTime(380, now);

      const beltBp = ctx.createBiquadFilter();
      beltBp.type = 'bandpass';
      beltBp.frequency.setValueAtTime(940, now);
      beltBp.Q.setValueAtTime(1.4, now);

      const beltGain = ctx.createGain();
      beltGain.gain.setValueAtTime(0.0002, now);

      beltSrc.connect(beltHp);
      beltHp.connect(beltBp);
      beltBp.connect(beltGain);
      beltGain.connect(master);

      beltSrc.start(now);
      sources.push(beltSrc);
      nodes.beltGain = beltGain;
      nodes.beltBp = beltBp;
    } else if (mode === 'sway') {
      // Layer A: Pendulum Cable/Air Swing Whoosh & Subtle Timber Strain
      const swaySrc = ctx.createBufferSource();
      swaySrc.buffer = getLoopNoiseBuffer(ctx);
      swaySrc.loop = true;

      const whooshBp = ctx.createBiquadFilter();
      whooshBp.type = 'bandpass';
      whooshBp.frequency.setValueAtTime(480, now);
      whooshBp.Q.setValueAtTime(1.5, now);
      const whooshGain = ctx.createGain();
      whooshGain.gain.setValueAtTime(0.001, now);
      swaySrc.connect(whooshBp);
      whooshBp.connect(whooshGain);
      whooshGain.connect(master);

      // Layer B: Crane Hoist Winch Motor for Lowering Off-Screen & Raising Back Up
      const winchLp = ctx.createBiquadFilter();
      winchLp.type = 'lowpass';
      winchLp.frequency.setValueAtTime(500, now);
      const winchGain = ctx.createGain();
      winchGain.gain.setValueAtTime(0.0001, now);

      const wOsc1 = ctx.createOscillator();
      const wOsc2 = ctx.createOscillator();
      wOsc1.type = 'sawtooth';
      wOsc2.type = 'triangle';
      wOsc1.frequency.setValueAtTime(180, now);
      wOsc2.frequency.setValueAtTime(360, now);
      wOsc1.connect(winchLp);
      wOsc2.connect(winchLp);
      winchLp.connect(winchGain);
      winchGain.connect(master);

      swaySrc.start(now);
      wOsc1.start(now);
      wOsc2.start(now);
      sources.push(swaySrc, wOsc1, wOsc2);
      nodes.whooshBp = whooshBp;
      nodes.whooshGain = whooshGain;
      nodes.wOsc1 = wOsc1;
      nodes.wOsc2 = wOsc2;
      nodes.winchGain = winchGain;
    }

    ambientAudio.mode = mode;
    ambientAudio.master = master;
    ambientAudio.sources = sources;
    ambientAudio.nodes = nodes;
  }

  function updateLevelAmbientAudio(levelId, tSec) {
    if (state.muted) {
      if (ambientAudio.mode !== 'none') stopAmbientAudio();
      return;
    }

    const activePlay = state.phase === 'playing' || state.phase === 'reveal';
    const isAmbientLevel =
      levelId === 'truck' || levelId === 'ship' || levelId === 'conveyor' || levelId === 'sway';
    const desiredMode = activePlay && isAmbientLevel ? levelId : 'none';

    if (desiredMode === 'none') {
      if (ambientAudio.mode !== 'none') stopAmbientAudio();
      return;
    }

    if (!audioCtx || audioCtx.state !== 'running') return;
    if (ambientAudio.mode !== desiredMode) {
      startAmbientAudioMode(desiredMode);
    }
    if (ambientAudio.mode !== desiredMode) return;

    const now = audioCtx.currentTime;
    const nd = ambientAudio.nodes;
    const revealTrim = state.phase === 'reveal' ? 0.45 : 1.0;

    if (desiredMode === 'truck' && state.truck) {
      const tr = state.truck;
      const turningLoad = tr.phase === 'turning' ? Math.abs(tr.steerAngle) * 18 : 0;
      const rpmBase = 61 + Math.sin(tSec * 1.4) * 2.5 + turningLoad;
      setAudioParamSmooth(nd.osc1.frequency, rpmBase, now, 0.05);
      setAudioParamSmooth(nd.osc2.frequency, rpmBase * 2, now, 0.05);
      setAudioParamSmooth(nd.engGain.gain, 0.052 * revealTrim, now, 0.06);
      setAudioParamSmooth(
        nd.roadGain.gain,
        (0.036 + (tr.phase === 'turning' ? 0.014 : 0)) * revealTrim,
        now,
        0.06
      );
      setAudioParamSmooth(
        nd.roadFilter.frequency,
        310 + (tr.phase === 'turning' ? 95 : 0),
        now,
        0.06
      );
    } else if (desiredMode === 'ship' && state.ship) {
      const sh = state.ship;
      const waveSwell = 0.5 + 0.5 * Math.sin(tSec * 0.65);
      setAudioParamSmooth(nd.swellLp.frequency, 210 + waveSwell * 120, now, 0.08);
      setAudioParamSmooth(nd.surfGain.gain, (0.016 + waveSwell * 0.024) * revealTrim, now, 0.08);

      // Proximity & stereo pan as the boat passes across the stationary camera!
      const prox = sh.inPause ? 0 : Math.exp(-(sh.s * sh.s) / 24);
      const approachSign = sh.dir > 0 ? -Math.sign(sh.s) : Math.sign(sh.s);
      const doppler = 1 + approachSign * 0.045 * (1 - prox * 0.4);
      setAudioParamSmooth(nd.boatOsc.frequency, 48 * doppler, now, 0.06);
      setAudioParamSmooth(nd.chugLfo.frequency, 12.5 * doppler, now, 0.06);
      setAudioParamSmooth(nd.boatGain.gain, Math.max(0.0002, prox * 0.085 * revealTrim), now, 0.05);
      if (nd.boatPan) {
        const panVal = Math.max(-0.65, Math.min(0.65, sh.s / Math.max(4, sh.travelHalf * 0.75)));
        setAudioParamSmooth(nd.boatPan.pan, panVal, now, 0.06);
      }
    } else if (desiredMode === 'conveyor' && state.conveyor) {
      const conv = state.conveyor;
      const cycleDur =
        conv.cycleDuration ||
        conv.sirenDuration + conv.passDuration + (conv.pauseAfterPass || 0.55);
      const cycleSec = tSec % Math.max(0.5, cycleDur);
      let speedRatio = 0;
      if (state.phase === 'reveal') {
        speedRatio = 1.25;
      } else if (conv.sirenActive) {
        speedRatio = Math.max(0, (cycleSec - (conv.sirenDuration - 0.35)) / 0.35) * 0.45;
      } else {
        const passElapsed = cycleSec - conv.sirenDuration;
        speedRatio = passElapsed <= conv.passDuration ? 1.0 : 0.08;
      }

      const activeAmt = Math.min(1.15, Math.max(0, speedRatio));
      const rollerPulse = 0.88 + 0.12 * Math.sin(tSec * 14);
      setAudioParamSmooth(nd.beltBp.frequency, 840 + speedRatio * 240, now, 0.05);
      setAudioParamSmooth(
        nd.beltGain.gain,
        Math.max(0.00015, 0.011 * activeAmt * rollerPulse * revealTrim),
        now,
        0.05
      );
    } else if (desiredMode === 'sway' && state.sway) {
      const sw = state.sway;
      const swingSpeed = Math.abs(Math.cos(sw.swingPhase || 0)) * (sw.swingAmp || 0);
      setAudioParamSmooth(nd.whooshBp.frequency, 380 + swingSpeed * 340, now, 0.04);
      setAudioParamSmooth(
        nd.whooshGain.gain,
        Math.max(0.0002, swingSpeed * 0.042 * revealTrim),
        now,
        0.04
      );

      // Hoist motor whine following quintic smootherstep speed 30*u^2*(1-u)^2 during lowering & raising
      if (state.phase === 'playing' && (sw.phase === 'lowering' || sw.phase === 'raising')) {
        const u = Math.max(0, Math.min(1, sw.phaseT || 0));
        const velNorm = Math.min(1, (30 * u * u * (1 - u) * (1 - u)) / 1.875);
        const pitch =
          sw.phase === 'lowering' ? 215 - u * 68 : 158 + u * 112;
        setAudioParamSmooth(nd.wOsc1.frequency, pitch, now, 0.035);
        setAudioParamSmooth(nd.wOsc2.frequency, pitch * 2, now, 0.035);
        setAudioParamSmooth(nd.winchGain.gain, Math.max(0.0003, velNorm * 0.046), now, 0.035);
      } else {
        setAudioParamSmooth(nd.winchGain.gain, 0.0001, now, 0.04);
      }
    }
  }

  function pulseHaptic(ms) {
    if (navigator.vibrate) {
      try {
        navigator.vibrate(ms);
      } catch (_) {}
    }
  }

  function hexToRgb(hex) {
    const clean = hex.replace('#', '');
    return {
      r: parseInt(clean.slice(0, 2), 16),
      g: parseInt(clean.slice(2, 4), 16),
      b: parseInt(clean.slice(4, 6), 16),
    };
  }

  function lerpColor(hexA, hexB, t) {
    const a = hexToRgb(hexA);
    const b = hexToRgb(hexB);
    const cl = Math.max(0, Math.min(1, t));
    return `rgb(${Math.round(a.r + (b.r - a.r) * cl)}, ${Math.round(
      a.g + (b.g - a.g) * cl
    )}, ${Math.round(a.b + (b.b - a.b) * cl)})`;
  }

  function projectPoint3D(wx, wy, wz, cam) {
    const effZ = cam.truckBodyRoll
      ? wz + (wy - (cam.rollCenterY !== undefined ? cam.rollCenterY : cam.cy)) * cam.truckBodyRoll
      : wz;
    const dx = wx - cam.cx;
    const dy = wy - cam.cy;
    const rx = dx * cam.cosYaw - dy * cam.sinYaw;
    const ry = dx * cam.sinYaw + dy * cam.cosYaw;

    const px = rx * cam.scale;
    const py = (ry * SIN_PITCH - effZ * COS_PITCH) * cam.scale;

    return {
      sx: cam.ox + px * cam.cosRoll - py * cam.sinRoll + cam.shakeX,
      sy: cam.oy + px * cam.sinRoll + py * cam.cosRoll + cam.shakeY,
      depth: ry * COS_PITCH + effZ * SIN_PITCH,
    };
  }

  function pointInScreenPoly(px, py, pts) {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const xi = pts[i].sx;
      const yi = pts[i].sy;
      const xj = pts[j].sx;
      const yj = pts[j].sy;
      const intersect =
        yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-9) + xi;
      if (intersect) inside = !inside;
    }
    return inside;
  }

  function pointInConvexPolygon(pt, poly) {
    let sign = 0;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      const cross = (b.x - a.x) * (pt.y - a.y) - (b.y - a.y) * (pt.x - a.x);
      if (Math.abs(cross) < 1e-6) continue;
      const s = cross > 0 ? 1 : -1;
      if (sign === 0) sign = s;
      else if (sign !== s) return false;
    }
    return true;
  }

  function getStaticTestCam(gridSize) {
    return {
      cx: (gridSize - 1) / 2,
      cy: (gridSize - 1) / 2,
      cosYaw: Math.cos(BASE_YAW),
      sinYaw: Math.sin(BASE_YAW),
      cosRoll: 1,
      sinRoll: 0,
      scale: 40,
      ox: 0,
      oy: 0,
      shakeX: 0,
      shakeY: 0,
    };
  }

  function getCubeProjectedHullAt45(c, cam) {
    return [
      projectPoint3D(c.x - 0.5, c.y - 0.5, c.z + 1, cam),
      projectPoint3D(c.x + 0.5, c.y - 0.5, c.z + 1, cam),
      projectPoint3D(c.x + 0.5, c.y - 0.5, c.z, cam),
      projectPoint3D(c.x + 0.5, c.y + 0.5, c.z, cam),
      projectPoint3D(c.x - 0.5, c.y + 0.5, c.z, cam),
      projectPoint3D(c.x - 0.5, c.y + 0.5, c.z + 1, cam),
    ].map((p) => ({ x: p.sx, y: p.sy }));
  }

  function getCubeFaceSamplesAt45(c, cam) {
    return [
      projectPoint3D(c.x, c.y, c.z + 1, cam),
      projectPoint3D(c.x - 0.2, c.y - 0.2, c.z + 1, cam),
      projectPoint3D(c.x + 0.2, c.y + 0.2, c.z + 1, cam),
      projectPoint3D(c.x, c.y + 0.5, c.z + 0.5, cam),
      projectPoint3D(c.x - 0.15, c.y + 0.5, c.z + 0.3, cam),
      projectPoint3D(c.x + 0.5, c.y, c.z + 0.5, cam),
      projectPoint3D(c.x + 0.5, c.y - 0.15, c.z + 0.3, cam),
    ].map((p) => ({ x: p.sx, y: p.sy }));
  }

  function allCubesClearlyVisible(cubes, gridSize) {
    const cam = getStaticTestCam(gridSize);
    const sorted = cubes.slice().sort((a, b) => {
      const da = a.x + a.y;
      const db = b.x + b.y;
      if (da !== db) return da - db;
      return a.z - b.z;
    });
    const hulls = sorted.map((c) => getCubeProjectedHullAt45(c, cam));

    for (let i = 0; i < sorted.length; i++) {
      const samples = getCubeFaceSamplesAt45(sorted[i], cam);
      let vis = 0;
      for (const pt of samples) {
        let occ = false;
        for (let j = i + 1; j < sorted.length; j++) {
          if (pointInConvexPolygon(pt, hulls[j])) {
            occ = true;
            break;
          }
        }
        if (!occ) vis++;
      }
      if (vis < 2) return false;
    }
    return true;
  }

  function resolveLevelForRound(roundNum) {
    const idx = Math.min(
      BASE_LEVELS.length - 1,
      Math.max(0, Math.floor((roundNum - 1) / ROUNDS_PER_LEVEL))
    );
    return BASE_LEVELS[idx];
  }

  function generateStationaryCubes(countNeeded, G, maxH, innerMin, innerMax, spacious) {
    for (let attempt = 0; attempt < 160; attempt++) {
      const heights = Array.from({ length: G }, () => Array(G).fill(0));
      const cubes = [];
      const motif = spacious ? 1 : attempt % 3;
      const cells = [];
      for (let x = innerMin; x <= innerMax; x++) {
        for (let y = innerMin; y <= innerMax; y++) {
          cells.push({ x, y });
        }
      }

      let guard = 0;
      while (cubes.length < countNeeded && guard < 150) {
        guard++;
        const cell = cells[Math.floor(Math.random() * cells.length)];
        const { x, y } = cell;
        const h = heights[x][y];
        if (h >= maxH) continue;

        if (motif === 0) {
          if (x > innerMin && heights[x - 1][y] < h) continue;
          if (y > innerMin && heights[x][y - 1] < h) continue;
        } else if (motif === 1) {
          if (h > 0 && (x + y) % 2 === 1 && Math.random() < 0.6) continue;
        }

        const candidate = { x, y, z: h, wx: x, wy: y, wz: h, carriedBy: -1 };
        if (allCubesClearlyVisible(cubes.concat(candidate), G)) {
          heights[x][y] = h + 1;
          cubes.push(candidate);
        }
      }

      if (cubes.length === countNeeded) return cubes;
    }

    const fallback = [];
    for (let x = innerMin; x <= innerMax && fallback.length < countNeeded; x++) {
      for (let y = innerMin; y <= innerMax && fallback.length < countNeeded; y++) {
        fallback.push({ x, y, z: 0, wx: x, wy: y, wz: 0, carriedBy: -1 });
      }
    }
    return fallback;
  }

  // Birds accompany Swinging Crane Pallet ('sway'); Rats accompany Human Movers ('carriers')!
  function initLevelEntities(levelId, cubes, G) {
    state.rats = [];
    state.birds = [];
    state.movers = [];
    state.splashes = [];
    state.splashRipples = [];
    state.nextSplashAtSec = 0.08;

    if (levelId === 'truck') {
      const startRight = state.round % 2 === 1;
      state.truck = {
        yaw: BASE_YAW,
        startYaw: BASE_YAW,
        targetYaw: BASE_YAW,
        steerAngle: 0,
        bodyRoll3D: 0,
        phase: 'cruise',
        phaseTimer: 0.25,
        turnSide: startRight ? 'right' : 'left',
        autoSeq: startRight ? ['right', 'left', 'left', 'right'] : ['left', 'right', 'right', 'left'],
        autoIdx: 0,
        slidThisTurn: false,
        columnSlides: [],
        occluders: [],
        lastVisibleActiveCount: 0,
        prevBlinkOn: false,
        prevBumpIdx: 0,
      };
      cubes.forEach((c) => {
        c.wx = c.x;
        c.wy = c.y;
        c.wz = c.z;
      });
    }

    if (levelId === 'ship') {
      const chanAng = 0.26;
      const initHalf = 11.5 + G * 0.9;
      state.nextSeagullAtSec = 1.3 + Math.random() * 1.4;
      state.ship = {
        dir: 1,
        u: 0,
        passDuration: 4.8 + G * 0.3,
        pauseDuration: 0.22,
        pauseTimer: 0,
        inPause: false,
        chanAng,
        travelHalf: initHalf,
        s: -initHalf,
        heading: chanAng,
        heaveZ: 0,
        roll3D: 0,
        pitch3D: 0,
        hornPlayedThisRound: false,
      };
      const mid = (G - 1) * 0.5;
      const cosH = Math.cos(chanAng);
      const sinH = Math.sin(chanAng);
      const shipX = -initHalf * cosH;
      const shipY = -initHalf * sinH;
      cubes.forEach((c) => {
        const du = c.x - mid;
        const dv = c.y - mid;
        c.wx = shipX + du * cosH - dv * sinH;
        c.wy = shipY + du * sinH + dv * cosH;
        c.wz = c.z;
        c.shipYaw = chanAng;
      });
    }

    if (levelId === 'carriers') {
      state.nextRatSqueakAtSec = 2.4 + Math.random() * 2.2;
      const ratCount = 6;
      const furs = ['#5c626d', '#6e5d4f', '#4e5561', '#7d6b5d'];
      const cx = (G - 1) / 2;
      for (let i = 0; i < ratCount; i++) {
        const angle = (i / ratCount) * Math.PI * 2;
        state.rats.push({
          wx: cx + Math.cos(angle) * (G * 0.44),
          wy: cx + Math.sin(angle) * (G * 0.44),
          tx: cx + Math.cos(angle + 1.4) * (G * 0.5),
          ty: cx + Math.sin(angle + 1.4) * (G * 0.5),
          heading: angle + Math.PI / 2,
          speed: 2.4 + Math.random() * 1.3,
          pauseUntil: 0,
          phase: Math.random() * Math.PI * 2,
          fur: furs[i % furs.length],
        });
      }
    }

    if (levelId === 'sway') {
      state.nextBirdChirpAtSec = 0.95 + Math.random() * 1.4;
      state.sway = {
        phase: 'swinging',
        platformZ: 0,
        lowerTargetZ: -13.5,
        phaseT: 0,
        swingPhase: 0,
        yawPhase: 0,
        swingAmp: 1,
        ampAtPhaseStart: 1,
        lastDropSide: 0,
        droppedCount: 0,
        dropQuota: Math.max(3, Math.min(cubes.length - 1, Math.ceil(cubes.length * 0.5))),
        nextDropAtSec: 1.75,
        swingStopAtSec: 7.4,
      };
      cubes.forEach((c) => {
        c.wx = c.x;
        c.wy = c.y;
        c.wz = c.z;
        c.swayFalling = false;
        c.swayFallen = false;
        c.onSurface = true;
        c.slideSpeed = 0;
        c.outX = 0;
        c.outY = 0;
        c.fallYaw = 0;
        c.fallVX = 0;
        c.fallVY = 0;
        c.fallVZ = 0;
        c.fallSpin = 0;
      });

      const swoopCount = 4;
      const perchCount = 2;
      const cx = (G - 1) / 2;

      for (let i = 0; i < swoopCount; i++) {
        state.birds.push({
          kind: 'swoop',
          orbitPhase: (i / swoopCount) * Math.PI * 2,
          orbitSpeed: (0.76 + (i % 2) * 0.24) * (i % 2 === 0 ? 1 : -1),
          radiusX: G * (0.6 + (i % 3) * 0.11),
          radiusY: G * (0.45 + ((i + 1) % 3) * 0.1),
          baseZ: 1.95 + (i % 3) * 0.45,
          wx: cx,
          wy: cx,
          wz: 2.2,
          heading: 0,
          flapPhase: Math.random() * Math.PI * 2,
          style: BIRD_STYLES[i % BIRD_STYLES.length],
          isPerched: false,
        });
      }

      const stationaryCubes = cubes.filter((c) => c.carriedBy === -1);
      const topByCol = new Map();
      stationaryCubes.forEach((c) => {
        const key = `${c.x},${c.y}`;
        if (!topByCol.has(key) || topByCol.get(key).z < c.z) {
          topByCol.set(key, c);
        }
      });
      const perches = Array.from(topByCol.values());

      for (let i = 0; i < perchCount && perches.length > 0; i++) {
        const targetCube = perches[(i * 2) % perches.length];
        state.birds.push({
          kind: 'perch',
          wx: targetCube.wx,
          wy: targetCube.wy,
          wz: targetCube.z + 1.04,
          fromX: targetCube.wx,
          fromY: targetCube.wy,
          fromZ: targetCube.z + 1.04,
          toCube: targetCube,
          flightT: 1,
          perchUntilSec: 0.85 + i * 0.55,
          heading: Math.PI * 0.25,
          flapPhase: Math.random() * Math.PI * 2,
          style: BIRD_STYLES[(i + 1) % BIRD_STYLES.length],
          isPerched: true,
        });
      }
    }
  }

  function randomSkewYaw() {
    return (Math.random() < 0.5 ? -1 : 1) * (0.08 + Math.random() * 0.24);
  }

  function clampLat(v) {
    return Math.max(-0.88, Math.min(0.88, v));
  }

  // Builds a non-grid conveyor cluster of size k (1..6), including 2-box & 3-box irregular bases stacked up to 3 high (z=0,1,2)
  function buildIrregularConveyorPile(k, wantThreeHigh) {
    if (k <= 1) {
      return [
        {
          ds: 0,
          dlat: (Math.random() * 2 - 1) * 0.84,
          z: 0,
          localYaw: randomSkewYaw(),
        },
      ];
    }

    if (k === 2) {
      if (Math.random() < 0.45) {
        const baseLat = (Math.random() * 2 - 1) * 0.68;
        return [
          { ds: 0, dlat: baseLat, z: 0, localYaw: randomSkewYaw() },
          {
            ds: (Math.random() - 0.5) * 0.14,
            dlat: clampLat(baseLat + (Math.random() - 0.5) * 0.14),
            z: 1,
            localYaw: randomSkewYaw(),
          },
        ];
      }
      const leftFirst = Math.random() < 0.5;
      const latA = leftFirst ? -0.85 + Math.random() * 0.22 : 0.63 + Math.random() * 0.22;
      const latB = leftFirst ? 0.63 + Math.random() * 0.22 : -0.85 + Math.random() * 0.22;
      return [
        { ds: 0, dlat: latA, z: 0, localYaw: randomSkewYaw() },
        { ds: -(0.36 + Math.random() * 0.38), dlat: latB, z: 0, localYaw: randomSkewYaw() },
      ];
    }

    if (k === 3 && !wantThreeHigh) {
      // Irregular 2-box staggered base + 1 straddling bridge box on top (non-1x1 base!)
      for (let attempt = 0; attempt < 25; attempt++) {
        const cLat = (Math.random() * 2 - 1) * 0.24;
        const b0 = {
          ds: -(0.28 + Math.random() * 0.25),
          dlat: clampLat(cLat - (0.54 + Math.random() * 0.1)),
          z: 0,
          localYaw: randomSkewYaw(),
        };
        const b1 = {
          ds: 0,
          dlat: clampLat(b0.dlat + 1.12 + Math.random() * 0.14),
          z: 0,
          localYaw: randomSkewYaw(),
        };
        const bridgeT = 0.35 + Math.random() * 0.3;
        const m0 = {
          ds: b0.ds + (b1.ds - b0.ds) * bridgeT,
          dlat: clampLat(b0.dlat + (b1.dlat - b0.dlat) * bridgeT),
          z: 1,
          localYaw: randomSkewYaw(),
        };
        const cand = [b0, b1, m0];
        if (
          allCubesClearlyVisible(
            cand.map((p) => ({ x: 2.5 + p.ds, y: 2.5 + p.dlat, z: p.z })),
            6
          )
        ) {
          return cand;
        }
      }
    }

    // k >= 4 (or forced 3-high): Irregular 2-box or 3-box L/triangle base stacked up to 3 boxes high (z = 0, 1, 2)!
    for (let attempt = 0; attempt < 40; attempt++) {
      const baseN = k <= 4 ? 2 : k === 5 ? (attempt % 2 === 0 ? 3 : 2) : 3;
      const cLat = (Math.random() * 2 - 1) * 0.18;

      // Back-left anchor box (z = 0)
      const b0 = {
        ds: -(0.95 + Math.random() * 0.28),
        dlat: clampLat(cLat - (0.54 + Math.random() * 0.16)),
        z: 0,
        localYaw: randomSkewYaw(),
      };
      // Staggered side box (z = 0)
      const b1 = {
        ds: b0.ds + 0.28 + Math.random() * 0.38,
        dlat: clampLat(b0.dlat + 1.14 + Math.random() * 0.16),
        z: 0,
        localYaw: randomSkewYaw(),
      };
      if (Math.hypot(b1.ds - b0.ds, b1.dlat - b0.dlat) < 1.1) continue;

      const pile = [b0, b1];
      if (baseN >= 3) {
        // Forward L/triangle base box (z = 0)
        const b2 = {
          ds: 0,
          dlat: clampLat(b0.dlat + 0.15 + Math.random() * 0.55),
          z: 0,
          localYaw: randomSkewYaw(),
        };
        if (
          Math.hypot(b2.ds - b0.ds, b2.dlat - b0.dlat) < 1.1 ||
          Math.hypot(b2.ds - b1.ds, b2.dlat - b1.dlat) < 1.1
        ) {
          continue;
        }
        pile.push(b2);
      }

      const rem = k - pile.length; // >= 2 when k >= 4
      const topZ2Count = wantThreeHigh && rem >= 2 ? 1 : 0;
      const midN = rem - topZ2Count;

      // Place middle-tier (z = 1) boxes straddling/bridging or offset on the irregular base
      const midBoxes = [];
      const t0 = 0.22 + Math.random() * 0.26;
      const m0 = {
        ds: b0.ds + (b1.ds - b0.ds) * t0,
        dlat: clampLat(b0.dlat + (b1.dlat - b0.dlat) * t0),
        z: 1,
        localYaw: randomSkewYaw(),
      };
      midBoxes.push(m0);
      pile.push(m0);

      if (midN >= 2) {
        const anchorB = pile.length >= 3 && baseN >= 3 ? pile[2] : b1;
        const m1 = {
          ds: anchorB.ds + (Math.random() - 0.5) * 0.18,
          dlat: clampLat(anchorB.dlat + (Math.random() - 0.5) * 0.18),
          z: 1,
          localYaw: randomSkewYaw(),
        };
        if (Math.hypot(m1.ds - m0.ds, m1.dlat - m0.dlat) < 1.08) continue;
        midBoxes.push(m1);
        pile.push(m1);
      }

      if (midN >= 3) {
        const m2 = {
          ds: b1.ds + (Math.random() - 0.5) * 0.16,
          dlat: clampLat(b1.dlat + (Math.random() - 0.5) * 0.16),
          z: 1,
          localYaw: randomSkewYaw(),
        };
        if (
          midBoxes.some((mb) => Math.hypot(m2.ds - mb.ds, m2.dlat - mb.dlat) < 1.08)
        ) {
          continue;
        }
        midBoxes.push(m2);
        pile.push(m2);
      }

      if (topZ2Count === 1) {
        // 3rd-level box (z = 2, 3 boxes high!) perched atop the back-most z = 1 box
        const hostM = midBoxes[0];
        pile.push({
          ds: hostM.ds + (Math.random() - 0.5) * 0.12,
          dlat: clampLat(hostM.dlat + (Math.random() - 0.5) * 0.12),
          z: 2,
          localYaw: randomSkewYaw(),
        });
      }

      // Shift ds so front-most box in the pile sits at ds = 0
      const maxDS = Math.max(...pile.map((p) => p.ds));
      pile.forEach((p) => {
        p.ds -= maxDS;
      });

      if (
        allCubesClearlyVisible(
          pile.map((p) => ({ x: 2.5 + p.ds, y: 2.5 + p.dlat, z: p.z })),
          6
        )
      ) {
        return pile;
      }
    }

    // Guaranteed visible fallback 3-high irregular 2-base stack
    const fb = [
      { ds: -0.45, dlat: -0.58, z: 0, localYaw: randomSkewYaw() },
      { ds: 0, dlat: 0.58, z: 0, localYaw: randomSkewYaw() },
      { ds: -0.32, dlat: -0.36, z: 1, localYaw: randomSkewYaw() },
    ];
    if (k >= 4) {
      fb.push({ ds: -0.34, dlat: -0.38, z: 2, localYaw: randomSkewYaw() });
    }
    for (let extra = fb.length; extra < k; extra++) {
      fb.push({
        ds: -1.35 * (extra - 2),
        dlat: extra % 2 === 0 ? 0.52 : -0.48,
        z: 0,
        localYaw: randomSkewYaw(),
      });
    }
    return fb;
  }

  function partitionConveyorGroups(target) {
    if (target <= 5) {
      return [
        { size: 4, threeHigh: true },
        { size: 1, threeHigh: false },
      ];
    }
    if (target === 6) {
      return [
        { size: 4, threeHigh: true },
        { size: 1, threeHigh: false },
        { size: 1, threeHigh: false },
      ];
    }

    const groups = [];
    const mainSize = target >= 11 ? 5 : 4;
    groups.push({ size: mainSize, threeHigh: true });
    let rem = target - mainSize;

    // On larger parcel counts, add a second 3-high irregular stack or 3-box bridge pile
    if (rem >= 8) {
      const secondPile = rem >= 11 ? 5 : 4;
      groups.push({ size: secondPile, threeHigh: true });
      rem -= secondPile;
    } else if (rem >= 4) {
      groups.push({ size: 3, threeHigh: false });
      rem -= 3;
    }

    while (rem > 0) {
      if (rem >= 3 && Math.random() < 0.42) {
        groups.push({ size: 3, threeHigh: false });
        rem -= 3;
      } else if (rem >= 2 && Math.random() < 0.5) {
        groups.push({ size: 2, threeHigh: false });
        rem -= 2;
      } else {
        groups.push({ size: 1, threeHigh: false });
        rem -= 1;
      }
    }

    // Shuffle group order along the belt
    for (let i = groups.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = groups[i];
      groups[i] = groups[j];
      groups[j] = tmp;
    }
    return groups;
  }

  function generateConveyorFormation(target) {
    const G = 6;
    const groupSpecs = partitionConveyorGroups(target);
    const builtGroups = [];
    let sCursor = 0;

    for (let g = 0; g < groupSpecs.length; g++) {
      const spec = groupSpecs[g];
      const pile = buildIrregularConveyorPile(spec.size, spec.threeHigh);
      const minDS = Math.min(...pile.map((p) => p.ds));
      const shifted = pile.map((p) => ({
        beltS: -sCursor + p.ds,
        beltLat: p.dlat,
        z: p.z,
        localYaw: p.localYaw,
        groupIdx: g,
      }));
      builtGroups.push(shifted);
      // Advance cursor past the back of this pile plus an irregular open gap
      const pileLength = -minDS;
      sCursor += pileLength + 1.55 + Math.random() * 0.95;
    }

    // Ensure separation between first & last group exceeds visible belt window (7.8 units)
    // so ALL boxes are NEVER visible on the conveyor belt at once!
    if (builtGroups.length >= 2) {
      const firstGroupMinS = Math.min(...builtGroups[0].map((b) => b.beltS));
      const lastGroupMaxS = Math.max(
        ...builtGroups[builtGroups.length - 1].map((b) => b.beltS)
      );
      const clearGap = firstGroupMinS - lastGroupMaxS; // positive gap between group 0 tail and last group head
      const neededGap = 8.45;
      if (clearGap < neededGap) {
        const extraPerStep = (neededGap - clearGap) / (builtGroups.length - 1);
        for (let g = 1; g < builtGroups.length; g++) {
          const shift = -extraPerStep * g;
          builtGroups[g].forEach((b) => {
            b.beltS += shift;
          });
        }
      }
    }

    const allRaw = [];
    builtGroups.forEach((grp) => allRaw.push(...grp));

    // Sort in exact conveyor emergence order (beltS closest to 0 emerges first, bottom-to-top within stack)
    allRaw.sort((a, b) => {
      if (Math.abs(b.beltS - a.beltS) > 0.08) return b.beltS - a.beltS;
      if (a.z !== b.z) return a.z - b.z;
      return a.beltLat - b.beltLat;
    });

    const startX0 = CONVEYOR_ENTRY_X - 0.62;
    const cubes = allRaw.map((item, idx) => ({
      x: 0,
      y: 2,
      z: item.z,
      wx: startX0 + item.beltS,
      wy: CONVEYOR_CENTER_Y + item.beltLat,
      wz: item.z,
      beltS: item.beltS,
      fallTriggerS: item.beltS,
      beltLat: item.beltLat,
      localYaw: item.localYaw,
      renderYaw: item.localYaw,
      tumbleSpin: (idx % 2 === 0 ? 1 : -1) * (0.55 + (idx % 3) * 0.18),
      dropSoundCycle: -1,
      onConveyor: true,
      visibleOnBelt: false,
      carriedBy: -1,
      order: idx + 1,
    }));

    // Ensure upper stacked boxes never start falling before their supporting base box tips over the roller
    for (let zLayer = 1; zLayer <= 3; zLayer++) {
      for (let i = 0; i < cubes.length; i++) {
        const c = cubes[i];
        if (c.z !== zLayer) continue;
        let minSupportS = c.beltS;
        for (let j = 0; j < cubes.length; j++) {
          const b = cubes[j];
          if (b.z >= c.z) continue;
          if (Math.hypot(b.beltS - c.beltS, b.beltLat - c.beltLat) < 0.96) {
            minSupportS = Math.min(minSupportS, b.fallTriggerS);
          }
        }
        c.fallTriggerS = minSupportS;
      }
    }

    const streamSpan = Math.max(...cubes.map((c) => -c.fallTriggerS));
    const sirenDuration = 1.45;
    const beltSpeed = 2.65;
    // Extra travel past CONVEYOR_EXIT_X so even the last 3-high stack tumbles completely down into the drop chute
    const totalTravel = CONVEYOR_EXIT_X + 2.48 - startX0 + streamSpan;
    const passDuration = totalTravel / beltSpeed;
    const pauseAfterPass = 0.55;
    // Sped-up conveyor replay duration when solved (~3.4x faster than normal belt speed!)
    const fastReplaySec = Math.min(3.25, Math.max(2.2, totalTravel / 9.1));

    state.conveyor = {
      streamSpan,
      sirenDuration,
      beltSpeed,
      pauseAfterPass,
      passDuration,
      cycleDuration: sirenDuration + passDuration + pauseAfterPass,
      totalTravel,
      revealDurationMs: Math.round(fastReplaySec * 1000 + 300),
      cycleIndex: -1,
      sirenActive: true,
      beltScroll: 0,
      startX0,
    };

    initLevelEntities('conveyor', cubes, G);
    return { cubes, count: cubes.length, gridSize: G };
  }

  // Guarantees clearly visible double (2-high) and triple (3-high) stacked columns inside the moving van
  function generateTruckFormation(rawTarget, preset) {
    const G = preset.grid;
    const target = Math.max(6, rawTarget);
    const maxH = Math.max(3, preset.maxH);

    for (let attempt = 0; attempt < 240; attempt++) {
      const heights = Array.from({ length: G }, () => Array(G).fill(0));
      const cubes = [];

      // Seed explicit triple (3-high) and double (2-high) stacks scaled to target count
      const planned = [3, 2];
      if (target >= 10) planned.push(attempt % 2 === 0 ? 3 : 2);
      if (target >= 13) planned.push(2);
      if (target >= 16) planned.push(3);

      const allCells = [];
      for (let x = 0; x < G; x++) {
        for (let y = 0; y < G; y++) {
          allCells.push({ x, y });
        }
      }

      // Shuffle cells, biasing earlier picks slightly away from the very frontmost corner (G-1, G-1)
      // so 3-high stacks never occlude smaller boxes behind them at the initial 45-degree angle
      const shuffled = allCells
        .slice()
        .sort((a, b) => a.x + a.y - (b.x + b.y) + (Math.random() - 0.5) * 3.4);

      let possible = true;
      for (const wantH of planned) {
        if (cubes.length + wantH > target) continue;
        let placed = false;
        for (const cell of shuffled) {
          if (heights[cell.x][cell.y] !== 0) continue;
          const stackCubes = [];
          for (let z = 0; z < wantH; z++) {
            stackCubes.push({
              x: cell.x,
              y: cell.y,
              z,
              wx: cell.x,
              wy: cell.y,
              wz: z,
              carriedBy: -1,
            });
          }
          if (allCubesClearlyVisible(cubes.concat(stackCubes), G)) {
            heights[cell.x][cell.y] = wantH;
            cubes.push(...stackCubes);
            placed = true;
            break;
          }
        }
        if (!placed) {
          possible = false;
          break;
        }
      }
      if (!possible) continue;

      let guard = 0;
      while (cubes.length < target && guard < 180) {
        guard++;
        const cell = allCells[Math.floor(Math.random() * allCells.length)];
        const h = heights[cell.x][cell.y];
        if (h >= maxH) continue;
        const cand = {
          x: cell.x,
          y: cell.y,
          z: h,
          wx: cell.x,
          wy: cell.y,
          wz: h,
          carriedBy: -1,
        };
        if (allCubesClearlyVisible(cubes.concat(cand), G)) {
          heights[cell.x][cell.y] = h + 1;
          cubes.push(cand);
        }
      }

      if (cubes.length !== target) continue;

      let hasDouble = false;
      let hasTriple = false;
      for (let x = 0; x < G; x++) {
        for (let y = 0; y < G; y++) {
          if (heights[x][y] === 2) hasDouble = true;
          if (heights[x][y] >= 3) hasTriple = true;
        }
      }
      if (!hasDouble || !hasTriple) continue;

      const sorted = cubes.slice().sort((a, b) => {
        const da = a.x + a.y;
        const db = b.x + b.y;
        if (da !== db) return da - db;
        return a.z - b.z;
      });
      sorted.forEach((c, idx) => {
        c.order = idx + 1;
      });
      initLevelEntities('truck', sorted, G);
      return { cubes: sorted, count: sorted.length, gridSize: G };
    }

    // Deterministic fallback with guaranteed 3-high + 2-high stacks
    const fallback = generateStationaryCubes(target, G, maxH, 0, G - 1, false);
    fallback.forEach((c, idx) => {
      c.order = idx + 1;
    });
    initLevelEntities('truck', fallback, G);
    return { cubes: fallback, count: fallback.length, gridSize: G };
  }

  function generateCubeFormation(levelId) {
    const preset = DIFFICULTY_PRESETS[state.difficulty] || DIFFICULTY_PRESETS.medium;
    const target = preset.min + Math.floor(Math.random() * (preset.max - preset.min + 1));

    if (levelId === 'conveyor') {
      return generateConveyorFormation(target);
    }

    if (levelId === 'truck') {
      return generateTruckFormation(target, preset);
    }

    if (levelId === 'carriers') {
      const G = 6;
      const numMovers = 3;
      const initialCarried = Math.min(2, Math.max(1, Math.floor(target / 4)));
      const stationaryNeeded = Math.max(3, target - initialCarried);
      const stationary = generateStationaryCubes(
        stationaryNeeded,
        G,
        Math.min(3, preset.maxH),
        1,
        4,
        false
      );

      const perimeterStarts = [
        { x: 0, y: 2, heading: 0 },
        { x: 5, y: 3, heading: Math.PI },
        { x: 2, y: 5, heading: -Math.PI / 2 },
      ];

      const movers = [];
      const allCubes = stationary.slice();

      for (let m = 0; m < numMovers; m++) {
        const st = perimeterStarts[m % perimeterStarts.length];
        let carriedCube = null;
        if (m < initialCarried) {
          carriedCube = {
            x: st.x,
            y: st.y,
            z: 0,
            wx: st.x + Math.cos(st.heading) * 0.26,
            wy: st.y + Math.sin(st.heading) * 0.26,
            wz: 0.44,
            carriedBy: m,
          };
          allCubes.push(carriedCube);
        }

        movers.push({
          id: m,
          fromX: st.x,
          fromY: st.y,
          toX: st.x,
          toY: st.y,
          wx: st.x,
          wy: st.y,
          moveT: 1,
          speed: 1.65 + (m % 2) * 0.22,
          heading: st.heading,
          walkPhase: m * 1.9,
          cube: carriedCube,
          action: null,
          stepsSinceAction: 1,
          minStepsBeforeAction: 1,
          outfit: MOVER_OUTFITS[m % MOVER_OUTFITS.length],
        });
      }

      allCubes.forEach((c, idx) => {
        c.order = idx + 1;
      });

      initLevelEntities(levelId, allCubes, G);
      state.movers = movers;
      return { cubes: allCubes, count: allCubes.length, gridSize: G };
    }

    const isSpacious = levelId === 'slide' || levelId === 'rotate';
    const G = isSpacious ? Math.max(5, preset.grid) : preset.grid;
    const maxH = levelId === 'slide' ? Math.min(2, preset.maxH) : preset.maxH;

    const cubes = generateStationaryCubes(target, G, maxH, 0, G - 1, isSpacious);
    const sorted = cubes.slice().sort((a, b) => {
      const da = a.x + a.y;
      const db = b.x + b.y;
      if (da !== db) return da - db;
      return a.z - b.z;
    });
    sorted.forEach((c, idx) => {
      c.order = idx + 1;
    });

    initLevelEntities(levelId, sorted, G);
    return { cubes: sorted, count: sorted.length, gridSize: G };
  }

  function computeCubeBounceZ(cube, levelId, tSec, motionAmp) {
    if (motionAmp <= 0.001 || cube.carriedBy !== -1) return 0;

    if (levelId === 'truck') {
      const cycle = 1.45;
      const lag = (cube.wx + cube.wy) * 0.045;
      const localT = (tSec - lag) % cycle;
      let hop = 0;
      if (localT > 0 && localT < 0.38) {
        const u = localT / 0.38;
        hop = Math.sin(u * Math.PI) * (0.22 + cube.z * 0.08);
      }
      const gravel = Math.sin(tSec * 26 + cube.wx * 3.1 + cube.wy * 2.3) * 0.018;
      return Math.max(0, hop + gravel) * motionAmp;
    }

    if (levelId === 'ship') {
      // Subtle cargo jostle when the boat's bow slaps a larger ocean swell
      const swell = Math.max(0, Math.sin(tSec * 2.15 - cube.x * 0.35));
      const crestJostle = Math.pow(swell, 4) * (0.08 + cube.z * 0.032);
      return crestJostle * motionAmp;
    }

    return 0;
  }

  function getStationaryColumnMap() {
    const colMap = new Map();
    for (const c of state.cubes) {
      if (c.carriedBy !== -1) continue;
      const k = `${c.x},${c.y}`;
      if (!colMap.has(k)) colMap.set(k, []);
      colMap.get(k).push(c);
    }
    for (const list of colMap.values()) {
      list.sort((a, b) => a.z - b.z);
    }
    return colMap;
  }

  function tryStartMoverBoxTransfer(mv, G, moverFootprints, lockedCols) {
    const gx = mv.toX;
    const gy = mv.toY;
    const neighbors = [
      [gx + 1, gy],
      [gx - 1, gy],
      [gx, gy + 1],
      [gx, gy - 1],
    ];
    const colMap = getStationaryColumnMap();

    if (mv.cube !== null) {
      // Currently carrying a box: look for an inner tile to stack onto (h=1..2) or set down on floor (h=0)
      const candidates = [];
      const stationaryNow = state.cubes.filter((c) => c.carriedBy === -1);

      for (const [tx, ty] of neighbors) {
        if (tx < 1 || tx > G - 2 || ty < 1 || ty > G - 2) continue;
        const key = `${tx},${ty}`;
        if (lockedCols.has(key) || moverFootprints.has(key)) continue;

        const stack = colMap.get(key) || [];
        const h = stack.length;
        if (h > 2) continue; // Cap stacks at 3 cubes tall

        const sim = stationaryNow
          .map((c) => ({ x: c.x, y: c.y, z: c.z }))
          .concat({ x: tx, y: ty, z: h });
        if (!allCubesClearlyVisible(sim, G)) continue;

        // Strongly favor stacking on top of existing cubes (h >= 1) while also allowing floor drops (h === 0)
        const weight = h >= 1 ? 3.2 : 1.0;
        candidates.push({ tx, ty, tz: h, key, score: weight * (0.7 + Math.random() * 0.6) });
      }

      if (!candidates.length) return false;
      candidates.sort((a, b) => b.score - a.score);
      const pick = candidates[0];

      mv.heading = Math.atan2(pick.ty - gy, pick.tx - gx);
      lockedCols.add(pick.key);
      mv.action = {
        kind: 'drop',
        cube: mv.cube,
        colKey: pick.key,
        tx: pick.tx,
        ty: pick.ty,
        tz: pick.tz,
        startX: mv.cube.wx,
        startY: mv.cube.wy,
        startZ: mv.cube.wz,
        t: 0,
        duration: 0.42,
      };
      return true;
    } else {
      // Currently empty-handed: look for an adjacent stack to bring a top box down (h >= 2) or pick up from floor (h === 1)
      let totalStationary = 0;
      for (const list of colMap.values()) totalStationary += list.length;
      if (totalStationary <= 2) return false;

      const candidates = [];
      for (const [tx, ty] of neighbors) {
        if (tx < 0 || tx >= G || ty < 0 || ty >= G) continue;
        const key = `${tx},${ty}`;
        if (lockedCols.has(key)) continue;
        const stack = colMap.get(key);
        if (!stack || stack.length === 0) continue;

        const topCube = stack[stack.length - 1];
        // Prefer taller stacks so movers frequently bring high boxes down!
        const weight = stack.length >= 2 ? 3.6 : 1.0;
        candidates.push({ tx, ty, topCube, key, score: weight * (0.7 + Math.random() * 0.6) });
      }

      if (!candidates.length) return false;
      candidates.sort((a, b) => b.score - a.score);
      const pick = candidates[0];

      mv.heading = Math.atan2(pick.ty - gy, pick.tx - gx);
      pick.topCube.carriedBy = mv.id;
      mv.cube = pick.topCube;
      lockedCols.add(pick.key);

      mv.action = {
        kind: 'pickup',
        cube: pick.topCube,
        colKey: pick.key,
        tx: pick.tx,
        ty: pick.ty,
        tz: pick.topCube.z,
        startX: pick.topCube.wx,
        startY: pick.topCube.wy,
        startZ: pick.topCube.z,
        t: 0,
        duration: 0.42,
      };
      return true;
    }
  }

  function updateDistractionEntities(dtSec, tSec, motionAmp) {
    const G = state.gridSize;
    const lockedCols = new Set();
    for (const mv of state.movers) {
      if (mv.action) lockedCols.add(mv.action.colKey);
    }

    const stationaryOccupied = new Set(lockedCols);
    state.cubes.forEach((c) => {
      if (c.carriedBy === -1) stationaryOccupied.add(`${c.x},${c.y}`);
    });

    // Scurrying Rats on the Movers level + sparse, subtle occasional squeak
    if (
      state.phase === 'playing' &&
      state.rats.length > 0 &&
      tSec >= (state.nextRatSqueakAtSec || 2.5)
    ) {
      state.nextRatSqueakAtSec = tSec + 4.4 + Math.random() * 3.8;
      playSubtleRatSqueak();
    }

    for (const r of state.rats) {
      if (tSec < r.pauseUntil) continue;
      const dx = r.tx - r.wx;
      const dy = r.ty - r.wy;
      const dist = Math.hypot(dx, dy);

      if (dist < 0.14) {
        for (let tries = 0; tries < 10; tries++) {
          const rx = -0.45 + Math.random() * (G - 0.1);
          const ry = -0.45 + Math.random() * (G - 0.1);
          if (!stationaryOccupied.has(`${Math.round(rx)},${Math.round(ry)}`) || tries === 9) {
            r.tx = rx;
            r.ty = ry;
            break;
          }
        }
        if (Math.random() < 0.32) {
          r.pauseUntil = tSec + 0.16 + Math.random() * 0.2;
        }
      } else {
        const step = Math.min(dist, r.speed * dtSec);
        r.wx += (dx / dist) * step;
        r.wy += (dy / dist) * step;
        r.heading = Math.atan2(dy, dx);
        r.phase += dtSec * 25;
      }
    }

    // Swooping & Crate-Hopping Birds + daylight bird chirps
    if (
      state.phase === 'playing' &&
      state.birds.length > 0 &&
      tSec >= (state.nextBirdChirpAtSec || 1.2)
    ) {
      state.nextBirdChirpAtSec = tSec + 2.5 + Math.random() * 2.7;
      playBirdChirpSound();
    }

    const cx = (G - 1) / 2;
    const isSway = state.activeLevelId === 'sway' && state.sway;
    const swayZ = isSway ? state.sway.platformZ : 0;
    const swayAway = isSway && state.sway.phase !== 'swinging';
    const topCubes = [];
    if (state.birds.some((b) => b.kind === 'perch')) {
      const map = new Map();
      state.cubes.forEach((c) => {
        if (c.carriedBy !== -1 || c.swayFalling || c.swayFallen) return;
        const k = `${c.x},${c.y}`;
        if (!map.has(k) || map.get(k).z < c.z) map.set(k, c);
      });
      topCubes.push(...map.values());
    }

    for (let bi = 0; bi < state.birds.length; bi++) {
      const b = state.birds[bi];
      if (b.kind === 'swoop') {
        const a = b.orbitPhase + tSec * b.orbitSpeed;
        const nx = cx + Math.cos(a) * b.radiusX;
        const ny = cx + Math.sin(a * 1.5) * b.radiusY;
        const nz = b.baseZ + Math.sin(tSec * 2.4 + b.orbitPhase) * 0.38;
        b.heading = Math.atan2(ny - b.wy, nx - b.wx);
        b.wx = nx;
        b.wy = ny;
        b.wz = nz;
        b.isPerched = false;
      } else if (b.kind === 'perch') {
        if (state.phase === 'reveal') {
          b.isPerched = false;
          b.wz = Math.min(3.6, b.wz + dtSec * 2.2);
          b.wx += Math.cos(b.heading) * dtSec * 1.2;
          b.wy += Math.sin(b.heading) * dtSec * 1.2;
          continue;
        }

        // While the crane pallet lowers off-screen & winches back up, circle smoothly overhead
        if (swayAway || topCubes.length === 0) {
          b.isPerched = false;
          b.toCube = null;
          b.flightT = 0;
          const a = tSec * 1.25 + bi * 2.1;
          const tx = cx + Math.cos(a) * (G * 0.44);
          const ty = cx + Math.sin(a) * (G * 0.36);
          const tz = 2.35 + Math.sin(tSec * 2.8 + bi) * 0.25;
          const targetH = Math.atan2(ty - b.wy, tx - b.wx);
          const dH = ((targetH - b.heading + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
          b.heading += dH * Math.min(1, dtSec * 6.5);
          b.wx += (tx - b.wx) * Math.min(1, dtSec * 3.2);
          b.wy += (ty - b.wy) * Math.min(1, dtSec * 3.2);
          b.wz += (tz - b.wz) * Math.min(1, dtSec * 3.0);
          b.fromX = b.wx;
          b.fromY = b.wy;
          b.fromZ = b.wz;
          continue;
        }

        if (!b.toCube || b.toCube.swayFalling || b.toCube.swayFallen) {
          const nextCube = topCubes[Math.floor(Math.random() * topCubes.length)];
          b.fromX = b.wx;
          b.fromY = b.wy;
          b.fromZ = b.wz;
          b.toCube = nextCube;
          b.flightT = 0;
          b.isPerched = false;
        }

        const crateBounce = b.toCube
          ? computeCubeBounceZ(b.toCube, state.activeLevelId, tSec, motionAmp)
          : 0;

        if (b.flightT < 1) {
          b.isPerched = false;
          b.flightT = Math.min(1, b.flightT + dtSec * 1.35);
          const u = b.flightT;
          const ease = u * u * (3 - 2 * u);
          const tx = b.toCube ? b.toCube.wx : cx;
          const ty = b.toCube ? b.toCube.wy : cx;
          const tz = (b.toCube ? b.toCube.z + 1.04 + swayZ : 1.5) + crateBounce;
          if (b.toCube) {
            const targetH = Math.atan2(ty - b.fromY, tx - b.fromX);
            const dH = ((targetH - b.heading + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
            b.heading += dH * Math.min(1, dtSec * 7.5);
          }
          b.wx = b.fromX + (tx - b.fromX) * ease;
          b.wy = b.fromY + (ty - b.fromY) * ease;
          b.wz = b.fromZ + (tz - b.fromZ) * ease + Math.sin(u * Math.PI) * 0.95;
          if (b.flightT >= 1) {
            b.isPerched = true;
            b.perchUntilSec = tSec + 0.85 + Math.random() * 0.75;
          }
        } else {
          if (b.toCube) {
            b.wx = b.toCube.wx;
            b.wy = b.toCube.wy;
            b.wz = b.toCube.z + 1.04 + swayZ + crateBounce;
          }
          if (tSec >= b.perchUntilSec && topCubes.length > 1) {
            const choices = topCubes.filter((c) => c !== b.toCube);
            const nextCube = choices[Math.floor(Math.random() * choices.length)];
            b.fromX = b.wx;
            b.fromY = b.wy;
            b.fromZ = b.wz;
            b.toCube = nextCube;
            b.heading = Math.atan2(nextCube.wy - b.wy, nextCube.wx - b.wx);
            b.flightT = 0;
            b.isPerched = false;
          }
        }
      }
    }

    // Human Movers walking, picking up, stacking, and bringing boxes down!
    if (state.movers.length > 0) {
      const moverFootprints = new Set();
      state.movers.forEach((mv) => {
        moverFootprints.add(`${mv.fromX},${mv.fromY}`);
        moverFootprints.add(`${mv.toX},${mv.toY}`);
      });

      for (const mv of state.movers) {
        if (state.phase !== 'playing') {
          // Hold steady during end-of-round counting reveal
          if (!mv.action && mv.cube) {
            mv.cube.wx = mv.wx + Math.cos(mv.heading) * 0.26;
            mv.cube.wy = mv.wy + Math.sin(mv.heading) * 0.26;
            mv.cube.wz = 0.44;
          }
          continue;
        }

        // 1. Process active Drop/Stack or Pick-Up/Bring-Down transfer animation
        if (mv.action) {
          const act = mv.action;
          act.t = Math.min(1, act.t + dtSec / act.duration);
          const u = act.t;
          const ease = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;

          if (act.kind === 'drop') {
            const arc = Math.sin(u * Math.PI) * (0.28 + act.tz * 0.08);
            act.cube.wx = act.startX + (act.tx - act.startX) * ease;
            act.cube.wy = act.startY + (act.ty - act.startY) * ease;
            act.cube.wz = act.startZ + (act.tz - act.startZ) * ease + arc;

            if (act.t >= 1) {
              playBoxPutDownSound(act.tz);
              act.cube.x = act.tx;
              act.cube.y = act.ty;
              act.cube.z = act.tz;
              act.cube.wx = act.tx;
              act.cube.wy = act.ty;
              act.cube.wz = act.tz;
              act.cube.carriedBy = -1;
              stationaryOccupied.add(act.colKey);
              lockedCols.delete(act.colKey);
              mv.cube = null;
              mv.action = null;
              mv.stepsSinceAction = 0;
              mv.minStepsBeforeAction = 1 + Math.floor(Math.random() * 2);
            }
          } else if (act.kind === 'pickup') {
            const endX = mv.wx + Math.cos(mv.heading) * 0.26;
            const endY = mv.wy + Math.sin(mv.heading) * 0.26;
            const endZ = 0.44;
            const arc = Math.sin(u * Math.PI) * 0.24;
            act.cube.wx = act.startX + (endX - act.startX) * ease;
            act.cube.wy = act.startY + (endY - act.startY) * ease;
            act.cube.wz = act.startZ + (endZ - act.startZ) * ease + arc;

            if (act.t >= 1) {
              lockedCols.delete(act.colKey);
              mv.action = null;
              mv.stepsSinceAction = 0;
              mv.minStepsBeforeAction = 2 + Math.floor(Math.random() * 2);
            }
          }
          continue;
        }

        // 2. Walking between open warehouse tiles
        if (mv.moveT >= 1) {
          moverFootprints.delete(`${mv.fromX},${mv.fromY}`);
          mv.fromX = mv.toX;
          mv.fromY = mv.toY;
          mv.wx = mv.fromX;
          mv.wy = mv.fromY;
          mv.stepsSinceAction += 1;

          // Attempt to drop/stack or pick up/bring down an adjacent box!
          if (
            mv.stepsSinceAction >= mv.minStepsBeforeAction &&
            tryStartMoverBoxTransfer(mv, G, moverFootprints, lockedCols)
          ) {
            continue;
          }

          // Otherwise choose next walkable floor step (steering toward stacks when ready to act)
          const blocked = new Set(stationaryOccupied);
          for (const fp of moverFootprints) blocked.add(fp);

          const fx = Math.round(Math.cos(mv.heading));
          const fy = Math.round(Math.sin(mv.heading));
          const rawDirs = [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
          ];

          const colMap = getStationaryColumnMap();
          const scoredDirs = [];

          for (const [dx, dy] of rawDirs) {
            const nx = mv.fromX + dx;
            const ny = mv.fromY + dy;
            if (nx < 0 || nx >= G || ny < 0 || ny >= G) continue;
            if (blocked.has(`${nx},${ny}`)) continue;

            let score = Math.random() * 0.9;
            if (dx === fx && dy === fy) score += 0.65;

            if (mv.stepsSinceAction >= mv.minStepsBeforeAction) {
              if (mv.cube === null) {
                // Steer empty-handed worker toward the nearest stationary stack!
                let bestDist = 99;
                for (const list of colMap.values()) {
                  const c0 = list[0];
                  const d = Math.abs(c0.x - nx) + Math.abs(c0.y - ny) - (list.length >= 2 ? 0.45 : 0);
                  if (d < bestDist) bestDist = d;
                }
                score += Math.max(0, 5 - bestDist) * 0.55;
              } else {
                // Steer box-carrying worker toward the inner [1..4] stacking zone
                const distCenter = Math.abs(nx - cx) + Math.abs(ny - cx);
                score += Math.max(0, 4 - distCenter) * 0.45;
              }
            }

            scoredDirs.push({ nx, ny, dx, dy, score });
          }

          if (scoredDirs.length > 0) {
            scoredDirs.sort((a, b) => b.score - a.score);
            const chosen = scoredDirs[0];
            mv.toX = chosen.nx;
            mv.toY = chosen.ny;
            mv.heading = Math.atan2(chosen.dy, chosen.dx);
            mv.moveT = 0;
            moverFootprints.add(`${chosen.nx},${chosen.ny}`);
          }
        } else {
          const prevStepIdx = Math.floor(mv.walkPhase / Math.PI);
          mv.moveT = Math.min(1, mv.moveT + dtSec * mv.speed);
          mv.wx = mv.fromX + (mv.toX - mv.fromX) * mv.moveT;
          mv.wy = mv.fromY + (mv.toY - mv.fromY) * mv.moveT;
          mv.walkPhase += dtSec * 11.5;
          const curStepIdx = Math.floor(mv.walkPhase / Math.PI);
          if (curStepIdx > prevStepIdx) {
            playFootstepSound(curStepIdx, mv.id);
          }
        }

        if (mv.cube && !mv.action) {
          const bob = Math.abs(Math.sin(mv.walkPhase)) * 0.1;
          mv.cube.wx = mv.wx + Math.cos(mv.heading) * 0.26;
          mv.cube.wy = mv.wy + Math.sin(mv.heading) * 0.26;
          mv.cube.wz = 0.44 + bob;
        }
      }
    }
  }

  function shipLocalToWorld(lx, ly, lz, waterLocked) {
    const sh = state.ship;
    const mid = (state.gridSize - 1) * 0.5;
    const du = lx - mid;
    const dv = ly - mid;
    const cosH = Math.cos(sh.heading);
    const sinH = Math.sin(sh.heading);
    const shipX = sh.s * Math.cos(sh.chanAng);
    const shipY = sh.s * Math.sin(sh.chanAng);
    return {
      wx: shipX + du * cosH - dv * sinH,
      wy: shipY + du * sinH + dv * cosH,
      wz: waterLocked ? lz : lz + sh.heaveZ + dv * sh.roll3D + du * sh.pitch3D,
    };
  }

  function updateShipVoyageAndSplashes(dtSec, tSec, motionAmp) {
    const G = state.gridSize;
    const sh = state.ship;

    if (state.phase === 'playing') {
      if (!sh.hornPlayedThisRound) {
        sh.hornPlayedThisRound = true;
        playShipRoundStartHorn();
      }
      if (tSec >= (state.nextSeagullAtSec || 1.4)) {
        state.nextSeagullAtSec = tSec + 2.9 + Math.random() * 3.1;
        playSeagullCallSound();
      }

      if (sh.inPause) {
        sh.pauseTimer += dtSec;
        if (sh.pauseTimer >= sh.pauseDuration) {
          sh.dir = -sh.dir;
          sh.u = 0;
          sh.inPause = false;
          sh.pauseTimer = 0;
          state.splashes = [];
          state.splashRipples = [];
        }
      } else {
        sh.u = Math.min(1, sh.u + dtSec / Math.max(2.5, sh.passDuration));
        sh.s =
          sh.dir > 0
            ? -sh.travelHalf + 2 * sh.travelHalf * sh.u
            : sh.travelHalf - 2 * sh.travelHalf * sh.u;
        if (sh.u >= 1) {
          sh.inPause = true;
          sh.pauseTimer = 0;
        }
      }
    } else if (state.phase === 'reveal') {
      // Smoothly bring the boat into center frame (keeping its current heading/flip) for the 1..N count reveal!
      sh.inPause = false;
      sh.s *= Math.pow(0.0008, dtSec);
      sh.u =
        sh.dir > 0
          ? (sh.s + sh.travelHalf) / Math.max(0.01, 2 * sh.travelHalf)
          : (sh.travelHalf - sh.s) / Math.max(0.01, 2 * sh.travelHalf);
    }

    sh.heading = sh.dir > 0 ? sh.chanAng : sh.chanAng + Math.PI;
    sh.heaveZ = Math.sin(tSec * 2.15) * 0.08 * motionAmp;
    sh.roll3D = Math.sin(tSec * 1.75) * 0.055 * motionAmp;
    sh.pitch3D = Math.cos(tSec * 1.95) * 0.036 * motionAmp;

    for (let i = 0; i < state.cubes.length; i++) {
      const c = state.cubes[i];
      const p = shipLocalToWorld(c.x, c.y, c.z, false);
      c.wx = p.wx;
      c.wy = p.wy;
      c.wz = p.wz;
      c.shipYaw = sh.heading;
    }

    const cy = (G - 1) / 2;
    const xStern = -0.95;
    const xShoulder = G - 0.05;
    const xBow = G + 1.35;
    const yPort = -0.8;
    const yStar = G - 0.2;

    state.splashes = state.splashes.filter((sp) => {
      sp.life += dtSec;
      sp.wx += sp.vx * dtSec;
      sp.wy += sp.vy * dtSec;
      sp.wz += sp.vz * dtSec;
      sp.vz -= 6.8 * dtSec;
      return sp.life < sp.maxLife && sp.wz > -0.48;
    });

    state.splashRipples = state.splashRipples.filter((rp) => {
      rp.life += dtSec;
      rp.radius += dtSec * 1.45;
      return rp.life < rp.maxLife;
    });

    if (sh.inPause || tSec < state.nextSplashAtSec) return;
    state.nextSplashAtSec = tSec + 0.08 + Math.random() * 0.08;

    const swellBoost = Math.max(0, Math.sin(tSec * 1.85));
    const count = swellBoost > 0.55 ? 6 : 3;
    const side = Math.random() < 0.5 ? -1 : 1;
    const atBow = Math.random() < 0.65;

    let baseX, baseY, outX, outY;
    if (atBow) {
      const u = Math.random() * 0.85;
      baseX = xShoulder + (xBow - xShoulder) * u;
      const halfBeam = ((yStar - yPort) * 0.5) * (1 - u);
      baseY = cy + side * (halfBeam + 0.06);
      outX = 0.45;
      outY = side * 0.95;
    } else {
      baseX = xStern + 0.25 + Math.random() * (xShoulder - xStern - 0.3);
      baseY = side < 0 ? yPort - 0.06 : yStar + 0.06;
      outX = -0.45;
      outY = side * 1.0;
    }

    const spawnW = shipLocalToWorld(baseX, baseY, -0.38, true);
    const cosH = Math.cos(sh.heading);
    const sinH = Math.sin(sh.heading);
    const worldOutX = outX * cosH - outY * sinH;
    const worldOutY = outX * sinH + outY * cosH;

    state.splashRipples.push({
      wx: spawnW.wx,
      wy: spawnW.wy,
      radius: 0.16,
      life: 0,
      maxLife: 0.68,
    });

    for (let i = 0; i < count; i++) {
      const spreadX = (Math.random() - 0.5) * 0.65;
      const spreadY = (Math.random() - 0.5) * 0.65;
      state.splashes.push({
        wx: spawnW.wx + (Math.random() - 0.5) * 0.2,
        wy: spawnW.wy + (Math.random() - 0.5) * 0.2,
        wz: -0.34 + Math.random() * 0.12,
        vx: worldOutX * (0.65 + Math.random() * 0.9) + spreadX,
        vy: worldOutY * (0.7 + Math.random() * 1.1) + spreadY * 0.5,
        vz: 1.75 + Math.random() * 1.45 + swellBoost * 0.95,
        radius: 0.07 + Math.random() * 0.075,
        life: 0,
        maxLife: 0.55 + Math.random() * 0.35,
      });
    }
  }

  function positionConveyorCubeWithDrop(c, conv, travel, playDropAudio, cycleTag) {
    const rawX = conv.startX0 + c.beltS + travel;
    const trigS = c.fallTriggerS !== undefined ? c.fallTriggerS : c.beltS;
    const overU = conv.startX0 + trigS + travel - CONVEYOR_EXIT_X;

    c.wy = CONVEYOR_CENTER_Y + c.beltLat;

    if (overU <= 0) {
      c.wx = rawX;
      c.wz = c.z;
      c.renderYaw = c.localYaw || 0;
      c.visibleOnBelt = rawX >= CONVEYOR_ENTRY_X - 0.58;
      return;
    }

    // Parcel tips over the spinning head roller and arcs downward into the sunken floor drop chute!
    const tipFrac = Math.min(1, overU / 0.26);
    const airT = Math.max(0, overU - 0.26) / Math.max(1.2, conv.beltSpeed);
    const stackSep = 1 - Math.min(0.14, c.z * 0.055);
    const dropZ = (tipFrac * tipFrac * 0.13 + 0.88 * airT + 8.6 * airT * airT) * stackSep;

    c.wx = rawX - overU + Math.min(1.2, overU * 0.63);
    c.wz = c.z - dropZ;
    c.renderYaw = (c.localYaw || 0) + airT * (c.tumbleSpin || 0.6);

    if (playDropAudio && c.wz < -0.52 && c.dropSoundCycle !== cycleTag) {
      c.dropSoundCycle = cycleTag;
      playConveyorDropThud();
    }

    // Culled only once completely deep inside the sunken chute below the foreground rim mask (zRim = -0.46)
    c.visibleOnBelt = rawX >= CONVEYOR_ENTRY_X - 0.58 && c.wz >= -2.55;
  }

  function updateConveyorBelt(dtSec, tSec, nowMs) {
    const conv = state.conveyor;
    if (state.phase === 'reveal') {
      // Sped-up replay of the conveyor belt pass in its exact non-grid irregular stacks!
      conv.sirenActive = false;
      const revSec = Math.max(0, (nowMs - state.revealStartMs) / 1000);
      const fastPassSec = Math.max(1.2, (conv.revealDurationMs - 300) / 1000);
      const fastSpeed = conv.totalTravel / fastPassSec;
      const travel = Math.min(conv.totalTravel, revSec * fastSpeed);
      const tickStep = 0.62;
      const prevSlat = Math.floor(conv.beltScroll / tickStep);
      conv.beltScroll += dtSec * fastSpeed;
      if (Math.floor(conv.beltScroll / tickStep) > prevSlat && travel < conv.totalTravel) {
        playConveyorRollerTick(true);
      }

      for (const c of state.cubes) {
        positionConveyorCubeWithDrop(c, conv, travel, false, -2);
      }
      return;
    }

    const cycleIndex = Math.floor(tSec / conv.cycleDuration);
    const cycleSec = tSec - cycleIndex * conv.cycleDuration;

    if (cycleIndex !== conv.cycleIndex) {
      conv.cycleIndex = cycleIndex;
      playSirenTone();
    }

    conv.sirenActive = cycleSec < conv.sirenDuration;

    if (conv.sirenActive) {
      // Belt winds up near end of siren while boxes wait inside the entry hood
      const windup = Math.max(0, (cycleSec - (conv.sirenDuration - 0.35)) / 0.35);
      conv.beltScroll += dtSec * conv.beltSpeed * windup * 0.5;
      for (const c of state.cubes) {
        c.wx = conv.startX0 + c.beltS;
        c.wy = CONVEYOR_CENTER_Y + c.beltLat;
        c.wz = c.z;
        c.renderYaw = c.localYaw || 0;
        c.visibleOnBelt = false;
      }
      return;
    }

    const passElapsed = cycleSec - conv.sirenDuration;
    if (passElapsed <= conv.passDuration) {
      const travel = passElapsed * conv.beltSpeed;
      const tickStep = 0.62;
      const prevSlat = Math.floor(conv.beltScroll / tickStep);
      conv.beltScroll += dtSec * conv.beltSpeed;
      if (Math.floor(conv.beltScroll / tickStep) > prevSlat) {
        playConveyorRollerTick(false);
      }
      for (const c of state.cubes) {
        positionConveyorCubeWithDrop(c, conv, travel, true, cycleIndex);
      }
    } else {
      // Brief clear belt pause before red siren & automatic replay!
      conv.beltScroll += dtSec * conv.beltSpeed * 0.25;
      for (const c of state.cubes) {
        c.visibleOnBelt = false;
      }
    }
  }

  function updateSwayPlatform(dtSec, tSec) {
    const sw = state.sway;
    if (!sw) return;

    if (state.phase === 'reveal') {
      if (
        sw.phase !== 'swinging' ||
        sw.platformZ !== 0 ||
        state.cubes.some((c) => c.swayFalling || c.swayFallen)
      ) {
        sw.phase = 'swinging';
        sw.platformZ = 0;
        sw.phaseT = 0;
        for (const c of state.cubes) {
          c.wx = c.x;
          c.wy = c.y;
          c.wz = c.z;
          c.swayFalling = false;
          c.swayFallen = false;
          c.onSurface = true;
          c.slideSpeed = 0;
          c.fallYaw = 0;
        }
      }
      return;
    }

    if (state.phase !== 'playing') return;

    // Integrate pendulum swing & gentle 3D yaw twist continuously across all phases (zero phase snaps)
    sw.swingPhase = (sw.swingPhase || 0) + dtSec * 2.32;
    sw.yawPhase = (sw.yawPhase || 0) + dtSec * 1.12;

    const G = state.gridSize;
    const minC = -0.65;
    const maxC = G - 0.35;
    const fallCutZ = (sw.lowerTargetZ || -13.5) - 2.0;

    // Advance sliding & tumbling boxes with pallet/stack surface support before edge tip-off
    for (const c of state.cubes) {
      if (!c.swayFalling) continue;

      if (c.onSurface) {
        c.slideSpeed = Math.min(4.2, (c.slideSpeed || 0.55) + 8.8 * dtSec);
        c.fallVX = c.outX * c.slideSpeed;
        c.fallVY = c.outY * c.slideSpeed;
      }

      c.wx += c.fallVX * dtSec;
      c.wy += c.fallVY * dtSec;

      const inPallet =
        c.wx >= minC - 0.16 &&
        c.wx <= maxC + 0.16 &&
        c.wy >= minC - 0.16 &&
        c.wy <= maxC + 0.16;

      let supportZ = -Infinity;
      if (inPallet) {
        supportZ = sw.platformZ;
        for (const other of state.cubes) {
          if (other === c || other.swayFalling || other.swayFallen) continue;
          const topOther = sw.platformZ + other.z + 1;
          if (
            topOther <= c.wz + 0.16 &&
            Math.abs(c.wx - other.x) < 0.72 &&
            Math.abs(c.wy - other.y) < 0.72
          ) {
            if (topOther > supportZ) supportZ = topOther;
          }
        }
      }

      if (c.onSurface && c.wz <= supportZ + 0.05) {
        c.wz = supportZ;
        c.fallVZ = 0;
      } else {
        c.onSurface = false;
        c.fallVZ -= 16.5 * dtSec;
        c.wz += c.fallVZ * dtSec;
        c.fallYaw = (c.fallYaw || 0) + c.fallSpin * dtSec;
        if (supportZ > -100 && c.wz < supportZ && c.wz > supportZ - 0.45 && c.fallVZ < 0) {
          c.wz = supportZ;
          c.fallVZ = 0;
          c.onSurface = true;
        }
      }

      if (c.wz < fallCutZ) {
        c.swayFalling = false;
        c.swayFallen = true;
      }
    }

    if (sw.phase === 'swinging') {
      sw.swingAmp = 1;
      const sPend = Math.sin(sw.swingPhase);
      const vPend = Math.cos(sw.swingPhase);
      const dirSign = sPend >= 0 ? 1 : -1; // +1 = swung & tilted right, -1 = swung & tilted left
      const allowNewDrops = tSec < sw.swingStopAtSec - 0.95;
      const sideReady =
        sw.lastDropSide === 0 ||
        dirSign !== sw.lastDropSide ||
        tSec >= sw.nextDropAtSec + 1.1;

      if (
        allowNewDrops &&
        tSec >= sw.nextDropAtSec &&
        sw.droppedCount < sw.dropQuota &&
        Math.abs(sPend) >= 0.64 &&
        sPend * vPend >= -0.42 &&
        sideReady
      ) {
        const liveYaw = BASE_YAW + Math.sin(sw.yawPhase) * 0.28 * sw.swingAmp;
        const cosYaw = Math.cos(liveYaw);
        const sinYaw = Math.sin(liveYaw);

        // Downhill direction in world XY aligned with screen horizontal swing/tilt (±rx) + subtle front bias (+ry)
        const rawX = dirSign * cosYaw + 0.22 * sinYaw;
        const rawY = -dirSign * sinYaw + 0.22 * cosYaw;
        const norm = Math.hypot(rawX, rawY) || 1;
        const uDownX = rawX / norm;
        const uDownY = rawY / norm;

        const onPalletList = state.cubes.filter((c) => !c.swayFalling && !c.swayFallen);
        const onPalletSet = new Set(onPalletList.map((c) => `${c.x},${c.y},${c.z}`));
        const cx = (G - 1) / 2;
        const cy = (G - 1) / 2;

        // Only top boxes with an unblocked downhill path can slide off in the swing direction
        const unblocked = onPalletList.filter((c) => {
          if (onPalletSet.has(`${c.x},${c.y},${c.z + 1}`)) return false;
          for (const other of onPalletList) {
            if (other === c || other.z < c.z) continue;
            const dx = other.x - c.x;
            const dy = other.y - c.y;
            if (Math.hypot(dx, dy) > 1.55) continue;
            const fwd = dx * uDownX + dy * uDownY;
            const lat = Math.abs(-dx * uDownY + dy * uDownX);
            if (fwd > 0.22 && lat < 0.86) return false;
          }
          return true;
        });

        if (unblocked.length > 0) {
          let victim = unblocked[0];
          let bestScore = -Infinity;
          for (const c of unblocked) {
            const projDown = (c.x - cx) * uDownX + (c.y - cy) * uDownY;
            const score = projDown * 2.1 + c.z * 1.05 + Math.random() * 0.18;
            if (score > bestScore) {
              bestScore = score;
              victim = c;
            }
          }

          victim.swayFalling = true;
          victim.onSurface = true;
          victim.slideSpeed = 0.55;
          victim.outX = uDownX;
          victim.outY = uDownY;
          victim.wx = victim.x;
          victim.wy = victim.y;
          victim.wz = victim.z + sw.platformZ;
          victim.fallVX = uDownX * 0.55;
          victim.fallVY = uDownY * 0.55;
          victim.fallVZ = 0;
          victim.fallYaw = 0;
          victim.fallSpin = dirSign * (2.6 + Math.random() * 1.0);
          sw.lastDropSide = dirSign;
          sw.droppedCount += 1;
          sw.nextDropAtSec = tSec + 0.82;
          playBoxSlideSound(0.38, 1.12);
        }
      }

      const activeHighFall = state.cubes.some((c) => c.swayFalling && c.wz > -4.2);
      if (
        (sw.droppedCount >= sw.dropQuota || tSec >= sw.swingStopAtSec) &&
        !activeHighFall
      ) {
        sw.phase = 'lowering';
        sw.phaseT = 0;
        sw.ampAtPhaseStart = sw.swingAmp;
        sw.activeLowerZ = sw.lowerTargetZ;
      }
    } else if (sw.phase === 'lowering') {
      const targetZ = sw.activeLowerZ || sw.lowerTargetZ;
      sw.phaseT = Math.min(1, sw.phaseT + dtSec / 1.2);
      const u = sw.phaseT;
      const s = u * u * u * (u * (u * 6 - 15) + 10);
      sw.platformZ = targetZ * s;
      sw.swingAmp = sw.ampAtPhaseStart + (0.14 - sw.ampAtPhaseStart) * s;

      if (sw.phaseT >= 1 && !state.cubes.some((c) => c.swayFalling)) {
        for (const c of state.cubes) {
          c.wx = c.x;
          c.wy = c.y;
          c.wz = c.z;
          c.swayFalling = false;
          c.swayFallen = false;
          c.onSurface = true;
          c.slideSpeed = 0;
          c.fallYaw = 0;
          c.fallVX = 0;
          c.fallVY = 0;
          c.fallVZ = 0;
        }
        sw.phase = 'raising';
        sw.phaseT = 0;
        sw.ampAtPhaseStart = sw.swingAmp;
      }
    } else if (sw.phase === 'raising') {
      const targetZ = sw.activeLowerZ || sw.lowerTargetZ;
      sw.phaseT = Math.min(1, sw.phaseT + dtSec / 1.3);
      const u = sw.phaseT;
      const s = u * u * u * (u * (u * 6 - 15) + 10);
      sw.platformZ = targetZ * (1 - s);
      sw.swingAmp = sw.ampAtPhaseStart + (1.0 - sw.ampAtPhaseStart) * s;

      if (sw.phaseT >= 1) {
        sw.platformZ = 0;
        sw.swingAmp = 1;
        sw.phase = 'swinging';
        sw.phaseT = 0;
        sw.lastDropSide = 0;
        sw.droppedCount = 0;
        sw.nextDropAtSec = tSec + 1.55;
        sw.swingStopAtSec = tSec + 7.2;
        playCraneHoistLatchSound();
      }
    }
  }

  function triggerTruckLateralSlide(deltaY) {
    const tr = state.truck;
    if (!tr) return;
    const G = state.gridSize;
    tr.columnSlides = [];

    for (let rowX = 0; rowX < G; rowX++) {
      const colMap = new Map();
      for (const c of state.cubes) {
        if (c.x !== rowX) continue;
        if (!colMap.has(c.y)) {
          colMap.set(c.y, { y: c.y, curWY: c.wy, cubes: [] });
        }
        colMap.get(c.y).cubes.push(c);
      }

      const rowCols = Array.from(colMap.values()).sort((a, b) =>
        deltaY > 0 ? b.y - a.y : a.y - b.y
      );
      const occupied = new Set(rowCols.map((col) => col.y));

      for (const col of rowCols) {
        const targetY = col.y + deltaY;
        if (targetY >= 0 && targetY < G && !occupied.has(targetY)) {
          occupied.delete(col.y);
          col.cubes.forEach((c) => {
            c.y = targetY;
          });
          occupied.add(targetY);
          tr.columnSlides.push({
            cubes: col.cubes,
            fromY: col.curWY,
            toY: targetY,
            t: 0,
          });
        } else {
          tr.columnSlides.push({
            cubes: col.cubes,
            fromY: col.curWY + deltaY * 0.14,
            toY: col.y,
            t: 0,
          });
        }
      }
    }
  }

  function updateTruckTurns(dtSec) {
    const tr = state.truck;
    if (!tr) return;

    // Advance lateral cargo slides smoothly (with subtle upper-box inertia sway on 2-high & 3-high stacks)
    if (tr.columnSlides && tr.columnSlides.length > 0) {
      const rate = state.phase === 'reveal' ? 6.5 : 2.7;
      tr.columnSlides = tr.columnSlides.filter((sl) => {
        sl.t = Math.min(1, sl.t + dtSec * rate);
        const e = 1 - Math.pow(1 - sl.t, 3);
        const wy = sl.fromY + (sl.toY - sl.fromY) * e;
        const swayWave = Math.sin(sl.t * Math.PI) * (sl.toY - sl.fromY) * 0.045;
        sl.cubes.forEach((c) => {
          c.wx = c.x;
          c.wy = sl.t >= 1 ? sl.toY : wy - swayWave * c.z;
        });
        return sl.t < 1;
      });
    }

    if (state.phase === 'reveal') {
      tr.phase = 'cruise';
      tr.steerAngle *= Math.pow(0.02, dtSec);
      tr.bodyRoll3D *= Math.pow(0.02, dtSec);
      return;
    }

    if (state.phase !== 'playing') return;

    tr.phaseTimer += dtSec;

    if (tr.phase === 'cruise') {
      tr.steerAngle *= Math.pow(0.06, dtSec);
      tr.bodyRoll3D *= Math.pow(0.06, dtSec);
      if (tr.phaseTimer >= 1.15) {
        const nextSide = tr.autoSeq[tr.autoIdx % tr.autoSeq.length];
        tr.autoIdx += 1;
        tr.turnSide = nextSide;
        tr.phase = 'signal';
        tr.phaseTimer = 0;
        tr.slidThisTurn = false;
        tr.startYaw = tr.yaw;
        tr.targetYaw = tr.startYaw + (nextSide === 'right' ? Math.PI * 0.5 : -Math.PI * 0.5);
      }
    } else if (tr.phase === 'signal') {
      tr.steerAngle *= Math.pow(0.12, dtSec);
      tr.bodyRoll3D *= Math.pow(0.12, dtSec);
      if (tr.phaseTimer >= 1.15) {
        tr.phase = 'turning';
        tr.phaseTimer = 0;
        tr.startYaw = tr.yaw;
        tr.targetYaw =
          tr.startYaw + (tr.turnSide === 'right' ? Math.PI * 0.5 : -Math.PI * 0.5);
      }
    } else if (tr.phase === 'turning') {
      const dur = 1.28;
      const u = Math.min(1, tr.phaseTimer / dur);
      const ease = u * u * u * (u * (u * 6 - 15) + 10);
      tr.yaw = tr.startYaw + (tr.targetYaw - tr.startYaw) * ease;

      const arc = Math.sin(u * Math.PI);
      // Front (-X) of tire steers toward -Y (steer > 0) on right turn, toward +Y (steer < 0) on left turn
      tr.steerAngle = (tr.turnSide === 'right' ? 1 : -1) * 0.52 * arc;
      // Centrifugal 3D roll around truck X-axis leans outward away from turn side
      tr.bodyRoll3D = (tr.turnSide === 'right' ? -1 : 1) * 0.055 * arc;

      if (!tr.slidThisTurn && u >= 0.34) {
        tr.slidThisTurn = true;
        // Right turn (-Y) flings cargo outward toward left wall (+Y, +1); Left turn (+Y) flings toward right wall (-Y, -1)
        triggerTruckLateralSlide(tr.turnSide === 'right' ? 1 : -1);
      }

      if (u >= 1) {
        tr.yaw = tr.targetYaw;
        tr.phase = 'cruise';
        tr.phaseTimer = 0;
      }
    }
  }

  function updateSlidingBoxes(nowMs, allowNewSlides) {
    state.activeSlides = state.activeSlides.filter((s) => {
      const t = Math.max(0, Math.min(1, (nowMs - s.startMs) / s.durationMs));
      const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      const curX = s.fromX + (s.toX - s.fromX) * ease;
      const curY = s.fromY + (s.toY - s.fromY) * ease;
      s.cubes.forEach((c) => {
        c.wx = curX;
        c.wy = curY;
      });
      if (t >= 1) {
        s.cubes.forEach((c) => {
          c.x = s.toX;
          c.y = s.toY;
          c.wx = s.toX;
          c.wy = s.toY;
        });
        return false;
      }
      return true;
    });

    if (!allowNewSlides || nowMs < state.nextSlideAtMs || state.activeSlides.length >= 2) return;

    const G = state.gridSize;
    const occupied = new Set();
    state.cubes.forEach((c) => {
      if (c.carriedBy === -1) occupied.add(`${c.x},${c.y}`);
    });
    state.activeSlides.forEach((s) => {
      occupied.add(`${s.fromX},${s.fromY}`);
      occupied.add(`${s.toX},${s.toY}`);
    });

    const slidingCubes = new Set();
    state.activeSlides.forEach((s) => s.cubes.forEach((c) => slidingCubes.add(c)));

    const columns = new Map();
    state.cubes.forEach((c) => {
      if (c.carriedBy !== -1 || slidingCubes.has(c)) return;
      const key = `${c.x},${c.y}`;
      if (!columns.has(key)) columns.set(key, []);
      columns.get(key).push(c);
    });

    const movableCols = Array.from(columns.values()).filter((col) => col.length <= 2);
    if (!movableCols.length) return;

    for (let attempt = 0; attempt < 12; attempt++) {
      const col = movableCols[Math.floor(Math.random() * movableCols.length)];
      const cx = col[0].x;
      const cy = col[0].y;
      const dirs = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ].sort(() => Math.random() - 0.5);

      for (const [dx, dy] of dirs) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx < 0 || nx >= G || ny < 0 || ny >= G) continue;
        if (occupied.has(`${nx},${ny}`)) continue;

        if (state.activeLevelId === 'slide') {
          const simulated = state.cubes.map((c) =>
            col.includes(c) ? { x: nx, y: ny, z: c.z } : { x: c.x, y: c.y, z: c.z }
          );
          if (!allCubesClearlyVisible(simulated, G)) continue;
        }

        state.activeSlides.push({
          cubes: col,
          fromX: cx,
          fromY: cy,
          toX: nx,
          toY: ny,
          startMs: nowMs,
          durationMs: 520,
        });
        if (state.activeLevelId === 'slide') {
          playBoxSlideSound(0.5, col.length === 2 ? 0.92 : 1.04);
        }
        state.nextSlideAtMs = nowMs + 680;
        return;
      }
    }
    state.nextSlideAtMs = nowMs + 400;
  }

  // DOM References
  const dom = {
    centerStage: document.getElementById('center-stage'),
    canvas: document.getElementById('cube-canvas'),
    centerFlip: document.getElementById('center-flip'),
    centerFlipIcon: document.getElementById('center-flip-icon'),
    centerMute: document.getElementById('center-mute'),
    centerMuteIcon: document.getElementById('center-mute-icon'),
    centerMuteOn: document.getElementById('center-mute-on'),
    centerMuteOff: document.getElementById('center-mute-off'),

    startOverlay: document.getElementById('start-overlay'),
    startCard: document.getElementById('start-card'),
    startHeading: document.getElementById('start-heading'),

    p1Zone: document.getElementById('p1-zone'),
    p2Zone: document.getElementById('p2-zone'),
    p1Pips: document.getElementById('p1-pips'),
    p2Pips: document.getElementById('p2-pips'),
    p1Status: document.getElementById('p1-status'),
    p2Status: document.getElementById('p2-status'),
    p1Count: document.getElementById('p1-count'),
    p2Count: document.getElementById('p2-count'),
    p1OdoTens: document.getElementById('p1-odo-tens'),
    p1OdoOnes: document.getElementById('p1-odo-ones'),
    p1OdoTensSlot: document.getElementById('p1-odo-tens-slot'),
    p2OdoTens: document.getElementById('p2-odo-tens'),
    p2OdoOnes: document.getElementById('p2-odo-ones'),
    p2OdoTensSlot: document.getElementById('p2-odo-tens-slot'),
    p1Flip: document.getElementById('p1-flip'),
    p2Flip: document.getElementById('p2-flip'),

    p1Verdict: document.getElementById('p1-verdict'),
    p2Verdict: document.getElementById('p2-verdict'),
    p1VerdictStamp: document.getElementById('p1-verdict-stamp'),
    p2VerdictStamp: document.getElementById('p2-verdict-stamp'),

    p1Click: document.getElementById('p1-clicker'),
    p1Minus: document.getElementById('p1-minus'),
    p1Reset: document.getElementById('p1-reset'),
    p1Lock: document.getElementById('p1-lock'),

    p2Click: document.getElementById('p2-clicker'),
    p2Minus: document.getElementById('p2-minus'),
    p2Reset: document.getElementById('p2-reset'),
    p2Lock: document.getElementById('p2-lock'),
  };

  const ctx2d = dom.canvas.getContext('2d');

  function renderScoreBadges(flippedWinner) {
    const s1 = state.players[1].score;
    const s2 = state.players[2].score;
    const p1Flip = flippedWinner === 1 ? ' flipping' : '';
    const p2Flip = flippedWinner === 2 ? ' flipping' : '';

    const cardP1 = `<span class="flip-card p1-card${p1Flip}" title="P1 Score"><span class="flip-rings"><i></i><i></i></span><span class="flip-digit">${s1}</span></span>`;
    const cardP2 = `<span class="flip-card p2-card${p2Flip}" title="P2 Score"><span class="flip-rings"><i></i><i></i></span><span class="flip-digit">${s2}</span></span>`;

    dom.p1Pips.innerHTML = `<div class="flip-scoreboard">${cardP1}<span class="flip-sep">–</span>${cardP2}</div>`;
    dom.p2Pips.innerHTML = `<div class="flip-scoreboard">${cardP2}<span class="flip-sep">–</span>${cardP1}</div>`;
  }

  function defaultStatusText() {
    return '';
  }

  function syncOdometerDrums(countVal, tensEl, onesEl, tensSlotEl) {
    if (!tensEl || !onesEl) return;
    const clamped = Math.max(0, Math.min(99, countVal));
    const tens = Math.floor(clamped / 10);
    const ones = clamped % 10;
    if (tensEl._lastDigit !== tens) {
      tensEl._lastDigit = tens;
      tensEl.style.transform = `translate3d(0, -${tens * 10}%, 0)`;
      if (tensSlotEl) {
        tensSlotEl.classList.toggle('is-leading-zero', tens === 0);
      }
    }
    if (onesEl._lastDigit !== ones) {
      onesEl._lastDigit = ones;
      onesEl.style.transform = `translate3d(0, -${ones * 10}%, 0)`;
    }
  }

  function syncSinglePlayerCount(playerNum) {
    const n = state.players[playerNum].count;
    const c = String(n);
    if (playerNum === 1) {
      if (dom.p1Count.textContent !== c) dom.p1Count.textContent = c;
      syncOdometerDrums(n, dom.p1OdoTens, dom.p1OdoOnes, dom.p1OdoTensSlot);
    } else {
      if (dom.p2Count.textContent !== c) dom.p2Count.textContent = c;
      syncOdometerDrums(n, dom.p2OdoTens, dom.p2OdoOnes, dom.p2OdoTensSlot);
    }
  }

  function syncPlayerUI() {
    syncSinglePlayerCount(1);
    syncSinglePlayerCount(2);

    dom.p1Zone.classList.toggle('flipped', state.players[1].flipped);
    dom.p2Zone.classList.toggle('flipped', state.players[2].flipped);

    const deg = state.centerRotStep * 90;
    dom.centerFlipIcon.style.transform = `rotate(${deg}deg)`;
    dom.startCard.style.transform = `rotate(${deg}deg)`;

    if (dom.centerMute) {
      const muted = Boolean(state.muted);
      dom.centerMute.classList.toggle('is-muted', muted);
      dom.centerMute.setAttribute('aria-pressed', muted ? 'true' : 'false');
      dom.centerMute.setAttribute('aria-label', muted ? 'Unmute Sound' : 'Mute Sound');
      if (dom.centerMuteOn) dom.centerMuteOn.hidden = muted;
      if (dom.centerMuteOff) dom.centerMuteOff.hidden = !muted;
      if (dom.centerMuteIcon) dom.centerMuteIcon.style.transform = `rotate(${deg}deg)`;
    }
  }

  function setPlayerControlsState(playerNum, { disabled, grayedOut }) {
    const zone = playerNum === 1 ? dom.p1Zone : dom.p2Zone;
    const buttons =
      playerNum === 1
        ? [dom.p1Click, dom.p1Minus, dom.p1Reset, dom.p1Lock]
        : [dom.p2Click, dom.p2Minus, dom.p2Reset, dom.p2Lock];

    zone.classList.toggle('reveal-locked', Boolean(disabled));
    zone.classList.toggle('grayed-out', Boolean(grayedOut));

    buttons.forEach((btn) => {
      btn.classList.remove('pressed');
      btn.disabled = Boolean(grayedOut);
    });
  }

  function clearPendingRevealTimer() {
    if (state.revealTimerId) {
      clearTimeout(state.revealTimerId);
      state.revealTimerId = null;
    }
  }

  function clearVanDriveOffTimer() {
    if (state.vanDriveOffTimerId) {
      clearTimeout(state.vanDriveOffTimerId);
      state.vanDriveOffTimerId = null;
    }
    state.vanDrivingOff = false;
  }

  function showGameOverScreen() {
    clearPendingRevealTimer();
    clearVanDriveOffTimer();
    stopAmbientAudio();
    state.phase = 'gameover';
    clearVerdictStamp(1);
    clearVerdictStamp(2);
    setPlayerControlsState(1, { disabled: false, grayedOut: false, won: false });
    setPlayerControlsState(2, { disabled: false, grayedOut: false, won: false });
    const s1 = state.players[1].score;
    const s2 = state.players[2].score;
    const outcome = s1 > s2 ? 'P1 Wins!' : s2 > s1 ? 'P2 Wins!' : 'Tie Game!';
    dom.startHeading.textContent = `${outcome} (${s1}–${s2})`;
    dom.startHeading.hidden = false;
    dom.startOverlay.classList.remove('is-driving-away');
    dom.startOverlay.hidden = false;
  }

  function skipCurrentLevel() {
    if (state.phase !== 'playing' && state.phase !== 'reveal') return;
    clearPendingRevealTimer();
    const currentLevelIdx = Math.max(0, Math.floor((state.round - 1) / ROUNDS_PER_LEVEL));
    const nextLevelStartRound = (currentLevelIdx + 1) * ROUNDS_PER_LEVEL + 1;
    playClickTone(1, 10, false, false);
    pulseHaptic(15);

    if (nextLevelStartRound > state.totalRounds) {
      showGameOverScreen();
    } else {
      state.round = nextLevelStartRound - 1;
      nextRound();
    }
  }

  function startMatchWithDifficulty(diffKey) {
    if (state.vanDrivingOff || (dom.startOverlay && dom.startOverlay.hidden)) return;
    clearPendingRevealTimer();
    clearVanDriveOffTimer();

    ensureAudio();
    playVanDriveAwaySound();
    pulseHaptic([16, 24, 18]);

    state.difficulty = diffKey;
    state.players[1].score = 0;
    state.players[2].score = 0;
    state.round = 0;
    renderScoreBadges(0);
    nextRound();

    // Keep overlay visible while the mail van puffs exhaust and drives forward out of the way!
    state.vanDrivingOff = true;
    dom.startOverlay.hidden = false;
    dom.startOverlay.classList.remove('is-driving-away');
    void dom.startOverlay.offsetWidth;
    dom.startOverlay.classList.add('is-driving-away');

    state.vanDriveOffTimerId = setTimeout(() => {
      state.vanDriveOffTimerId = null;
      state.vanDrivingOff = false;
      dom.startOverlay.hidden = true;
      dom.startOverlay.classList.remove('is-driving-away');
    }, 700);
  }

  function applyVerdictStamp(playerNum, kind) {
    const layer = playerNum === 1 ? dom.p1Verdict : dom.p2Verdict;
    const stamp = playerNum === 1 ? dom.p1VerdictStamp : dom.p2VerdictStamp;
    if (!layer || !stamp) return;

    // Slight randomized position and diagonal tilt across the player's personal UI
    const offsetX = ((Math.random() * 2 - 1) * 32).toFixed(1);
    const offsetY = ((Math.random() * 2 - 1) * 14 + 3).toFixed(1);
    const sign = Math.random() < 0.5 ? -1 : 1;
    const angle = (sign * (3.5 + Math.random() * 13.5)).toFixed(1);

    stamp.textContent = kind === 'approved' ? 'APPROVED' : 'REJECTED';
    stamp.style.setProperty('--stamp-x', `${offsetX}px`);
    stamp.style.setProperty('--stamp-y', `${offsetY}px`);
    stamp.style.setProperty('--stamp-rot', `${angle}deg`);

    stamp.className = `verdict-stamp ${kind === 'approved' ? 'is-approved' : 'is-rejected'}`;
    layer.hidden = false;
    stamp.classList.remove('slamming');
    void stamp.offsetWidth;
    stamp.classList.add('slamming');
  }

  function clearVerdictStamp(playerNum) {
    const layer = playerNum === 1 ? dom.p1Verdict : dom.p2Verdict;
    const zone = playerNum === 1 ? dom.p1Zone : dom.p2Zone;
    if (layer) layer.hidden = true;
    if (zone) zone.classList.remove('is-frozen');
  }

  function nextRound() {
    clearPendingRevealTimer();
    state.round += 1;
    state.phase = 'playing';
    state.players[1].count = 0;
    state.players[2].count = 0;
    state.players[1].penaltyUntilMs = 0;
    state.players[2].penaltyUntilMs = 0;

    setPlayerControlsState(1, { disabled: false, grayedOut: false, won: false });
    setPlayerControlsState(2, { disabled: false, grayedOut: false, won: false });

    dom.p1Zone.classList.remove('winner-flash');
    dom.p2Zone.classList.remove('winner-flash');
    dom.p1Status.textContent = '';
    dom.p2Status.textContent = '';
    dom.p1Status.className = 'player-status';
    dom.p2Status.className = 'player-status';
    clearVerdictStamp(1);
    clearVerdictStamp(2);

    const levelId = resolveLevelForRound(state.round);
    state.activeLevelId = levelId;
    state.paletteIndex = (state.round - 1) % CUBE_PALETTES.length;

    const now = performance.now();
    state.levelClockStartMs = now;
    state.lastFrameMs = now;
    state.activeSlides = [];
    state.nextSlideAtMs = now + 750;

    const formation = generateCubeFormation(levelId);
    state.cubes = formation.cubes;
    state.targetCount = formation.count;
    state.gridSize = formation.gridSize;
    state.spawnAnimStartMs = now;

    syncPlayerUI();
  }

  function isPlayerPenalized(p, nowMs) {
    return nowMs < state.players[p].penaltyUntilMs;
  }

  function modifyCount(playerNum, delta, resetToZero) {
    if (state.phase === 'reveal') return;
    const now = performance.now();
    if (state.phase === 'playing' && isPlayerPenalized(playerNum, now)) return;

    const player = state.players[playerNum];
    const prev = player.count;
    if (resetToZero) {
      player.count = 0;
    } else {
      player.count = Math.max(0, Math.min(99, player.count + delta));
    }

    if (player.count !== prev || resetToZero) {
      playClickTone(playerNum, player.count, delta < 0, resetToZero);
      pulseHaptic(10);
      syncSinglePlayerCount(playerNum);
    }
  }

  function lockInGuess(playerNum) {
    if (state.phase === 'reveal') return;
    if (state.phase !== 'playing') {
      playStampPressSound(playerNum);
      pulseHaptic(12);
      return;
    }
    const now = performance.now();
    if (isPlayerPenalized(playerNum, now)) return;

    playStampPressSound(playerNum);
    const player = state.players[playerNum];
    if (player.count === state.targetCount) {
      finishRound(playerNum);
    } else {
      player.penaltyUntilMs = now + 2500;
      const zoneEl = playerNum === 1 ? dom.p1Zone : dom.p2Zone;
      const btns =
        playerNum === 1
          ? [dom.p1Click, dom.p1Minus, dom.p1Reset, dom.p1Lock]
          : [dom.p2Click, dom.p2Minus, dom.p2Reset, dom.p2Lock];
      btns.forEach((b) => b.classList.remove('pressed'));
      zoneEl.classList.add('is-frozen');
      applyVerdictStamp(playerNum, 'rejected');
      playResultChime(false);
      pulseHaptic([30, 40, 30]);
    }
  }

  function finishRound(winnerNum) {
    clearPendingRevealTimer();
    state.phase = 'reveal';
    state.revealStartMs = performance.now();

    clearVerdictStamp(1);
    clearVerdictStamp(2);

    [1, 2].forEach((p) => {
      const won = p === winnerNum;
      setPlayerControlsState(p, { disabled: true, grayedOut: !won, won });
      const zone = p === 1 ? dom.p1Zone : dom.p2Zone;
      const status = p === 1 ? dom.p1Status : dom.p2Status;
      if (won) {
        state.players[p].score += 1;
        zone.classList.add('winner-flash');
        applyVerdictStamp(p, 'approved');
      }
      status.textContent = '';
      status.className = 'player-status';
    });

    playResultChime(true);
    pulseHaptic([25, 35, 55]);
    renderScoreBadges(winnerNum);

    const revealDurationMs =
      state.activeLevelId === 'conveyor'
        ? state.conveyor.revealDurationMs
        : Math.min(2350, Math.max(1400, state.targetCount * 82 + 650));

    state.revealTimerId = setTimeout(() => {
      state.revealTimerId = null;
      // Always play ALL levels twice (all 16 rounds) — never stop early!
      if (state.round >= state.totalRounds) {
        showGameOverScreen();
      } else {
        nextRound();
      }
    }, revealDurationMs);
  }

  function drawShipEnvironment(ctx, cam, tSec, w, h) {
    const G = state.gridSize;
    const cy = (G - 1) / 2;
    const xStern = -0.95;
    const xShoulder = G - 0.05;
    const xBow = G + 1.38;
    const yPort = -0.8;
    const yStar = G - 0.2;
    const zWater = -0.42;

    const viewW = w || 420;
    const viewH = h || 260;

    function shipPt(lx, ly, lz, waterLocked) {
      const p = shipLocalToWorld(lx, ly, lz, waterLocked);
      return projectPoint3D(p.wx, p.wy, p.wz, cam);
    }

    // 1. Stationary Camera Harbor Open-Water Backdrop filling the viewport
    const seaGrad = ctx.createLinearGradient(0, 0, 0, viewH);
    seaGrad.addColorStop(0, '#e3f3fc');
    seaGrad.addColorStop(0.45, '#cae6f7');
    seaGrad.addColorStop(1, '#b1d8ef');
    ctx.fillStyle = seaGrad;
    ctx.fillRect(0, 0, viewW, viewH);

    // Subtle stationary harbor channel depth lane band so stationary camera frame is unmistakable
    const sh = state.ship;
    const laneCos = Math.cos(sh.chanAng);
    const laneSin = Math.sin(sh.chanAng);
    const halfSpanX = (viewW * 0.5) / Math.max(14, cam.scale) + 3.2;
    const halfBeamLane = G * 0.5 + 1.15;
    const lanePoly = [
      projectPoint3D(
        -halfSpanX * laneCos + halfBeamLane * laneSin,
        -halfSpanX * laneSin - halfBeamLane * laneCos,
        zWater - 0.02,
        cam
      ),
      projectPoint3D(
        halfSpanX * laneCos + halfBeamLane * laneSin,
        halfSpanX * laneSin - halfBeamLane * laneCos,
        zWater - 0.02,
        cam
      ),
      projectPoint3D(
        halfSpanX * laneCos - halfBeamLane * laneSin,
        halfSpanX * laneSin + halfBeamLane * laneCos,
        zWater - 0.02,
        cam
      ),
      projectPoint3D(
        -halfSpanX * laneCos - halfBeamLane * laneSin,
        -halfSpanX * laneSin + halfBeamLane * laneCos,
        zWater - 0.02,
        cam
      ),
    ];
    ctx.beginPath();
    lanePoly.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy)));
    ctx.closePath();
    ctx.fillStyle = 'rgba(14, 116, 168, 0.085)';
    ctx.fill();

    // 2. Stationary-camera 3D harbor wave crests gently undulating across the water
    const halfSpanY = (viewH * 0.55) / (Math.max(14, cam.scale) * SIN_PITCH) + 2.2;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.52)';
    ctx.lineWidth = 1.4;
    const rowStep = 1.55;
    const kMaxX = Math.ceil(halfSpanX / 2.2) + 1;
    const kMaxY = Math.ceil(halfSpanY / rowStep) + 1;
    for (let ky = -kMaxY; ky <= kMaxY; ky++) {
      const baseWY = ky * rowStep;
      for (let kx = -kMaxX; kx <= kMaxX; kx++) {
        const drift = Math.sin(tSec * 0.9 + ky * 1.3 + kx * 0.8) * 0.35;
        const cxWave = kx * 2.2 + (ky % 2 === 0 ? 0 : 1.1) + drift;
        ctx.beginPath();
        for (let s = 0; s <= 4; s++) {
          const u = (s / 4 - 0.5) * 1.15;
          const wy = baseWY + Math.sin(s * 0.85 + tSec * 2.1 + kx) * 0.1;
          const wz = zWater + Math.sin(tSec * 2.2 + kx * 1.1 + ky) * 0.03;
          const pt = projectPoint3D(cxWave + u, wy, wz, cam);
          if (s === 0) ctx.moveTo(pt.sx, pt.sy);
          else ctx.lineTo(pt.sx, pt.sy);
        }
        ctx.stroke();
      }
    }

    // 3. Expanding surface splash foam rings (world-space water coordinates)
    for (const rp of state.splashRipples) {
      const alpha = Math.max(0, 1 - rp.life / rp.maxLife) * 0.6;
      const cPt = projectPoint3D(rp.wx, rp.wy, zWater + 0.03, cam);
      ctx.beginPath();
      ctx.ellipse(
        cPt.sx,
        cPt.sy,
        Math.max(3, rp.radius * cam.scale),
        Math.max(1.8, rp.radius * cam.scale * SIN_PITCH),
        0,
        0,
        Math.PI * 2
      );
      ctx.strokeStyle = `rgba(240, 251, 255, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // 4. White V-bow wake & stern propeller foam trailing behind the moving hull
    ctx.save();
    ctx.strokeStyle = 'rgba(245, 252, 255, 0.68)';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([8, 7]);
    ctx.lineDashOffset = -tSec * 36;
    for (const side of [-1, 1]) {
      const w0 = shipPt(xBow + 0.08, cy + side * 0.08, zWater + 0.03, true);
      const w1 = shipPt(
        xShoulder - 0.5,
        (side < 0 ? yPort : yStar) + side * 0.35,
        zWater + 0.03,
        true
      );
      const w2 = shipPt(
        xStern - 1.35,
        (side < 0 ? yPort : yStar) + side * 0.95,
        zWater + 0.03,
        true
      );
      ctx.beginPath();
      ctx.moveTo(w0.sx, w0.sy);
      ctx.quadraticCurveTo(w1.sx, w1.sy, w2.sx, w2.sy);
      ctx.stroke();
    }
    ctx.restore();

    // 5. 3D Ship Hull (stern -> port shoulder -> pointed bow -> starboard shoulder -> stern)
    const hullPoly = [
      { x: xStern, y: yPort },
      { x: xShoulder, y: yPort },
      { x: xBow, y: cy },
      { x: xShoulder, y: yStar },
      { x: xStern, y: yStar },
    ];

    // Draw visible outer hull sides below deck (zWater .. 0)
    for (let i = 0; i < hullPoly.length; i++) {
      const a = hullPoly[i];
      const b = hullPoly[(i + 1) % hullPoly.length];
      const aDeckW = shipLocalToWorld(a.x, a.y, 0, false);
      const bDeckW = shipLocalToWorld(b.x, b.y, 0, false);
      const nx = bDeckW.wy - aDeckW.wy;
      const ny = -(bDeckW.wx - aDeckW.wx);
      const len = Math.hypot(nx, ny) || 1;
      const vis = (nx / len) * cam.sinYaw + (ny / len) * cam.cosYaw;

      // Back gunwale rail (away from viewer) drawn behind cargo
      if (vis <= 0) {
        const g0 = projectPoint3D(aDeckW.wx, aDeckW.wy, aDeckW.wz, cam);
        const g1 = projectPoint3D(bDeckW.wx, bDeckW.wy, bDeckW.wz, cam);
        const g2 = shipPt(b.x, b.y, 0.24, false);
        const g3 = shipPt(a.x, a.y, 0.24, false);
        ctx.beginPath();
        ctx.moveTo(g0.sx, g0.sy);
        ctx.lineTo(g1.sx, g1.sy);
        ctx.lineTo(g2.sx, g2.sy);
        ctx.lineTo(g3.sx, g3.sy);
        ctx.closePath();
        ctx.fillStyle = 'rgba(30, 58, 95, 0.56)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(15, 35, 62, 0.75)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        continue;
      }

      const bA = shipPt(a.x, a.y, zWater, true);
      const bB = shipPt(b.x, b.y, zWater, true);
      const tB = projectPoint3D(bDeckW.wx, bDeckW.wy, bDeckW.wz, cam);
      const tA = projectPoint3D(aDeckW.wx, aDeckW.wy, aDeckW.wz, cam);

      ctx.beginPath();
      ctx.moveTo(tA.sx, tA.sy);
      ctx.lineTo(tB.sx, tB.sy);
      ctx.lineTo(bB.sx, bB.sy);
      ctx.lineTo(bA.sx, bA.sy);
      ctx.closePath();
      ctx.fillStyle = vis > 0.55 ? '#1e3a5f' : '#294e7c';
      ctx.fill();
      ctx.strokeStyle = '#10243d';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Crisp white postal livery stripe along visible broadside hull wall (port on R->L, starboard on L->R!)
      if (i === 0 || i === 3) {
        const s0 = shipPt(a.x, a.y, -0.15, false);
        const s1 = shipPt(b.x, b.y, -0.15, false);
        const s2 = shipPt(b.x, b.y, -0.22, false);
        const s3 = shipPt(a.x, a.y, -0.22, false);
        ctx.beginPath();
        ctx.moveTo(s0.sx, s0.sy);
        ctx.lineTo(s1.sx, s1.sy);
        ctx.lineTo(s2.sx, s2.sy);
        ctx.lineTo(s3.sx, s3.sy);
        ctx.closePath();
        ctx.fillStyle = 'rgba(248, 250, 252, 0.85)';
        ctx.fill();
      }

      // Red maritime Plimsoll waterline stripe
      const wA = shipPt(a.x, a.y, zWater + 0.11, true);
      const wB = shipPt(b.x, b.y, zWater + 0.11, true);
      ctx.beginPath();
      ctx.moveTo(wA.sx, wA.sy);
      ctx.lineTo(wB.sx, wB.sy);
      ctx.lineTo(bB.sx, bB.sy);
      ctx.lineTo(bA.sx, bA.sy);
      ctx.closePath();
      ctx.fillStyle = '#b91c1c';
      ctx.fill();
    }

    // 6. Planked wooden cargo deck (z = 0)
    const deckPts = hullPoly.map((p) => shipPt(p.x, p.y, 0, false));
    ctx.beginPath();
    deckPts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy)));
    ctx.closePath();
    ctx.fillStyle = 'rgba(180, 134, 82, 0.82)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(30, 58, 95, 0.9)';
    ctx.lineWidth = 2.0;
    ctx.stroke();

    // Deck plank lines running fore-and-aft along the hull
    ctx.strokeStyle = 'rgba(92, 62, 32, 0.28)';
    ctx.lineWidth = 1;
    for (let py = yPort + 0.45; py < yStar - 0.15; py += 0.55) {
      const distRatio = Math.min(1, Math.abs(py - cy) / ((yStar - yPort) * 0.5));
      const maxBowX = xBow - distRatio * (xBow - xShoulder);
      const pStart = shipPt(xStern + 0.08, py, 0.005, false);
      const pEnd = shipPt(maxBowX - 0.08, py, 0.005, false);
      ctx.beginPath();
      ctx.moveTo(pStart.sx, pStart.sy);
      ctx.lineTo(pEnd.sx, pEnd.sy);
      ctx.stroke();
    }

    // Raised steel bow forecastle plate + short bow postal pennant mast
    const forePts = [
      shipPt(xShoulder + 0.35, cy - (yStar - yPort) * 0.34, 0.03, false),
      shipPt(xBow, cy, 0.06, false),
      shipPt(xShoulder + 0.35, cy + (yStar - yPort) * 0.34, 0.03, false),
    ];
    ctx.beginPath();
    forePts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy)));
    ctx.closePath();
    ctx.fillStyle = 'rgba(51, 82, 118, 0.78)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(22, 43, 70, 0.82)';
    ctx.lineWidth = 1.3;
    ctx.stroke();

    // Postal bow jackstaff & fluttering crimson pennant streaming aft
    const mastBase = shipPt(xBow - 0.18, cy, 0.06, false);
    const mastTop = shipPt(xBow - 0.18, cy, 0.62, false);
    const flagMid = shipPt(xBow - 0.18, cy, 0.44, false);
    const flutterY = Math.sin(tSec * 8.5) * 0.12;
    const flagTip = shipPt(xBow - 0.62, cy + flutterY, 0.53, false);
    ctx.beginPath();
    ctx.moveTo(mastBase.sx, mastBase.sy);
    ctx.lineTo(mastTop.sx, mastTop.sy);
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(mastTop.sx, mastTop.sy);
    ctx.lineTo(flagTip.sx, flagTip.sy);
    ctx.lineTo(flagMid.sx, flagMid.sy);
    ctx.closePath();
    ctx.fillStyle = '#c8372d';
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 0.8;
    ctx.stroke();
  }

  function drawShipForeground(ctx, cam) {
    const G = state.gridSize;
    const cy = (G - 1) / 2;
    const hullPoly = [
      { x: -0.95, y: -0.8 },
      { x: G - 0.05, y: -0.8 },
      { x: G + 1.38, y: cy },
      { x: G - 0.05, y: G - 0.2 },
      { x: -0.95, y: G - 0.2 },
    ];

    function shipPt(lx, ly, lz) {
      const p = shipLocalToWorld(lx, ly, lz, false);
      return projectPoint3D(p.wx, p.wy, p.wz, cam);
    }

    // Low front gunwale lip on viewer-facing side (starboard on L->R, port on R->L!)
    for (let i = 0; i < hullPoly.length; i++) {
      const a = hullPoly[i];
      const b = hullPoly[(i + 1) % hullPoly.length];
      const aW = shipLocalToWorld(a.x, a.y, 0, false);
      const bW = shipLocalToWorld(b.x, b.y, 0, false);
      const nx = bW.wy - aW.wy;
      const ny = -(bW.wx - aW.wx);
      const len = Math.hypot(nx, ny) || 1;
      const vis = (nx / len) * cam.sinYaw + (ny / len) * cam.cosYaw;
      if (vis <= 0) continue;

      const g0 = projectPoint3D(aW.wx, aW.wy, aW.wz, cam);
      const g1 = projectPoint3D(bW.wx, bW.wy, bW.wz, cam);
      const g2 = shipPt(b.x, b.y, 0.17);
      const g3 = shipPt(a.x, a.y, 0.17);
      ctx.beginPath();
      ctx.moveTo(g0.sx, g0.sy);
      ctx.lineTo(g1.sx, g1.sy);
      ctx.lineTo(g2.sx, g2.sy);
      ctx.lineTo(g3.sx, g3.sy);
      ctx.closePath();
      ctx.fillStyle = 'rgba(30, 58, 95, 0.45)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(241, 245, 249, 0.55)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
  }

  function drawSplashDroplet3D(ctx, sp, cam) {
    const pt = projectPoint3D(sp.wx, sp.wy, sp.wz, cam);
    const tail = projectPoint3D(
      sp.wx - sp.vx * 0.035,
      sp.wy - sp.vy * 0.035,
      sp.wz - sp.vz * 0.035,
      cam
    );
    const alpha = Math.max(0, 1 - sp.life / sp.maxLife);
    const r = Math.max(2, sp.radius * cam.scale);

    ctx.beginPath();
    ctx.moveTo(tail.sx, tail.sy);
    ctx.lineTo(pt.sx, pt.sy);
    ctx.strokeStyle = `rgba(186, 230, 253, ${(alpha * 0.7).toFixed(3)})`;
    ctx.lineWidth = Math.max(1.4, r * 0.9);
    ctx.lineCap = 'round';
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(pt.sx, pt.sy, r, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(240, 249, 255, ${(alpha * 0.92).toFixed(3)})`;
    ctx.fill();
  }

  function drawConveyorFloor(ctx, cam, tSec) {
    const y0 = CONVEYOR_CENTER_Y - 1.44;
    const y1 = CONVEYOR_CENTER_Y + 1.44;
    const xStart = CONVEYOR_ENTRY_X - 0.95;
    const xDrop = CONVEYOR_EXIT_X;

    // 1. 3D Postal Automated Sorting Hall Epoxy Floor (zFloor = -0.82) & Cutaway Rim
    const zFloor = -0.82;
    const zWallTop = 3.56;
    const fX0 = CONVEYOR_ENTRY_X - 1.22;
    const fX1 = xDrop + 2.02;
    const fY0 = CONVEYOR_CENTER_Y - 2.38;
    const fY1 = CONVEYOR_CENTER_Y + 2.28;

    fillQuad3D(
      ctx,
      [
        projectPoint3D(fX0, fY0, zFloor, cam),
        projectPoint3D(fX1, fY0, zFloor, cam),
        projectPoint3D(fX1, fY1, zFloor, cam),
        projectPoint3D(fX0, fY1, zFloor, cam),
      ],
      '#dfe5ec',
      '#7b8a9e',
      1.3
    );

    // Cutaway floor slab thickness along front-left (y = fY1) & front-right (x = fX1)
    fillQuad3D(
      ctx,
      [
        projectPoint3D(fX0, fY1, zFloor, cam),
        projectPoint3D(fX1, fY1, zFloor, cam),
        projectPoint3D(fX1, fY1, zFloor - 0.12, cam),
        projectPoint3D(fX0, fY1, zFloor - 0.12, cam),
      ],
      '#b6c0cd',
      '#7b8a9e',
      1
    );
    fillQuad3D(
      ctx,
      [
        projectPoint3D(fX1, fY0, zFloor, cam),
        projectPoint3D(fX1, fY1, zFloor, cam),
        projectPoint3D(fX1, fY1, zFloor - 0.12, cam),
        projectPoint3D(fX1, fY0, zFloor - 0.12, cam),
      ],
      '#9da9b9',
      '#7b8a9e',
      1
    );

    // Subtle epoxy floor expansion grid & yellow pedestrian walkway safety line
    ctx.strokeStyle = 'rgba(100, 116, 139, 0.24)';
    ctx.lineWidth = 1;
    for (let gx = Math.ceil(fX0); gx <= Math.floor(fX1); gx += 1.5) {
      const p0 = projectPoint3D(gx, fY0 + 0.06, zFloor + 0.004, cam);
      const p1 = projectPoint3D(gx, fY1 - 0.06, zFloor + 0.004, cam);
      ctx.beginPath();
      ctx.moveTo(p0.sx, p0.sy);
      ctx.lineTo(p1.sx, p1.sy);
      ctx.stroke();
    }
    const walkA = projectPoint3D(fX0 + 0.2, y1 + 0.44, zFloor + 0.006, cam);
    const walkB = projectPoint3D(xDrop - 0.25, y1 + 0.44, zFloor + 0.006, cam);
    ctx.strokeStyle = 'rgba(234, 179, 8, 0.72)';
    ctx.lineWidth = Math.max(1.6, cam.scale * 0.06);
    ctx.beginPath();
    ctx.moveTo(walkA.sx, walkA.sy);
    ctx.lineTo(walkB.sx, walkB.sy);
    ctx.stroke();

    // 2. Back-Left Bulkhead Wall (x = fX0) & Back-Right Sorting Hall Wall (y = fY0)
    fillQuad3D(
      ctx,
      [
        projectPoint3D(fX0, fY0, zFloor, cam),
        projectPoint3D(fX0, fY1, zFloor, cam),
        projectPoint3D(fX0, fY1, zWallTop, cam),
        projectPoint3D(fX0, fY0, zWallTop, cam),
      ],
      '#e4eaf1',
      '#7b8a9e',
      1.3
    );
    fillQuad3D(
      ctx,
      [
        projectPoint3D(fX0, fY0, zFloor, cam),
        projectPoint3D(fX0, fY1, zFloor, cam),
        projectPoint3D(fX0, fY1, 0.28, cam),
        projectPoint3D(fX0, fY0, 0.28, cam),
      ],
      '#94a3b8',
      null,
      0
    );

    // Back-Right Sorting Hall Wall (y = fY0) + Clerestory Factory Windows + Belt Control Panel
    fillQuad3D(
      ctx,
      [
        projectPoint3D(fX0, fY0, zFloor, cam),
        projectPoint3D(fX1, fY0, zFloor, cam),
        projectPoint3D(fX1, fY0, zWallTop, cam),
        projectPoint3D(fX0, fY0, zWallTop, cam),
      ],
      '#eef2f7',
      '#7b8a9e',
      1.3
    );
    // Lower industrial steel wainscot & Postal Navy/Crimson plant stripes on Back-Right Wall
    fillQuad3D(
      ctx,
      [
        projectPoint3D(fX0, fY0 + 0.01, zFloor, cam),
        projectPoint3D(fX1, fY0 + 0.01, zFloor, cam),
        projectPoint3D(fX1, fY0 + 0.01, 0.34, cam),
        projectPoint3D(fX0, fY0 + 0.01, 0.34, cam),
      ],
      '#b8c4d2',
      null,
      0
    );
    for (const [zA, zB, col] of [
      [0.44, 0.62, '#1d4f91'],
      [0.34, 0.42, '#c8372d'],
    ]) {
      fillQuad3D(
        ctx,
        [
          projectPoint3D(fX0 + 0.02, fY0 + 0.015, zA, cam),
          projectPoint3D(fX1 - 0.02, fY0 + 0.015, zA, cam),
          projectPoint3D(fX1 - 0.02, fY0 + 0.015, zB, cam),
          projectPoint3D(fX0 + 0.02, fY0 + 0.015, zB, cam),
        ],
        col,
        null,
        0
      );
    }

    // Steel structural pilasters along Back-Right Wall
    for (const px of [0.35, 3.35, 6.25]) {
      fillQuad3D(
        ctx,
        [
          projectPoint3D(px - 0.1, fY0 + 0.02, zFloor, cam),
          projectPoint3D(px + 0.1, fY0 + 0.02, zFloor, cam),
          projectPoint3D(px + 0.1, fY0 + 0.02, zWallTop, cam),
          projectPoint3D(px - 0.1, fY0 + 0.02, zWallTop, cam),
        ],
        '#94a3b8',
        '#475569',
        0.9
      );
    }

    // High Glazed Factory Clerestory Windows on Back-Right Wall
    for (const [wxA, wxB] of [
      [0.65, 3.05],
      [3.65, 5.95],
    ]) {
      const wzA = 2.05;
      const wzB = 3.12;
      fillQuad3D(
        ctx,
        [
          projectPoint3D(wxA, fY0 + 0.025, wzA, cam),
          projectPoint3D(wxB, fY0 + 0.025, wzA, cam),
          projectPoint3D(wxB, fY0 + 0.025, wzB, cam),
          projectPoint3D(wxA, fY0 + 0.025, wzB, cam),
        ],
        '#cfe6fb',
        '#475569',
        1.6
      );
      // Diagonal daylight glint & steel muntins
      fillQuad3D(
        ctx,
        [
          projectPoint3D(wxA + 0.18, fY0 + 0.03, wzB - 0.08, cam),
          projectPoint3D(wxA + 0.62, fY0 + 0.03, wzB - 0.08, cam),
          projectPoint3D(wxB - 0.25, fY0 + 0.03, wzA + 0.08, cam),
          projectPoint3D(wxB - 0.68, fY0 + 0.03, wzA + 0.08, cam),
        ],
        'rgba(255, 255, 255, 0.48)',
        null,
        0
      );
      const midX = (wxA + wxB) * 0.5;
      const midZ = (wzA + wzB) * 0.5;
      const m0 = projectPoint3D(midX, fY0 + 0.032, wzA, cam);
      const m1 = projectPoint3D(midX, fY0 + 0.032, wzB, cam);
      const h0 = projectPoint3D(wxA, fY0 + 0.032, midZ, cam);
      const h1 = projectPoint3D(wxB, fY0 + 0.032, midZ, cam);
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(m0.sx, m0.sy);
      ctx.lineTo(m1.sx, m1.sy);
      ctx.moveTo(h0.sx, h0.sy);
      ctx.lineTo(h1.sx, h1.sy);
      ctx.stroke();
    }

    // Wall-mounted mechanical conveyor control box & indicator lamps
    fillQuad3D(
      ctx,
      [
        projectPoint3D(1.55, fY0 + 0.05, 0.88, cam),
        projectPoint3D(2.25, fY0 + 0.05, 0.88, cam),
        projectPoint3D(2.25, fY0 + 0.05, 1.62, cam),
        projectPoint3D(1.55, fY0 + 0.05, 1.62, cam),
      ],
      '#cbd5e1',
      '#334155',
      1.2
    );
    const lampRun = projectPoint3D(1.76, fY0 + 0.06, 1.42, cam);
    const lampSiren = projectPoint3D(2.04, fY0 + 0.06, 1.42, cam);
    for (const [pt, col] of [
      [lampRun, state.conveyor.sirenActive ? '#475569' : '#22c55e'],
      [lampSiren, state.conveyor.sirenActive ? '#ef4444' : '#7f1d1d'],
    ]) {
      ctx.beginPath();
      ctx.arc(pt.sx, pt.sy, Math.max(2.2, cam.scale * 0.085), 0, Math.PI * 2);
      ctx.fillStyle = col;
      ctx.fill();
    }

    // 3. Sunken Floor Parcel Drop-Chute Hopper at Open Belt End (x = xDrop .. xDrop + 1.86)
    const xCh0 = xDrop - 0.14;
    const xCh1 = xDrop + 1.86;
    const yCh0 = CONVEYOR_CENTER_Y - 1.62;
    const yCh1 = CONVEYOR_CENTER_Y + 1.62;
    const zRim = -0.46;
    const zPit = -2.85;

    // Deep dark chute opening & inner back steel walls (drawn behind falling boxes!)
    fillQuad3D(
      ctx,
      [
        projectPoint3D(xCh0, yCh0, zRim, cam),
        projectPoint3D(xCh1, yCh0, zRim, cam),
        projectPoint3D(xCh1, yCh1, zRim, cam),
        projectPoint3D(xCh0, yCh1, zRim, cam),
      ],
      '#0b1320',
      null,
      0
    );
    fillQuad3D(
      ctx,
      [
        projectPoint3D(xCh0, yCh0, zRim, cam),
        projectPoint3D(xCh1, yCh0, zRim, cam),
        projectPoint3D(xCh1, yCh0, zPit, cam),
        projectPoint3D(xCh0, yCh0, zPit, cam),
      ],
      '#1e293b',
      '#0f172a',
      1
    );
    fillQuad3D(
      ctx,
      [
        projectPoint3D(xCh0, yCh0, zRim, cam),
        projectPoint3D(xCh0, yCh1, zRim, cam),
        projectPoint3D(xCh0, yCh1, zPit, cam),
        projectPoint3D(xCh0, yCh0, zPit, cam),
      ],
      '#162133',
      '#0f172a',
      1
    );
    // Back chute safety coaming rim (y = yCh0)
    fillQuad3D(
      ctx,
      [
        projectPoint3D(xCh0, yCh0 - 0.08, zRim, cam),
        projectPoint3D(xCh1 + 0.08, yCh0 - 0.08, zRim, cam),
        projectPoint3D(xCh1, yCh0, zRim, cam),
        projectPoint3D(xCh0, yCh0, zRim, cam),
      ],
      '#eab308',
      '#1e293b',
      1.1
    );

    // 4. Heavy Bolted Steel Conveyor Stanchion Legs + Floor Baseplates
    ctx.lineCap = 'round';
    for (const lx of [0.25, 2.35, 4.45]) {
      for (const ly of [y0 + 0.1, y1 - 0.1]) {
        const plate = [
          projectPoint3D(lx - 0.15, ly - 0.14, zFloor + 0.008, cam),
          projectPoint3D(lx + 0.15, ly - 0.14, zFloor + 0.008, cam),
          projectPoint3D(lx + 0.15, ly + 0.14, zFloor + 0.008, cam),
          projectPoint3D(lx - 0.15, ly + 0.14, zFloor + 0.008, cam),
        ];
        fillQuad3D(ctx, plate, '#64748b', '#334155', 0.9);

        const topP = projectPoint3D(lx, ly, -0.09, cam);
        const botP = projectPoint3D(lx, ly, zFloor + 0.02, cam);
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = Math.max(3.4, cam.scale * 0.13);
        ctx.beginPath();
        ctx.moveTo(topP.sx, topP.sy);
        ctx.lineTo(botP.sx, botP.sy);
        ctx.stroke();
      }
    }

    // Back steel guide rail (y = y0, stopping cleanly at open drop-off xDrop)
    const backRail = [
      projectPoint3D(xStart, y0 - 0.08, -0.1, cam),
      projectPoint3D(xDrop - 0.05, y0 - 0.08, -0.1, cam),
      projectPoint3D(xDrop - 0.05, y0 - 0.08, 0.16, cam),
      projectPoint3D(xStart, y0 - 0.08, 0.16, cam),
    ];
    fillQuad3D(ctx, backRail, '#475569', '#1e293b', 1.3);

    // 5. Exposed 3D Steel Head-Roller Drum at Open Drop-Off End (x = xDrop)
    const rDrum = 0.11;
    const zDrum = -0.11;
    fillQuad3D(
      ctx,
      [
        projectPoint3D(xDrop + rDrum * 0.75, y0 + 0.02, zDrum - rDrum, cam),
        projectPoint3D(xDrop + rDrum * 0.75, y1 - 0.02, zDrum - rDrum, cam),
        projectPoint3D(xDrop + rDrum * 0.85, y1 - 0.02, zDrum + rDrum * 0.9, cam),
        projectPoint3D(xDrop + rDrum * 0.85, y0 + 0.02, zDrum + rDrum * 0.9, cam),
      ],
      '#94a3b8',
      '#334155',
      1.2
    );

    // Rubber conveyor belt surface (z = 0, ending at open drop-off lip xDrop!)
    const beltBed = [
      projectPoint3D(xStart, y0, 0, cam),
      projectPoint3D(xDrop, y0, 0, cam),
      projectPoint3D(xDrop, y1, 0, cam),
      projectPoint3D(xStart, y1, 0, cam),
    ];
    fillQuad3D(ctx, beltBed, '#1f2937', '#0f172a', 1.6);

    // Scrolling belt slats & directional chevrons
    const slatSpacing = 0.85;
    const offset = ((state.conveyor.beltScroll % slatSpacing) + slatSpacing) % slatSpacing;
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
    ctx.lineWidth = 1.3;
    for (let sx = xStart + offset; sx <= xDrop - 0.06; sx += slatSpacing) {
      const pA = projectPoint3D(sx, y0 + 0.08, 0.01, cam);
      const pB = projectPoint3D(sx, y1 - 0.08, 0.01, cam);
      ctx.beginPath();
      ctx.moveTo(pA.sx, pA.sy);
      ctx.lineTo(pB.sx, pB.sy);
      ctx.stroke();

      // Subtle chevron arrow pointing along belt direction (+x) toward drop-off
      if (sx <= xDrop - 0.22) {
        const cL = projectPoint3D(sx - 0.16, CONVEYOR_CENTER_Y - 0.45, 0.012, cam);
        const cM = projectPoint3D(sx + 0.14, CONVEYOR_CENTER_Y, 0.012, cam);
        const cR = projectPoint3D(sx - 0.16, CONVEYOR_CENTER_Y + 0.45, 0.012, cam);
        ctx.beginPath();
        ctx.moveTo(cL.sx, cL.sy);
        ctx.lineTo(cM.sx, cM.sy);
        ctx.lineTo(cR.sx, cR.sy);
        ctx.stroke();
      }
    }

    // Front steel side-frame skirt + spinning head-roller end hub at (xDrop, y1 + 0.06)
    const frontSkirt = [
      projectPoint3D(xStart, y1 + 0.06, -0.22, cam),
      projectPoint3D(xDrop, y1 + 0.06, -0.22, cam),
      projectPoint3D(xDrop, y1 + 0.06, 0.09, cam),
      projectPoint3D(xStart, y1 + 0.06, 0.09, cam),
    ];
    fillQuad3D(ctx, frontSkirt, '#64748b', '#1e293b', 1.3);

    const hubPt = projectPoint3D(xDrop + 0.02, y1 + 0.07, -0.11, cam);
    const hubR = Math.max(3.6, cam.scale * 0.13);
    ctx.beginPath();
    ctx.arc(hubPt.sx, hubPt.sy, hubR, 0, Math.PI * 2);
    ctx.fillStyle = '#cbd5e1';
    ctx.fill();
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    const spokeAng = state.conveyor.beltScroll * 5.2;
    ctx.beginPath();
    ctx.moveTo(
      hubPt.sx - Math.cos(spokeAng) * hubR * 0.78,
      hubPt.sy - Math.sin(spokeAng) * hubR * 0.78
    );
    ctx.lineTo(
      hubPt.sx + Math.cos(spokeAng) * hubR * 0.78,
      hubPt.sy + Math.sin(spokeAng) * hubR * 0.78
    );
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.3;
    ctx.stroke();

    // Entry Hood back wall + dark tunnel interior (no Exit Hood — right end is open drop-off!)
    const hoodH = CONVEYOR_HOOD_H;
    const hx0 = CONVEYOR_ENTRY_X - 1.15;
    const hx1 = CONVEYOR_ENTRY_X + 0.05;
    fillQuad3D(
      ctx,
      [
        projectPoint3D(hx0, y0 - 0.1, 0, cam),
        projectPoint3D(hx1, y0 - 0.1, 0, cam),
        projectPoint3D(hx1, y0 - 0.1, hoodH, cam),
        projectPoint3D(hx0, y0 - 0.1, hoodH, cam),
      ],
      '#cbd5e1',
      '#1e3a5f',
      1.3
    );
    fillQuad3D(
      ctx,
      [
        projectPoint3D(hx0 + 0.05, y0 - 0.06, 0, cam),
        projectPoint3D(hx0 + 0.05, y1 + 0.06, 0, cam),
        projectPoint3D(hx0 + 0.05, y1 + 0.06, hoodH - 0.05, cam),
        projectPoint3D(hx0 + 0.05, y0 - 0.06, hoodH - 0.05, cam),
      ],
      '#111827',
      null,
      0
    );

    // Crimson siren wash on the conveyor entry floor when siren is active!
    if (state.conveyor.sirenActive) {
      const pulse = 0.55 + 0.45 * Math.sin(tSec * 18);
      const glowPt = projectPoint3D(CONVEYOR_ENTRY_X + 0.35, CONVEYOR_CENTER_Y, 0.02, cam);
      const rad = Math.max(18, cam.scale * 2.1);
      const grad = ctx.createRadialGradient(glowPt.sx, glowPt.sy, 2, glowPt.sx, glowPt.sy, rad);
      grad.addColorStop(0, `rgba(239, 68, 68, ${(0.38 * pulse).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(239, 68, 68, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(glowPt.sx, glowPt.sy, rad, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawConveyorEntryHoodAndSiren(ctx, cam, tSec, alphaScale) {
    if (alphaScale <= 0.02) return;
    ctx.save();
    ctx.globalAlpha *= alphaScale;

    const y0 = CONVEYOR_CENTER_Y - 1.54;
    const y1 = CONVEYOR_CENTER_Y + 1.54;
    const hx0 = CONVEYOR_ENTRY_X - 1.15;
    const hx1 = CONVEYOR_ENTRY_X + 0.05;
    const hoodH = CONVEYOR_HOOD_H;

    // Hanging dark rubber strip curtains across entry portal (x = hx1)
    const strips = 6;
    for (let s = 0; s < strips; s++) {
      const syA = y0 + 0.08 + (s / strips) * (y1 - y0 - 0.16);
      const syB = syA + ((y1 - y0 - 0.16) / strips) * 0.86;
      const stripQuad = [
        projectPoint3D(hx1, syA, 0.05, cam),
        projectPoint3D(hx1, syB, 0.05, cam),
        projectPoint3D(hx1, syB, hoodH - 0.34, cam),
        projectPoint3D(hx1, syA, hoodH - 0.34, cam),
      ];
      ctx.beginPath();
      stripQuad.forEach((p, i) => (i === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy)));
      ctx.closePath();
      ctx.fillStyle = 'rgba(30, 41, 59, 0.74)';
      ctx.fill();
    }

    // Postal blue / crimson header lintel above entry opening
    const lintel = [
      projectPoint3D(hx1, y0, hoodH - 0.36, cam),
      projectPoint3D(hx1, y1, hoodH - 0.36, cam),
      projectPoint3D(hx1, y1, hoodH, cam),
      projectPoint3D(hx1, y0, hoodH, cam),
    ];
    ctx.beginPath();
    lintel.forEach((p, i) => (i === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy)));
    ctx.closePath();
    ctx.fillStyle = state.conveyor.sirenActive ? '#dc2626' : '#1d4f91';
    ctx.fill();
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.3;
    ctx.stroke();

    // Front white postal mail-chute wall of Entry Hood (y = y1)
    const frontWall = [
      projectPoint3D(hx0, y1, 0, cam),
      projectPoint3D(hx1, y1, 0, cam),
      projectPoint3D(hx1, y1, hoodH, cam),
      projectPoint3D(hx0, y1, hoodH, cam),
    ];
    ctx.beginPath();
    frontWall.forEach((p, i) => (i === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy)));
    ctx.closePath();
    ctx.fillStyle = '#f8fafc';
    ctx.fill();
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Postal blue & red stripe across Entry Hood side wall
    for (const [zA, zB, col] of [
      [1.35, 1.58, '#1d4f91'],
      [1.16, 1.31, '#c8372d'],
    ]) {
      const stripe = [
        projectPoint3D(hx0, y1 + 0.01, zA, cam),
        projectPoint3D(hx1, y1 + 0.01, zA, cam),
        projectPoint3D(hx1, y1 + 0.01, zB, cam),
        projectPoint3D(hx0, y1 + 0.01, zB, cam),
      ];
      ctx.beginPath();
      stripe.forEach((p, i) => (i === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy)));
      ctx.closePath();
      ctx.fillStyle = col;
      ctx.fill();
    }

    // Entry Hood postal roof (z = hoodH)
    const roof = [
      projectPoint3D(hx0, y0, hoodH, cam),
      projectPoint3D(hx1, y0, hoodH, cam),
      projectPoint3D(hx1, y1, hoodH, cam),
      projectPoint3D(hx0, y1, hoodH, cam),
    ];
    ctx.beginPath();
    roof.forEach((p, i) => (i === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy)));
    ctx.closePath();
    ctx.fillStyle = '#e2e8f0';
    ctx.fill();
    ctx.strokeStyle = '#1d4f91';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // 3D RED SIREN BEACON mounted prominently atop the Entry Hood roof!
    const sirenWX = (hx0 + hx1) * 0.5 + 0.15;
    const sirenWY = CONVEYOR_CENTER_Y;
    const basePt = projectPoint3D(sirenWX, sirenWY, hoodH + 0.04, cam);
    const domePt = projectPoint3D(sirenWX, sirenWY, hoodH + 0.36, cam);
    const active = state.conveyor.sirenActive;
    const baseR = Math.max(7, cam.scale * 0.32);
    const domeR = Math.max(6.5, cam.scale * 0.28);

    if (active) {
      // Rotating twin crimson searchlight cones + pulsing warning rings!
      const beamAng = tSec * 11.2;
      const beamLen = Math.max(36, cam.scale * 2.25);
      for (const offset of [0, Math.PI]) {
        const a = beamAng + offset;
        const grad = ctx.createRadialGradient(
          domePt.sx,
          domePt.sy,
          2,
          domePt.sx,
          domePt.sy,
          beamLen
        );
        grad.addColorStop(0, 'rgba(255, 38, 38, 0.65)');
        grad.addColorStop(1, 'rgba(239, 68, 68, 0)');
        ctx.beginPath();
        ctx.moveTo(domePt.sx, domePt.sy);
        ctx.arc(domePt.sx, domePt.sy, beamLen, a - 0.34, a + 0.34);
        ctx.closePath();
        ctx.fillStyle = grad;
        ctx.fill();
      }

      const strobe = 0.5 + 0.5 * Math.sin(tSec * 22);
      const haloR = domeR * (2.1 + strobe * 1.35);
      const haloGrad = ctx.createRadialGradient(
        domePt.sx,
        domePt.sy,
        domeR * 0.3,
        domePt.sx,
        domePt.sy,
        haloR
      );
      haloGrad.addColorStop(0, 'rgba(255, 65, 65, 0.8)');
      haloGrad.addColorStop(0.55, 'rgba(239, 68, 68, 0.35)');
      haloGrad.addColorStop(1, 'rgba(239, 68, 68, 0)');
      ctx.beginPath();
      ctx.arc(domePt.sx, domePt.sy, haloR, 0, Math.PI * 2);
      ctx.fillStyle = haloGrad;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(domePt.sx, domePt.sy, domeR * (1.45 + strobe * 0.9), 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(220, 38, 38, ${(0.75 - strobe * 0.45).toFixed(3)})`;
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Metallic siren pedestal collar
    ctx.beginPath();
    ctx.ellipse(basePt.sx, basePt.sy, baseR, baseR * 0.58, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#334155';
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Red glass siren dome
    ctx.beginPath();
    ctx.arc(domePt.sx, domePt.sy, domeR, 0, Math.PI * 2);
    ctx.fillStyle = active ? '#ff1f1f' : '#b91c1c';
    ctx.fill();
    ctx.strokeStyle = active ? '#991b1b' : '#450a0a';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Specular highlight / inner hot bulb
    ctx.beginPath();
    ctx.arc(
      domePt.sx - domeR * 0.24,
      domePt.sy - domeR * 0.24,
      active ? domeR * 0.48 : domeR * 0.28,
      0,
      Math.PI * 2
    );
    ctx.fillStyle = active ? '#fff1f2' : 'rgba(254, 202, 202, 0.45)';
    ctx.fill();

    ctx.restore();
  }

  // Foreground rim & floor mask of the Sunken Mail Drop-Chute Hopper so falling boxes plunge inside the chute!
  function drawConveyorDropChuteForeground(ctx, cam) {
    const xDrop = CONVEYOR_EXIT_X;
    const zFloor = -0.82;
    const zRim = -0.46;
    const fX1 = xDrop + 2.02;
    const fY0 = CONVEYOR_CENTER_Y - 2.38;
    const fY1 = CONVEYOR_CENTER_Y + 2.28;
    const xCh0 = xDrop - 0.14;
    const xCh1 = xDrop + 1.86;
    const yCh0 = CONVEYOR_CENTER_Y - 1.62;
    const yCh1 = CONVEYOR_CENTER_Y + 1.62;

    // 1. Re-paint the sorting hall floor strip & front cutaway slab directly in front of the sunken chute
    // so parcels dropping below zRim vanish underground behind the front chute rim instead of popping!
    fillQuad3D(
      ctx,
      [
        projectPoint3D(xCh0 - 0.1, yCh1, zFloor, cam),
        projectPoint3D(fX1, yCh1, zFloor, cam),
        projectPoint3D(fX1, fY1, zFloor, cam),
        projectPoint3D(xCh0 - 0.1, fY1, zFloor, cam),
      ],
      '#dfe5ec',
      null,
      0
    );
    fillQuad3D(
      ctx,
      [
        projectPoint3D(xCh1, yCh0 - 0.05, zFloor, cam),
        projectPoint3D(fX1, yCh0 - 0.05, zFloor, cam),
        projectPoint3D(fX1, fY1, zFloor, cam),
        projectPoint3D(xCh1, fY1, zFloor, cam),
      ],
      '#dfe5ec',
      null,
      0
    );
    // Erase any deep-falling box pixels below the front cutaway floor slab back to transparent canvas
    const slabFL0 = projectPoint3D(xCh0 - 0.1, fY1, zFloor - 0.12, cam);
    const slabFC = projectPoint3D(fX1, fY1, zFloor - 0.12, cam);
    const slabFR1 = projectPoint3D(fX1, yCh0 - 0.05, zFloor - 0.12, cam);
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.moveTo(slabFL0.sx, slabFL0.sy);
    ctx.lineTo(slabFC.sx, slabFC.sy);
    ctx.lineTo(slabFR1.sx, slabFR1.sy);
    ctx.lineTo(slabFR1.sx, slabFR1.sy + 220);
    ctx.lineTo(slabFC.sx, slabFC.sy + 220);
    ctx.lineTo(slabFL0.sx, slabFL0.sy + 220);
    ctx.closePath();
    ctx.fillStyle = '#000000';
    ctx.fill();
    ctx.restore();

    // Restore front cutaway floor slab edges in front of the chute
    fillQuad3D(
      ctx,
      [
        projectPoint3D(xCh0 - 0.1, fY1, zFloor, cam),
        projectPoint3D(fX1, fY1, zFloor, cam),
        projectPoint3D(fX1, fY1, zFloor - 0.12, cam),
        projectPoint3D(xCh0 - 0.1, fY1, zFloor - 0.12, cam),
      ],
      '#b6c0cd',
      '#7b8a9e',
      1
    );
    fillQuad3D(
      ctx,
      [
        projectPoint3D(fX1, fY0, zFloor, cam),
        projectPoint3D(fX1, fY1, zFloor, cam),
        projectPoint3D(fX1, fY1, zFloor - 0.12, cam),
        projectPoint3D(fX1, fY0, zFloor - 0.12, cam),
      ],
      '#9da9b9',
      '#7b8a9e',
      1
    );

    // 2. 3D Raised Postal-Navy & Safety-Yellow Front Coaming Walls of the Drop-Chute Hopper
    // Front-Left Chute Coaming Wall (y = yCh1 + 0.08)
    fillQuad3D(
      ctx,
      [
        projectPoint3D(xCh0 - 0.08, yCh1 + 0.08, zFloor, cam),
        projectPoint3D(xCh1 + 0.08, yCh1 + 0.08, zFloor, cam),
        projectPoint3D(xCh1 + 0.08, yCh1 + 0.08, zRim, cam),
        projectPoint3D(xCh0 - 0.08, yCh1 + 0.08, zRim, cam),
      ],
      '#1d4f91',
      '#0f172a',
      1.2
    );
    // Front-Right Chute Coaming Wall (x = xCh1 + 0.08)
    fillQuad3D(
      ctx,
      [
        projectPoint3D(xCh1 + 0.08, yCh0 - 0.08, zFloor, cam),
        projectPoint3D(xCh1 + 0.08, yCh1 + 0.08, zFloor, cam),
        projectPoint3D(xCh1 + 0.08, yCh1 + 0.08, zRim, cam),
        projectPoint3D(xCh1 + 0.08, yCh0 - 0.08, zRim, cam),
      ],
      '#163d73',
      '#0f172a',
      1.2
    );
    // Top Hazard-Yellow Rim Cap along Front-Left & Front-Right Chute Lip
    fillQuad3D(
      ctx,
      [
        projectPoint3D(xCh0 - 0.08, yCh1, zRim, cam),
        projectPoint3D(xCh1 + 0.08, yCh1, zRim, cam),
        projectPoint3D(xCh1 + 0.08, yCh1 + 0.08, zRim, cam),
        projectPoint3D(xCh0 - 0.08, yCh1 + 0.08, zRim, cam),
      ],
      '#eab308',
      '#1e293b',
      1.1
    );
    fillQuad3D(
      ctx,
      [
        projectPoint3D(xCh1, yCh0 - 0.08, zRim, cam),
        projectPoint3D(xCh1 + 0.08, yCh0 - 0.08, zRim, cam),
        projectPoint3D(xCh1 + 0.08, yCh1 + 0.08, zRim, cam),
        projectPoint3D(xCh1, yCh1 + 0.08, zRim, cam),
      ],
      '#ca8a04',
      '#1e293b',
      1.1
    );
  }

  function recordTruckQuad(ctx, pts, fill, stroke, lineW, occList, occDepth) {
    if (occList && fill) {
      occList.push({ pts, depth: occDepth });
    }
    fillQuad3D(ctx, pts, fill, stroke, lineW);
  }

  function drawTruckWheel3D(ctx, wx, wy, wz, steer, isDual, cam) {
    const r = 0.44;
    const halfW = isDual ? 0.23 : 0.15;
    const cs = Math.cos(steer);
    const ss = Math.sin(steer);
    const cyMid = cam.rollCenterY !== undefined ? cam.rollCenterY : cam.cy;

    function wPt(lx, ly, lz) {
      return projectPoint3D(wx + lx * cs - ly * ss, wy + lx * ss + ly * cs, wz + lz, cam);
    }

    const segs = 12;
    const outer = [];
    const inner = [];
    const outY = wy > cyMid ? halfW : -halfW;
    const inY = -outY;
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const lx = Math.cos(a) * r;
      const lz = Math.sin(a) * r;
      outer.push(wPt(lx, outY, lz));
      inner.push(wPt(lx, inY, lz));
    }
    fillQuad3D(ctx, inner, '#1e293b', '#0f172a', 1);
    fillQuad3D(ctx, outer, '#0f172a', '#334155', 1.2);

    const hub = wPt(0, outY + (wy > cyMid ? 0.01 : -0.01), 0);
    ctx.beginPath();
    ctx.arc(hub.sx, hub.sy, Math.max(2.8, cam.scale * 0.15), 0, Math.PI * 2);
    ctx.fillStyle = '#cbd5e1';
    ctx.fill();
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // Shape 1: Cab-Over Box Moving Truck Cab & "Mom's Attic" Overhang in Postal White + Navy/Crimson Livery
  function drawPostalCabOverAttic3D(ctx, cam, G, alpha, occluders) {
    ctx.save();
    ctx.globalAlpha *= alpha;
    const recOcc = alpha > 0.8 ? occluders : null;

    const xBulk = -0.82;
    const xWind = xBulk - 1.02;
    const xNose = xBulk - 1.68;
    const xAttic = xBulk - 0.92;
    const yBoxR = -0.8;
    const yBoxL = G - 0.2;
    const yCabR = yBoxR + 0.3;
    const yCabL = yBoxL - 0.3;
    const cyMid = (G - 1) * 0.5;
    const zBot = -0.26;
    const zHood = 0.54;
    const zCabRoof = 1.04;

    const cabMidDepth = projectPoint3D((xNose + xBulk) * 0.5, cyMid, 0.4, cam).depth;

    const cabFaces = [
      {
        nx: 0,
        ny: -1,
        fill: '#ffffff',
        stroke: '#64748b',
        pts: [
          projectPoint3D(xNose, yCabR, zBot, cam),
          projectPoint3D(xBulk, yCabR, zBot, cam),
          projectPoint3D(xBulk, yCabR, zCabRoof, cam),
          projectPoint3D(xWind + 0.24, yCabR, zCabRoof, cam),
          projectPoint3D(xWind, yCabR, zHood + 0.05, cam),
          projectPoint3D(xNose, yCabR, zHood, cam),
        ],
        navy: [
          projectPoint3D(xNose, yCabR, 0.25, cam),
          projectPoint3D(xBulk, yCabR, 0.25, cam),
          projectPoint3D(xBulk, yCabR, 0.38, cam),
          projectPoint3D(xNose, yCabR, 0.38, cam),
        ],
        red: [
          projectPoint3D(xNose, yCabR, 0.13, cam),
          projectPoint3D(xBulk, yCabR, 0.13, cam),
          projectPoint3D(xBulk, yCabR, 0.21, cam),
          projectPoint3D(xNose, yCabR, 0.21, cam),
        ],
        win: [
          projectPoint3D(xWind + 0.12, yCabR - 0.01, zHood + 0.08, cam),
          projectPoint3D(xBulk - 0.14, yCabR - 0.01, zHood + 0.08, cam),
          projectPoint3D(xBulk - 0.14, yCabR - 0.01, zCabRoof - 0.08, cam),
          projectPoint3D(xWind + 0.24, yCabR - 0.01, zCabRoof - 0.08, cam),
        ],
      },
      {
        nx: 0,
        ny: 1,
        fill: '#f1f5f9',
        stroke: '#64748b',
        pts: [
          projectPoint3D(xNose, yCabL, zBot, cam),
          projectPoint3D(xNose, yCabL, zHood, cam),
          projectPoint3D(xWind, yCabL, zHood + 0.05, cam),
          projectPoint3D(xWind + 0.24, yCabL, zCabRoof, cam),
          projectPoint3D(xBulk, yCabL, zCabRoof, cam),
          projectPoint3D(xBulk, yCabL, zBot, cam),
        ],
        navy: [
          projectPoint3D(xNose, yCabL, 0.25, cam),
          projectPoint3D(xBulk, yCabL, 0.25, cam),
          projectPoint3D(xBulk, yCabL, 0.38, cam),
          projectPoint3D(xNose, yCabL, 0.38, cam),
        ],
        red: [
          projectPoint3D(xNose, yCabL, 0.13, cam),
          projectPoint3D(xBulk, yCabL, 0.13, cam),
          projectPoint3D(xBulk, yCabL, 0.21, cam),
          projectPoint3D(xNose, yCabL, 0.21, cam),
        ],
        win: [
          projectPoint3D(xWind + 0.12, yCabL + 0.01, zHood + 0.08, cam),
          projectPoint3D(xBulk - 0.14, yCabL + 0.01, zHood + 0.08, cam),
          projectPoint3D(xBulk - 0.14, yCabL + 0.01, zCabRoof - 0.08, cam),
          projectPoint3D(xWind + 0.24, yCabL + 0.01, zCabRoof - 0.08, cam),
        ],
      },
      {
        nx: -1,
        ny: 0,
        fill: '#e2e8f0',
        stroke: '#475569',
        pts: [
          projectPoint3D(xNose, yCabR, zBot, cam),
          projectPoint3D(xNose, yCabL, zBot, cam),
          projectPoint3D(xNose, yCabL, zHood, cam),
          projectPoint3D(xNose, yCabR, zHood, cam),
        ],
        grille: true,
      },
    ];

    for (const f of cabFaces) {
      const vis = f.nx * cam.sinYaw + f.ny * cam.cosYaw;
      if (vis <= -0.05) continue;
      recordTruckQuad(ctx, f.pts, f.fill, f.stroke, 1.2, recOcc, cabMidDepth);
      if (f.navy) fillQuad3D(ctx, f.navy, '#1d4f91', null, 0);
      if (f.red) fillQuad3D(ctx, f.red, '#c8372d', null, 0);
      if (f.win) fillQuad3D(ctx, f.win, '#bae6fd', '#1d4f91', 1);
      if (f.grille) {
        fillQuad3D(
          ctx,
          [
            projectPoint3D(xNose - 0.01, yCabR + 0.35, -0.02, cam),
            projectPoint3D(xNose - 0.01, yCabL - 0.35, -0.02, cam),
            projectPoint3D(xNose - 0.01, yCabL - 0.35, 0.38, cam),
            projectPoint3D(xNose - 0.01, yCabR + 0.35, 0.38, cam),
          ],
          '#334155',
          null,
          0
        );
        fillQuad3D(
          ctx,
          [
            projectPoint3D(xNose - 0.04, yCabR - 0.06, zBot, cam),
            projectPoint3D(xNose - 0.04, yCabL + 0.06, zBot, cam),
            projectPoint3D(xNose - 0.04, yCabL + 0.06, -0.09, cam),
            projectPoint3D(xNose - 0.04, yCabR - 0.06, -0.09, cam),
          ],
          '#334155',
          null,
          0
        );
      }
    }

    // Sloped hood + windshield
    recordTruckQuad(
      ctx,
      [
        projectPoint3D(xNose, yCabR, zHood, cam),
        projectPoint3D(xWind, yCabR, zHood + 0.05, cam),
        projectPoint3D(xWind, yCabL, zHood + 0.05, cam),
        projectPoint3D(xNose, yCabL, zHood, cam),
      ],
      '#ffffff',
      '#64748b',
      1.15,
      recOcc,
      cabMidDepth
    );
    if (-cam.sinYaw > -0.68) {
      fillQuad3D(
        ctx,
        [
          projectPoint3D(xWind, yCabR + 0.1, zHood + 0.05, cam),
          projectPoint3D(xWind + 0.24, yCabR + 0.1, zCabRoof, cam),
          projectPoint3D(xWind + 0.24, yCabL - 0.1, zCabRoof, cam),
          projectPoint3D(xWind, yCabL - 0.1, zHood + 0.05, cam),
        ],
        '#bae6fd',
        '#1d4f91',
        1.1
      );
    }

    // Cab-Over Moving-Van Attic Overhang ("Mom's Attic")
    const zAtticBot = 0.98;
    const zAtticTop = 1.54;
    const atticDepth = projectPoint3D((xAttic + xBulk) * 0.5, cyMid, 1.25, cam).depth;

    const atticFaces = [
      {
        nx: 0,
        ny: -1,
        fill: '#ffffff',
        pts: [
          projectPoint3D(xAttic, yBoxR, zAtticBot, cam),
          projectPoint3D(xBulk, yBoxR, zAtticBot, cam),
          projectPoint3D(xBulk, yBoxR, zAtticTop, cam),
          projectPoint3D(xAttic + 0.15, yBoxR, zAtticTop, cam),
        ],
        navy: [
          projectPoint3D(xAttic + 0.04, yBoxR - 0.01, zAtticBot + 0.16, cam),
          projectPoint3D(xBulk, yBoxR - 0.01, zAtticBot + 0.16, cam),
          projectPoint3D(xBulk, yBoxR - 0.01, zAtticBot + 0.31, cam),
          projectPoint3D(xAttic + 0.09, yBoxR - 0.01, zAtticBot + 0.31, cam),
        ],
        red: [
          projectPoint3D(xAttic + 0.03, yBoxR - 0.01, zAtticBot + 0.05, cam),
          projectPoint3D(xBulk, yBoxR - 0.01, zAtticBot + 0.05, cam),
          projectPoint3D(xBulk, yBoxR - 0.01, zAtticBot + 0.12, cam),
          projectPoint3D(xAttic + 0.05, yBoxR - 0.01, zAtticBot + 0.12, cam),
        ],
      },
      {
        nx: 0,
        ny: 1,
        fill: '#f1f5f9',
        pts: [
          projectPoint3D(xAttic, yBoxL, zAtticBot, cam),
          projectPoint3D(xAttic + 0.15, yBoxL, zAtticTop, cam),
          projectPoint3D(xBulk, yBoxL, zAtticTop, cam),
          projectPoint3D(xBulk, yBoxL, zAtticBot, cam),
        ],
        navy: [
          projectPoint3D(xAttic + 0.04, yBoxL + 0.01, zAtticBot + 0.16, cam),
          projectPoint3D(xBulk, yBoxL + 0.01, zAtticBot + 0.16, cam),
          projectPoint3D(xBulk, yBoxL + 0.01, zAtticBot + 0.31, cam),
          projectPoint3D(xAttic + 0.09, yBoxL + 0.01, zAtticBot + 0.31, cam),
        ],
        red: [
          projectPoint3D(xAttic + 0.03, yBoxL + 0.01, zAtticBot + 0.05, cam),
          projectPoint3D(xBulk, yBoxL + 0.01, zAtticBot + 0.05, cam),
          projectPoint3D(xBulk, yBoxL + 0.01, zAtticBot + 0.12, cam),
          projectPoint3D(xAttic + 0.05, yBoxL + 0.01, zAtticBot + 0.12, cam),
        ],
      },
      {
        nx: -1,
        ny: 0,
        fill: '#f8fafc',
        pts: [
          projectPoint3D(xAttic, yBoxR, zAtticBot, cam),
          projectPoint3D(xAttic, yBoxL, zAtticBot, cam),
          projectPoint3D(xAttic + 0.15, yBoxL, zAtticTop, cam),
          projectPoint3D(xAttic + 0.15, yBoxR, zAtticTop, cam),
        ],
        frontStripe: true,
      },
      {
        nx: 1,
        ny: 0,
        fill: '#f1f5f9',
        pts: [
          projectPoint3D(xBulk, yBoxR, zBot, cam),
          projectPoint3D(xBulk, yBoxL, zBot, cam),
          projectPoint3D(xBulk, yBoxL, zAtticTop, cam),
          projectPoint3D(xBulk, yBoxR, zAtticTop, cam),
        ],
      },
    ];

    for (const f of atticFaces) {
      const vis = f.nx * cam.sinYaw + f.ny * cam.cosYaw;
      if (vis <= -0.05) continue;
      recordTruckQuad(ctx, f.pts, f.fill, '#64748b', 1.25, recOcc, atticDepth);
      if (f.navy) fillQuad3D(ctx, f.navy, '#1d4f91', null, 0);
      if (f.red) fillQuad3D(ctx, f.red, '#c8372d', null, 0);
      if (f.frontStripe) {
        fillQuad3D(
          ctx,
          [
            projectPoint3D(xAttic + 0.05, yBoxR + 0.45, zAtticBot + 0.15, cam),
            projectPoint3D(xAttic + 0.05, yBoxL - 0.45, zAtticBot + 0.15, cam),
            projectPoint3D(xAttic + 0.1, yBoxL - 0.45, zAtticTop - 0.16, cam),
            projectPoint3D(xAttic + 0.1, yBoxR + 0.45, zAtticTop - 0.16, cam),
          ],
          '#1d4f91',
          null,
          0
        );
      }
    }

    // Attic Roof
    recordTruckQuad(
      ctx,
      [
        projectPoint3D(xAttic + 0.15, yBoxR, zAtticTop, cam),
        projectPoint3D(xBulk, yBoxR, zAtticTop, cam),
        projectPoint3D(xBulk, yBoxL, zAtticTop, cam),
        projectPoint3D(xAttic + 0.15, yBoxL, zAtticTop, cam),
      ],
      '#ffffff',
      '#1d4f91',
      1.3,
      recOcc,
      atticDepth
    );

    ctx.restore();
  }

  function drawPostalTruckEnvironment(ctx, cam) {
    const G = state.gridSize;
    const tr = state.truck;
    const occluders = [];
    if (tr) tr.occluders = occluders;

    const xMin = -0.82;
    const xMax = G - 0.18;
    const yMin = -0.8;
    const yMax = G - 0.2;
    const xNose = xMin - 1.68;
    const steer = tr ? tr.steerAngle : 0;

    // 1. Soft grounded drop-shadow beneath the moving van (no road!)
    const flatCam = { ...cam, truckBodyRoll: 0 };
    fillQuad3D(
      ctx,
      [
        projectPoint3D(xNose + 0.05, yMin - 0.08, -0.64, flatCam),
        projectPoint3D(xMax + 0.12, yMin - 0.08, -0.64, flatCam),
        projectPoint3D(xMax + 0.12, yMax + 0.08, -0.64, flatCam),
        projectPoint3D(xNose + 0.05, yMax + 0.08, -0.64, flatCam),
      ],
      'rgba(23, 37, 59, 0.10)',
      null,
      0
    );

    // 2. Far-side tires (steered front + dual rear moving-van wheels)
    const wheelSpecs = [
      { x: xMin - 0.94, y: yMin + 0.2, steer, dual: false },
      { x: xMin - 0.94, y: yMax - 0.2, steer, dual: false },
      { x: xMax - 0.95, y: yMin - 0.04, steer: 0, dual: true },
      { x: xMax - 0.95, y: yMax + 0.04, steer: 0, dual: true },
    ];
    for (const wh of wheelSpecs) {
      const sideVis = (wh.y < (G - 1) * 0.5 ? -1 : 1) * cam.cosYaw;
      if (sideVis <= 0) drawTruckWheel3D(ctx, wh.x, wh.y, -0.25, wh.steer, wh.dual, cam);
    }

    // 3. Solid Cab-Over Box Cab when behind the cargo bay
    const cabFrontVis = -1 * cam.sinYaw;
    if (cabFrontVis <= 0.15) {
      drawPostalCabOverAttic3D(ctx, cam, G, 1, occluders);
    }

    // 4. Brushed Aluminum Cargo Bay Floor (z = 0)
    const floorDepth = projectPoint3D((xMin + xMax) * 0.5, (yMin + yMax) * 0.5, 0, cam).depth;
    recordTruckQuad(
      ctx,
      [
        projectPoint3D(xMin, yMin, 0, cam),
        projectPoint3D(xMax, yMin, 0, cam),
        projectPoint3D(xMax, yMax, 0, cam),
        projectPoint3D(xMin, yMax, 0, cam),
      ],
      '#e2e8f0',
      '#64748b',
      1.8,
      occluders,
      floorDepth
    );
    ctx.strokeStyle = 'rgba(100, 116, 139, 0.32)';
    ctx.lineWidth = 1;
    for (let ry = yMin + 0.45; ry < yMax - 0.2; ry += 0.55) {
      const r0 = projectPoint3D(xMin + 0.08, ry, 0.005, cam);
      const r1 = projectPoint3D(xMax - 0.08, ry, 0.005, cam);
      ctx.beginPath();
      ctx.moveTo(r0.sx, r0.sy);
      ctx.lineTo(r1.sx, r1.sy);
      ctx.stroke();
    }

    // 5. Far-side corrugated Postal White Moving-Van Walls + Navy & Crimson Stripes
    const walls = [
      { ax: xMin, ay: yMin, bx: xMax, by: yMin, nx: 0, ny: -1 },
      { ax: xMin, ay: yMax, bx: xMax, by: yMax, nx: 0, ny: 1 },
      { ax: xMax, ay: yMin, bx: xMax, by: yMax, nx: 1, ny: 0, isTail: true },
    ];

    for (const wl of walls) {
      const vis = wl.nx * cam.sinYaw + wl.ny * cam.cosYaw;
      if (vis <= 0) {
        const zTop = wl.isTail ? 0.42 : 0.98;
        const wDepth = projectPoint3D(
          (wl.ax + wl.bx) * 0.5,
          (wl.ay + wl.by) * 0.5,
          zTop * 0.4,
          cam
        ).depth;
        recordTruckQuad(
          ctx,
          [
            projectPoint3D(wl.ax, wl.ay, -0.26, cam),
            projectPoint3D(wl.bx, wl.by, -0.26, cam),
            projectPoint3D(wl.bx, wl.by, zTop, cam),
            projectPoint3D(wl.ax, wl.ay, zTop, cam),
          ],
          '#ffffff',
          '#64748b',
          1.4,
          occluders,
          wDepth
        );
        if (!wl.isTail) {
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.4)';
          ctx.lineWidth = 1;
          for (let rx = xMin + 0.55; rx < xMax - 0.2; rx += 0.62) {
            const p0 = projectPoint3D(rx, wl.ay, -0.22, cam);
            const p1 = projectPoint3D(rx, wl.ay, zTop - 0.03, cam);
            ctx.beginPath();
            ctx.moveTo(p0.sx, p0.sy);
            ctx.lineTo(p1.sx, p1.sy);
            ctx.stroke();
          }
          fillQuad3D(
            ctx,
            [
              projectPoint3D(wl.ax, wl.ay, 0.46, cam),
              projectPoint3D(wl.bx, wl.by, 0.46, cam),
              projectPoint3D(wl.bx, wl.by, 0.62, cam),
              projectPoint3D(wl.ax, wl.ay, 0.62, cam),
            ],
            '#1d4f91',
            null,
            0
          );
          fillQuad3D(
            ctx,
            [
              projectPoint3D(wl.ax, wl.ay, 0.33, cam),
              projectPoint3D(wl.bx, wl.by, 0.33, cam),
              projectPoint3D(wl.bx, wl.by, 0.42, cam),
              projectPoint3D(wl.ax, wl.ay, 0.42, cam),
            ],
            '#c8372d',
            null,
            0
          );
        }
      }
    }
  }

  function drawPostalTruckForeground(ctx, cam, tSec) {
    const G = state.gridSize;
    const tr = state.truck;
    const occluders = tr && tr.occluders ? tr.occluders : [];

    const xMin = -0.82;
    const xMax = G - 0.18;
    const yMin = -0.8;
    const yMax = G - 0.2;
    const xNose = xMin - 1.68;
    const yCabR = yMin + 0.3;
    const yCabL = yMax - 0.3;
    const steer = tr ? tr.steerAngle : 0;

    // Record drawn parcel cubes into occluders so parcel stacks block any hidden blinker behind them
    for (const c of state.cubes) {
      const b0 = projectPoint3D(c.wx - 0.5, c.wy - 0.5, c.wz, cam);
      const b1 = projectPoint3D(c.wx + 0.5, c.wy - 0.5, c.wz, cam);
      const b2 = projectPoint3D(c.wx + 0.5, c.wy + 0.5, c.wz, cam);
      const b3 = projectPoint3D(c.wx - 0.5, c.wy + 0.5, c.wz, cam);
      const t0 = projectPoint3D(c.wx - 0.5, c.wy - 0.5, c.wz + 1, cam);
      const t1 = projectPoint3D(c.wx + 0.5, c.wy - 0.5, c.wz + 1, cam);
      const t2 = projectPoint3D(c.wx + 0.5, c.wy + 0.5, c.wz + 1, cam);
      const t3 = projectPoint3D(c.wx - 0.5, c.wy + 0.5, c.wz + 1, cam);
      const cDepth = projectPoint3D(c.wx, c.wy, c.wz + 0.5, cam).depth;
      occluders.push({ pts: [t0, t1, t2, t3], depth: cDepth });
      if (cam.sinYaw > 0.01) occluders.push({ pts: [t1, t2, b2, b1], depth: cDepth });
      else occluders.push({ pts: [t3, t0, b0, b3], depth: cDepth });
      if (cam.cosYaw > 0.01) occluders.push({ pts: [t2, t3, b3, b2], depth: cDepth });
      else occluders.push({ pts: [t0, t1, b1, b0], depth: cDepth });
    }

    // 1. Foreground cutaway walls + Navy & Crimson stripes + Rear dock step-bumper
    const walls = [
      { ax: xMin, ay: yMin, bx: xMax, by: yMin, nx: 0, ny: -1 },
      { ax: xMin, ay: yMax, bx: xMax, by: yMax, nx: 0, ny: 1 },
      { ax: xMax, ay: yMin, bx: xMax, by: yMax, nx: 1, ny: 0, isTail: true },
    ];

    for (const wl of walls) {
      const vis = wl.nx * cam.sinYaw + wl.ny * cam.cosYaw;
      if (vis > 0) {
        const wDepth = projectPoint3D(
          (wl.ax + wl.bx) * 0.5,
          (wl.ay + wl.by) * 0.5,
          -0.05,
          cam
        ).depth;
        recordTruckQuad(
          ctx,
          [
            projectPoint3D(wl.ax, wl.ay, -0.28, cam),
            projectPoint3D(wl.bx, wl.by, -0.28, cam),
            projectPoint3D(wl.bx, wl.by, 0.16, cam),
            projectPoint3D(wl.ax, wl.ay, 0.16, cam),
          ],
          'rgba(248, 250, 252, 0.94)',
          '#64748b',
          1.25,
          occluders,
          wDepth
        );
        fillQuad3D(
          ctx,
          [
            projectPoint3D(wl.ax, wl.ay, -0.01, cam),
            projectPoint3D(wl.bx, wl.by, -0.01, cam),
            projectPoint3D(wl.bx, wl.by, 0.09, cam),
            projectPoint3D(wl.ax, wl.ay, 0.09, cam),
          ],
          '#1d4f91',
          null,
          0
        );
        fillQuad3D(
          ctx,
          [
            projectPoint3D(wl.ax, wl.ay, -0.13, cam),
            projectPoint3D(wl.bx, wl.by, -0.13, cam),
            projectPoint3D(wl.bx, wl.by, -0.04, cam),
            projectPoint3D(wl.ax, wl.ay, -0.04, cam),
          ],
          '#c8372d',
          null,
          0
        );
        if (wl.isTail) {
          fillQuad3D(
            ctx,
            [
              projectPoint3D(xMax + 0.08, yMin + 0.18, -0.32, cam),
              projectPoint3D(xMax + 0.08, yMax - 0.18, -0.32, cam),
              projectPoint3D(xMax + 0.08, yMax - 0.18, -0.16, cam),
              projectPoint3D(xMax + 0.08, yMin + 0.18, -0.16, cam),
            ],
            '#334155',
            '#0f172a',
            1
          );
        }
      }
    }

    // 2. Near-side tires
    const wheelSpecs = [
      { x: xMin - 0.94, y: yMin + 0.2, steer, dual: false },
      { x: xMin - 0.94, y: yMax - 0.2, steer, dual: false },
      { x: xMax - 0.95, y: yMin - 0.04, steer: 0, dual: true },
      { x: xMax - 0.95, y: yMax + 0.04, steer: 0, dual: true },
    ];
    for (const wh of wheelSpecs) {
      const sideVis = (wh.y < (G - 1) * 0.5 ? -1 : 1) * cam.cosYaw;
      if (sideVis > 0) drawTruckWheel3D(ctx, wh.x, wh.y, -0.25, wh.steer, wh.dual, cam);
    }

    // 3. Translucent cutaway cab if rotated in front of cargo bay so parcels remain 100% countable
    const cabFrontVis = -1 * cam.sinYaw;
    if (cabFrontVis > 0.15) {
      drawPostalCabOverAttic3D(ctx, cam, G, 0.42, occluders);
    }

    // 4. Directional Exterior Corner Blinkers — strictly culled if hidden behind vehicle or parcels!
    const blinking = tr && (tr.phase === 'signal' || tr.phase === 'turning');
    const blinkOn = blinking && Math.floor((tSec || 0) * 7.5) % 2 === 0;
    const candidates = [
      // LEFT SIDE (+Y)
      { x: xMax + 0.03, y: yMax + 0.02, z: 0.08, side: 'left', endNX: 1, sideNY: 1 },
      { x: xNose - 0.03, y: yCabL + 0.02, z: 0.28, side: 'left', endNX: -1, sideNY: 1 },
      // RIGHT SIDE (-Y)
      { x: xMax + 0.03, y: yMin - 0.02, z: 0.08, side: 'right', endNX: 1, sideNY: -1 },
      { x: xNose - 0.03, y: yCabR - 0.02, z: 0.28, side: 'right', endNX: -1, sideNY: -1 },
    ];

    if (tr) tr.lastVisibleActiveCount = 0;

    for (const lp of candidates) {
      const vEnd = lp.endNX * cam.sinYaw;
      const vSide = lp.sideNY * cam.cosYaw;
      if (vEnd <= -0.01 && vSide <= -0.01) continue;

      const pt = projectPoint3D(lp.x, lp.y, lp.z, cam);
      let blocked = false;
      for (const occ of occluders) {
        if (occ.depth > pt.depth + 0.14 && pointInScreenPoly(pt.sx, pt.sy, occ.pts)) {
          blocked = true;
          break;
        }
      }
      if (blocked) continue;

      const active = blinking && tr && lp.side === tr.turnSide;
      if (tr && lp.side === tr.turnSide) tr.lastVisibleActiveCount += 1;

      if (active && blinkOn) {
        const haloR = Math.max(12, cam.scale * 0.42);
        const halo = ctx.createRadialGradient(pt.sx, pt.sy, 1, pt.sx, pt.sy, haloR);
        halo.addColorStop(0, 'rgba(251, 191, 36, 0.88)');
        halo.addColorStop(0.5, 'rgba(245, 158, 11, 0.36)');
        halo.addColorStop(1, 'rgba(245, 158, 11, 0)');
        ctx.beginPath();
        ctx.arc(pt.sx, pt.sy, haloR, 0, Math.PI * 2);
        ctx.fillStyle = halo;
        ctx.fill();
      }

      const lampR = active && blinkOn ? Math.max(4.8, cam.scale * 0.16) : Math.max(3, cam.scale * 0.1);
      ctx.beginPath();
      ctx.arc(pt.sx, pt.sy, lampR, 0, Math.PI * 2);
      ctx.fillStyle = active ? (blinkOn ? '#fde047' : '#92400e') : '#991b1b';
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = active && blinkOn ? 1.4 : 0.9;
      ctx.stroke();
    }
  }

  function drawEnvironmentFloor(ctx, cam, levelId, tSec, w, h) {
    const G = state.gridSize;
    const minC = -0.65;
    const maxC = G - 0.35;

    if (levelId === 'ship') {
      drawShipEnvironment(ctx, cam, tSec, w, h);
      return;
    }

    if (levelId === 'conveyor') {
      drawConveyorFloor(ctx, cam, tSec);
      return;
    }

    if (levelId === 'truck') {
      drawPostalTruckEnvironment(ctx, cam);
      return;
    }

    if (levelId === 'rotate') {
      drawTurntableInspectionEnvironment(ctx, cam, G, tSec);
      return;
    }

    if (levelId === 'slide') {
      drawStorageUnitEnvironment(ctx, cam, G);
      return;
    }

    if (levelId === 'carriers') {
      drawLoadingDockEnvironment(ctx, cam, G);
      return;
    }

    if (levelId === 'sway') {
      const pZ = state.sway ? state.sway.platformZ : 0;
      const zTop = pZ - 0.04;
      const zBot = pZ - 0.2;
      const pallet = [
        projectPoint3D(minC, minC, zTop, cam),
        projectPoint3D(maxC, minC, zTop, cam),
        projectPoint3D(maxC, maxC, zTop, cam),
        projectPoint3D(minC, maxC, zTop, cam),
      ];
      const palletBot = [
        projectPoint3D(minC, minC, zBot, cam),
        projectPoint3D(maxC, minC, zBot, cam),
        projectPoint3D(maxC, maxC, zBot, cam),
        projectPoint3D(minC, maxC, zBot, cam),
      ];
      const apex = { sx: cam.ox + cam.shakeX * 0.14, sy: -36 };
      ctx.strokeStyle = 'rgba(51, 65, 85, 0.55)';
      ctx.lineWidth = 1.65;
      [pallet[0], pallet[1]].forEach((corner) => {
        ctx.beginPath();
        ctx.moveTo(corner.sx, corner.sy);
        ctx.lineTo(apex.sx, apex.sy);
        ctx.stroke();
      });

      // 3D wooden crane pallet front aprons
      fillQuad3D(
        ctx,
        [pallet[1], pallet[2], palletBot[2], palletBot[1]],
        '#b98549',
        'rgba(92, 60, 26, 0.78)',
        1.4
      );
      fillQuad3D(
        ctx,
        [pallet[3], pallet[2], palletBot[2], palletBot[3]],
        '#9e6e38',
        'rgba(92, 60, 26, 0.78)',
        1.4
      );

      // Pallet top wooden deck + plank lines
      fillQuad3D(
        ctx,
        pallet,
        '#deb37c',
        'rgba(108, 73, 35, 0.82)',
        1.8
      );
      ctx.strokeStyle = 'rgba(120, 82, 40, 0.34)';
      ctx.lineWidth = 1.1;
      for (let s = 1; s <= G; s++) {
        const wy = minC + ((maxC - minC) * s) / (G + 1);
        const a = projectPoint3D(minC + 0.04, wy, zTop, cam);
        const b = projectPoint3D(maxC - 0.04, wy, zTop, cam);
        ctx.beginPath();
        ctx.moveTo(a.sx, a.sy);
        ctx.lineTo(b.sx, b.sy);
        ctx.stroke();
      }

      const shAlpha = Math.max(0, Math.min(1, 1 + pZ / 3.5)) * 0.16;
      if (shAlpha > 0.005) {
        for (const b of state.birds) {
          if (b.isPerched) continue;
          if (b.wx < minC || b.wx > maxC || b.wy < minC || b.wy > maxC) continue;
          const sh = projectPoint3D(b.wx, b.wy, zTop + 0.01, cam);
          ctx.beginPath();
          ctx.ellipse(
            sh.sx,
            sh.sy,
            Math.max(5, cam.scale * 0.28),
            Math.max(3, cam.scale * 0.15),
            0,
            0,
            Math.PI * 2
          );
          ctx.fillStyle = `rgba(15, 23, 42, ${shAlpha.toFixed(3)})`;
          ctx.fill();
        }
      }
      return;
    }

    if (levelId === 'still') {
      drawMailroomEnvironment(ctx, cam, G);
      return;
    }

    ctx.beginPath();
    ctx.ellipse(
      cam.ox + cam.shakeX,
      cam.oy + G * cam.scale * 0.34 + cam.shakeY,
      G * cam.scale * 0.62,
      Math.max(12, G * cam.scale * 0.26),
      0,
      0,
      Math.PI * 2
    );
    ctx.fillStyle = 'rgba(29, 79, 145, 0.09)';
    ctx.fill();
  }

  function fillQuad3D(ctx, pts, fill, stroke, lineW) {
    ctx.beginPath();
    pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy)));
    ctx.closePath();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineW || 1.2;
      ctx.stroke();
    }
  }

  // Stationary Postal Weigh-Station & Inspection Room around the Spinning 3D Mechanical Turntable ('rotate')
  function drawTurntableInspectionEnvironment(ctx, cam, G, tSec) {
    // Stationary room camera so walls stay fixed while the 3D brass-rimmed turntable spins inside!
    const roomCam = {
      ...cam,
      cosYaw: Math.cos(BASE_YAW),
      sinYaw: Math.sin(BASE_YAW),
    };

    const radius = G * 0.75;
    const rPad = radius + 0.36;
    const rMin = cam.cx - rPad;
    const rMax = cam.cx + rPad;
    const zFloor = -0.32;
    const zDado = 0.62;
    const zWallTop = 2.84;

    // 1. Stationary Weigh-Station Terrazzo/Tile Room Floor (z = zFloor) + Cutaway Slab Apron
    fillQuad3D(
      ctx,
      [
        projectPoint3D(rMin, rMin, zFloor, roomCam),
        projectPoint3D(rMax, rMin, zFloor, roomCam),
        projectPoint3D(rMax, rMax, zFloor, roomCam),
        projectPoint3D(rMin, rMax, zFloor, roomCam),
      ],
      '#e9e3d5',
      '#8b8270',
      1.3
    );

    const tileSteps = G + 3;
    const tileSpan = (rMax - rMin) / tileSteps;
    for (let ix = 0; ix < tileSteps; ix++) {
      for (let iy = 0; iy < tileSteps; iy++) {
        if ((ix + iy) % 2 === 0) continue;
        const x0 = rMin + ix * tileSpan;
        const y0 = rMin + iy * tileSpan;
        fillQuad3D(
          ctx,
          [
            projectPoint3D(x0, y0, zFloor + 0.003, roomCam),
            projectPoint3D(x0 + tileSpan, y0, zFloor + 0.003, roomCam),
            projectPoint3D(x0 + tileSpan, y0 + tileSpan, zFloor + 0.003, roomCam),
            projectPoint3D(x0, y0 + tileSpan, zFloor + 0.003, roomCam),
          ],
          'rgba(173, 184, 176, 0.32)',
          null,
          0
        );
      }
    }

    // Cutaway floor slab thickness along front-left (y = rMax) & front-right (x = rMax)
    fillQuad3D(
      ctx,
      [
        projectPoint3D(rMin, rMax, zFloor, roomCam),
        projectPoint3D(rMax, rMax, zFloor, roomCam),
        projectPoint3D(rMax, rMax, zFloor - 0.11, roomCam),
        projectPoint3D(rMin, rMax, zFloor - 0.11, roomCam),
      ],
      '#bfb6a4',
      '#8b8270',
      1
    );
    fillQuad3D(
      ctx,
      [
        projectPoint3D(rMax, rMin, zFloor, roomCam),
        projectPoint3D(rMax, rMax, zFloor, roomCam),
        projectPoint3D(rMax, rMax, zFloor - 0.11, roomCam),
        projectPoint3D(rMax, rMin, zFloor - 0.11, roomCam),
      ],
      '#aca390',
      '#8b8270',
      1
    );

    // 2. Back-Left Weigh-Station Wall (x = rMin): Postal Sage-Steel Dado, Brass Pneumatic Tubes & Rate Chart
    fillQuad3D(
      ctx,
      [
        projectPoint3D(rMin, rMin, zDado, roomCam),
        projectPoint3D(rMin, rMax, zDado, roomCam),
        projectPoint3D(rMin, rMax, zWallTop, roomCam),
        projectPoint3D(rMin, rMin, zWallTop, roomCam),
      ],
      '#f7f3e8',
      '#858d86',
      1.3
    );
    fillQuad3D(
      ctx,
      [
        projectPoint3D(rMin, rMin, zFloor, roomCam),
        projectPoint3D(rMin, rMax, zFloor, roomCam),
        projectPoint3D(rMin, rMax, zDado, roomCam),
        projectPoint3D(rMin, rMin, zDado, roomCam),
      ],
      '#8ca398',
      '#52685e',
      1.2
    );
    fillQuad3D(
      ctx,
      [
        projectPoint3D(rMin, rMin, zDado, roomCam),
        projectPoint3D(rMin, rMax, zDado, roomCam),
        projectPoint3D(rMin, rMax, zDado + 0.08, roomCam),
        projectPoint3D(rMin, rMin, zDado + 0.08, roomCam),
      ],
      '#475d53',
      null,
      0
    );

    // Brass pneumatic mail-carrier conduit pipes running along Back-Left Wall
    for (const py of [rMin + 0.65, rMin + 1.02]) {
      const pBot = projectPoint3D(rMin + 0.04, py, zFloor + 0.05, roomCam);
      const pTop = projectPoint3D(rMin + 0.04, py, zWallTop - 0.05, roomCam);
      ctx.strokeStyle = '#b9893e';
      ctx.lineWidth = Math.max(2.2, cam.scale * 0.085);
      ctx.beginPath();
      ctx.moveTo(pBot.sx, pBot.sy);
      ctx.lineTo(pTop.sx, pTop.sy);
      ctx.stroke();
    }

    // Framed Postal Parcel Zone & Weight Rate Chart on Back-Left Wall
    const chY0 = rMin + 1.65;
    const chY1 = Math.min(rMax - 0.7, chY0 + 2.45);
    fillQuad3D(
      ctx,
      [
        projectPoint3D(rMin + 0.03, chY0, 1.05, roomCam),
        projectPoint3D(rMin + 0.03, chY1, 1.05, roomCam),
        projectPoint3D(rMin + 0.03, chY1, 2.38, roomCam),
        projectPoint3D(rMin + 0.03, chY0, 2.38, roomCam),
      ],
      '#fffdf7',
      '#5c4024',
      1.6
    );
    // Navy header banner + horizontal rate rows on chart
    fillQuad3D(
      ctx,
      [
        projectPoint3D(rMin + 0.04, chY0 + 0.1, 2.08, roomCam),
        projectPoint3D(rMin + 0.04, chY1 - 0.1, 2.08, roomCam),
        projectPoint3D(rMin + 0.04, chY1 - 0.1, 2.28, roomCam),
        projectPoint3D(rMin + 0.04, chY0 + 0.1, 2.28, roomCam),
      ],
      '#1d4f91',
      null,
      0
    );
    ctx.strokeStyle = 'rgba(71, 85, 105, 0.45)';
    ctx.lineWidth = 1;
    for (let rz = 1.26; rz <= 1.92; rz += 0.22) {
      const rA = projectPoint3D(rMin + 0.04, chY0 + 0.14, rz, roomCam);
      const rB = projectPoint3D(rMin + 0.04, chY1 - 0.14, rz, roomCam);
      ctx.beginPath();
      ctx.moveTo(rA.sx, rA.sy);
      ctx.lineTo(rB.sx, rB.sy);
      ctx.stroke();
    }

    // 3. Back-Right Weigh-Station Wall (y = rMin): Frosted Transom Window & Giant Vintage Postal Scale Dial
    fillQuad3D(
      ctx,
      [
        projectPoint3D(rMin, rMin, zDado, roomCam),
        projectPoint3D(rMax, rMin, zDado, roomCam),
        projectPoint3D(rMax, rMin, zWallTop, roomCam),
        projectPoint3D(rMin, rMin, zWallTop, roomCam),
      ],
      '#fcf9f0',
      '#858d86',
      1.3
    );
    fillQuad3D(
      ctx,
      [
        projectPoint3D(rMin, rMin, zFloor, roomCam),
        projectPoint3D(rMax, rMin, zFloor, roomCam),
        projectPoint3D(rMax, rMin, zDado, roomCam),
        projectPoint3D(rMin, rMin, zDado, roomCam),
      ],
      '#9ab0a5',
      '#52685e',
      1.2
    );
    fillQuad3D(
      ctx,
      [
        projectPoint3D(rMin, rMin, zDado, roomCam),
        projectPoint3D(rMax, rMin, zDado, roomCam),
        projectPoint3D(rMax, rMin, zDado + 0.08, roomCam),
        projectPoint3D(rMin, rMin, zDado + 0.08, roomCam),
      ],
      '#475d53',
      null,
      0
    );

    // High Frosted Transom Window Strip along top of Back-Right Wall
    const trX0 = rMin + 0.65;
    const trX1 = rMax - 0.65;
    fillQuad3D(
      ctx,
      [
        projectPoint3D(trX0, rMin + 0.03, 2.22, roomCam),
        projectPoint3D(trX1, rMin + 0.03, 2.22, roomCam),
        projectPoint3D(trX1, rMin + 0.03, 2.66, roomCam),
        projectPoint3D(trX0, rMin + 0.03, 2.66, roomCam),
      ],
      '#d5e9fb',
      '#52685e',
      1.5
    );

    // Vintage Brass-Rimmed Postal Weigh-Scale Dial mounted on Back-Right Wall (connected to turntable pit!)
    const dialWX = (rMin + rMax) * 0.5;
    const dialC = projectPoint3D(dialWX, rMin + 0.04, 1.48, roomCam);
    const dialR = Math.max(9, cam.scale * 0.52);
    // Steel scale housing column down to dado
    const colTop = projectPoint3D(dialWX, rMin + 0.03, 1.12, roomCam);
    const colBot = projectPoint3D(dialWX, rMin + 0.03, zFloor + 0.02, roomCam);
    ctx.strokeStyle = '#52685e';
    ctx.lineWidth = Math.max(4, cam.scale * 0.16);
    ctx.beginPath();
    ctx.moveTo(colTop.sx, colTop.sy);
    ctx.lineTo(colBot.sx, colBot.sy);
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(dialC.sx, dialC.sy, dialR * 0.88, dialR, -0.18, 0, Math.PI * 2);
    ctx.fillStyle = '#fffdf7';
    ctx.fill();
    ctx.strokeStyle = '#b9893e';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    // Scale graduation arc + gently quivering crimson weight needle
    ctx.beginPath();
    ctx.arc(dialC.sx, dialC.sy, dialR * 0.66, -Math.PI * 0.85, -Math.PI * 0.15);
    ctx.strokeStyle = '#1d4f91';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    const needleAng = -Math.PI * 0.36 + Math.sin((tSec || 0) * 2.4) * 0.06;
    ctx.beginPath();
    ctx.moveTo(dialC.sx, dialC.sy);
    ctx.lineTo(
      dialC.sx + Math.cos(needleAng) * dialR * 0.68,
      dialC.sy + Math.sin(needleAng) * dialR * 0.68
    );
    ctx.strokeStyle = '#c8372d';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // 4. Stationary Recessed Circular Turntable Pit Housing in Floor
    const pitR = radius + 0.11;
    const steps = 40;
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const pt = projectPoint3D(
        cam.cx + Math.cos(a) * pitR,
        cam.cy + Math.sin(a) * pitR,
        zFloor + 0.015,
        roomCam
      );
      if (i === 0) ctx.moveTo(pt.sx, pt.sy);
      else ctx.lineTo(pt.sx, pt.sy);
    }
    ctx.closePath();
    ctx.fillStyle = '#2c3748';
    ctx.fill();
    ctx.strokeStyle = '#b9893e';
    ctx.lineWidth = 2.1;
    ctx.stroke();

    // 5. Spinning 3D Mechanical Turntable Platter (uses rotating `cam`!)
    // Visible front cylindrical steel/brass bevel rim (z = -0.24 .. -0.04)
    for (let i = 0; i < steps; i++) {
      const a0 = (i / steps) * Math.PI * 2;
      const a1 = ((i + 1) / steps) * Math.PI * 2;
      const aMid = (a0 + a1) * 0.5;
      const nx = Math.cos(aMid);
      const ny = Math.sin(aMid);
      const vis = nx * cam.sinYaw + ny * cam.cosYaw;
      if (vis <= -0.05) continue;

      const x0 = cam.cx + Math.cos(a0) * radius;
      const y0 = cam.cy + Math.sin(a0) * radius;
      const x1 = cam.cx + Math.cos(a1) * radius;
      const y1 = cam.cy + Math.sin(a1) * radius;
      const quad = [
        projectPoint3D(x0, y0, -0.04, cam),
        projectPoint3D(x1, y1, -0.04, cam),
        projectPoint3D(x1, y1, -0.24, cam),
        projectPoint3D(x0, y0, -0.24, cam),
      ];
      fillQuad3D(
        ctx,
        quad,
        i % 2 === 0 ? '#5c6b7f' : '#475569',
        'rgba(30, 41, 59, 0.45)',
        0.7
      );
    }

    // Spinning Turntable Top Platter Deck (z = -0.04)
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const pt = projectPoint3D(
        cam.cx + Math.cos(a) * radius,
        cam.cy + Math.sin(a) * radius,
        -0.04,
        cam
      );
      if (i === 0) ctx.moveTo(pt.sx, pt.sy);
      else ctx.lineTo(pt.sx, pt.sy);
    }
    ctx.closePath();
    ctx.fillStyle = '#d6e0ec';
    ctx.fill();
    ctx.strokeStyle = '#1d4f91';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Inner warm oak/linoleum parcel weighing mat on spinning platter
    const innerR = radius * 0.87;
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const pt = projectPoint3D(
        cam.cx + Math.cos(a) * innerR,
        cam.cy + Math.sin(a) * innerR,
        -0.038,
        cam
      );
      if (i === 0) ctx.moveTo(pt.sx, pt.sy);
      else ctx.lineTo(pt.sx, pt.sy);
    }
    ctx.closePath();
    ctx.fillStyle = '#f3ece0';
    ctx.fill();
    ctx.strokeStyle = 'rgba(185, 137, 62, 0.65)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // 24 Rotating degree calibration ticks around platter rim
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const major = i % 2 === 0;
      const rIn = radius * (major ? 0.88 : 0.92);
      const pIn = projectPoint3D(
        cam.cx + Math.cos(a) * rIn,
        cam.cy + Math.sin(a) * rIn,
        -0.037,
        cam
      );
      const pOut = projectPoint3D(
        cam.cx + Math.cos(a) * (radius * 0.985),
        cam.cy + Math.sin(a) * (radius * 0.985),
        -0.037,
        cam
      );
      ctx.beginPath();
      ctx.moveTo(pIn.sx, pIn.sy);
      ctx.lineTo(pOut.sx, pOut.sy);
      ctx.strokeStyle = major ? '#1d4f91' : 'rgba(29, 79, 145, 0.48)';
      ctx.lineWidth = major ? 1.7 : 1.0;
      ctx.stroke();
    }

    // Stationary Crimson Index Pointer mounted on front pit housing rim!
    const idxAng = Math.PI * 0.25;
    const tipPt = projectPoint3D(
      cam.cx + Math.cos(idxAng) * (radius + 0.01),
      cam.cy + Math.sin(idxAng) * (radius + 0.01),
      -0.02,
      roomCam
    );
    const baseL = projectPoint3D(
      cam.cx + Math.cos(idxAng - 0.06) * (pitR + 0.14),
      cam.cy + Math.sin(idxAng - 0.06) * (pitR + 0.14),
      -0.02,
      roomCam
    );
    const baseR = projectPoint3D(
      cam.cx + Math.cos(idxAng + 0.06) * (pitR + 0.14),
      cam.cy + Math.sin(idxAng + 0.06) * (pitR + 0.14),
      -0.02,
      roomCam
    );
    fillQuad3D(ctx, [tipPt, baseL, baseR], '#c8372d', '#7f1d1d', 1);
  }

  // 3D Postal Loading Dock & Sorting Warehouse Environment ('carriers' — Movers & Rats)
  function drawLoadingDockEnvironment(ctx, cam, G) {
    const dMin = -0.92;
    const dMax = G - 1 + 0.92;
    const zDockBot = -0.34;
    const zDado = 0.56;
    const zWallTop = 2.86;

    // 1. Poured Concrete Loading-Dock Platform Slab (z = 0) & Front Raised Dock Wall + Rubber Bumpers
    fillQuad3D(
      ctx,
      [
        projectPoint3D(dMin, dMin, 0, cam),
        projectPoint3D(dMax, dMin, 0, cam),
        projectPoint3D(dMax, dMax, 0, cam),
        projectPoint3D(dMin, dMax, 0, cam),
      ],
      '#e5ded0',
      '#78716c',
      1.5
    );

    // Front-Left (y = dMax) & Front-Right (x = dMax) Concrete Loading-Dock Apron Walls
    fillQuad3D(
      ctx,
      [
        projectPoint3D(dMin, dMax, zDockBot, cam),
        projectPoint3D(dMax, dMax, zDockBot, cam),
        projectPoint3D(dMax, dMax, 0, cam),
        projectPoint3D(dMin, dMax, 0, cam),
      ],
      '#b8b0a0',
      '#78716c',
      1.2
    );
    fillQuad3D(
      ctx,
      [
        projectPoint3D(dMax, dMin, zDockBot, cam),
        projectPoint3D(dMax, dMax, zDockBot, cam),
        projectPoint3D(dMax, dMax, 0, cam),
        projectPoint3D(dMax, dMin, 0, cam),
      ],
      '#9f9788',
      '#78716c',
      1.2
    );

    // Heavy rubber truck-dock bumpers mounted along front-left loading-bay lip (y = dMax)
    for (const bx of [0.35, 2.5, 4.65]) {
      if (bx > dMax - 0.55) continue;
      fillQuad3D(
        ctx,
        [
          projectPoint3D(bx - 0.28, dMax + 0.03, zDockBot + 0.05, cam),
          projectPoint3D(bx + 0.28, dMax + 0.03, zDockBot + 0.05, cam),
          projectPoint3D(bx + 0.28, dMax + 0.03, -0.04, cam),
          projectPoint3D(bx - 0.28, dMax + 0.03, -0.04, cam),
        ],
        '#1e293b',
        '#0f172a',
        1
      );
    }

    // Yellow/charcoal dock-edge safety caution curb along front loading lip (y = dMax)
    const stripes = G + 2;
    const spanX = (dMax - dMin - 0.24) / stripes;
    for (let s = 0; s < stripes; s++) {
      const sxA = dMin + 0.12 + s * spanX;
      const sxB = sxA + spanX;
      fillQuad3D(
        ctx,
        [
          projectPoint3D(sxA, dMax - 0.14, 0.004, cam),
          projectPoint3D(sxB, dMax - 0.14, 0.004, cam),
          projectPoint3D(sxB, dMax, 0.004, cam),
          projectPoint3D(sxA, dMax, 0.004, cam),
        ],
        s % 2 === 0 ? '#eab308' : '#334155',
        null,
        0
      );
    }

    // Checkered Postal Sorting-Bay Work Floor Tiles (x = 0..G-1, y = 0..G-1)
    ctx.strokeStyle = 'rgba(138, 125, 105, 0.36)';
    ctx.lineWidth = 1.05;
    for (let x = 0; x < G; x++) {
      for (let y = 0; y < G; y++) {
        const tile = [
          projectPoint3D(x - 0.46, y - 0.46, 0.002, cam),
          projectPoint3D(x + 0.46, y - 0.46, 0.002, cam),
          projectPoint3D(x + 0.46, y + 0.46, 0.002, cam),
          projectPoint3D(x - 0.46, y + 0.46, 0.002, cam),
        ];
        fillQuad3D(
          ctx,
          tile,
          (x + y) % 2 === 0 ? 'rgba(255, 252, 244, 0.78)' : 'rgba(224, 214, 196, 0.62)',
          'rgba(138, 125, 105, 0.34)',
          1
        );
      }
    }

    // 2. Back-Left Painted Brick Postal Warehouse Wall (x = dMin) + Cork Dispatch Board + Mousehole!
    fillQuad3D(
      ctx,
      [
        projectPoint3D(dMin, dMin, zDado, cam),
        projectPoint3D(dMin, dMax, zDado, cam),
        projectPoint3D(dMin, dMax, zWallTop, cam),
        projectPoint3D(dMin, dMin, zWallTop, cam),
      ],
      '#efe5d4',
      '#8c7e6a',
      1.3
    );
    fillQuad3D(
      ctx,
      [
        projectPoint3D(dMin, dMin, 0, cam),
        projectPoint3D(dMin, dMax, 0, cam),
        projectPoint3D(dMin, dMax, zDado, cam),
        projectPoint3D(dMin, dMin, zDado, cam),
      ],
      '#354b68',
      '#1e293b',
      1.2
    );
    // Crimson postal warehouse stripe above navy impact dado
    fillQuad3D(
      ctx,
      [
        projectPoint3D(dMin + 0.005, dMin, zDado, cam),
        projectPoint3D(dMin + 0.005, dMax, zDado, cam),
        projectPoint3D(dMin + 0.005, dMax, zDado + 0.1, cam),
        projectPoint3D(dMin + 0.005, dMin, zDado + 0.1, cam),
      ],
      '#c8372d',
      null,
      0
    );

    // Subtle horizontal painted-brick mortar lines on Back-Left Wall
    ctx.strokeStyle = 'rgba(161, 142, 116, 0.26)';
    ctx.lineWidth = 0.9;
    for (let bz = zDado + 0.34; bz < zWallTop - 0.15; bz += 0.32) {
      const b0 = projectPoint3D(dMin + 0.01, dMin + 0.08, bz, cam);
      const b1 = projectPoint3D(dMin + 0.01, dMax - 0.08, bz, cam);
      ctx.beginPath();
      ctx.moveTo(b0.sx, b0.sy);
      ctx.lineTo(b1.sx, b1.sy);
      ctx.stroke();
    }

    // Little Arched Baseboard Mousehole on Back-Left Wall (home for the scurrying warehouse rats!)
    const mhY = 1.65;
    fillQuad3D(
      ctx,
      [
        projectPoint3D(dMin + 0.015, mhY - 0.16, 0, cam),
        projectPoint3D(dMin + 0.015, mhY + 0.16, 0, cam),
        projectPoint3D(dMin + 0.015, mhY + 0.13, 0.24, cam),
        projectPoint3D(dMin + 0.015, mhY - 0.13, 0.24, cam),
      ],
      '#14110f',
      '#78716c',
      1
    );

    // Cork Dispatch & Shift Roster Board with pinned manifests on Back-Left Wall
    const cbY0 = 2.45;
    const cbY1 = Math.min(dMax - 0.55, 4.55);
    fillQuad3D(
      ctx,
      [
        projectPoint3D(dMin + 0.03, cbY0, 1.05, cam),
        projectPoint3D(dMin + 0.03, cbY1, 1.05, cam),
        projectPoint3D(dMin + 0.03, cbY1, 2.26, cam),
        projectPoint3D(dMin + 0.03, cbY0, 2.26, cam),
      ],
      '#c7955d',
      '#6e451f',
      1.6
    );
    for (const [py0, py1, pz0, pz1, col] of [
      [cbY0 + 0.16, cbY0 + 0.85, 1.38, 2.08, '#fffdf8'],
      [cbY0 + 1.02, cbY0 + 1.78, 1.24, 1.98, '#fef9c3'],
    ]) {
      if (py1 > cbY1 - 0.1) continue;
      fillQuad3D(
        ctx,
        [
          projectPoint3D(dMin + 0.04, py0, pz0, cam),
          projectPoint3D(dMin + 0.04, py1, pz0, cam),
          projectPoint3D(dMin + 0.04, py1, pz1, cam),
          projectPoint3D(dMin + 0.04, py0, pz1, cam),
        ],
        col,
        'rgba(100, 116, 139, 0.45)',
        0.8
      );
    }

    // 3. Back-Right Loading-Bay Clerestory Wall (y = dMin) + Multi-Pane Factory Window + Gooseneck Lamp
    fillQuad3D(
      ctx,
      [
        projectPoint3D(dMin, dMin, zDado, cam),
        projectPoint3D(dMax, dMin, zDado, cam),
        projectPoint3D(dMax, dMin, zWallTop, cam),
        projectPoint3D(dMin, dMin, zWallTop, cam),
      ],
      '#f6efe0',
      '#8c7e6a',
      1.3
    );
    fillQuad3D(
      ctx,
      [
        projectPoint3D(dMin, dMin, 0, cam),
        projectPoint3D(dMax, dMin, 0, cam),
        projectPoint3D(dMax, dMin, zDado, cam),
        projectPoint3D(dMin, dMin, zDado, cam),
      ],
      '#3e5675',
      '#1e293b',
      1.2
    );
    fillQuad3D(
      ctx,
      [
        projectPoint3D(dMin, dMin + 0.005, zDado, cam),
        projectPoint3D(dMax, dMin + 0.005, zDado, cam),
        projectPoint3D(dMax, dMin + 0.005, zDado + 0.1, cam),
        projectPoint3D(dMin, dMin + 0.005, zDado + 0.1, cam),
      ],
      '#c8372d',
      null,
      0
    );

    // Wide Multi-Pane Clerestory Warehouse Window on Back-Right Wall
    const fwX0 = dMin + 0.65;
    const fwX1 = dMax - 0.65;
    const fwZ0 = 1.62;
    const fwZ1 = 2.54;
    fillQuad3D(
      ctx,
      [
        projectPoint3D(fwX0, dMin + 0.03, fwZ0, cam),
        projectPoint3D(fwX1, dMin + 0.03, fwZ0, cam),
        projectPoint3D(fwX1, dMin + 0.03, fwZ1, cam),
        projectPoint3D(fwX0, dMin + 0.03, fwZ1, cam),
      ],
      '#cde5fb',
      '#475569',
      1.8
    );
    fillQuad3D(
      ctx,
      [
        projectPoint3D(fwX0 + 0.25, dMin + 0.035, fwZ1 - 0.08, cam),
        projectPoint3D(fwX0 + 0.95, dMin + 0.035, fwZ1 - 0.08, cam),
        projectPoint3D(fwX0 + 1.85, dMin + 0.035, fwZ0 + 0.08, cam),
        projectPoint3D(fwX0 + 1.15, dMin + 0.035, fwZ0 + 0.08, cam),
      ],
      'rgba(255, 255, 255, 0.5)',
      null,
      0
    );
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 1.3;
    for (let p = 1; p <= 3; p++) {
      const mx = fwX0 + ((fwX1 - fwX0) * p) / 4;
      const m0 = projectPoint3D(mx, dMin + 0.04, fwZ0, cam);
      const m1 = projectPoint3D(mx, dMin + 0.04, fwZ1, cam);
      ctx.beginPath();
      ctx.moveTo(m0.sx, m0.sy);
      ctx.lineTo(m1.sx, m1.sy);
      ctx.stroke();
    }
    const mh0 = projectPoint3D(fwX0, dMin + 0.04, (fwZ0 + fwZ1) * 0.5, cam);
    const mh1 = projectPoint3D(fwX1, dMin + 0.04, (fwZ0 + fwZ1) * 0.5, cam);
    ctx.beginPath();
    ctx.moveTo(mh0.sx, mh0.sy);
    ctx.lineTo(mh1.sx, mh1.sy);
    ctx.stroke();

    // Steel corner I-beam column uniting the two warehouse walls
    fillQuad3D(
      ctx,
      [
        projectPoint3D(dMin, dMin + 0.14, 0, cam),
        projectPoint3D(dMin + 0.14, dMin + 0.14, 0, cam),
        projectPoint3D(dMin + 0.14, dMin + 0.14, zWallTop, cam),
        projectPoint3D(dMin, dMin + 0.14, zWallTop, cam),
      ],
      '#64748b',
      '#334155',
      1
    );
  }

  function drawStorageUnitEnvironment(ctx, cam, G) {
    const uMin = -0.88;
    const uMax = G - 1 + 0.88;
    const zSlabBot = -0.24;
    const zWallTop = 2.72;

    // 1. Poured-Concrete Storage Unit Slab Floor (z = 0) + Cutaway Foundation Sill
    fillQuad3D(
      ctx,
      [
        projectPoint3D(uMin, uMin, 0, cam),
        projectPoint3D(uMax, uMin, 0, cam),
        projectPoint3D(uMax, uMax, 0, cam),
        projectPoint3D(uMin, uMax, 0, cam),
      ],
      '#dcdad2',
      '#64748b',
      1.6
    );

    // Cutaway concrete front aprons + steel roll-up shutter floor track sill
    fillQuad3D(
      ctx,
      [
        projectPoint3D(uMin, uMax, zSlabBot, cam),
        projectPoint3D(uMax, uMax, zSlabBot, cam),
        projectPoint3D(uMax, uMax, 0, cam),
        projectPoint3D(uMin, uMax, 0, cam),
      ],
      '#b6b3a8',
      '#64748b',
      1.2
    );
    fillQuad3D(
      ctx,
      [
        projectPoint3D(uMax, uMin, zSlabBot, cam),
        projectPoint3D(uMax, uMax, zSlabBot, cam),
        projectPoint3D(uMax, uMax, 0, cam),
        projectPoint3D(uMax, uMin, 0, cam),
      ],
      '#9e9b90',
      '#64748b',
      1.2
    );

    // Concrete expansion grid squares where boxes slide
    for (let x = 0; x < G; x++) {
      for (let y = 0; y < G; y++) {
        fillQuad3D(
          ctx,
          [
            projectPoint3D(x - 0.47, y - 0.47, 0.003, cam),
            projectPoint3D(x + 0.47, y - 0.47, 0.003, cam),
            projectPoint3D(x + 0.47, y + 0.47, 0.003, cam),
            projectPoint3D(x - 0.47, y + 0.47, 0.003, cam),
          ],
          (x + y) % 2 === 0 ? 'rgba(236, 234, 226, 0.78)' : 'rgba(212, 210, 201, 0.68)',
          'rgba(100, 116, 139, 0.34)',
          1.0
        );
      }
    }

    // Yellow/dark caution threshold strip along front doorway floor edge (x = uMax, y = uMax)
    for (let s = 0; s < G + 1; s++) {
      const yA = uMin + 0.14 + (s / (G + 1)) * (uMax - uMin - 0.28);
      const yB = yA + (uMax - uMin - 0.28) / (G + 1);
      fillQuad3D(
        ctx,
        [
          projectPoint3D(uMax - 0.14, yA, 0.005, cam),
          projectPoint3D(uMax, yA, 0.005, cam),
          projectPoint3D(uMax, yB, 0.005, cam),
          projectPoint3D(uMax - 0.14, yB, 0.005, cam),
        ],
        s % 2 === 0 ? '#eab308' : '#334155',
        null,
        0
      );
    }

    // Warm overhead shop-light pool on the concrete floor
    const glowCenter = projectPoint3D((G - 1) * 0.42, (G - 1) * 0.42, 0.01, cam);
    const glowR = G * cam.scale * 0.68;
    const floorGlow = ctx.createRadialGradient(
      glowCenter.sx,
      glowCenter.sy,
      4,
      glowCenter.sx,
      glowCenter.sy,
      glowR
    );
    floorGlow.addColorStop(0, 'rgba(254, 249, 195, 0.32)');
    floorGlow.addColorStop(1, 'rgba(254, 249, 195, 0)');
    ctx.beginPath();
    ctx.arc(glowCenter.sx, glowCenter.sy, glowR, 0, Math.PI * 2);
    ctx.fillStyle = floorGlow;
    ctx.fill();

    // 2. Back-Left Corrugated Galvanized Steel Wall (x = uMin)
    fillQuad3D(
      ctx,
      [
        projectPoint3D(uMin, uMin, 0, cam),
        projectPoint3D(uMin, uMax, 0, cam),
        projectPoint3D(uMin, uMax, zWallTop, cam),
        projectPoint3D(uMin, uMin, zWallTop, cam),
      ],
      '#e4e8ef',
      '#64748b',
      1.5
    );
    // Horizontal trapezoidal sheet-metal corrugation ribs on Back-Left Wall
    for (let z = 0.24; z < zWallTop - 0.12; z += 0.24) {
      const a0 = projectPoint3D(uMin + 0.005, uMin + 0.06, z, cam);
      const b0 = projectPoint3D(uMin + 0.005, uMax - 0.06, z, cam);
      ctx.strokeStyle = 'rgba(100, 116, 139, 0.36)';
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.moveTo(a0.sx, a0.sy);
      ctx.lineTo(b0.sx, b0.sy);
      ctx.stroke();

      const a1 = projectPoint3D(uMin + 0.005, uMin + 0.06, z + 0.07, cam);
      const b1 = projectPoint3D(uMin + 0.005, uMax - 0.06, z + 0.07, cam);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(a1.sx, a1.sy);
      ctx.lineTo(b1.sx, b1.sy);
      ctx.stroke();
    }

    // 3. Back-Right Corrugated Galvanized Steel Wall (y = uMin)
    fillQuad3D(
      ctx,
      [
        projectPoint3D(uMin, uMin, 0, cam),
        projectPoint3D(uMax, uMin, 0, cam),
        projectPoint3D(uMax, uMin, zWallTop, cam),
        projectPoint3D(uMin, uMin, zWallTop, cam),
      ],
      '#d5dce6',
      '#64748b',
      1.5
    );
    for (let z = 0.24; z < zWallTop - 0.12; z += 0.24) {
      const a0 = projectPoint3D(uMin + 0.06, uMin + 0.005, z, cam);
      const b0 = projectPoint3D(uMax - 0.06, uMin + 0.005, z, cam);
      ctx.strokeStyle = 'rgba(71, 85, 105, 0.34)';
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.moveTo(a0.sx, a0.sy);
      ctx.lineTo(b0.sx, b0.sy);
      ctx.stroke();

      const a1 = projectPoint3D(uMin + 0.06, uMin + 0.005, z + 0.07, cam);
      const b1 = projectPoint3D(uMax - 0.06, uMin + 0.005, z + 0.07, cam);
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.55)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(a1.sx, a1.sy);
      ctx.lineTo(b1.sx, b1.sy);
      ctx.stroke();
    }

    // Dark rubber industrial cove baseboard along both back walls
    fillQuad3D(
      ctx,
      [
        projectPoint3D(uMin, uMin, 0, cam),
        projectPoint3D(uMin, uMax, 0, cam),
        projectPoint3D(uMin, uMax, 0.14, cam),
        projectPoint3D(uMin, uMin, 0.14, cam),
      ],
      '#334155',
      null,
      0
    );
    fillQuad3D(
      ctx,
      [
        projectPoint3D(uMin, uMin, 0, cam),
        projectPoint3D(uMax, uMin, 0, cam),
        projectPoint3D(uMax, uMin, 0.14, cam),
        projectPoint3D(uMin, uMin, 0.14, cam),
      ],
      '#1e293b',
      null,
      0
    );

    // Galvanized steel vertical corner & door-jamb C-pillars
    for (const [px, py, wxSpan, wySpan] of [
      [uMin, uMin, 0.14, 0.14],
      [uMin, uMax - 0.14, 0.12, 0.14],
      [uMax - 0.14, uMin, 0.14, 0.12],
    ]) {
      fillQuad3D(
        ctx,
        [
          projectPoint3D(px, py + wySpan, 0, cam),
          projectPoint3D(px + wxSpan, py + wySpan, 0, cam),
          projectPoint3D(px + wxSpan, py + wySpan, zWallTop, cam),
          projectPoint3D(px, py + wySpan, zWallTop, cam),
        ],
        '#94a3b8',
        '#475569',
        1
      );
    }

    // 4. Overhead Rolled-Up Corrugated Storage Door Coil on Back-Right Header (Postal Crimson!)
    const dx0 = uMin + 0.34;
    const dx1 = uMax - 0.24;
    const dz0 = 2.08;
    const dz1 = 2.6;
    const dyFront = uMin + 0.22;
    // Bottom & front face of rolled shutter drum
    fillQuad3D(
      ctx,
      [
        projectPoint3D(dx0, uMin, dz0, cam),
        projectPoint3D(dx1, uMin, dz0, cam),
        projectPoint3D(dx1, dyFront, dz0, cam),
        projectPoint3D(dx0, dyFront, dz0, cam),
      ],
      '#7f1d1d',
      '#450a0a',
      1
    );
    fillQuad3D(
      ctx,
      [
        projectPoint3D(dx0, dyFront, dz0, cam),
        projectPoint3D(dx1, dyFront, dz0, cam),
        projectPoint3D(dx1, dyFront, dz1, cam),
        projectPoint3D(dx0, dyFront, dz1, cam),
      ],
      '#c8372d',
      '#7f1d1d',
      1.3
    );
    fillQuad3D(
      ctx,
      [
        projectPoint3D(dx0, uMin, dz1, cam),
        projectPoint3D(dx1, uMin, dz1, cam),
        projectPoint3D(dx1, dyFront, dz1, cam),
        projectPoint3D(dx0, dyFront, dz1, cam),
      ],
      '#dc2626',
      '#7f1d1d',
      1.1
    );
    // Horizontal shutter slats + chrome bottom latch bar
    ctx.strokeStyle = 'rgba(254, 202, 202, 0.55)';
    ctx.lineWidth = 1;
    for (let sz = dz0 + 0.11; sz < dz1 - 0.05; sz += 0.12) {
      const sA = projectPoint3D(dx0 + 0.04, dyFront + 0.01, sz, cam);
      const sB = projectPoint3D(dx1 - 0.04, dyFront + 0.01, sz, cam);
      ctx.beginPath();
      ctx.moveTo(sA.sx, sA.sy);
      ctx.lineTo(sB.sx, sB.sy);
      ctx.stroke();
    }
    // Chrome slide-latch handle + hanging pull-cord on right side of shutter
    const ropeTop = projectPoint3D(dx1 - 0.25, dyFront + 0.03, dz0, cam);
    const ropeBot = projectPoint3D(dx1 - 0.25, dyFront + 0.03, dz0 - 0.48, cam);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(ropeTop.sx, ropeTop.sy);
    ctx.lineTo(ropeBot.sx, ropeBot.sy);
    ctx.stroke();
    ctx.fillStyle = '#c8372d';
    ctx.fillRect(ropeBot.sx - 4, ropeBot.sy, 8, 3.2);

    // 5. High Steel Utility Shelf on Back-Left Wall
    const sy0 = uMin + 0.55;
    const sy1 = uMin + 2.35;
    const szShelf = 1.62;
    fillQuad3D(
      ctx,
      [
        projectPoint3D(uMin, sy0, szShelf, cam),
        projectPoint3D(uMin + 0.34, sy0, szShelf, cam),
        projectPoint3D(uMin + 0.34, sy1, szShelf, cam),
        projectPoint3D(uMin, sy1, szShelf, cam),
      ],
      '#94a3b8',
      '#475569',
      1.15
    );
    // Two neat archival storage totes sitting high on the wall shelf
    for (const [tyA, tyB, toteCol, lidCol] of [
      [sy0 + 0.14, sy0 + 0.82, '#1d4f91', '#f8fafc'],
      [sy0 + 0.98, sy0 + 1.64, '#d97706', '#fef3c7'],
    ]) {
      fillQuad3D(
        ctx,
        [
          projectPoint3D(uMin + 0.32, tyA, szShelf + 0.02, cam),
          projectPoint3D(uMin + 0.32, tyB, szShelf + 0.02, cam),
          projectPoint3D(uMin + 0.32, tyB, szShelf + 0.42, cam),
          projectPoint3D(uMin + 0.32, tyA, szShelf + 0.42, cam),
        ],
        toteCol,
        '#1e293b',
        1
      );
      fillQuad3D(
        ctx,
        [
          projectPoint3D(uMin + 0.04, tyA - 0.02, szShelf + 0.42, cam),
          projectPoint3D(uMin + 0.34, tyA - 0.02, szShelf + 0.42, cam),
          projectPoint3D(uMin + 0.34, tyB + 0.02, szShelf + 0.42, cam),
          projectPoint3D(uMin + 0.04, tyB + 0.02, szShelf + 0.42, cam),
        ],
        lidCol,
        '#475569',
        0.9
      );
    }
  }

  function drawMailroomEnvironment(ctx, cam, G) {
    const rMin = -1.05;
    const rMax = G - 1 + 1.05;
    const zFloor = -0.52;
    const zDado = 0.42;
    const zWallTop = 2.82;

    // 1. Checkered Post-Office Linoleum Floor (z = -0.52) + Cutaway Slab Rim
    fillQuad3D(
      ctx,
      [
        projectPoint3D(rMin, rMin, zFloor, cam),
        projectPoint3D(rMax, rMin, zFloor, cam),
        projectPoint3D(rMax, rMax, zFloor, cam),
        projectPoint3D(rMin, rMax, zFloor, cam),
      ],
      '#efe6d4',
      '#a8987e',
      1.3
    );

    const tileSteps = G + 2;
    const tileSize = (rMax - rMin) / tileSteps;
    for (let ix = 0; ix < tileSteps; ix++) {
      for (let iy = 0; iy < tileSteps; iy++) {
        if ((ix + iy) % 2 === 0) continue;
        const x0 = rMin + ix * tileSize;
        const y0 = rMin + iy * tileSize;
        fillQuad3D(
          ctx,
          [
            projectPoint3D(x0, y0, zFloor + 0.002, cam),
            projectPoint3D(x0 + tileSize, y0, zFloor + 0.002, cam),
            projectPoint3D(x0 + tileSize, y0 + tileSize, zFloor + 0.002, cam),
            projectPoint3D(x0, y0 + tileSize, zFloor + 0.002, cam),
          ],
          'rgba(196, 179, 152, 0.36)',
          null,
          0
        );
      }
    }

    // Cutaway floor slab thickness along front-left (y = rMax) & front-right (x = rMax)
    fillQuad3D(
      ctx,
      [
        projectPoint3D(rMin, rMax, zFloor, cam),
        projectPoint3D(rMax, rMax, zFloor, cam),
        projectPoint3D(rMax, rMax, zFloor - 0.09, cam),
        projectPoint3D(rMin, rMax, zFloor - 0.09, cam),
      ],
      '#c7b89e',
      '#9c8c72',
      1
    );
    fillQuad3D(
      ctx,
      [
        projectPoint3D(rMax, rMin, zFloor, cam),
        projectPoint3D(rMax, rMax, zFloor, cam),
        projectPoint3D(rMax, rMax, zFloor - 0.09, cam),
        projectPoint3D(rMax, rMin, zFloor - 0.09, cam),
      ],
      '#b5a58a',
      '#9c8c72',
      1
    );

    // 2. Back-Left Sunlit Mailroom Wall (x = rMin) + Mullioned Window + Sunbeam Patch
    fillQuad3D(
      ctx,
      [
        projectPoint3D(rMin, rMin, zDado, cam),
        projectPoint3D(rMin, rMax, zDado, cam),
        projectPoint3D(rMin, rMax, zWallTop, cam),
        projectPoint3D(rMin, rMin, zWallTop, cam),
      ],
      '#fcf7ec',
      '#9e8e76',
      1.3
    );
    fillQuad3D(
      ctx,
      [
        projectPoint3D(rMin, rMin, zFloor, cam),
        projectPoint3D(rMin, rMax, zFloor, cam),
        projectPoint3D(rMin, rMax, zDado, cam),
        projectPoint3D(rMin, rMin, zDado, cam),
      ],
      '#d3a976',
      '#7c5227',
      1.2
    );
    // Chair-rail molding on Back-Left Wall
    fillQuad3D(
      ctx,
      [
        projectPoint3D(rMin, rMin, zDado, cam),
        projectPoint3D(rMin, rMax, zDado, cam),
        projectPoint3D(rMin, rMax, zDado + 0.08, cam),
        projectPoint3D(rMin, rMin, zDado + 0.08, cam),
      ],
      '#8c5d30',
      null,
      0
    );

    // Sunlit Post-Office Window on Back-Left Wall (x = rMin)
    const winY0 = rMin + 0.55;
    const winY1 = Math.min(rMax - 0.65, rMin + 2.65);
    const winZ0 = 0.92;
    const winZ1 = 2.44;
    const wxWin = rMin + 0.03;
    fillQuad3D(
      ctx,
      [
        projectPoint3D(wxWin, winY0, winZ0, cam),
        projectPoint3D(wxWin, winY1, winZ0, cam),
        projectPoint3D(wxWin, winY1, winZ1, cam),
        projectPoint3D(wxWin, winY0, winZ1, cam),
      ],
      '#cce5fb',
      '#7c4f28',
      2.2
    );
    // Diagonal warm sun-glint across left-wall window glass
    fillQuad3D(
      ctx,
      [
        projectPoint3D(wxWin + 0.005, winY0 + 0.14, winZ1 - 0.1, cam),
        projectPoint3D(wxWin + 0.005, winY0 + 0.66, winZ1 - 0.1, cam),
        projectPoint3D(wxWin + 0.005, winY1 - 0.16, winZ0 + 0.1, cam),
        projectPoint3D(wxWin + 0.005, winY1 - 0.68, winZ0 + 0.1, cam),
      ],
      'rgba(255, 255, 255, 0.54)',
      null,
      0
    );
    // Window cross-mullions + oak sill ledge
    const winMidY = (winY0 + winY1) * 0.5;
    const winMidZ = (winZ0 + winZ1) * 0.5;
    const mV0 = projectPoint3D(wxWin + 0.01, winMidY, winZ0, cam);
    const mV1 = projectPoint3D(wxWin + 0.01, winMidY, winZ1, cam);
    const mH0 = projectPoint3D(wxWin + 0.01, winY0, winMidZ, cam);
    const mH1 = projectPoint3D(wxWin + 0.01, winY1, winMidZ, cam);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(mV0.sx, mV0.sy);
    ctx.lineTo(mV1.sx, mV1.sy);
    ctx.moveTo(mH0.sx, mH0.sy);
    ctx.lineTo(mH1.sx, mH1.sy);
    ctx.stroke();

    fillQuad3D(
      ctx,
      [
        projectPoint3D(rMin + 0.01, winY0 - 0.06, winZ0 - 0.04, cam),
        projectPoint3D(rMin + 0.11, winY0 - 0.06, winZ0 - 0.04, cam),
        projectPoint3D(rMin + 0.11, winY1 + 0.06, winZ0 - 0.04, cam),
        projectPoint3D(rMin + 0.01, winY1 + 0.06, winZ0 - 0.04, cam),
      ],
      '#8c5d30',
      '#5c3a1a',
      0.9
    );

    // Subtle warm sunlight patch cast onto linoleum floor from the left-wall window
    fillQuad3D(
      ctx,
      [
        projectPoint3D(rMin + 0.22, winY0 + 0.1, zFloor + 0.005, cam),
        projectPoint3D(rMin + 1.55, winY0 + 0.32, zFloor + 0.005, cam),
        projectPoint3D(rMin + 1.55, Math.min(rMax - 0.15, winY1 + 0.28), zFloor + 0.005, cam),
        projectPoint3D(rMin + 0.22, winY1 + 0.06, zFloor + 0.005, cam),
      ],
      'rgba(255, 249, 219, 0.32)',
      null,
      0
    );

    // 3. Back-Right Mailroom Wall (y = rMin) + Oak Wainscot + Pigeonhole Cubbies + Wall Clock
    fillQuad3D(
      ctx,
      [
        projectPoint3D(rMin, rMin, zDado, cam),
        projectPoint3D(rMax, rMin, zDado, cam),
        projectPoint3D(rMax, rMin, zWallTop, cam),
        projectPoint3D(rMin, rMin, zWallTop, cam),
      ],
      '#f4ecdc',
      '#9e8e76',
      1.3
    );
    fillQuad3D(
      ctx,
      [
        projectPoint3D(rMin, rMin, zFloor, cam),
        projectPoint3D(rMax, rMin, zFloor, cam),
        projectPoint3D(rMax, rMin, zDado, cam),
        projectPoint3D(rMin, rMin, zDado, cam),
      ],
      '#c79c69',
      '#7c5227',
      1.2
    );
    fillQuad3D(
      ctx,
      [
        projectPoint3D(rMin, rMin, zDado, cam),
        projectPoint3D(rMax, rMin, zDado, cam),
        projectPoint3D(rMax, rMin, zDado + 0.08, cam),
        projectPoint3D(rMin, rMin, zDado + 0.08, cam),
      ],
      '#8c5d30',
      null,
      0
    );

    // Pigeonhole Mail-Sorting Cubby Rack on Back-Right Wall (y = rMin)
    const cx0 = rMin + 0.45;
    const cx1 = Math.max(rMin + 2.3, rMax - 1.45);
    const cz0 = 0.88;
    const cz1 = 2.34;
    const wyRack = rMin + 0.03;
    fillQuad3D(
      ctx,
      [
        projectPoint3D(cx0, wyRack, cz0, cam),
        projectPoint3D(cx1, wyRack, cz0, cam),
        projectPoint3D(cx1, wyRack, cz1, cam),
        projectPoint3D(cx0, wyRack, cz1, cam),
      ],
      '#7c4f28',
      '#4a2c11',
      1.3
    );
    const cols = 3;
    const rows = 2;
    const cellX = (cx1 - cx0 - 0.16) / cols;
    const cellZ = (cz1 - cz0 - 0.14) / rows;
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < rows; r++) {
        const xA = cx0 + 0.08 + c * cellX + 0.03;
        const xB = xA + cellX - 0.06;
        const zA = cz0 + 0.07 + r * cellZ + 0.03;
        const zB = zA + cellZ - 0.06;
        fillQuad3D(
          ctx,
          [
            projectPoint3D(xA, wyRack + 0.01, zA, cam),
            projectPoint3D(xB, wyRack + 0.01, zA, cam),
            projectPoint3D(xB, wyRack + 0.01, zB, cam),
            projectPoint3D(xA, wyRack + 0.01, zB, cam),
          ],
          '#432812',
          null,
          0
        );
        // Little white / airmail letter stack tucked inside cubby
        if ((c + r) % 2 === 0 || c === 1) {
          const mailColor = c === 1 && r === 1 ? '#dbeafe' : '#fffdf8';
          const stripeColor = (c + r) % 2 === 0 ? '#c8372d' : '#1d4f91';
          fillQuad3D(
            ctx,
            [
              projectPoint3D(xA + 0.07, wyRack + 0.02, zA + 0.02, cam),
              projectPoint3D(xB - 0.1, wyRack + 0.02, zA + 0.02, cam),
              projectPoint3D(xB - 0.1, wyRack + 0.02, zA + (zB - zA) * 0.46, cam),
              projectPoint3D(xA + 0.07, wyRack + 0.02, zA + (zB - zA) * 0.46, cam),
            ],
            mailColor,
            stripeColor,
            0.9
          );
        }
      }
    }

    // Round Post-Office Wall Clock to the right of the cubbies on Back-Right Wall
    const clkCenter = projectPoint3D(rMax - 0.72, wyRack + 0.02, 1.82, cam);
    const clkR = Math.max(6, cam.scale * 0.34);
    ctx.beginPath();
    ctx.ellipse(clkCenter.sx, clkCenter.sy, clkR * 0.85, clkR, -0.2, 0, Math.PI * 2);
    ctx.fillStyle = '#fffdf7';
    ctx.fill();
    ctx.strokeStyle = '#7c4f28';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.strokeStyle = '#1b2a41';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(clkCenter.sx, clkCenter.sy);
    ctx.lineTo(clkCenter.sx, clkCenter.sy - clkR * 0.55);
    ctx.moveTo(clkCenter.sx, clkCenter.sy);
    ctx.lineTo(clkCenter.sx + clkR * 0.42, clkCenter.sy + clkR * 0.15);
    ctx.stroke();

    // 4. 3D Oak Postal Sorting Table (Parcels Rest Directly on z = 0 Tabletop!)
    const tMin = -0.6;
    const tMax = G - 1 + 0.6;
    const zApron = -0.16;

    // Soft shadow beneath sorting table on mailroom floor
    fillQuad3D(
      ctx,
      [
        projectPoint3D(tMin + 0.06, tMin + 0.06, zFloor + 0.01, cam),
        projectPoint3D(tMax + 0.08, tMin + 0.06, zFloor + 0.01, cam),
        projectPoint3D(tMax + 0.08, tMax + 0.08, zFloor + 0.01, cam),
        projectPoint3D(tMin + 0.06, tMax + 0.08, zFloor + 0.01, cam),
      ],
      'rgba(27, 42, 65, 0.14)',
      null,
      0
    );

    // Sturdy 3D Oak Table Legs (standing on zFloor = -0.52 up to zApron)
    const legCorners = [
      [tMin + 0.1, tMax - 0.1],
      [tMax - 0.1, tMin + 0.1],
      [tMax - 0.1, tMax - 0.1],
    ];
    ctx.lineCap = 'round';
    for (const [lx, ly] of legCorners) {
      const pTop = projectPoint3D(lx, ly, zApron, cam);
      const pBot = projectPoint3D(lx, ly, zFloor + 0.02, cam);
      ctx.strokeStyle = '#6e451f';
      ctx.lineWidth = Math.max(3.5, cam.scale * 0.13);
      ctx.beginPath();
      ctx.moveTo(pTop.sx, pTop.sy);
      ctx.lineTo(pBot.sx, pBot.sy);
      ctx.stroke();
    }

    // Table Front-Left & Front-Right 3D Oak Aprons
    fillQuad3D(
      ctx,
      [
        projectPoint3D(tMin, tMax, zApron, cam),
        projectPoint3D(tMax, tMax, zApron, cam),
        projectPoint3D(tMax, tMax, 0, cam),
        projectPoint3D(tMin, tMax, 0, cam),
      ],
      '#b68652',
      '#6e451f',
      1.2
    );
    fillQuad3D(
      ctx,
      [
        projectPoint3D(tMax, tMin, zApron, cam),
        projectPoint3D(tMax, tMax, zApron, cam),
        projectPoint3D(tMax, tMax, 0, cam),
        projectPoint3D(tMax, tMin, 0, cam),
      ],
      '#996c3b',
      '#6e451f',
      1.2
    );

    // Oak-Bordered Sorting Tabletop + Inlaid Parcel Sorting Mat (z = 0)
    fillQuad3D(
      ctx,
      [
        projectPoint3D(tMin, tMin, 0, cam),
        projectPoint3D(tMax, tMin, 0, cam),
        projectPoint3D(tMax, tMax, 0, cam),
        projectPoint3D(tMin, tMax, 0, cam),
      ],
      '#d5aa74',
      '#6e451f',
      1.5
    );
    fillQuad3D(
      ctx,
      [
        projectPoint3D(tMin + 0.1, tMin + 0.1, 0.003, cam),
        projectPoint3D(tMax - 0.1, tMin + 0.1, 0.003, cam),
        projectPoint3D(tMax - 0.1, tMax - 0.1, 0.003, cam),
        projectPoint3D(tMin + 0.1, tMax - 0.1, 0.003, cam),
      ],
      '#f4ede0',
      'rgba(124, 79, 40, 0.4)',
      1
    );
  }

  // 2D Monotone-Chain Convex Hull with guaranteed positive screen winding so batched subpaths union cleanly
  function convexHull2D(pts) {
    if (!pts || pts.length < 3) return [];
    const sorted = pts
      .slice()
      .sort((a, b) => (Math.abs(a.sx - b.sx) > 1e-4 ? a.sx - b.sx : a.sy - b.sy));
    const uniq = [sorted[0]];
    for (let i = 1; i < sorted.length; i++) {
      const prev = uniq[uniq.length - 1];
      if (Math.hypot(sorted[i].sx - prev.sx, sorted[i].sy - prev.sy) > 0.12) {
        uniq.push(sorted[i]);
      }
    }
    if (uniq.length < 3) return [];

    function cross(o, a, b) {
      return (a.sx - o.sx) * (b.sy - o.sy) - (a.sy - o.sy) * (b.sx - o.sx);
    }

    const lower = [];
    for (let i = 0; i < uniq.length; i++) {
      const p = uniq[i];
      while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) {
        lower.pop();
      }
      lower.push(p);
    }

    const upper = [];
    for (let i = uniq.length - 1; i >= 0; i--) {
      const p = uniq[i];
      while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) {
        upper.pop();
      }
      upper.push(p);
    }

    lower.pop();
    upper.pop();
    return lower.concat(upper);
  }

  function traceHullSubpath(ctx, hull) {
    if (!hull || hull.length < 3) return false;
    ctx.moveTo(hull[0].sx, hull[0].sy);
    for (let i = 1; i < hull.length; i++) {
      ctx.lineTo(hull[i].sx, hull[i].sy);
    }
    ctx.closePath();
    return true;
  }

  // Camera-space key light matches draw3DCube face shading (bright top + bright screen-left, dark screen-right)
  function getShadowSunSlopeWorld(cam) {
    const dRx = 0.35;
    const dRy = 0.17;
    return {
      slopeWX: dRx * cam.cosYaw + dRy * cam.sinYaw,
      slopeWY: -dRx * cam.sinYaw + dRy * cam.cosYaw,
    };
  }

  function getLevelFloorPlanes(levelId) {
    if (levelId === 'ship') {
      const sh = state.ship;
      const cosH = Math.cos(sh.heading);
      const sinH = Math.sin(sh.heading);
      const shipX = sh.s * Math.cos(sh.chanAng);
      const shipY = sh.s * Math.sin(sh.chanAng);
      const restZFn = function shipRestZ(wx, wy) {
        const dxS = wx - shipX;
        const dyS = wy - shipY;
        const du = dxS * cosH + dyS * sinH;
        const dv = -dxS * sinH + dyS * cosH;
        return sh.heaveZ + dv * sh.roll3D + du * sh.pitch3D;
      };
      const drawZFn = function shipDrawZ(wx, wy) {
        return restZFn(wx, wy) + 0.006;
      };
      return { restZFn, drawZFn };
    }
    if (levelId === 'sway') {
      const pZ = state.sway ? state.sway.platformZ : 0;
      return { restZFn: () => pZ, drawZFn: () => pZ - 0.034 };
    }
    if (levelId === 'rotate') {
      return { restZFn: () => 0, drawZFn: () => -0.036 };
    }
    if (levelId === 'conveyor') {
      return { restZFn: () => 0, drawZFn: () => 0.014 };
    }
    if (levelId === 'carriers') {
      return { restZFn: () => 0, drawZFn: () => 0.003 };
    }
    return { restZFn: () => 0, drawZFn: () => 0.006 };
  }

  function applyFloorShadowClip(ctx, cam, levelId) {
    const G = state.gridSize;
    ctx.beginPath();

    if (levelId === 'rotate') {
      const radius = G * 0.745;
      const steps = 36;
      for (let i = 0; i <= steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        const pt = projectPoint3D(
          cam.cx + Math.cos(a) * radius,
          cam.cy + Math.sin(a) * radius,
          -0.036,
          cam
        );
        if (i === 0) ctx.moveTo(pt.sx, pt.sy);
        else ctx.lineTo(pt.sx, pt.sy);
      }
      ctx.closePath();
      ctx.clip();
      return;
    }

    if (levelId === 'ship') {
      const cy = (G - 1) * 0.5;
      const hullPoly = [
        { x: -0.92, y: -0.77 },
        { x: G - 0.07, y: -0.77 },
        { x: G + 1.32, y: cy },
        { x: G - 0.07, y: G - 0.23 },
        { x: -0.92, y: G - 0.23 },
      ];
      for (let i = 0; i < hullPoly.length; i++) {
        const wPt = shipLocalToWorld(hullPoly[i].x, hullPoly[i].y, 0.006, false);
        const sPt = projectPoint3D(wPt.wx, wPt.wy, wPt.wz, cam);
        if (i === 0) ctx.moveTo(sPt.sx, sPt.sy);
        else ctx.lineTo(sPt.sx, sPt.sy);
      }
      ctx.closePath();
      ctx.clip();
      return;
    }

    let x0 = -0.6;
    let x1 = G - 0.4;
    let y0 = -0.6;
    let y1 = G - 0.4;
    let zClip = 0.006;

    if (levelId === 'still') {
      x0 = -0.59;
      x1 = G - 0.41;
      y0 = -0.59;
      y1 = G - 0.41;
      zClip = 0.005;
    } else if (levelId === 'slide') {
      x0 = -0.86;
      x1 = G - 0.14;
      y0 = -0.86;
      y1 = G - 0.14;
      zClip = 0.006;
    } else if (levelId === 'truck') {
      x0 = -0.8;
      x1 = G - 0.2;
      y0 = -0.78;
      y1 = G - 0.22;
      zClip = 0.006;
    } else if (levelId === 'carriers') {
      x0 = -0.9;
      x1 = G - 0.1;
      y0 = -0.9;
      y1 = G - 0.1;
      zClip = 0.003;
    } else if (levelId === 'conveyor') {
      x0 = CONVEYOR_ENTRY_X + 0.05;
      x1 = CONVEYOR_EXIT_X - 0.02;
      y0 = CONVEYOR_CENTER_Y - 1.41;
      y1 = CONVEYOR_CENTER_Y + 1.41;
      zClip = 0.014;
    } else if (levelId === 'sway') {
      x0 = -0.63;
      x1 = G - 0.37;
      y0 = -0.63;
      y1 = G - 0.37;
      zClip = (state.sway ? state.sway.platformZ : 0) - 0.034;
    }

    const corners = [
      projectPoint3D(x0, y0, zClip, cam),
      projectPoint3D(x1, y0, zClip, cam),
      projectPoint3D(x1, y1, zClip, cam),
      projectPoint3D(x0, y1, zClip, cam),
    ];
    corners.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy)));
    ctx.closePath();
    ctx.clip();
  }

  function projectCubeShadowHullOnPlane(
    item,
    restZFn,
    drawZFn,
    slopeWX,
    slopeWY,
    cam,
    footprintOnly,
    scaleFootprint,
    expandBase
  ) {
    const yawOffset = item.localYaw || 0;
    const cY = Math.cos(yawOffset);
    const sY = Math.sin(yawOffset);
    const hs = 0.5 * (scaleFootprint || 1) + (expandBase || 0);
    const zRestCenter =
      typeof restZFn === 'function' ? restZFn(item.wx, item.wy) : restZFn;

    // Cube completely below target shadow plane casts no shadow onto it
    if (item.wz + 1 <= zRestCenter + 0.015) return [];

    const localCorners = [
      [-hs, -hs],
      [hs, -hs],
      [hs, hs],
      [-hs, hs],
    ];
    const projectedPts = [];

    for (let i = 0; i < 4; i++) {
      const lx = localCorners[i][0];
      const ly = localCorners[i][1];
      const wxC = item.wx + lx * cY - ly * sY;
      const wyC = item.wy + lx * sY + ly * cY;
      const zRest0 = typeof restZFn === 'function' ? restZFn(wxC, wyC) : restZFn;

      if (footprintOnly) {
        const zDraw0 = typeof drawZFn === 'function' ? drawZFn(wxC, wyC) : drawZFn;
        projectedPts.push(projectPoint3D(wxC, wyC, zDraw0, cam));
      } else {
        const hBot = Math.max(0, item.wz - zRest0);
        const bx = wxC + hBot * slopeWX;
        const by = wyC + hBot * slopeWY;
        const bz = typeof drawZFn === 'function' ? drawZFn(bx, by) : drawZFn;
        projectedPts.push(projectPoint3D(bx, by, bz, cam));

        const hTop = Math.max(0, item.wz + 1 - zRest0);
        const tx = wxC + hTop * slopeWX;
        const ty = wyC + hTop * slopeWY;
        const tz = typeof drawZFn === 'function' ? drawZFn(tx, ty) : drawZFn;
        projectedPts.push(projectPoint3D(tx, ty, tz, cam));
      }
    }

    return convexHull2D(projectedPts);
  }

  function analyzeCubeSupports(cubeItems, restZFn) {
    for (let i = 0; i < cubeItems.length; i++) {
      const it = cubeItems[i];
      const fZ = restZFn(it.wx, it.wy);
      it._floorZ = fZ;
      it._relZ = it.wz - fZ;
      it._floorGap = Math.max(0, it._relZ);

      let supportZ = fZ;
      let supportItem = null;
      for (let j = 0; j < cubeItems.length; j++) {
        if (i === j) continue;
        const other = cubeItems[j];
        const topOther = other.wz + 1;
        if (topOther > it.wz + 0.14) continue;
        if (Math.hypot(other.wx - it.wx, other.wy - it.wy) < 0.72) {
          if (topOther > supportZ) {
            supportZ = topOther;
            supportItem = other;
          }
        }
      }
      it._supportZ = supportZ;
      it._supportItem = supportItem;
      it._gapBelow = Math.max(0, it.wz - supportZ);
    }
  }

  function drawBoxFloorShadows(ctx, cubeItems, cam, levelId) {
    if (!cubeItems.length) return;
    const { restZFn, drawZFn } = getLevelFloorPlanes(levelId);
    analyzeCubeSupports(cubeItems, restZFn);
    const { slopeWX, slopeWY } = getShadowSunSlopeWorld(cam);

    const isDarkBelt = levelId === 'conveyor';
    const castColor = isDarkBelt ? 'rgba(2, 6, 14, 0.36)' : 'rgba(20, 34, 54, 0.155)';
    const baseAoAlpha = isDarkBelt ? 0.28 : 0.135;
    const baseAoRgb = isDarkBelt ? '0, 0, 0' : '18, 28, 45';

    ctx.save();
    applyFloorShadowClip(ctx, cam, levelId);

    // Pass 1: Unified constant-opacity directional cast shadow silhouette across the floor
    ctx.beginPath();
    let hasCast = false;
    for (let i = 0; i < cubeItems.length; i++) {
      const hull = projectCubeShadowHullOnPlane(
        cubeItems[i],
        restZFn,
        drawZFn,
        slopeWX,
        slopeWY,
        cam,
        false,
        1,
        0
      );
      if (traceHullSubpath(ctx, hull)) hasCast = true;
    }
    if (hasCast) {
      ctx.fillStyle = castColor;
      ctx.fill();
    }

    // Pass 2: Tight floor contact ambient-occlusion rim anchoring base boxes to their exact cell
    ctx.beginPath();
    let hasGroundedAO = false;
    const liftingAO = [];
    for (let i = 0; i < cubeItems.length; i++) {
      const it = cubeItems[i];
      if (it._floorGap <= 0.03) {
        const aoHull = projectCubeShadowHullOnPlane(
          it,
          restZFn,
          drawZFn,
          0,
          0,
          cam,
          true,
          1,
          0.048
        );
        if (traceHullSubpath(ctx, aoHull)) hasGroundedAO = true;
      } else if (it._floorGap < 0.28 && !it._supportItem) {
        liftingAO.push(it);
      }
    }
    if (hasGroundedAO) {
      ctx.fillStyle = `rgba(${baseAoRgb}, ${baseAoAlpha})`;
      ctx.fill();
    }
    for (let i = 0; i < liftingAO.length; i++) {
      const it = liftingAO[i];
      const fade = Math.max(0, 1 - it._floorGap / 0.28);
      const aoHull = projectCubeShadowHullOnPlane(
        it,
        restZFn,
        drawZFn,
        0,
        0,
        cam,
        true,
        1,
        0.048 * fade
      );
      ctx.beginPath();
      if (traceHullSubpath(ctx, aoHull)) {
        ctx.fillStyle = `rgba(${baseAoRgb}, ${(baseAoAlpha * fade).toFixed(3)})`;
        ctx.fill();
      }
    }

    // Pass 3: Soft vertical nadir plumb-marker directly underneath airborne / carried / falling boxes
    for (let i = 0; i < cubeItems.length; i++) {
      const it = cubeItems[i];
      if (it._supportItem || it._floorGap <= 0.14) continue;
      const ramp = Math.min(1, (it._floorGap - 0.14) / 0.26);
      const scale = Math.max(0.64, 0.92 - it._floorGap * 0.07);
      const plumbAlpha =
        ((isDarkBelt ? 0.22 : 0.125) * ramp) / (1 + it._floorGap * 0.35);
      if (plumbAlpha < 0.015) continue;
      const plumbHull = projectCubeShadowHullOnPlane(
        it,
        restZFn,
        drawZFn,
        0,
        0,
        cam,
        true,
        scale,
        0
      );
      ctx.beginPath();
      if (traceHullSubpath(ctx, plumbHull)) {
        ctx.fillStyle = `rgba(${baseAoRgb}, ${plumbAlpha.toFixed(3)})`;
        ctx.fill();
      }
    }

    ctx.restore();
  }

  function precomputeCubeInterShadows(cubeItems, cam) {
    if (!cubeItems.length) return;
    const { slopeWX, slopeWY } = getShadowSunSlopeWorld(cam);

    for (let i = 0; i < cubeItems.length; i++) {
      const A = cubeItems[i];
      const topZ = A.wz + 1;
      let hasBoxAbove = false;
      let completelyCovered = false;

      for (let j = 0; j < cubeItems.length; j++) {
        if (i === j) continue;
        const B = cubeItems[j];
        const distXY = Math.hypot(B.wx - A.wx, B.wy - A.wy);
        if (distXY < 0.38 && Math.abs(B.wz - topZ) < 0.11) {
          hasBoxAbove = true;
          if (
            distXY < 0.04 &&
            Math.abs(B.wz - topZ) < 0.04 &&
            Math.abs((B.localYaw || 0) - (A.localYaw || 0)) < 0.05
          ) {
            completelyCovered = true;
            break;
          }
        }
      }

      const topShadowHulls = [];
      const topPlumbHulls = [];

      if (!completelyCovered) {
        for (let j = 0; j < cubeItems.length; j++) {
          if (i === j) continue;
          const B = cubeItems[j];
          // Compare floor-relative top height so tilted ship decks never cause equal-height neighbors to self-shadow
          if (B._relZ + 1 <= A._relZ + 1.12) continue;
          if (B.wz + 1 <= topZ + 0.08) continue;
          const distXY = Math.hypot(B.wx - A.wx, B.wy - A.wy);
          if (distXY > 2.8) continue;

          const castHull = projectCubeShadowHullOnPlane(
            B,
            topZ,
            topZ,
            slopeWX,
            slopeWY,
            cam,
            false,
            1,
            0
          );
          if (castHull.length >= 3) {
            topShadowHulls.push(castHull);
          }

          // If an elevated/carried box hovers directly above this stack top, add a soft plumb marker too
          const gapOverTop = B.wz - topZ;
          if (B._supportItem === A && gapOverTop > 0.14 && distXY < 0.72) {
            const ramp = Math.min(1, (gapOverTop - 0.14) / 0.26);
            const pScale = Math.max(0.66, 0.9 - gapOverTop * 0.07);
            const pAlpha = (0.12 * ramp) / (1 + gapOverTop * 0.35);
            if (pAlpha >= 0.015) {
              const pHull = projectCubeShadowHullOnPlane(
                B,
                topZ,
                topZ,
                0,
                0,
                cam,
                true,
                pScale,
                0
              );
              if (pHull.length >= 3) {
                topPlumbHulls.push({ hull: pHull, alpha: pAlpha });
              }
            }
          }
        }
      }

      A.shadowInfo = {
        restingWeight: Math.max(0, 1 - (A._gapBelow || 0) / 0.22),
        hasBoxAbove,
        topShadowHulls,
        topPlumbHulls,
      };
    }
  }

  // 3D Postal Parcel Box with Packing Tape Strip, Shipping Address Label & Isometric Shadows
  function draw3DCube(ctx, wx, wy, wz, cam, palette, highlightBadge, localYaw, shadowInfo) {
    const yawOffset = localYaw || 0;
    const z0 = wz;
    const z1 = wz + 1;
    const cY = Math.cos(yawOffset);
    const sY = Math.sin(yawOffset);

    function localPt(lx, ly, lz) {
      return projectPoint3D(wx + lx * cY - ly * sY, wy + lx * sY + ly * cY, lz, cam);
    }

    const b0 = localPt(-0.5, -0.5, z0);
    const b1 = localPt(0.5, -0.5, z0);
    const b2 = localPt(0.5, 0.5, z0);
    const b3 = localPt(-0.5, 0.5, z0);
    const t0 = localPt(-0.5, -0.5, z1);
    const t1 = localPt(0.5, -0.5, z1);
    const t2 = localPt(0.5, 0.5, z1);
    const t3 = localPt(-0.5, 0.5, z1);

    const effSin = cY * cam.sinYaw + sY * cam.cosYaw;
    const effCos = cY * cam.cosYaw - sY * cam.sinYaw;

    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(1.15, cam.scale * 0.044);
    ctx.strokeStyle = palette.stroke;

    const sideFaces = [
      { id: 'px', vis: effSin, ncx: effCos, pts: [t1, t2, b2, b1] },
      { id: 'nx', vis: -effSin, ncx: -effCos, pts: [t3, t0, b0, b3] },
      { id: 'py', vis: effCos, ncx: -effSin, pts: [t2, t3, b3, b2] },
      { id: 'ny', vis: -effCos, ncx: effSin, pts: [t0, t1, b1, b0] },
    ];

    const restW = shadowInfo ? shadowInfo.restingWeight : 0;
    const hasAbove = shadowInfo ? shadowInfo.hasBoxAbove : false;

    for (const face of sideFaces) {
      if (face.vis <= 0.001) continue;
      const shadeT = (face.ncx + 0.85) / 1.7;
      ctx.beginPath();
      ctx.moveTo(face.pts[0].sx, face.pts[0].sy);
      ctx.lineTo(face.pts[1].sx, face.pts[1].sy);
      ctx.lineTo(face.pts[2].sx, face.pts[2].sy);
      ctx.lineTo(face.pts[3].sx, face.pts[3].sy);
      ctx.closePath();
      ctx.fillStyle = lerpColor(palette.left, palette.right, shadeT);
      ctx.fill();

      // Ground / lower-box contact ambient-occlusion rim along bottom of side face
      if (restW > 0.04) {
        const p0 = face.pts[0];
        const p1 = face.pts[1];
        const p2 = face.pts[2];
        const p3 = face.pts[3];
        ctx.beginPath();
        ctx.moveTo(p0.sx * 0.11 + p3.sx * 0.89, p0.sy * 0.11 + p3.sy * 0.89);
        ctx.lineTo(p1.sx * 0.11 + p2.sx * 0.89, p1.sy * 0.11 + p2.sy * 0.89);
        ctx.lineTo(p2.sx, p2.sy);
        ctx.lineTo(p3.sx, p3.sy);
        ctx.closePath();
        ctx.fillStyle = `rgba(24, 15, 6, ${(0.105 * restW).toFixed(3)})`;
        ctx.fill();
      }

      // Crisp overhang shadow crease when another parcel is stacked directly above this box
      if (hasAbove) {
        const p0 = face.pts[0];
        const p1 = face.pts[1];
        const p2 = face.pts[2];
        const p3 = face.pts[3];
        ctx.beginPath();
        ctx.moveTo(p0.sx, p0.sy);
        ctx.lineTo(p1.sx, p1.sy);
        ctx.lineTo(p1.sx * 0.86 + p2.sx * 0.14, p1.sy * 0.86 + p2.sy * 0.14);
        ctx.lineTo(p0.sx * 0.86 + p3.sx * 0.14, p0.sy * 0.86 + p3.sy * 0.14);
        ctx.closePath();
        ctx.fillStyle = 'rgba(22, 13, 5, 0.175)';
        ctx.fill();
      }

      ctx.beginPath();
      ctx.moveTo(face.pts[0].sx, face.pts[0].sy);
      ctx.lineTo(face.pts[1].sx, face.pts[1].sy);
      ctx.lineTo(face.pts[2].sx, face.pts[2].sy);
      ctx.lineTo(face.pts[3].sx, face.pts[3].sy);
      ctx.closePath();
      ctx.strokeStyle = palette.stroke;
      ctx.stroke();
    }

    // Folded side packing-tape tabs on +x / -x parcel ends (flush on x = ±0.5)
    const tapeFill = palette.tape || 'rgba(247, 233, 200, 0.7)';
    if (effSin > 0.002) {
      const st0 = localPt(0.5, -0.1, z1);
      const st1 = localPt(0.5, 0.1, z1);
      const sb1 = localPt(0.5, 0.1, z1 - 0.22);
      const sb0 = localPt(0.5, -0.1, z1 - 0.22);
      ctx.beginPath();
      ctx.moveTo(st0.sx, st0.sy);
      ctx.lineTo(st1.sx, st1.sy);
      ctx.lineTo(sb1.sx, sb1.sy);
      ctx.lineTo(sb0.sx, sb0.sy);
      ctx.closePath();
      ctx.fillStyle = tapeFill;
      ctx.fill();
    } else if (-effSin > 0.002) {
      const st0 = localPt(-0.5, -0.1, z1);
      const st1 = localPt(-0.5, 0.1, z1);
      const sb1 = localPt(-0.5, 0.1, z1 - 0.22);
      const sb0 = localPt(-0.5, -0.1, z1 - 0.22);
      ctx.beginPath();
      ctx.moveTo(st0.sx, st0.sy);
      ctx.lineTo(st1.sx, st1.sy);
      ctx.lineTo(sb1.sx, sb1.sy);
      ctx.lineTo(sb0.sx, sb0.sy);
      ctx.closePath();
      ctx.fillStyle = tapeFill;
      ctx.fill();
    }

    // White Postal Shipping Label permanently affixed to the box's physical +y side face
    if (effCos > 0.005 && cam.scale >= 16) {
      const lbl = [
        localPt(-0.26, 0.5, z0 + 0.78),
        localPt(0.22, 0.5, z0 + 0.78),
        localPt(0.22, 0.5, z0 + 0.42),
        localPt(-0.26, 0.5, z0 + 0.42),
      ];
      ctx.beginPath();
      lbl.forEach((p, i) => (i === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy)));
      ctx.closePath();
      ctx.fillStyle = 'rgba(255, 253, 248, 0.9)';
      ctx.fill();

      // Postage accent bar along top of shipping label (tapers cleanly when face turns edge-on)
      const foreshorten = Math.min(1, effCos * 2.4);
      if (foreshorten > 0.08) {
        ctx.beginPath();
        ctx.moveTo(lbl[0].sx, lbl[0].sy);
        ctx.lineTo(lbl[1].sx, lbl[1].sy);
        ctx.strokeStyle = palette.accent || '#1d4f91';
        ctx.lineWidth = Math.max(0.5, cam.scale * 0.045 * foreshorten);
        ctx.stroke();
      }
      ctx.strokeStyle = palette.stroke;
      ctx.lineWidth = Math.max(1.15, cam.scale * 0.044);
    }

    // Parcel Top Face Fill
    ctx.beginPath();
    ctx.moveTo(t0.sx, t0.sy);
    ctx.lineTo(t1.sx, t1.sy);
    ctx.lineTo(t2.sx, t2.sy);
    ctx.lineTo(t3.sx, t3.sy);
    ctx.closePath();
    ctx.fillStyle = highlightBadge ? '#fff6db' : palette.top;
    ctx.fill();

    // Top Center Packing Tape Strip
    const tp0 = localPt(-0.49, -0.1, z1 + 0.002);
    const tp1 = localPt(0.49, -0.1, z1 + 0.002);
    const tp2 = localPt(0.49, 0.1, z1 + 0.002);
    const tp3 = localPt(-0.49, 0.1, z1 + 0.002);
    ctx.beginPath();
    ctx.moveTo(tp0.sx, tp0.sy);
    ctx.lineTo(tp1.sx, tp1.sy);
    ctx.lineTo(tp2.sx, tp2.sy);
    ctx.lineTo(tp3.sx, tp3.sy);
    ctx.closePath();
    ctx.fillStyle = tapeFill;
    ctx.fill();

    // Clipped Inter-Box Cast & Plumb Shadows from Higher Parcels onto Top Face
    if (
      shadowInfo &&
      ((shadowInfo.topShadowHulls && shadowInfo.topShadowHulls.length > 0) ||
        (shadowInfo.topPlumbHulls && shadowInfo.topPlumbHulls.length > 0))
    ) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(t0.sx, t0.sy);
      ctx.lineTo(t1.sx, t1.sy);
      ctx.lineTo(t2.sx, t2.sy);
      ctx.lineTo(t3.sx, t3.sy);
      ctx.closePath();
      ctx.clip();

      if (shadowInfo.topShadowHulls.length > 0) {
        ctx.beginPath();
        for (let s = 0; s < shadowInfo.topShadowHulls.length; s++) {
          traceHullSubpath(ctx, shadowInfo.topShadowHulls[s]);
        }
        ctx.fillStyle = 'rgba(26, 17, 8, 0.175)';
        ctx.fill();
      }

      if (shadowInfo.topPlumbHulls.length > 0) {
        for (let p = 0; p < shadowInfo.topPlumbHulls.length; p++) {
          const entry = shadowInfo.topPlumbHulls[p];
          ctx.beginPath();
          if (traceHullSubpath(ctx, entry.hull)) {
            ctx.fillStyle = `rgba(22, 14, 6, ${entry.alpha.toFixed(3)})`;
            ctx.fill();
          }
        }
      }
      ctx.restore();
    }

    // Crisp Parcel Top Border Stroke on top of tape & cast shadows
    ctx.beginPath();
    ctx.moveTo(t0.sx, t0.sy);
    ctx.lineTo(t1.sx, t1.sy);
    ctx.lineTo(t2.sx, t2.sy);
    ctx.lineTo(t3.sx, t3.sy);
    ctx.closePath();
    ctx.strokeStyle = palette.stroke;
    ctx.lineWidth = Math.max(1.15, cam.scale * 0.044);
    ctx.stroke();
  }

  // Dedicated top-layer pass so end-of-round count numbers are never occluded by any 3D box
  function drawRevealCountBadgesOverlay(ctx, renderItems, cam, levelId) {
    const r = Math.max(9.5, cam.scale * 0.34);
    ctx.save();
    ctx.font = `800 ${Math.max(11, Math.round(cam.scale * 0.38))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (let i = 0; i < renderItems.length; i++) {
      const it = renderItems[i];
      if (it.type !== 'cube' || !it.badge) continue;
      if (
        levelId === 'conveyor' &&
        (it.wx < CONVEYOR_ENTRY_X + 0.08 || it.wz < -1.15)
      ) {
        continue;
      }

      const topCenter = projectPoint3D(it.wx, it.wy, it.wz + 1, cam);
      ctx.beginPath();
      ctx.arc(topCenter.sx, topCenter.sy, r, 0, Math.PI * 2);
      ctx.fillStyle = '#1d4f91';
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.fillText(String(it.badge), topCenter.sx, topCenter.sy + 0.5);
    }
    ctx.restore();
  }

  function drawRat3D(ctx, rat, cam) {
    const pos = projectPoint3D(rat.wx, rat.wy, 0.08, cam);
    const nose = projectPoint3D(
      rat.wx + Math.cos(rat.heading) * 0.38,
      rat.wy + Math.sin(rat.heading) * 0.38,
      0.08,
      cam
    );
    const ang = Math.atan2(nose.sy - pos.sy, nose.sx - pos.sx);
    const s = Math.max(7.5, cam.scale * 0.35);

    ctx.save();
    ctx.translate(pos.sx, pos.sy);
    ctx.rotate(ang);

    ctx.beginPath();
    ctx.ellipse(0, s * 0.16, s * 0.9, s * 0.5, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
    ctx.fill();

    const wag = Math.sin(rat.phase) * s * 0.52;
    ctx.beginPath();
    ctx.moveTo(-s * 0.72, 0);
    ctx.quadraticCurveTo(-s * 1.35, wag, -s * 1.9, -wag * 0.55);
    ctx.strokeStyle = '#e298a8';
    ctx.lineWidth = Math.max(1.6, s * 0.16);
    ctx.lineCap = 'round';
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(0, 0, s * 0.84, s * 0.48, 0, 0, Math.PI * 2);
    ctx.fillStyle = rat.fur;
    ctx.fill();
    ctx.strokeStyle = '#262a32';
    ctx.lineWidth = 1.1;
    ctx.stroke();

    for (const ey of [-s * 0.34, s * 0.34]) {
      ctx.beginPath();
      ctx.arc(s * 0.28, ey, s * 0.26, 0, Math.PI * 2);
      ctx.fillStyle = rat.fur;
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(s * 0.3, ey, s * 0.14, 0, Math.PI * 2);
      ctx.fillStyle = '#f3a6b8';
      ctx.fill();
    }

    ctx.beginPath();
    ctx.arc(s * 0.88, 0, Math.max(1.6, s * 0.13), 0, Math.PI * 2);
    ctx.fillStyle = '#1f232a';
    ctx.fill();

    for (const ey of [-s * 0.17, s * 0.17]) {
      ctx.beginPath();
      ctx.arc(s * 0.54, ey, Math.max(1.2, s * 0.09), 0, Math.PI * 2);
      ctx.fillStyle = '#111317';
      ctx.fill();
    }

    ctx.restore();
  }

  function drawBird3D(ctx, bird, cam, tSec) {
    const pos = projectPoint3D(bird.wx, bird.wy, bird.wz, cam);
    const fwd = projectPoint3D(
      bird.wx + Math.cos(bird.heading) * 0.4,
      bird.wy + Math.sin(bird.heading) * 0.4,
      bird.wz,
      cam
    );
    const ang = Math.atan2(fwd.sy - pos.sy, fwd.sx - pos.sx);
    const flipY = Math.cos(ang) < 0 ? -1 : 1;
    const s = Math.max(8, cam.scale * 0.36);
    const flap = bird.isPerched ? 0.2 : Math.sin(tSec * 19 + bird.flapPhase);
    const peck = bird.isPerched ? Math.max(0, Math.sin(tSec * 14 + bird.flapPhase)) * 0.25 : 0;

    ctx.save();
    ctx.translate(pos.sx, pos.sy);
    ctx.rotate(ang + peck * flipY);
    ctx.scale(1, flipY);

    ctx.beginPath();
    ctx.moveTo(-s * 0.1, -s * 0.1);
    ctx.quadraticCurveTo(-s * 0.55, -s * (1.25 * flap + 0.35), s * 0.25, -s * (0.95 * flap + 0.2));
    ctx.closePath();
    ctx.fillStyle = bird.style.wing;
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(-s * 0.55, 0);
    ctx.lineTo(-s * 1.15, -s * 0.26);
    ctx.lineTo(-s * 1.1, s * 0.18);
    ctx.closePath();
    ctx.fillStyle = bird.style.wing;
    ctx.fill();

    ctx.beginPath();
    ctx.ellipse(0, 0, s * 0.68, s * 0.38, 0, 0, Math.PI * 2);
    ctx.fillStyle = bird.style.body;
    ctx.fill();
    ctx.strokeStyle = 'rgba(20, 25, 35, 0.65)';
    ctx.lineWidth = 1.1;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(s * 0.58, -s * 0.14, s * 0.3, 0, Math.PI * 2);
    ctx.fillStyle = bird.style.body;
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(s * 0.84, -s * 0.2);
    ctx.lineTo(s * 1.22, -s * 0.1);
    ctx.lineTo(s * 0.84, -s * 0.02);
    ctx.closePath();
    ctx.fillStyle = '#f59e0b';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(s * 0.66, -s * 0.2, Math.max(1.3, s * 0.09), 0, Math.PI * 2);
    ctx.fillStyle = '#111827';
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(-s * 0.15, s * 0.05);
    ctx.quadraticCurveTo(-s * 0.35, -s * (1.35 * flap + 0.15), s * 0.32, s * 0.15);
    ctx.closePath();
    ctx.fillStyle = bird.style.wing;
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  function drawMoverPerson3D(ctx, mover, cam) {
    const isMoving = state.phase === 'playing' && !mover.action;
    const bob = isMoving ? Math.abs(Math.sin(mover.walkPhase)) * 0.1 : 0;
    const stride = isMoving ? Math.sin(mover.walkPhase) * 0.2 : 0;
    const perpX = -Math.sin(mover.heading);
    const perpY = Math.cos(mover.heading);
    const fwdX = Math.cos(mover.heading);
    const fwdY = Math.sin(mover.heading);
    const c = mover.cube;

    const ground = projectPoint3D(mover.wx, mover.wy, 0, cam);
    const rShadow = Math.max(6, cam.scale * 0.34);
    ctx.beginPath();
    ctx.ellipse(ground.sx, ground.sy, rShadow, rShadow * 0.55, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(27, 42, 65, 0.18)';
    ctx.fill();

    // Postal navy trousers (animated walking legs)
    const hipL = projectPoint3D(
      mover.wx + perpX * 0.14,
      mover.wy + perpY * 0.14,
      0.46 + bob,
      cam
    );
    const footL = projectPoint3D(
      mover.wx + perpX * 0.14 + fwdX * stride,
      mover.wy + perpY * 0.14 + fwdY * stride,
      0.03,
      cam
    );
    const hipR = projectPoint3D(
      mover.wx - perpX * 0.14,
      mover.wy - perpY * 0.14,
      0.46 + bob,
      cam
    );
    const footR = projectPoint3D(
      mover.wx - perpX * 0.14 - fwdX * stride,
      mover.wy - perpY * 0.14 - fwdY * stride,
      0.03,
      cam
    );

    ctx.strokeStyle = mover.outfit.pants || '#1b365d';
    ctx.lineWidth = Math.max(3, cam.scale * 0.135);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(hipL.sx, hipL.sy);
    ctx.lineTo(footL.sx, footL.sy);
    ctx.moveTo(hipR.sx, hipR.sy);
    ctx.lineTo(footR.sx, footR.sy);
    ctx.stroke();

    // Sky-blue postal carrier shirt torso
    const waist = projectPoint3D(mover.wx, mover.wy, 0.48 + bob, cam);
    const neck = projectPoint3D(mover.wx, mover.wy, 1.32 + bob, cam);
    ctx.strokeStyle = mover.outfit.shirt;
    ctx.lineWidth = Math.max(6.5, cam.scale * 0.35);
    ctx.beginPath();
    ctx.moveTo(waist.sx, waist.sy);
    ctx.lineTo(neck.sx, neck.sy);
    ctx.stroke();

    // Cross-body leather mail satchel strap + hip mail pouch
    const shL = projectPoint3D(
      mover.wx + perpX * 0.24,
      mover.wy + perpY * 0.24,
      1.18 + bob,
      cam
    );
    const shR = projectPoint3D(
      mover.wx - perpX * 0.24,
      mover.wy - perpY * 0.24,
      1.18 + bob,
      cam
    );
    const bagHip = projectPoint3D(
      mover.wx - perpX * 0.22 - fwdX * 0.06,
      mover.wy - perpY * 0.22 - fwdY * 0.06,
      0.52 + bob,
      cam
    );
    ctx.strokeStyle = mover.outfit.bag || '#7c4a1e';
    ctx.lineWidth = Math.max(1.8, cam.scale * 0.075);
    ctx.beginPath();
    ctx.moveTo(shL.sx, shL.sy);
    ctx.lineTo(bagHip.sx, bagHip.sy);
    ctx.stroke();

    const bagW = Math.max(4.5, cam.scale * 0.21);
    const bagH = Math.max(3.8, cam.scale * 0.17);
    ctx.fillStyle = mover.outfit.bag || '#7c4a1e';
    ctx.strokeStyle = '#3e230d';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.rect(bagHip.sx - bagW * 0.5, bagHip.sy - bagH * 0.4, bagW, bagH);
    ctx.fill();
    ctx.stroke();

    // Arms: reaching dynamically to parcel or swinging empty-handed
    let handL, handR;
    if (c) {
      handL = projectPoint3D(c.wx + perpX * 0.48, c.wy + perpY * 0.48, c.wz + 0.48, cam);
      handR = projectPoint3D(c.wx - perpX * 0.48, c.wy - perpY * 0.48, c.wz + 0.48, cam);
    } else {
      const armSwing = -stride * 0.85;
      handL = projectPoint3D(
        mover.wx + perpX * 0.26 + fwdX * armSwing,
        mover.wy + perpY * 0.26 + fwdY * armSwing,
        0.64 + bob,
        cam
      );
      handR = projectPoint3D(
        mover.wx - perpX * 0.26 - fwdX * armSwing,
        mover.wy - perpY * 0.26 - fwdY * armSwing,
        0.64 + bob,
        cam
      );
    }

    ctx.strokeStyle = mover.outfit.shirt;
    ctx.lineWidth = Math.max(2.6, cam.scale * 0.115);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(shL.sx, shL.sy);
    ctx.lineTo(handL.sx, handL.sy);
    ctx.moveTo(shR.sx, shR.sy);
    ctx.lineTo(handR.sx, handR.sy);
    ctx.stroke();

    for (const hPt of [handL, handR]) {
      ctx.beginPath();
      ctx.arc(hPt.sx, hPt.sy, Math.max(2.4, cam.scale * 0.095), 0, Math.PI * 2);
      ctx.fillStyle = '#f1f5f9';
      ctx.fill();
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Head + Peaked Postal Carrier Visor Cap
    const head = projectPoint3D(mover.wx, mover.wy, 1.58 + bob, cam);
    const headR = Math.max(5.5, cam.scale * 0.24);
    ctx.beginPath();
    ctx.arc(head.sx, head.sy, headR, 0, Math.PI * 2);
    ctx.fillStyle = mover.outfit.skin;
    ctx.fill();
    ctx.strokeStyle = '#1f2937';
    ctx.lineWidth = 1.15;
    ctx.stroke();

    // Forward-pointing postal visor bill
    const visorTip = projectPoint3D(
      mover.wx + fwdX * 0.28,
      mover.wy + fwdY * 0.28,
      1.58 + bob,
      cam
    );
    const billAng = Math.atan2(visorTip.sy - head.sy, visorTip.sx - head.sx);
    ctx.beginPath();
    ctx.ellipse(
      head.sx + Math.cos(billAng) * headR * 0.55,
      head.sy + Math.sin(billAng) * headR * 0.45 - headR * 0.14,
      headR * 0.92,
      headR * 0.44,
      billAng,
      0,
      Math.PI * 2
    );
    ctx.fillStyle = '#0f172a';
    ctx.fill();

    // Postal cap crown
    ctx.beginPath();
    ctx.arc(head.sx, head.sy - headR * 0.22, headR * 1.06, Math.PI, 0);
    ctx.closePath();
    ctx.fillStyle = mover.outfit.hat;
    ctx.fill();
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.1;
    ctx.stroke();

    // Postal emblem band
    ctx.beginPath();
    ctx.moveTo(head.sx - headR * 1.04, head.sy - headR * 0.2);
    ctx.lineTo(head.sx + headR * 1.04, head.sy - headR * 0.2);
    ctx.strokeStyle = mover.outfit.band || '#c8372d';
    ctx.lineWidth = Math.max(1.8, cam.scale * 0.075);
    ctx.stroke();
  }

  function drawCarriedCubeGloves(ctx, cube, mover, cam) {
    const perpX = -Math.sin(mover.heading);
    const perpY = Math.cos(mover.heading);
    const handL = projectPoint3D(
      cube.wx + perpX * 0.51,
      cube.wy + perpY * 0.51,
      cube.wz + 0.48,
      cam
    );
    const handR = projectPoint3D(
      cube.wx - perpX * 0.51,
      cube.wy - perpY * 0.51,
      cube.wz + 0.48,
      cam
    );
    for (const hPt of [handL, handR]) {
      ctx.beginPath();
      ctx.arc(hPt.sx, hPt.sy, Math.max(2.5, cam.scale * 0.1), 0, Math.PI * 2);
      ctx.fillStyle = '#f1f5f9';
      ctx.fill();
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  function renderCanvas(nowMs) {
    const dtSec = Math.min(0.05, Math.max(0.001, (nowMs - (state.lastFrameMs || nowMs)) / 1000));
    state.lastFrameMs = nowMs;

    const rect = dom.canvas.parentElement.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const physW = Math.max(10, Math.floor(rect.width));
    const physH = Math.max(10, Math.floor(rect.height));

    if (
      dom.canvas.width !== Math.floor(physW * dpr) ||
      dom.canvas.height !== Math.floor(physH * dpr)
    ) {
      dom.canvas.width = Math.floor(physW * dpr);
      dom.canvas.height = Math.floor(physH * dpr);
    }

    ctx2d.save();
    ctx2d.scale(dpr, dpr);
    ctx2d.clearRect(0, 0, physW, physH);

    const rot = state.centerRotation;
    const isQuarter = rot === 90 || rot === 270;
    const w = isQuarter ? physH : physW;
    const h = isQuarter ? physW : physH;

    ctx2d.translate(physW / 2, physH / 2);
    ctx2d.rotate((rot * Math.PI) / 180);
    ctx2d.translate(-w / 2, -h / 2);

    const cubes = state.cubes;
    if (!cubes || cubes.length === 0) {
      ctx2d.restore();
      return;
    }

    const levelId = state.activeLevelId;
    const tSec = Math.max(0, (nowMs - state.levelClockStartMs) / 1000);

    let motionAmp = 1;
    if (state.phase === 'reveal') {
      const revSec = (nowMs - state.revealStartMs) / 1000;
      motionAmp = Math.max(0, 1 - revSec * 3.2);
    }

    const padX = 10;
    const padTop = 10;
    const padBottom = 10;

    const availW = Math.max(80, w - padX * 2);
    const availH = Math.max(80, h - padTop - padBottom);

    const G = state.gridSize;
    let spanUnits = G * 1.36 + 0.65;
    if (levelId === 'still') {
      spanUnits = (G + 1.12) * 1.35 + 0.72;
    } else if (levelId === 'rotate') {
      spanUnits = (G + 1.72) * 1.36 + 0.8;
    } else if (levelId === 'slide') {
      spanUnits = (G + 1.05) * 1.35 + 0.72;
    } else if (levelId === 'truck') {
      spanUnits = (G + 1.55) * 1.38 + 0.85;
    } else if (levelId === 'carriers') {
      spanUnits = (G + 0.96) * 1.35 + 0.72;
    } else if (levelId === 'ship') {
      spanUnits = (G + 1.15) * 1.38 + 0.85;
    } else if (levelId === 'conveyor') {
      spanUnits = G * 1.64 + 1.55;
    }
    const scale = Math.min(availW / spanUnits, availH / (spanUnits * 0.81), 68);

    if (levelId === 'sway' && state.sway) {
      state.sway.lowerTargetZ = -Math.max(
        13.5,
        (0.52 * h + 36) / (COS_PITCH * Math.max(18, scale)) + 4.5 + G * 0.6
      );
    }

    if (levelId === 'ship' && state.ship) {
      const sh = state.ship;
      sh.chanAng = Math.min(0.28, Math.max(0.19, (h / Math.max(160, w)) * 0.44));
      const halfViewWorldX = (w * 0.5 + 18) / Math.max(14, scale);
      const shipHalfWorldX =
        (G * 0.5 + 2.3) * Math.cos(sh.chanAng) + (G * 0.5 + 1.38) * Math.sin(sh.chanAng);
      sh.travelHalf = (halfViewWorldX + shipHalfWorldX) / Math.cos(sh.chanAng);
    }

    if (levelId === 'slide') {
      updateSlidingBoxes(nowMs, state.phase === 'playing');
    } else if (levelId === 'ship') {
      updateShipVoyageAndSplashes(dtSec, tSec, motionAmp);
    } else if (levelId === 'conveyor') {
      updateConveyorBelt(dtSec, tSec, nowMs);
    } else if (levelId === 'sway') {
      updateSwayPlatform(dtSec, tSec);
    } else if (levelId === 'truck') {
      updateTruckTurns(dtSec);
    }

    if (state.rats.length || state.birds.length || state.movers.length) {
      updateDistractionEntities(dtSec, tSec, motionAmp);
    }

    try {
      updateLevelAmbientAudio(levelId, tSec);
    } catch (_) {}

    let yaw = BASE_YAW;
    let roll = 0;
    let shakeX = 0;
    let shakeY = 0;
    let truckBodyRoll = 0;

    if (levelId === 'rotate') {
      yaw = BASE_YAW + tSec * 0.65;
    } else if (levelId === 'ship') {
      // Stationary camera overlooking the harbor channel while the ship sails across and back
      yaw = 0;
      roll = 0;
      shakeX = 0;
      shakeY = 0;
    } else if (levelId === 'sway') {
      const sw = state.sway;
      const amp = (sw ? sw.swingAmp : 1) * motionAmp;
      const sPend = Math.sin(sw ? sw.swingPhase : 0) * amp;
      yaw = BASE_YAW + Math.sin(sw ? sw.yawPhase : 0) * 0.28 * amp;
      roll = sPend * 0.135;
      shakeX = sPend * 26;
      shakeY = -sPend * sPend * 5.5;
    } else if (levelId === 'truck') {
      const tr = state.truck;
      const u = (tSec % 1.45) / 0.38;
      const jolt = u < 1 ? Math.sin(u * Math.PI) : 0;
      yaw = tr ? tr.yaw : BASE_YAW;
      truckBodyRoll = (tr ? tr.bodyRoll3D : 0) * motionAmp;
      shakeX = Math.sin(tSec * 28) * 1.1 * motionAmp;
      shakeY = (Math.cos(tSec * 24) * 1.1 - jolt * 4.5) * motionAmp;

      if (tr) {
        if (state.phase === 'playing') {
          const bumpIdx = Math.floor(tSec / 1.45);
          if (bumpIdx > (tr.prevBumpIdx || 0)) {
            tr.prevBumpIdx = bumpIdx;
            playTruckRoadBumpSound();
          }
        }
        // Locked to the exact boolean formula in drawPostalTruckForeground (Math.floor(tSec * 7.5) % 2 === 0)
        const blinking =
          state.phase === 'playing' && (tr.phase === 'signal' || tr.phase === 'turning');
        const blinkOn = blinking && Math.floor(tSec * 7.5) % 2 === 0;
        if (blinkOn !== Boolean(tr.prevBlinkOn)) {
          tr.prevBlinkOn = blinkOn;
          playTruckBlinkerClick(blinkOn);
        }
      }
    }

    const cam = {
      cx:
        levelId === 'ship'
          ? 0
          : levelId === 'truck'
          ? (G - 1) / 2 - 0.38
          : levelId === 'conveyor'
          ? (G - 1) / 2 + 0.18
          : (G - 1) / 2,
      cy: levelId === 'ship' ? 0 : (G - 1) / 2,
      rollCenterY: (G - 1) / 2,
      truckBodyRoll,
      cosYaw: Math.cos(yaw),
      sinYaw: Math.sin(yaw),
      cosRoll: Math.cos(roll),
      sinRoll: Math.sin(roll),
      scale,
      ox: w / 2,
      oy:
        padTop +
        availH *
          (levelId === 'ship'
            ? 0.55
            : levelId === 'conveyor'
            ? 0.56
            : levelId === 'still' ||
              levelId === 'rotate' ||
              levelId === 'truck' ||
              levelId === 'slide' ||
              levelId === 'carriers'
            ? 0.61
            : 0.58),
      shakeX,
      shakeY,
    };

    drawEnvironmentFloor(ctx2d, cam, levelId, tSec, w, h);

    const palette = CUBE_PALETTES[state.paletteIndex % CUBE_PALETTES.length];
    const elapsedSpawn = nowMs - state.spawnAnimStartMs;

    let revealStep = 0;
    if (state.phase === 'reveal') {
      const revealElapsed = nowMs - state.revealStartMs;
      revealStep = Math.min(state.targetCount, Math.floor(revealElapsed / 75) + 1);
    }

    const renderItems = [];

    for (let i = 0; i < cubes.length; i++) {
      const c = cubes[i];

      if (c.onConveyor) {
        if (!c.visibleOnBelt) continue;
        // During reveal, badge each box as soon as it emerges onto the sped-up conveyor belt
        const convBadge =
          state.phase === 'reveal' && c.wx >= CONVEYOR_ENTRY_X - 0.12 ? c.order : 0;
        const ry = (c.wx - cam.cx) * cam.sinYaw + (c.wy - cam.cy) * cam.cosYaw;
        const baseDepth = ry * COS_PITCH + (c.wz + 0.5) * SIN_PITCH;
        // Exact Z-slab + Entry-portal partitioning so 3-high irregular stacks & falling boxes sort cleanly
        const depth =
          (c.wx < CONVEYOR_ENTRY_X + 0.08 ? -100 : 100) + c.wz * 10 + baseDepth;
        renderItems.push({
          type: 'cube',
          cubeRef: c,
          wx: c.wx,
          wy: c.wy,
          wz: c.wz,
          localYaw: c.renderYaw || 0,
          depth,
          badge: convBadge,
          carrier: null,
        });
        continue;
      }

      if (levelId === 'sway') {
        if (c.swayFallen) continue;
        if (c.swayFalling) {
          const ry = (c.wx - cam.cx) * cam.sinYaw + (c.wy - cam.cy) * cam.cosYaw;
          const depth = ry * COS_PITCH + (c.wz + 0.5) * SIN_PITCH;
          renderItems.push({
            type: 'cube',
            cubeRef: c,
            wx: c.wx,
            wy: c.wy,
            wz: c.wz,
            localYaw: c.fallYaw || 0,
            depth,
            badge: 0,
            carrier: null,
          });
          continue;
        }
      }

      const badge = state.phase === 'reveal' && c.order <= revealStep ? c.order : 0;

      if (c.carriedBy !== -1) {
        const ry = (c.wx - cam.cx) * cam.sinYaw + (c.wy - cam.cy) * cam.cosYaw;
        const depth = ry * COS_PITCH + (c.wz + 0.5) * SIN_PITCH;
        renderItems.push({
          type: 'cube',
          cubeRef: c,
          wx: c.wx,
          wy: c.wy,
          wz: c.wz,
          localYaw: 0,
          depth,
          badge,
          carrier: state.movers[c.carriedBy] || null,
        });
        continue;
      }

      let spawnLiftZ = 0;
      if (levelId !== 'ship') {
        const delay = i * 13;
        const t = Math.max(0, Math.min(1, (elapsedSpawn - delay) / 230));
        if (t <= 0.01) continue;
        const easeOut = 1 - Math.pow(1 - t, 3);
        spawnLiftZ = (1 - easeOut) * 1.15;
      }

      const bounceZ = computeCubeBounceZ(c, levelId, tSec, motionAmp);
      const swayPlatformZ = levelId === 'sway' && state.sway ? state.sway.platformZ : 0;
      const baseZ = levelId === 'ship' ? c.wz : c.z + swayPlatformZ;
      const wz = baseZ + spawnLiftZ + bounceZ;

      const ry = (c.wx - cam.cx) * cam.sinYaw + (c.wy - cam.cy) * cam.cosYaw;
      const depth = ry * COS_PITCH + (wz + 0.5) * SIN_PITCH;

      renderItems.push({
        type: 'cube',
        cubeRef: c,
        wx: c.wx,
        wy: c.wy,
        wz,
        localYaw: levelId === 'ship' ? c.shipYaw || 0 : 0,
        depth,
        badge,
        carrier: null,
      });
    }

    const cubeItems = renderItems.slice();
    drawBoxFloorShadows(ctx2d, cubeItems, cam, levelId);
    precomputeCubeInterShadows(cubeItems, cam);

    if (levelId === 'conveyor') {
      renderItems.push({
        type: 'conveyor_entry',
        alpha: 1,
        depth: 0,
      });
    }

    for (const sp of state.splashes) {
      const ry = (sp.wx - cam.cx) * cam.sinYaw + (sp.wy - cam.cy) * cam.cosYaw;
      renderItems.push({
        type: 'splash',
        splash: sp,
        depth: ry * COS_PITCH + sp.wz * SIN_PITCH,
      });
    }

    for (const mv of state.movers) {
      const ry = (mv.wx - cam.cx) * cam.sinYaw + (mv.wy - cam.cy) * cam.cosYaw;
      const refZ = mv.cube && !mv.action ? mv.cube.wz + 0.48 : 0.85;
      renderItems.push({
        type: 'mover',
        mover: mv,
        depth: ry * COS_PITCH + refZ * SIN_PITCH,
      });
    }

    for (const rat of state.rats) {
      const ry = (rat.wx - cam.cx) * cam.sinYaw + (rat.wy - cam.cy) * cam.cosYaw;
      renderItems.push({
        type: 'rat',
        rat,
        depth: ry * COS_PITCH + 0.12 * SIN_PITCH,
      });
    }

    for (const bird of state.birds) {
      const ry = (bird.wx - cam.cx) * cam.sinYaw + (bird.wy - cam.cy) * cam.cosYaw;
      renderItems.push({
        type: 'bird',
        bird,
        depth: ry * COS_PITCH + (bird.wz + 0.25) * SIN_PITCH,
      });
    }

    renderItems.sort((a, b) => a.depth - b.depth);

    for (const item of renderItems) {
      if (item.type === 'cube') {
        draw3DCube(
          ctx2d,
          item.wx,
          item.wy,
          item.wz,
          cam,
          palette,
          item.badge,
          item.localYaw,
          item.shadowInfo
        );
        if (item.carrier) {
          drawCarriedCubeGloves(ctx2d, item.cubeRef, item.carrier, cam);
        }
      } else if (item.type === 'conveyor_entry') {
        drawConveyorEntryHoodAndSiren(ctx2d, cam, tSec, item.alpha);
      } else if (item.type === 'splash') {
        drawSplashDroplet3D(ctx2d, item.splash, cam);
      } else if (item.type === 'mover') {
        drawMoverPerson3D(ctx2d, item.mover, cam);
      } else if (item.type === 'rat') {
        drawRat3D(ctx2d, item.rat, cam);
      } else if (item.type === 'bird') {
        drawBird3D(ctx2d, item.bird, cam, tSec);
      }
    }

    if (levelId === 'truck') {
      drawPostalTruckForeground(ctx2d, cam, tSec);
    } else if (levelId === 'ship') {
      drawShipForeground(ctx2d, cam);
    } else if (levelId === 'conveyor') {
      drawConveyorDropChuteForeground(ctx2d, cam);
    } else if (levelId === 'sway') {
      const pZ = state.sway ? state.sway.platformZ : 0;
      const minC = -0.65;
      const maxC = G - 0.35;
      const frontA = projectPoint3D(maxC, maxC, pZ - 0.04, cam);
      const frontB = projectPoint3D(minC, maxC, pZ - 0.04, cam);
      const apex = { sx: cam.ox + cam.shakeX * 0.14, sy: -36 };
      ctx2d.strokeStyle = 'rgba(51, 65, 85, 0.5)';
      ctx2d.lineWidth = 1.5;
      [frontA, frontB].forEach((corner) => {
        ctx2d.beginPath();
        ctx2d.moveTo(corner.sx, corner.sy);
        ctx2d.lineTo(apex.sx, apex.sy);
        ctx2d.stroke();
      });
    }

    if (state.phase === 'reveal') {
      drawRevealCountBadgesOverlay(ctx2d, renderItems, cam, levelId);
    }

    ctx2d.restore();
  }

  function tick(nowMs) {
    if (state.phase === 'playing') {
      [1, 2].forEach((p) => {
        const rem = state.players[p].penaltyUntilMs - nowMs;
        const zone = p === 1 ? dom.p1Zone : dom.p2Zone;
        if (rem <= 0 && zone.classList.contains('is-frozen')) {
          clearVerdictStamp(p);
        }
      });
    }

    try {
      renderCanvas(nowMs);
    } finally {
      requestAnimationFrame(tick);
    }
  }

  function bindInstantTap(button, handler, playerNum) {
    button.addEventListener(
      'pointerdown',
      (e) => {
        e.preventDefault();
        if (button.disabled || state.phase === 'reveal') return;
        if (state.phase === 'playing' && playerNum && isPlayerPenalized(playerNum, performance.now())) {
          return;
        }
        button.classList.add('pressed');
        handler();
      },
      { passive: false }
    );
    const clearPress = () => button.classList.remove('pressed');
    button.addEventListener('pointerup', clearPress);
    button.addEventListener('pointercancel', clearPress);
    button.addEventListener('pointerleave', clearPress);
  }

  function bindFlipButton(button, playerNum) {
    button.addEventListener(
      'pointerdown',
      (e) => {
        e.preventDefault();
        e.stopPropagation();
        state.players[playerNum].flipped = !state.players[playerNum].flipped;
        syncPlayerUI();
      },
      { passive: false }
    );
  }

  function initEvents() {
    bindInstantTap(dom.p1Click, () => modifyCount(1, 1, false), 1);
    bindInstantTap(dom.p1Minus, () => modifyCount(1, -1, false), 1);
    bindInstantTap(dom.p1Reset, () => modifyCount(1, 0, true), 1);
    bindInstantTap(dom.p1Lock, () => lockInGuess(1), 1);

    bindInstantTap(dom.p2Click, () => modifyCount(2, 1, false), 2);
    bindInstantTap(dom.p2Minus, () => modifyCount(2, -1, false), 2);
    bindInstantTap(dom.p2Reset, () => modifyCount(2, 0, true), 2);
    bindInstantTap(dom.p2Lock, () => lockInGuess(2), 2);

    bindFlipButton(dom.p1Flip, 1);
    bindFlipButton(dom.p2Flip, 2);

    dom.centerFlip.addEventListener(
      'pointerdown',
      (e) => {
        e.preventDefault();
        e.stopPropagation();
        state.centerRotStep += 1;
        state.centerRotation = (state.centerRotStep * 90) % 360;
        syncPlayerUI();
      },
      { passive: false }
    );

    if (dom.centerMute) {
      dom.centerMute.addEventListener(
        'pointerdown',
        (e) => {
          e.preventDefault();
          e.stopPropagation();
          setMuted(!state.muted);
          pulseHaptic(8);
        },
        { passive: false }
      );
    }

    let centerTapTimes = [];
    if (dom.centerStage) {
      dom.centerStage.addEventListener(
        'pointerdown',
        (e) => {
          if (e.target && e.target.closest && e.target.closest('button')) return;
          e.preventDefault();
          if (state.phase !== 'playing' && state.phase !== 'reveal') return;
          if (!dom.startOverlay.hidden) return;
          if (e.button && e.button !== 0) return;

          const now = performance.now();
          centerTapTimes = centerTapTimes.filter((t) => now - t <= 650);
          centerTapTimes.push(now);
          if (centerTapTimes.length >= 3) {
            centerTapTimes = [];
            skipCurrentLevel();
          }
        },
        { passive: false }
      );
    }

    document.querySelectorAll('[data-start-diff]').forEach((btn) => {
      const diff = btn.getAttribute('data-start-diff');
      btn.addEventListener(
        'pointerdown',
        (e) => {
          if (e.button && e.button !== 0) return;
          e.preventDefault();
          e.stopPropagation();
          startMatchWithDifficulty(diff);
        },
        { passive: false }
      );
      btn.addEventListener('click', (e) => {
        if (e.detail === 0) {
          startMatchWithDifficulty(diff);
        } else {
          e.preventDefault();
        }
      });
    });

    // Lock out mobile double-tap-to-zoom and pinch-zoom (iOS Safari ignores viewport user-scalable=no)
    // Safe for 2-player multi-touch because every interactive control triggers directly on pointerdown.
    const preventBrowserZoom = (e) => {
      if (e.cancelable !== false) e.preventDefault();
    };
    document.addEventListener('dblclick', preventBrowserZoom, { passive: false });
    document.addEventListener('gesturestart', preventBrowserZoom, { passive: false });
    document.addEventListener('gesturechange', preventBrowserZoom, { passive: false });
    document.addEventListener('gestureend', preventBrowserZoom, { passive: false });
    document.addEventListener('touchmove', preventBrowserZoom, { passive: false });

    let lastTouchEndMs = 0;
    document.addEventListener(
      'touchend',
      (e) => {
        const now = performance.now();
        if (now - lastTouchEndMs <= 400 && e.cancelable !== false) {
          e.preventDefault();
        }
        lastTouchEndMs = now;
      },
      { passive: false }
    );

    window.addEventListener('keydown', (e) => {
      if (e.repeat || state.phase === 'reveal') return;
      switch (e.key.toLowerCase()) {
        case 'w':
        case ' ':
          e.preventDefault();
          modifyCount(1, 1, false);
          break;
        case 's':
          modifyCount(1, -1, false);
          break;
        case 'a':
          modifyCount(1, 0, true);
          break;
        case 'd':
          lockInGuess(1);
          break;
        case 'arrowup':
        case 'i':
          e.preventDefault();
          modifyCount(2, 1, false);
          break;
        case 'arrowdown':
        case 'k':
          e.preventDefault();
          modifyCount(2, -1, false);
          break;
        case 'arrowleft':
        case 'j':
          modifyCount(2, 0, true);
          break;
        case 'arrowright':
        case 'l':
        case 'enter':
          e.preventDefault();
          lockInGuess(2);
          break;
      }
    });
  }

  const preview = generateCubeFormation('still');
  state.cubes = preview.cubes;
  state.targetCount = preview.count;
  state.gridSize = preview.gridSize;
  state.spawnAnimStartMs = performance.now();
  state.levelClockStartMs = performance.now();

  renderScoreBadges();
  syncPlayerUI();
  initEvents();
  requestAnimationFrame(tick);
})();
