/**
 * Cube Count Duel — 2-Player Local Phone Game Engine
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
  const CONVEYOR_EXIT_X = 5.8;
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

    players: {
      1: { score: 0, count: 0, penaltyUntilMs: 0, flipped: false },
      2: { score: 0, count: 0, penaltyUntilMs: 0, flipped: !isInitiallyLandscape },
    },
  };

  // Web Audio Synthesizer
  let audioCtx = null;
  function ensureAudio() {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) audioCtx = new Ctx();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playClickTone(playerNum, count, isMinus) {
    const ctx = ensureAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const pitchLift = Math.min(count, 26) * 8;
    const startFreq = isMinus
      ? 680
      : (playerNum === 1 ? 1420 : 1580) + pitchLift;
    const endFreq = isMinus ? 210 : playerNum === 1 ? 410 : 460;
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(endFreq, now + 0.036);
    gain.gain.setValueAtTime(0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.042);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.045);
  }

  function playResultChime(success) {
    const ctx = ensureAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = success ? [523.25, 659.25, 783.99] : [240, 195];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = success ? 'sine' : 'sawtooth';
      osc.frequency.setValueAtTime(freq, now + idx * 0.075);
      gain.gain.setValueAtTime(success ? 0.11 : 0.07, now + idx * 0.075);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.075 + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.075);
      osc.stop(now + idx * 0.075 + 0.19);
    });
  }

  function playSirenTone() {
    if (!audioCtx || audioCtx.state !== 'running') return;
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
      gain.connect(audioCtx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.44);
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
    const dx = wx - cam.cx;
    const dy = wy - cam.cy;
    const rx = dx * cam.cosYaw - dy * cam.sinYaw;
    const ry = dx * cam.sinYaw + dy * cam.cosYaw;

    const px = rx * cam.scale;
    const py = (ry * SIN_PITCH - wz * COS_PITCH) * cam.scale;

    return {
      sx: cam.ox + px * cam.cosRoll - py * cam.sinRoll + cam.shakeX,
      sy: cam.oy + px * cam.sinRoll + py * cam.cosRoll + cam.shakeY,
      depth: ry * COS_PITCH + wz * SIN_PITCH,
    };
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

    if (levelId === 'carriers') {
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
      beltLat: item.beltLat,
      localYaw: item.localYaw,
      renderYaw: item.localYaw,
      onConveyor: true,
      visibleOnBelt: false,
      carriedBy: -1,
      order: idx + 1,
    }));

    const streamSpan = Math.max(...cubes.map((c) => -c.beltS));
    const sirenDuration = 1.45;
    const beltSpeed = 2.65;
    const totalTravel = CONVEYOR_EXIT_X + 0.65 - startX0 + streamSpan;
    const passDuration = totalTravel / beltSpeed;
    const pauseAfterPass = 0.55;
    // Sped-up conveyor replay duration when solved (~3.4x faster than normal belt speed!)
    const fastReplaySec = Math.min(3.15, Math.max(2.1, totalTravel / 8.8));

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

  function generateCubeFormation(levelId) {
    const preset = DIFFICULTY_PRESETS[state.difficulty] || DIFFICULTY_PRESETS.medium;
    const target = preset.min + Math.floor(Math.random() * (preset.max - preset.min + 1));

    if (levelId === 'conveyor') {
      return generateConveyorFormation(target);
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
      const cycle = 1.35;
      const lag = (cube.wx + cube.wy) * 0.045;
      const localT = (tSec - lag) % cycle;
      let hop = 0;
      if (localT > 0 && localT < 0.42) {
        const u = localT / 0.42;
        hop = Math.sin(u * Math.PI) * (0.42 + cube.z * 0.14);
      }
      const gravel = Math.sin(tSec * 28 + cube.wx * 3.1 + cube.wy * 2.3) * 0.028;
      return Math.max(0, hop + gravel) * motionAmp;
    }

    if (levelId === 'ship') {
      // Subtle cargo jostle when the boat's bow slaps a larger ocean swell
      const swell = Math.max(0, Math.sin(tSec * 1.85 - cube.wx * 0.35));
      const crestJostle = Math.pow(swell, 4) * (0.09 + cube.z * 0.035);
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

    // Scurrying Rats on the Movers level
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

    // Swooping & Crate-Hopping Birds on the Bumpy Truck level
    const cx = (G - 1) / 2;
    const topCubes = [];
    if (state.birds.some((b) => b.kind === 'perch')) {
      const map = new Map();
      state.cubes.forEach((c) => {
        if (c.carriedBy !== -1) return;
        const k = `${c.x},${c.y}`;
        if (!map.has(k) || map.get(k).z < c.z) map.set(k, c);
      });
      topCubes.push(...map.values());
    }

    for (const b of state.birds) {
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

        const crateBounce = b.toCube
          ? computeCubeBounceZ(b.toCube, state.activeLevelId, tSec, motionAmp)
          : 0;

        if (b.flightT < 1) {
          b.isPerched = false;
          b.flightT = Math.min(1, b.flightT + dtSec * 1.4);
          const u = b.flightT;
          const ease = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
          const tx = b.toCube ? b.toCube.wx : cx;
          const ty = b.toCube ? b.toCube.wy : cx;
          const tz = (b.toCube ? b.toCube.z + 1.04 : 1.5) + crateBounce;
          b.wx = b.fromX + (tx - b.fromX) * ease;
          b.wy = b.fromY + (ty - b.fromY) * ease;
          b.wz = b.fromZ + (tz - b.fromZ) * ease + Math.sin(u * Math.PI) * 1.15;
          if (b.flightT >= 1) {
            b.isPerched = true;
            b.perchUntilSec = tSec + 0.85 + Math.random() * 0.75;
          }
        } else {
          if (b.toCube) {
            b.wx = b.toCube.wx;
            b.wy = b.toCube.wy;
            b.wz = b.toCube.z + 1.04 + crateBounce;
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
          mv.moveT = Math.min(1, mv.moveT + dtSec * mv.speed);
          mv.wx = mv.fromX + (mv.toX - mv.fromX) * mv.moveT;
          mv.wy = mv.fromY + (mv.toY - mv.fromY) * mv.moveT;
          mv.walkPhase += dtSec * 11.5;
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

  function updateShipSplashes(dtSec, tSec) {
    const G = state.gridSize;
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

    if (tSec < state.nextSplashAtSec) return;
    state.nextSplashAtSec = tSec + 0.09 + Math.random() * 0.09;

    const swellBoost = Math.max(0, Math.sin(tSec * 1.85));
    const count = swellBoost > 0.55 ? 6 : 3;
    const side = Math.random() < 0.5 ? -1 : 1;
    const atBow = Math.random() < 0.62;

    let baseX, baseY, outX, outY;
    if (atBow) {
      const u = Math.random() * 0.85;
      baseX = xShoulder + (xBow - xShoulder) * u;
      const halfBeam = ((yStar - yPort) * 0.5) * (1 - u);
      baseY = cy + side * (halfBeam + 0.06);
      outX = 0.35;
      outY = side * 0.95;
    } else {
      baseX = xStern + 0.25 + Math.random() * (xShoulder - xStern - 0.3);
      baseY = side < 0 ? yPort - 0.06 : yStar + 0.06;
      outX = -0.35;
      outY = side * 1.0;
    }

    state.splashRipples.push({
      wx: baseX,
      wy: baseY,
      radius: 0.16,
      life: 0,
      maxLife: 0.65,
    });

    for (let i = 0; i < count; i++) {
      const spread = (Math.random() - 0.5) * 0.7;
      state.splashes.push({
        wx: baseX + (Math.random() - 0.5) * 0.22,
        wy: baseY + (Math.random() - 0.5) * 0.22,
        wz: -0.34 + Math.random() * 0.12,
        vx: outX * (0.6 + Math.random() * 0.9) + spread,
        vy: outY * (0.7 + Math.random() * 1.1) + spread * 0.5,
        vz: 1.75 + Math.random() * 1.45 + swellBoost * 0.95,
        radius: 0.07 + Math.random() * 0.075,
        life: 0,
        maxLife: 0.55 + Math.random() * 0.35,
      });
    }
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
      conv.beltScroll += dtSec * fastSpeed;

      for (const c of state.cubes) {
        c.wx = conv.startX0 + c.beltS + travel;
        c.wy = CONVEYOR_CENTER_Y + c.beltLat;
        c.wz = c.z;
        c.renderYaw = c.localYaw || 0;
        c.visibleOnBelt =
          c.wx >= CONVEYOR_ENTRY_X - 0.58 && c.wx <= CONVEYOR_EXIT_X + 0.58;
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
      conv.beltScroll += dtSec * conv.beltSpeed;
      for (const c of state.cubes) {
        c.wx = conv.startX0 + c.beltS + travel;
        c.wy = CONVEYOR_CENTER_Y + c.beltLat;
        c.wz = c.z;
        c.renderYaw = c.localYaw || 0;
        c.visibleOnBelt =
          c.wx >= CONVEYOR_ENTRY_X - 0.55 && c.wx <= CONVEYOR_EXIT_X + 0.55;
      }
    } else {
      // Brief clear belt pause before red siren & automatic replay!
      conv.beltScroll += dtSec * conv.beltSpeed * 0.25;
      for (const c of state.cubes) {
        c.visibleOnBelt = false;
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
        state.nextSlideAtMs = nowMs + 680;
        return;
      }
    }
    state.nextSlideAtMs = nowMs + 400;
  }

  // DOM References
  const dom = {
    canvas: document.getElementById('cube-canvas'),
    centerFlip: document.getElementById('center-flip'),
    centerFlipIcon: document.getElementById('center-flip-icon'),
    p1StageHud: document.getElementById('p1-stage-hud'),
    p2StageHud: document.getElementById('p2-stage-hud'),
    p1StageNum: document.getElementById('p1-stage-num'),
    p2StageNum: document.getElementById('p2-stage-num'),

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

    p1Penalty: document.getElementById('p1-penalty'),
    p2Penalty: document.getElementById('p2-penalty'),
    p1PenaltyTimer: document.getElementById('p1-penalty-timer'),
    p2PenaltyTimer: document.getElementById('p2-penalty-timer'),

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

  function popStageNumber(playerNum) {
    const el = playerNum === 1 ? dom.p1StageNum : dom.p2StageNum;
    el.classList.add('pop');
    clearTimeout(el._popTimer);
    el._popTimer = setTimeout(() => el.classList.remove('pop'), 110);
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
      if (dom.p1StageNum.textContent !== c) dom.p1StageNum.textContent = c;
      syncOdometerDrums(n, dom.p1OdoTens, dom.p1OdoOnes, dom.p1OdoTensSlot);
    } else {
      if (dom.p2Count.textContent !== c) dom.p2Count.textContent = c;
      if (dom.p2StageNum.textContent !== c) dom.p2StageNum.textContent = c;
      syncOdometerDrums(n, dom.p2OdoTens, dom.p2OdoOnes, dom.p2OdoTensSlot);
    }
  }

  function syncPlayerUI() {
    syncSinglePlayerCount(1);
    syncSinglePlayerCount(2);

    dom.p1Zone.classList.toggle('flipped', state.players[1].flipped);
    dom.p1StageHud.classList.toggle('flipped', state.players[1].flipped);

    dom.p2Zone.classList.toggle('flipped', state.players[2].flipped);
    dom.p2StageHud.classList.toggle('flipped', state.players[2].flipped);

    const deg = state.centerRotStep * 90;
    dom.centerFlipIcon.style.transform = `rotate(${deg}deg)`;
    dom.startCard.style.transform = `rotate(${deg}deg)`;
  }

  function setPlayerControlsState(playerNum, { disabled, grayedOut, won }) {
    const zone = playerNum === 1 ? dom.p1Zone : dom.p2Zone;
    const hud = playerNum === 1 ? dom.p1StageHud : dom.p2StageHud;
    const buttons =
      playerNum === 1
        ? [dom.p1Click, dom.p1Minus, dom.p1Reset, dom.p1Lock]
        : [dom.p2Click, dom.p2Minus, dom.p2Reset, dom.p2Lock];

    zone.classList.toggle('reveal-locked', Boolean(disabled));
    zone.classList.toggle('grayed-out', Boolean(grayedOut));
    hud.classList.toggle('hud-grayed', Boolean(grayedOut));
    hud.classList.toggle('hud-winner', Boolean(won));

    buttons.forEach((btn) => {
      btn.classList.remove('pressed');
      btn.disabled = Boolean(grayedOut);
    });
  }

  function startMatchWithDifficulty(diffKey) {
    state.difficulty = diffKey;
    state.players[1].score = 0;
    state.players[2].score = 0;
    state.round = 0;
    dom.startOverlay.hidden = true;
    renderScoreBadges(0);
    nextRound();
  }

  function nextRound() {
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
    const label = defaultStatusText();
    dom.p1Status.textContent = label;
    dom.p2Status.textContent = label;
    dom.p1Status.className = 'player-status';
    dom.p2Status.className = 'player-status';
    dom.p1Penalty.hidden = true;
    dom.p2Penalty.hidden = true;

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
      playClickTone(playerNum, player.count, delta < 0 || resetToZero);
      pulseHaptic(10);
      syncSinglePlayerCount(playerNum);
      popStageNumber(playerNum);
    }
  }

  function lockInGuess(playerNum) {
    if (state.phase !== 'playing') return;
    const now = performance.now();
    if (isPlayerPenalized(playerNum, now)) return;

    const player = state.players[playerNum];
    if (player.count === state.targetCount) {
      finishRound(playerNum);
    } else {
      player.penaltyUntilMs = now + 2500;
      const diff = player.count - state.targetCount;
      const hint = diff > 0 ? `${player.count} is too high!` : `${player.count} is too low!`;
      const statusEl = playerNum === 1 ? dom.p1Status : dom.p2Status;
      const zoneEl = playerNum === 1 ? dom.p1Zone : dom.p2Zone;
      statusEl.textContent = hint;
      statusEl.className = 'player-status penalty';
      zoneEl.classList.remove('shake');
      void zoneEl.offsetWidth;
      zoneEl.classList.add('shake');
      playResultChime(false);
      pulseHaptic([30, 40, 30]);
    }
  }

  function finishRound(winnerNum) {
    state.phase = 'reveal';
    state.revealStartMs = performance.now();

    dom.p1Penalty.hidden = true;
    dom.p2Penalty.hidden = true;

    const cleanLabel = defaultStatusText();
    [1, 2].forEach((p) => {
      const won = p === winnerNum;
      setPlayerControlsState(p, { disabled: true, grayedOut: !won, won });
      const zone = p === 1 ? dom.p1Zone : dom.p2Zone;
      const status = p === 1 ? dom.p1Status : dom.p2Status;
      if (won) {
        state.players[p].score += 1;
        zone.classList.add('winner-flash');
      }
      status.textContent = cleanLabel;
      status.className = 'player-status';
    });

    playResultChime(true);
    pulseHaptic([25, 35, 55]);
    renderScoreBadges(winnerNum);

    const revealDurationMs =
      state.activeLevelId === 'conveyor'
        ? state.conveyor.revealDurationMs
        : Math.min(2350, Math.max(1400, state.targetCount * 82 + 650));

    setTimeout(() => {
      // Always play ALL levels twice (all 16 rounds) — never stop early!
      if (state.round >= state.totalRounds) {
        state.phase = 'gameover';
        setPlayerControlsState(1, { disabled: false, grayedOut: false, won: false });
        setPlayerControlsState(2, { disabled: false, grayedOut: false, won: false });
        const s1 = state.players[1].score;
        const s2 = state.players[2].score;
        const outcome = s1 > s2 ? 'P1 Wins!' : s2 > s1 ? 'P2 Wins!' : 'Tie Game!';
        dom.startHeading.textContent = `${outcome} (${s1}–${s2})`;
        dom.startHeading.hidden = false;
        dom.startOverlay.hidden = false;
      } else {
        nextRound();
      }
    }, revealDurationMs);
  }

  function drawShipEnvironment(ctx, cam, tSec) {
    const G = state.gridSize;
    const cy = (G - 1) / 2;
    const xStern = -0.95;
    const xShoulder = G - 0.05;
    const xBow = G + 1.38;
    const yPort = -0.8;
    const yStar = G - 0.2;
    const zWater = -0.42;

    // 1. Ocean water backdrop ellipse
    const seaCenter = projectPoint3D((G - 1) * 0.5 + 0.3, cy, zWater, cam);
    ctx.beginPath();
    ctx.ellipse(
      seaCenter.sx,
      seaCenter.sy,
      G * cam.scale * 1.08,
      Math.max(24, G * cam.scale * 0.56),
      0,
      0,
      Math.PI * 2
    );
    ctx.fillStyle = 'rgba(14, 116, 168, 0.16)';
    ctx.fill();

    // 2. Rolling 3D ocean wave crests flowing past the hull
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.34)';
    ctx.lineWidth = 1.6;
    const wavePeriod = 2.1;
    const scroll = (tSec * 1.85) % wavePeriod;
    for (let k = -2; k <= 5; k++) {
      const baseWX = k * wavePeriod - scroll;
      ctx.beginPath();
      for (let s = 0; s <= 10; s++) {
        const wy = -2.1 + (s / 10) * (G + 3.2);
        const crestCurve = Math.sin(s * 0.7 + tSec * 2.1 + k) * 0.18;
        const crestZ = zWater + Math.sin(tSec * 2.4 + k * 1.3) * 0.05;
        const pt = projectPoint3D(baseWX + crestCurve, wy, crestZ, cam);
        if (s === 0) ctx.moveTo(pt.sx, pt.sy);
        else ctx.lineTo(pt.sx, pt.sy);
      }
      ctx.stroke();
    }

    // 3. Expanding surface splash foam rings
    for (const rp of state.splashRipples) {
      const alpha = Math.max(0, 1 - rp.life / rp.maxLife) * 0.55;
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
      ctx.strokeStyle = `rgba(224, 247, 255, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // 4. White V-bow wake & stern propeller foam
    ctx.save();
    ctx.strokeStyle = 'rgba(224, 247, 255, 0.52)';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([8, 7]);
    ctx.lineDashOffset = tSec * 36;
    for (const dir of [-1, 1]) {
      const w0 = projectPoint3D(xBow + 0.1, cy + dir * 0.08, zWater + 0.03, cam);
      const w1 = projectPoint3D(
        xShoulder - 0.5,
        (dir < 0 ? yPort : yStar) + dir * 0.35,
        zWater + 0.03,
        cam
      );
      const w2 = projectPoint3D(
        xStern - 1.35,
        (dir < 0 ? yPort : yStar) + dir * 0.95,
        zWater + 0.03,
        cam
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
      const nx = b.y - a.y;
      const ny = -(b.x - a.x);
      const len = Math.hypot(nx, ny) || 1;
      const vis = (nx / len) * cam.sinYaw + (ny / len) * cam.cosYaw;

      // Back gunwale rail (away from viewer) drawn behind cargo
      if (vis <= 0) {
        const g0 = projectPoint3D(a.x, a.y, 0, cam);
        const g1 = projectPoint3D(b.x, b.y, 0, cam);
        const g2 = projectPoint3D(b.x, b.y, 0.24, cam);
        const g3 = projectPoint3D(a.x, a.y, 0.24, cam);
        ctx.beginPath();
        ctx.moveTo(g0.sx, g0.sy);
        ctx.lineTo(g1.sx, g1.sy);
        ctx.lineTo(g2.sx, g2.sy);
        ctx.lineTo(g3.sx, g3.sy);
        ctx.closePath();
        ctx.fillStyle = 'rgba(30, 58, 95, 0.52)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(15, 35, 62, 0.7)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        continue;
      }

      const bA = projectPoint3D(a.x, a.y, zWater, cam);
      const bB = projectPoint3D(b.x, b.y, zWater, cam);
      const tB = projectPoint3D(b.x, b.y, 0, cam);
      const tA = projectPoint3D(a.x, a.y, 0, cam);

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

      // Red maritime Plimsoll waterline stripe
      const wA = projectPoint3D(a.x, a.y, zWater + 0.11, cam);
      const wB = projectPoint3D(b.x, b.y, zWater + 0.11, cam);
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
    const deckPts = hullPoly.map((p) => projectPoint3D(p.x, p.y, 0, cam));
    ctx.beginPath();
    deckPts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy)));
    ctx.closePath();
    ctx.fillStyle = 'rgba(166, 122, 74, 0.48)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(42, 72, 110, 0.85)';
    ctx.lineWidth = 2.0;
    ctx.stroke();

    // Deck plank lines
    ctx.strokeStyle = 'rgba(92, 62, 32, 0.24)';
    ctx.lineWidth = 1;
    for (let py = yPort + 0.45; py < yStar - 0.15; py += 0.55) {
      const distRatio = Math.min(1, Math.abs(py - cy) / ((yStar - yPort) * 0.5));
      const maxBowX = xBow - distRatio * (xBow - xShoulder);
      const pStart = projectPoint3D(xStern + 0.08, py, 0.005, cam);
      const pEnd = projectPoint3D(maxBowX - 0.08, py, 0.005, cam);
      ctx.beginPath();
      ctx.moveTo(pStart.sx, pStart.sy);
      ctx.lineTo(pEnd.sx, pEnd.sy);
      ctx.stroke();
    }

    // Raised steel bow forecastle plate
    const forePts = [
      projectPoint3D(xShoulder + 0.35, cy - (yStar - yPort) * 0.34, 0.03, cam),
      projectPoint3D(xBow, cy, 0.06, cam),
      projectPoint3D(xShoulder + 0.35, cy + (yStar - yPort) * 0.34, 0.03, cam),
    ];
    ctx.beginPath();
    forePts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy)));
    ctx.closePath();
    ctx.fillStyle = 'rgba(51, 82, 118, 0.55)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(22, 43, 70, 0.7)';
    ctx.lineWidth = 1.3;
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

    // Low front gunwale lip so boxes sit clearly inside the boat without occluding cubes
    for (let i = 0; i < hullPoly.length; i++) {
      const a = hullPoly[i];
      const b = hullPoly[(i + 1) % hullPoly.length];
      const nx = b.y - a.y;
      const ny = -(b.x - a.x);
      const len = Math.hypot(nx, ny) || 1;
      const vis = (nx / len) * cam.sinYaw + (ny / len) * cam.cosYaw;
      if (vis <= 0) continue;

      const g0 = projectPoint3D(a.x, a.y, 0, cam);
      const g1 = projectPoint3D(b.x, b.y, 0, cam);
      const g2 = projectPoint3D(b.x, b.y, 0.17, cam);
      const g3 = projectPoint3D(a.x, a.y, 0.17, cam);
      ctx.beginPath();
      ctx.moveTo(g0.sx, g0.sy);
      ctx.lineTo(g1.sx, g1.sy);
      ctx.lineTo(g2.sx, g2.sy);
      ctx.lineTo(g3.sx, g3.sy);
      ctx.closePath();
      ctx.fillStyle = 'rgba(30, 58, 95, 0.42)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(241, 245, 249, 0.45)';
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
    const xEnd = CONVEYOR_EXIT_X + 0.95;

    // Steel support legs beneath belt
    ctx.strokeStyle = 'rgba(71, 85, 105, 0.65)';
    ctx.lineWidth = Math.max(3, cam.scale * 0.12);
    ctx.lineCap = 'round';
    for (const lx of [0.2, 2.5, 4.8]) {
      for (const ly of [y0 + 0.08, y1 - 0.08]) {
        const topP = projectPoint3D(lx, ly, -0.08, cam);
        const botP = projectPoint3D(lx, ly, -0.72, cam);
        ctx.beginPath();
        ctx.moveTo(topP.sx, topP.sy);
        ctx.lineTo(botP.sx, botP.sy);
        ctx.stroke();
      }
    }

    // Back steel guide rail (y = y0)
    const backRail = [
      projectPoint3D(xStart, y0 - 0.08, -0.1, cam),
      projectPoint3D(xEnd, y0 - 0.08, -0.1, cam),
      projectPoint3D(xEnd, y0 - 0.08, 0.16, cam),
      projectPoint3D(xStart, y0 - 0.08, 0.16, cam),
    ];
    ctx.beginPath();
    backRail.forEach((p, i) => (i === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy)));
    ctx.closePath();
    ctx.fillStyle = '#475569';
    ctx.fill();
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.3;
    ctx.stroke();

    // Rubber conveyor belt surface (z = 0)
    const beltBed = [
      projectPoint3D(xStart, y0, 0, cam),
      projectPoint3D(xEnd, y0, 0, cam),
      projectPoint3D(xEnd, y1, 0, cam),
      projectPoint3D(xStart, y1, 0, cam),
    ];
    ctx.beginPath();
    beltBed.forEach((p, i) => (i === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy)));
    ctx.closePath();
    ctx.fillStyle = '#1f2937';
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Scrolling belt slats & directional chevrons
    const slatSpacing = 0.85;
    const offset = ((state.conveyor.beltScroll % slatSpacing) + slatSpacing) % slatSpacing;
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
    ctx.lineWidth = 1.3;
    for (let sx = xStart + offset; sx <= xEnd - 0.05; sx += slatSpacing) {
      const pA = projectPoint3D(sx, y0 + 0.08, 0.01, cam);
      const pB = projectPoint3D(sx, y1 - 0.08, 0.01, cam);
      ctx.beginPath();
      ctx.moveTo(pA.sx, pA.sy);
      ctx.lineTo(pB.sx, pB.sy);
      ctx.stroke();

      // Subtle chevron arrow pointing along belt direction (+x)
      const cL = projectPoint3D(sx - 0.16, CONVEYOR_CENTER_Y - 0.45, 0.012, cam);
      const cM = projectPoint3D(sx + 0.14, CONVEYOR_CENTER_Y, 0.012, cam);
      const cR = projectPoint3D(sx - 0.16, CONVEYOR_CENTER_Y + 0.45, 0.012, cam);
      ctx.beginPath();
      ctx.moveTo(cL.sx, cL.sy);
      ctx.lineTo(cM.sx, cM.sy);
      ctx.lineTo(cR.sx, cR.sy);
      ctx.stroke();
    }

    // Front steel side-frame skirt (below belt surface so it never blocks boxes)
    const frontSkirt = [
      projectPoint3D(xStart, y1 + 0.06, -0.22, cam),
      projectPoint3D(xEnd, y1 + 0.06, -0.22, cam),
      projectPoint3D(xEnd, y1 + 0.06, 0.1, cam),
      projectPoint3D(xStart, y1 + 0.06, 0.1, cam),
    ];
    ctx.beginPath();
    frontSkirt.forEach((p, i) => (i === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy)));
    ctx.closePath();
    ctx.fillStyle = '#64748b';
    ctx.fill();
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.3;
    ctx.stroke();

    // Entry & Exit Hood back walls + dark tunnel interiors (drawn behind boxes)
    const hoodH = CONVEYOR_HOOD_H;
    for (const [hx0, hx1] of [
      [CONVEYOR_ENTRY_X - 1.15, CONVEYOR_ENTRY_X + 0.05],
      [CONVEYOR_EXIT_X - 0.05, CONVEYOR_EXIT_X + 1.15],
    ]) {
      const backWall = [
        projectPoint3D(hx0, y0 - 0.1, 0, cam),
        projectPoint3D(hx1, y0 - 0.1, 0, cam),
        projectPoint3D(hx1, y0 - 0.1, hoodH, cam),
        projectPoint3D(hx0, y0 - 0.1, hoodH, cam),
      ];
      ctx.beginPath();
      backWall.forEach((p, i) => (i === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy)));
      ctx.closePath();
      ctx.fillStyle = '#cbd5e1';
      ctx.fill();
      ctx.strokeStyle = '#1e3a5f';
      ctx.lineWidth = 1.3;
      ctx.stroke();

      // Dark inner tunnel backplate
      const innerX = hx0 < 0 ? hx0 + 0.05 : hx1 - 0.05;
      const darkPlate = [
        projectPoint3D(innerX, y0 - 0.06, 0, cam),
        projectPoint3D(innerX, y1 + 0.06, 0, cam),
        projectPoint3D(innerX, y1 + 0.06, hoodH - 0.05, cam),
        projectPoint3D(innerX, y0 - 0.06, hoodH - 0.05, cam),
      ];
      ctx.beginPath();
      darkPlate.forEach((p, i) => (i === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy)));
      ctx.closePath();
      ctx.fillStyle = '#111827';
      ctx.fill();
    }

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

  function drawConveyorExitHood(ctx, cam, alphaScale) {
    if (alphaScale <= 0.02) return;
    ctx.save();
    ctx.globalAlpha *= alphaScale;

    const y0 = CONVEYOR_CENTER_Y - 1.54;
    const y1 = CONVEYOR_CENTER_Y + 1.54;
    const hx0 = CONVEYOR_EXIT_X - 0.05;
    const hx1 = CONVEYOR_EXIT_X + 1.15;
    const hoodH = CONVEYOR_HOOD_H;

    // Dark hanging rubber strip curtains at exit mouth (x = hx0)
    const strips = 6;
    for (let s = 0; s < strips; s++) {
      const syA = y0 + 0.08 + (s / strips) * (y1 - y0 - 0.16);
      const syB = syA + ((y1 - y0 - 0.16) / strips) * 0.86;
      const stripQuad = [
        projectPoint3D(hx0, syA, 0.05, cam),
        projectPoint3D(hx0, syB, 0.05, cam),
        projectPoint3D(hx0, syB, hoodH - 0.28, cam),
        projectPoint3D(hx0, syA, hoodH - 0.28, cam),
      ];
      ctx.beginPath();
      stripQuad.forEach((p, i) => (i === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy)));
      ctx.closePath();
      ctx.fillStyle = 'rgba(30, 41, 59, 0.76)';
      ctx.fill();
    }

    // Exit Hood front white postal wall (y = y1)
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

    // Exit Hood postal roof (z = hoodH)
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

    ctx.restore();
  }

  function drawPostalTruckForeground(ctx, cam) {
    const G = state.gridSize;
    const minC = -0.83;
    const maxC = G - 0.17;

    // Low white postal truck side-body trim & rear bumper with blue/red stripe (z = -0.22 .. 0.16)
    for (const seg of [
      [
        { x: maxC, y: minC },
        { x: maxC, y: maxC },
      ],
      [
        { x: minC, y: maxC },
        { x: maxC, y: maxC },
      ],
    ]) {
      const [a, b] = seg;
      const wall = [
        projectPoint3D(a.x, a.y, -0.22, cam),
        projectPoint3D(b.x, b.y, -0.22, cam),
        projectPoint3D(b.x, b.y, 0.16, cam),
        projectPoint3D(a.x, a.y, 0.16, cam),
      ];
      ctx.beginPath();
      wall.forEach((p, i) => (i === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy)));
      ctx.closePath();
      ctx.fillStyle = 'rgba(248, 250, 252, 0.88)';
      ctx.fill();
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      const blueStripe = [
        projectPoint3D(a.x, a.y, -0.02, cam),
        projectPoint3D(b.x, b.y, -0.02, cam),
        projectPoint3D(b.x, b.y, 0.08, cam),
        projectPoint3D(a.x, a.y, 0.08, cam),
      ];
      ctx.beginPath();
      blueStripe.forEach((p, i) => (i === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy)));
      ctx.closePath();
      ctx.fillStyle = '#1d4f91';
      ctx.fill();

      const redStripe = [
        projectPoint3D(a.x, a.y, -0.1, cam),
        projectPoint3D(b.x, b.y, -0.1, cam),
        projectPoint3D(b.x, b.y, -0.04, cam),
        projectPoint3D(a.x, a.y, -0.04, cam),
      ];
      ctx.beginPath();
      redStripe.forEach((p, i) => (i === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy)));
      ctx.closePath();
      ctx.fillStyle = '#c8372d';
      ctx.fill();
    }
  }

  function drawEnvironmentFloor(ctx, cam, levelId, tSec, w, h) {
    const G = state.gridSize;
    const minC = -0.65;
    const maxC = G - 0.35;

    if (levelId === 'ship') {
      drawShipEnvironment(ctx, cam, tSec);
      return;
    }

    if (levelId === 'conveyor') {
      drawConveyorFloor(ctx, cam, tSec);
      return;
    }

    if (levelId === 'truck') {
      // Daylight highway lane dashes beneath the Postal Mail Truck
      ctx.save();
      const roadAngle = Math.atan2(SIN_PITCH, 1) * 0.65;
      ctx.strokeStyle = 'rgba(217, 119, 6, 0.42)';
      ctx.lineWidth = 3;
      ctx.setLineDash([18, 22]);
      ctx.lineDashOffset = -(tSec * 220);
      for (const offset of [-0.36, 0.38]) {
        ctx.beginPath();
        ctx.moveTo(0, h * (0.52 + offset) + w * 0.18 * Math.tan(roadAngle));
        ctx.lineTo(w, h * (0.52 + offset) - w * 0.18 * Math.tan(roadAngle));
        ctx.stroke();
      }
      ctx.restore();

      const tMin = minC - 0.18;
      const tMax = maxC + 0.18;

      // Ribbed aluminum Postal Delivery Truck cargo bay floor
      const bedCorners = [
        projectPoint3D(tMin, tMin, 0, cam),
        projectPoint3D(tMax, tMin, 0, cam),
        projectPoint3D(tMax, tMax, 0, cam),
        projectPoint3D(tMin, tMax, 0, cam),
      ];
      ctx.beginPath();
      bedCorners.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy)));
      ctx.closePath();
      ctx.fillStyle = '#e2e8f0';
      ctx.fill();
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 2.0;
      ctx.stroke();

      // Cargo bed ribs
      ctx.strokeStyle = 'rgba(100, 116, 139, 0.32)';
      ctx.lineWidth = 1;
      for (let ry = tMin + 0.45; ry < tMax - 0.2; ry += 0.55) {
        const r0 = projectPoint3D(tMin + 0.08, ry, 0.005, cam);
        const r1 = projectPoint3D(tMax - 0.08, ry, 0.005, cam);
        ctx.beginPath();
        ctx.moveTo(r0.sx, r0.sy);
        ctx.lineTo(r1.sx, r1.sy);
        ctx.stroke();
      }

      // White Postal Mail Truck cab bulkhead & left wall with iconic Navy & Crimson postal stripes!
      const railH = 0.88;
      for (const [ax, ay, bx, by] of [
        [tMin, tMin, tMax, tMin],
        [tMin, tMin, tMin, tMax],
      ]) {
        const wall = [
          projectPoint3D(ax, ay, 0, cam),
          projectPoint3D(bx, by, 0, cam),
          projectPoint3D(bx, by, railH, cam),
          projectPoint3D(ax, ay, railH, cam),
        ];
        ctx.beginPath();
        wall.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy)));
        ctx.closePath();
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 1.6;
        ctx.stroke();

        // Postal Eagle Blue stripe
        const blueBand = [
          projectPoint3D(ax, ay, 0.46, cam),
          projectPoint3D(bx, by, 0.46, cam),
          projectPoint3D(bx, by, 0.62, cam),
          projectPoint3D(ax, ay, 0.62, cam),
        ];
        ctx.beginPath();
        blueBand.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy)));
        ctx.closePath();
        ctx.fillStyle = '#1d4f91';
        ctx.fill();

        // Postage Crimson stripe
        const redBand = [
          projectPoint3D(ax, ay, 0.33, cam),
          projectPoint3D(bx, by, 0.33, cam),
          projectPoint3D(bx, by, 0.42, cam),
          projectPoint3D(ax, ay, 0.42, cam),
        ];
        ctx.beginPath();
        redBand.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy)));
        ctx.closePath();
        ctx.fillStyle = '#c8372d';
        ctx.fill();
      }
      return;
    }

    if (levelId === 'rotate') {
      const radius = G * 0.76;
      const steps = 36;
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
      ctx.fillStyle = 'rgba(29, 79, 145, 0.08)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(29, 79, 145, 0.42)';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const pIn = projectPoint3D(
          cam.cx + Math.cos(a) * (radius * 0.86),
          cam.cy + Math.sin(a) * (radius * 0.86),
          -0.04,
          cam
        );
        const pOut = projectPoint3D(
          cam.cx + Math.cos(a) * radius,
          cam.cy + Math.sin(a) * radius,
          -0.04,
          cam
        );
        ctx.beginPath();
        ctx.moveTo(pIn.sx, pIn.sy);
        ctx.lineTo(pOut.sx, pOut.sy);
        ctx.stroke();
      }
      return;
    }

    if (levelId === 'slide' || levelId === 'carriers') {
      ctx.strokeStyle = 'rgba(148, 134, 112, 0.35)';
      ctx.lineWidth = 1.05;
      for (let x = 0; x < G; x++) {
        for (let y = 0; y < G; y++) {
          const tile = [
            projectPoint3D(x - 0.46, y - 0.46, 0, cam),
            projectPoint3D(x + 0.46, y - 0.46, 0, cam),
            projectPoint3D(x + 0.46, y + 0.46, 0, cam),
            projectPoint3D(x - 0.46, y + 0.46, 0, cam),
          ];
          ctx.beginPath();
          tile.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy)));
          ctx.closePath();
          ctx.fillStyle =
            (x + y) % 2 === 0 ? 'rgba(255, 252, 244, 0.72)' : 'rgba(226, 216, 198, 0.55)';
          ctx.fill();
          ctx.stroke();
        }
      }
      return;
    }

    if (levelId === 'sway') {
      const pallet = [
        projectPoint3D(minC, minC, -0.05, cam),
        projectPoint3D(maxC, minC, -0.05, cam),
        projectPoint3D(maxC, maxC, -0.05, cam),
        projectPoint3D(minC, maxC, -0.05, cam),
      ];
      const apex = projectPoint3D(cam.cx, cam.cy, 4.8, cam);
      ctx.strokeStyle = 'rgba(71, 85, 105, 0.45)';
      ctx.lineWidth = 1.4;
      [pallet[0], pallet[1]].forEach((corner) => {
        ctx.beginPath();
        ctx.moveTo(corner.sx, corner.sy);
        ctx.lineTo(apex.sx, apex.sy);
        ctx.stroke();
      });

      ctx.beginPath();
      pallet.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy)));
      ctx.closePath();
      ctx.fillStyle = 'rgba(180, 136, 82, 0.35)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(120, 84, 42, 0.68)';
      ctx.lineWidth = 1.9;
      ctx.stroke();

      for (const b of state.birds) {
        if (b.isPerched) continue;
        if (b.wx < minC || b.wx > maxC || b.wy < minC || b.wy > maxC) continue;
        const sh = projectPoint3D(b.wx, b.wy, -0.04, cam);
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
        ctx.fillStyle = 'rgba(15, 23, 42, 0.16)';
        ctx.fill();
      }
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

  // 3D Postal Parcel Box with Packing Tape Strip, Shipping Address Label & Postmark Count Seal
  function draw3DCube(ctx, wx, wy, wz, cam, palette, highlightBadge, localYaw) {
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

    // Parcel Top Face
    ctx.beginPath();
    ctx.moveTo(t0.sx, t0.sy);
    ctx.lineTo(t1.sx, t1.sy);
    ctx.lineTo(t2.sx, t2.sy);
    ctx.lineTo(t3.sx, t3.sy);
    ctx.closePath();
    ctx.fillStyle = highlightBadge ? '#fff6db' : palette.top;
    ctx.fill();
    ctx.stroke();

    // Top Center Packing Tape Strip + Seam Line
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

    if (highlightBadge) {
      const topCenter = projectPoint3D(wx, wy, z1, cam);
      const r = Math.max(9.5, cam.scale * 0.34);
      ctx.beginPath();
      ctx.arc(topCenter.sx, topCenter.sy, r, 0, Math.PI * 2);
      ctx.fillStyle = '#1d4f91';
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = `800 ${Math.max(11, Math.round(cam.scale * 0.38))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(highlightBadge), topCenter.sx, topCenter.sy + 0.5);
    }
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

    if (levelId === 'slide') {
      updateSlidingBoxes(nowMs, state.phase === 'playing');
    } else if (levelId === 'ship') {
      updateShipSplashes(dtSec, tSec);
    } else if (levelId === 'conveyor') {
      updateConveyorBelt(dtSec, tSec, nowMs);
    }

    if (state.rats.length || state.birds.length || state.movers.length) {
      updateDistractionEntities(dtSec, tSec, motionAmp);
    }

    let yaw = BASE_YAW;
    let roll = 0;
    let shakeX = 0;
    let shakeY = 0;

    if (levelId === 'rotate') {
      yaw = BASE_YAW + tSec * 0.65;
    } else if (levelId === 'ship') {
      // Boat steering/turning gently port & starboard while rolling & heaving on ocean swells
      yaw =
        BASE_YAW +
        (Math.sin(tSec * 0.62) * 0.46 + Math.sin(tSec * 0.27) * 0.18) * motionAmp;
      roll = (Math.sin(tSec * 1.55) * 0.088 + Math.sin(tSec * 2.7) * 0.024) * motionAmp;
      shakeX = Math.cos(tSec * 1.15) * 4.5 * motionAmp;
      shakeY = Math.sin(tSec * 1.85) * 7.5 * motionAmp;
    } else if (levelId === 'sway') {
      yaw = BASE_YAW + Math.sin(tSec * 1.35) * 0.62 * motionAmp;
      roll = Math.sin(tSec * 1.9) * 0.105 * motionAmp;
      shakeX = Math.sin(tSec * 1.9) * 15 * motionAmp;
    } else if (levelId === 'truck') {
      const u = (tSec % 1.35) / 0.42;
      const jolt = u < 1 ? Math.sin(u * Math.PI) : 0;
      roll = (Math.sin(tSec * 7.5) * 0.032 + jolt * 0.055) * motionAmp;
      shakeX = Math.sin(tSec * 31) * 1.8 * motionAmp;
      shakeY = (Math.cos(tSec * 27) * 1.8 - jolt * 7.5) * motionAmp;
      yaw = BASE_YAW + Math.sin(tSec * 1.5) * 0.12 * motionAmp;
    }

    const isLandscape = window.matchMedia('(orientation: landscape) and (min-width: 560px)').matches;
    const physPadX = isLandscape ? 58 : 22;
    const physPadY = isLandscape ? 22 : 46;
    const padX = isQuarter ? physPadY : physPadX;
    const padTop = isQuarter ? physPadX : physPadY;
    const padBottom = isQuarter ? physPadX : physPadY;

    const availW = Math.max(80, w - padX * 2);
    const availH = Math.max(80, h - padTop - padBottom);

    const G = state.gridSize;
    let spanUnits = G * 1.48 + 1.2;
    if (levelId === 'ship') {
      spanUnits = (G + 1.05) * 1.48 + 1.3;
    } else if (levelId === 'conveyor') {
      spanUnits = G * 1.72 + 1.9;
    }
    const scale = Math.min(availW / spanUnits, availH / (spanUnits * 0.84), 44);

    const cam = {
      cx: (G - 1) / 2,
      cy: (G - 1) / 2,
      cosYaw: Math.cos(yaw),
      sinYaw: Math.sin(yaw),
      cosRoll: Math.cos(roll),
      sinRoll: Math.sin(roll),
      scale,
      ox: w / 2,
      oy: padTop + availH * 0.56,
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
        // Exact Z-slab + Entry-portal partitioning so 3-high irregular stacks & Entry Hood never glitch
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

      const delay = i * 13;
      const t = Math.max(0, Math.min(1, (elapsedSpawn - delay) / 230));
      if (t <= 0.01) continue;

      const easeOut = 1 - Math.pow(1 - t, 3);
      const spawnLiftZ = (1 - easeOut) * 1.15;
      const bounceZ = computeCubeBounceZ(c, levelId, tSec, motionAmp);
      const wz = c.z + spawnLiftZ + bounceZ;

      const ry = (c.wx - cam.cx) * cam.sinYaw + (c.wy - cam.cy) * cam.cosYaw;
      const depth = ry * COS_PITCH + (wz + 0.5) * SIN_PITCH;

      renderItems.push({
        type: 'cube',
        cubeRef: c,
        wx: c.wx,
        wy: c.wy,
        wz,
        localYaw: 0,
        depth,
        badge,
        carrier: null,
      });
    }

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
          item.localYaw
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
      drawPostalTruckForeground(ctx2d, cam);
    } else if (levelId === 'ship') {
      drawShipForeground(ctx2d, cam);
    } else if (levelId === 'conveyor') {
      drawConveyorExitHood(ctx2d, cam, 1);
    } else if (levelId === 'sway') {
      const minC = -0.65;
      const maxC = G - 0.35;
      const frontA = projectPoint3D(maxC, maxC, -0.05, cam);
      const frontB = projectPoint3D(minC, maxC, -0.05, cam);
      const apex = projectPoint3D(cam.cx, cam.cy, 4.8, cam);
      ctx2d.strokeStyle = 'rgba(71, 85, 105, 0.38)';
      ctx2d.lineWidth = 1.3;
      [frontA, frontB].forEach((corner) => {
        ctx2d.beginPath();
        ctx2d.moveTo(corner.sx, corner.sy);
        ctx2d.lineTo(apex.sx, apex.sy);
        ctx2d.stroke();
      });
    }

    ctx2d.restore();
  }

  function tick(nowMs) {
    if (state.phase === 'playing') {
      [1, 2].forEach((p) => {
        const rem = state.players[p].penaltyUntilMs - nowMs;
        const overlay = p === 1 ? dom.p1Penalty : dom.p2Penalty;
        const timerTxt = p === 1 ? dom.p1PenaltyTimer : dom.p2PenaltyTimer;
        if (rem > 0) {
          overlay.hidden = false;
          timerTxt.textContent = `Ready in ${(rem / 1000).toFixed(1)}s`;
        } else if (!overlay.hidden) {
          overlay.hidden = true;
          const status = p === 1 ? dom.p1Status : dom.p2Status;
          status.textContent = defaultStatusText();
          status.className = 'player-status';
        }
      });
    }

    renderCanvas(nowMs);
    requestAnimationFrame(tick);
  }

  function bindInstantTap(button, handler) {
    button.addEventListener(
      'pointerdown',
      (e) => {
        e.preventDefault();
        if (button.disabled || state.phase === 'reveal') return;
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
    bindInstantTap(dom.p1Click, () => modifyCount(1, 1, false));
    bindInstantTap(dom.p1Minus, () => modifyCount(1, -1, false));
    bindInstantTap(dom.p1Reset, () => modifyCount(1, 0, true));
    bindInstantTap(dom.p1Lock, () => lockInGuess(1));

    bindInstantTap(dom.p2Click, () => modifyCount(2, 1, false));
    bindInstantTap(dom.p2Minus, () => modifyCount(2, -1, false));
    bindInstantTap(dom.p2Reset, () => modifyCount(2, 0, true));
    bindInstantTap(dom.p2Lock, () => lockInGuess(2));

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

    document.querySelectorAll('[data-start-diff]').forEach((btn) => {
      btn.addEventListener('click', () => {
        startMatchWithDifficulty(btn.getAttribute('data-start-diff'));
      });
    });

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
