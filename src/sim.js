// Pure deterministic simulation for the 3D Kids Car Game (ages 3-6).
// Zero Three.js dependency — ready for unit tests and @Sim headless sweeps.

export const WHEEL_TUNING = {
  small:  { radius: 0.30, speedMult: 1.16, accelMult: 1.25, offroadMult: 0.65, steerMult: 1.10, label: 'Racing Wheels', steam: 'Smooth racing wheels zip fastest on paved roads!' },
  medium: { radius: 0.38, speedMult: 1.00, accelMult: 1.00, offroadMult: 1.00, steerMult: 1.00, label: 'Balanced Wheels', steam: 'Balanced wheels feel smooth on road and grass!' },
  big:    { radius: 0.48, speedMult: 0.92, accelMult: 0.95, offroadMult: 1.75, steerMult: 0.92, label: 'Monster Wheels', steam: 'Big monster wheels plow right through grass and mud!' },
};

export const ENGINE_TUNING = {
  1: { id: 'turtle',  name: '1 · Turtle',  maxSpeed: 9.0,  autoCruise: 6.0, steam: 'Slow speed gives extra time to steer!' },
  2: { id: 'bunny',   name: '2 · Bunny',   maxSpeed: 13.5, autoCruise: 8.0, steam: 'Medium speed is great for practicing turns!' },
  3: { id: 'cheetah', name: '3 · Cheetah', maxSpeed: 18.0, autoCruise: 10.5, steam: 'Fast cars need earlier turning before curves!' },
};

export const DEFAULT_CONFIG = {
  maxSpeed: 13.5,
  autoCruiseSpeed: 8.0,
  accel: 8.5,
  brakeDecel: 14.0,
  coastDecel: 3.2,
  offroadMaxSpeed: 6.5,
  maxSteerRate: 2.35,
  steerSmooth: 14.0,
  roadGuardHalfWidth: 8.2,
  guideLeadTarget: 13.5,
  guideMinLead: 7.5,
  guideMaxLead: 24.0,
  guideTurnThreshold: 0.28,
  guideAssistStrength: 0.95,
  activeSteerYield: 0.65,
  tiltSmooth: 0.45,
  fairyTriggerSec: 1.2,
  fairyTriggerLat: 6.0,
  onRoadDirtRate: 0.012,
  offRoadDirtRate: 0.045,
  tiltDeadzoneDeg: 4.0,
  tiltMaxDeg: 32.0,
  starCount: 10,
  starCollectRadius: 4.8,
  redLightSec: 15,
  duckWalkSpeed: 0.20,
};

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function mapTiltToSteer(tiltDeg, opts = {}) {
  const dead = opts.tiltDeadzoneDeg ?? DEFAULT_CONFIG.tiltDeadzoneDeg;
  const maxDeg = opts.tiltMaxDeg ?? DEFAULT_CONFIG.tiltMaxDeg;
  if (!Number.isFinite(tiltDeg)) return 0;
  const abs = Math.abs(tiltDeg);
  if (abs <= dead) return 0;
  const norm = clamp((abs - dead) / Math.max(1, maxDeg - dead), 0, 1);
  const curved = norm * (0.65 + 0.35 * norm);
  return Math.sign(tiltDeg) * curved;
}

function buildRoadStars(track, count) {
  const stars = [];
  const step = track.totalLength / count;
  for (let i = 0; i < count; i++) {
    const s = (i + 0.5) * step;
    const sample = track.sampleAtDistance(s);
    // Gentle alternating left/right lane offsets so kids practice light steering
    const lane = ((i % 3) - 1) * 0.85;
    stars.push({
      id: i + 1,
      s,
      x: sample.x + sample.rx * lane,
      z: sample.z + sample.rz * lane,
      collected: false,
    });
  }
  return stars;
}

function forwardTrackDist(fromS, toS, totalLength) {
  let d = toS - fromS;
  if (d < -totalLength * 0.5) d += totalLength;
  if (d > totalLength * 0.5) d -= totalLength;
  return d;
}

function buildRoadEncounters(track) {
  const L = track.totalLength;
  const at = (sMeters) => {
    const s = Math.min(L - 5, sMeters);
    return { s, sp: track.sampleAtDistance(s) };
  };
  const boostPads = [112].map((sM, i) => {
    const { s, sp } = at(sM);
    return { id: i + 1, s, x: sp.x, z: sp.z, heading: sp.heading, cooldown: 0 };
  });
  const lights = [180].map((sM, i) => {
    const { s, sp } = at(sM);
    return { id: i + 1, s, x: sp.x, z: sp.z, rx: sp.rx, rz: sp.rz, heading: sp.heading, color: 'green', timer: 0, armed: true, rewarded: false };
  });
  const puddles = [225].map((sM, i) => {
    const { s, sp } = at(sM);
    return { id: i + 1, s, x: sp.x, z: sp.z, heading: sp.heading, cooldown: 0 };
  });
  const ramps = [282].map((sM, i) => {
    const { s, sp } = at(sM);
    return { id: i + 1, s, x: sp.x, z: sp.z, heading: sp.heading, cooldown: 0 };
  });
  const ducks = [390].map((sM, i) => {
    const { s, sp } = at(sM);
    return { id: i + 1, s, x: sp.x, z: sp.z, rx: sp.rx, rz: sp.rz, heading: sp.heading, dir: 1, phase: 'idle', progress: 0, quackBoost: false, rewarded: false };
  });
  const balloons = [-2.2, 0, 2.2].map((lane, i) => {
    const { s, sp } = at(452 + (i - 1) * 1.4);
    return { id: i + 1, s, lane, x: sp.x + sp.rx * lane, z: sp.z + sp.rz * lane, heading: sp.heading, popped: false };
  });
  const helpers = [];
  return { boostPads, lights, puddles, ramps, ducks, balloons, helpers };
}

export function applyTuning(state, { wheelSize, engineTier } = {}) {
  if (wheelSize && WHEEL_TUNING[wheelSize]) state.tuning.wheelSize = wheelSize;
  if (engineTier && ENGINE_TUNING[engineTier]) state.tuning.engineTier = Number(engineTier);
  const w = WHEEL_TUNING[state.tuning.wheelSize];
  const e = ENGINE_TUNING[state.tuning.engineTier];
  state.cfg.maxSpeed = +(e.maxSpeed * w.speedMult).toFixed(2);
  state.cfg.autoCruiseSpeed = +(e.autoCruise * w.speedMult).toFixed(2);
  state.cfg.accel = +(DEFAULT_CONFIG.accel * w.accelMult).toFixed(2);
  state.cfg.offroadMaxSpeed = +Math.min(state.cfg.maxSpeed * 0.94, DEFAULT_CONFIG.offroadMaxSpeed * w.offroadMult).toFixed(2);
  state.cfg.maxSteerRate = DEFAULT_CONFIG.maxSteerRate * w.steerMult;
}

export function createSimState(track, configOverrides = {}) {
  const cfg = { ...DEFAULT_CONFIG, ...configOverrides };
  const start = track.sampleAtDistance(0);
  const guideStart = track.sampleAtDistance(cfg.guideLeadTarget);

  const state = {
    cfg,
    tuning: {
      wheelSize: 'medium',
      engineTier: 2,
    },
    time: 0,
    laps: 0,
    stars: 0,
    starCountCycle: 0, // counts 1..10 for kids counting micro-learning
    guideEnabled: true,
    autoCruise: false,
    roadStars: buildRoadStars(track, cfg.starCount),
    roadEncounters: buildRoadEncounters(track),
    events: [],
    player: {
      x: start.x,
      z: start.z,
      heading: start.heading,
      speed: 0,
      steer: 0,
      wheelSpin: 0,
      dirt: 0,
      trackS: 0,
      lateral: 0,
      onRoad: true,
      honking: false,
      halfwayPassed: false,
      boostTimer: 0,
      puddleDragTimer: 0,
      jumpY: 0,
      jumpVy: 0,
      onRamp: false,
      rampPitch: 0,
    },
    guide: {
      x: guideStart.x,
      z: guideStart.z,
      heading: guideStart.heading,
      speed: 0,
      steer: 0,
      wheelSpin: 0,
      trackS: cfg.guideLeadTarget,
      turnSignal: 'none',
      turnStrength: 0,
      blinkOn: false,
    },
    lastEvent: null,
  };
  applyTuning(state);
  return state;
}

export function stepSim(state, track, input = {}, dtRaw = 1 / 60) {
  const dt = clamp(dtRaw, 0, 0.1);
  const cfg = state.cfg;
  const p = state.player;
  const g = state.guide;
  const wheelRadius = WHEEL_TUNING[state.tuning.wheelSize]?.radius ?? 0.38;

  state.time += dt;
  state.lastEvent = null;
  if (!state.events) state.events = [];
  state.events.length = 0;
  const emit = (ev) => { state.lastEvent = ev; state.events.push(ev); };

  const rawSteer = clamp(input.steer ?? 0, -1, 1);
  const throttle = clamp(input.throttle ?? 0, 0, 1);
  const brake = clamp(input.brake ?? 0, 0, 1);
  p.honking = Boolean(input.horn);

  const steerLerp = 1 - Math.exp(-cfg.steerSmooth * dt);
  p.steer += (rawSteer - p.steer) * steerLerp;

  const prevS = p.trackS;
  const closest = track.closestPoint(p.x, p.z);
  p.lateral = closest.lateral;
  const halfRoad = track.roadWidth * 0.5;
  p.onRoad = Math.abs(p.lateral) <= halfRoad + 0.6;

  // Sparkle Fairy Elf off-road rescue (Sim FAIRY-BAL: 1.2s past |lat|>6.0m -> 1.4s glide back -> 2.5s cooldown)
  const f = p.fairy || (p.fairy = { offroadTime: 0, active: false, timer: 0, cooldown: 0 });
  let fairyPull = false;
  if (f.cooldown > 0) f.cooldown = Math.max(0, f.cooldown - dt);
  if (f.active) {
    f.timer -= dt;
    if (f.timer <= 0 || Math.abs(p.lateral) < 1.2) {
      f.active = false;
      f.timer = 0;
      f.offroadTime = 0;
      f.cooldown = 2.5;
    } else {
      fairyPull = true;
    }
  } else if (f.cooldown <= 0 && (p.boostTimer || 0) <= 0 && (p.jumpY || 0) <= 0.05 && Math.abs(p.lateral) > 6.0 && p.speed > 0.3) {
    f.offroadTime += dt;
    if (f.offroadTime >= 1.2) {
      f.active = true;
      f.timer = 1.4;
      f.offroadTime = 0;
      fairyPull = true;
      emit({ type: 'fairy_rescue_start' });
    }
  } else {
    f.offroadTime = Math.max(0, f.offroadTime - dt * 2.0);
  }

  const effThrottle = fairyPull ? Math.max(throttle, 0.4) : throttle;
  const effBrake = fairyPull ? 0 : brake;
  if ((p.boostTimer || 0) > 0) p.boostTimer = Math.max(0, p.boostTimer - dt);
  if ((p.puddleDragTimer || 0) > 0) p.puddleDragTimer = Math.max(0, p.puddleDragTimer - dt);
  let targetMax = (p.onRoad || fairyPull) ? cfg.maxSpeed : cfg.offroadMaxSpeed;
  if (p.boostTimer > 0) {
    targetMax += Math.min(4.5, cfg.maxSpeed * 0.35);
  } else if (p.puddleDragTimer > 0) {
    const dragMult = state.tuning.wheelSize === 'big' ? 0.95 : state.tuning.wheelSize === 'small' ? 0.55 : 0.75;
    targetMax *= dragMult;
  }
  if (effBrake > 0.05) {
    p.speed = Math.max(0, p.speed - cfg.brakeDecel * effBrake * dt);
  } else if (effThrottle > 0.05) {
    p.speed = Math.min(targetMax, p.speed + cfg.accel * effThrottle * dt);
  } else if (state.autoCruise) {
    const cruiseTarget = Math.min(cfg.autoCruiseSpeed, targetMax);
    if (p.speed < cruiseTarget) {
      p.speed = Math.min(cruiseTarget, p.speed + cfg.accel * 0.65 * dt);
    } else {
      p.speed = Math.max(cruiseTarget, p.speed - cfg.coastDecel * dt);
    }
  } else {
    p.speed = Math.max(0, p.speed - cfg.coastDecel * dt);
  }

  if (!p.onRoad && p.speed > cfg.offroadMaxSpeed) {
    p.speed = Math.max(cfg.offroadMaxSpeed, p.speed - 5.0 * dt);
  }

  // Phase 2 Road Play: Sim-verified 7-prop loop (Boost, Traffic Light, Mud Puddle, Jump Ramp, Ducklings, Balloons, Wave Duck)
  let yieldActive = false;
  if (state.roadEncounters) {
    const L = track.totalLength;
    const enc = state.roadEncounters;

    // 1. Boost Pad (s=112m): +35% speed (cap +4.5 m/s) for 1.8s
    for (const bp of (enc.boostPads || [])) {
      if (bp.cooldown > 0) bp.cooldown = Math.max(0, bp.cooldown - dt);
      if (bp.cooldown <= 0 && Math.hypot(p.x - bp.x, p.z - bp.z) < 3.4) {
        bp.cooldown = 3.0;
        p.boostTimer = 1.8;
        p.speed = Math.min(cfg.maxSpeed + Math.min(4.5, cfg.maxSpeed * 0.35), Math.max(p.speed + 3.2, cfg.maxSpeed * 1.25));
        emit({ type: 'boost_pad', id: bp.id });
      }
    }

    // 2. Mud Puddle (s=225m): +0.28 dirt splash + 1.0s wheel-aware drag
    for (const pd of (enc.puddles || [])) {
      if (pd.cooldown > 0) pd.cooldown = Math.max(0, pd.cooldown - dt);
      if (pd.cooldown <= 0 && Math.hypot(p.x - pd.x, p.z - pd.z) < 3.2) {
        pd.cooldown = 3.0;
        p.dirt = clamp((p.dirt || 0) + 0.28, 0, 1);
        p.puddleDragTimer = 1.0;
        emit({ type: 'mud_puddle', id: pd.id, wheelSize: state.tuning.wheelSize });
      }
    }

    // 3. Rainbow Jump Ramp (s=282m): real surface ride up prop_ramp.glb (length 5.12m, height 1.21m) + launch off top lip
    p.onRamp = false;
    for (const rm of (enc.ramps || [])) {
      if (rm.cooldown > 0) rm.cooldown = Math.max(0, rm.cooldown - dt);
      const rfx = -Math.sin(rm.heading);
      const rfz = -Math.cos(rm.heading);
      const rrx = Math.cos(rm.heading);
      const rrz = -Math.sin(rm.heading);
      const predX = p.x - Math.sin(p.heading) * p.speed * dt;
      const predZ = p.z - Math.cos(p.heading) * p.speed * dt;
      const dx = predX - rm.x;
      const dz = predZ - rm.z;
      const along = dx * rfx + dz * rfz;
      const lat = dx * rrx + dz * rrz;
      const onDeck = along >= -2.75 && along <= 2.65 && Math.abs(lat) <= 3.35;
      if (onDeck) {
        const u = clamp((along + 2.56) / 5.12, 0, 1);
        const surfaceY = 0.075 + u * 1.21;
        if ((p.jumpY || 0) <= surfaceY + 0.16) {
          p.jumpY = surfaceY;
          p.jumpVy = Math.max(0, p.speed * 0.2363);
          p.onRamp = true;
          rm.riding = true;
          // Ensure gentle momentum up the ramp so kids never stall halfway
          if (p.speed > 0.5 && p.speed < 6.2) p.speed = Math.min(6.2, p.speed + 4.0 * dt);
        }
      }
      if (rm.riding && (!onDeck || along >= 2.48)) {
        rm.riding = false;
        if (along >= 1.5 && rm.cooldown <= 0) {
          rm.cooldown = 2.5;
          p.onRamp = false;
          p.jumpY = Math.max(p.jumpY || 0, 1.28);
          p.jumpVy = clamp(Math.max(3.6, p.speed * 0.228 + 1.8), 3.6, 6.8);
          emit({ type: 'ramp_jump', id: rm.id });
        }
      }
    }

    // 4. Duckling Crossing (s=390m): Sim-verified 2-stage waddle so every speed tier (Turtle AUTO -> Cheetah Gas) stops cleanly for ~3.6-4.1s
    for (const d of (enc.ducks || [])) {
      const ahead = forwardTrackDist(closest.s, d.s, L);
      if (d.phase === 'idle' && ahead >= 4.0 && ahead <= 30.0 && p.speed > 0.5) {
        d.phase = 'crossing';
        d.progress = 0.0;
        d.quackBoost = false;
        emit({ type: 'ducks_crossing', id: d.id });
      }
      if (d.phase === 'crossing') {
        if (p.honking && ahead >= -2.0 && ahead <= 24.0 && !d.quackBoost) {
          d.quackBoost = true;
          emit({ type: 'ducks_honk_boost', id: d.id });
        }
        const baseDuck = Number.isFinite(cfg.duckWalkSpeed) ? cfg.duckWalkSpeed : 0.20;
        const duckRate = d.quackBoost ? baseDuck * 1.65 : baseDuck;
        d.progress = Math.min(1, d.progress + dt * duckRate);
        if (d.progress < 0.92 && ahead >= 0.5 && ahead <= 30.0) {
          yieldActive = true;
          const distToStop = Math.max(0, ahead - (state.guideEnabled ? 11.4 : 6.0));
          const cap = distToStop <= 0.15 ? 0 : Math.sqrt(2 * 9.0 * distToStop);
          if (p.speed > cap) p.speed = Math.min(cap, Math.max(0, p.speed - 24.0 * dt));
        }
        if (d.progress >= 1) {
          d.phase = 'cleared';
          if (!d.rewarded) {
            d.rewarded = true;
            state.stars += 1;
            state.starCountCycle = (state.starCountCycle % 10) + 1;
            emit({ type: 'ducks_cleared', id: d.id, honked: d.quackBoost, count: state.starCountCycle });
          }
        }
      }
    }

    // 5. Friendly Traffic Light (s=180m): red at 34m, only counts down 3.1s once car arrives at stop line (ahead <= 10m or speed < 1.5)
    for (const lt of (enc.lights || [])) {
      const ahead = forwardTrackDist(closest.s, lt.s, L);
      const gAheadL = state.guideEnabled ? forwardTrackDist(g.trackS, lt.s, L) : 999;
      if (lt.armed && ((ahead >= 4.0 && ahead <= 38.0 && p.speed > 0.5) || (gAheadL >= 5.2 && gAheadL <= 24.0 && (p.speed > 0.5 || g.speed > 0.5)))) {
        lt.armed = false;
        lt.color = 'red';
        lt.timer = Number.isFinite(cfg.redLightSec) ? cfg.redLightSec : 15;
        emit({ type: 'traffic_red', id: lt.id });
      }
      if (lt.color === 'red' || lt.color === 'yellow') {
        // Also count down when the player has stopped further back (e.g. braked early at "Red Light — Stop!",
        // up to ~37m before the light), otherwise the light stays red forever while the brake is held.
        const atStopLine = ahead >= 0 && ahead <= 45.0 && (ahead <= 12.5 || p.speed < 1.5);
        if (atStopLine) {
          lt.timer -= dt * (brake > 0.1 ? 1.25 : 1.0);
        }
        if (lt.color === 'red' && lt.timer <= 0.5) lt.color = 'yellow';
        if (ahead >= 0.5 && ahead <= 30.0) {
          yieldActive = true;
          const distToStop = Math.max(0, ahead - (state.guideEnabled ? 10.8 : 6.0));
          const cap = distToStop <= 0.15 ? 0 : Math.sqrt(2 * 9.0 * distToStop);
          if (p.speed > cap) p.speed = Math.min(cap, Math.max(0, p.speed - 24.0 * dt));
        }
        if (lt.timer <= 0) {
          lt.color = 'green';
          lt.timer = 0;
          if (!lt.rewarded) {
            lt.rewarded = true;
            state.stars += 1;
            state.starCountCycle = (state.starCountCycle % 10) + 1;
            p.speed = Math.max(p.speed, Math.min(cfg.maxSpeed, 7.5));
            emit({ type: 'traffic_green', id: lt.id, count: state.starCountCycle });
          }
        }
      }
    }

    // 6. Poppable Balloon Cluster (s=452m): 3.5m pop radius, +1 star each
    for (const b of (enc.balloons || [])) {
      if (b.popped) continue;
      if (Math.hypot(p.x - b.x, p.z - b.z) <= 3.5) {
        b.popped = true;
        state.stars += 1;
        state.starCountCycle = (state.starCountCycle % 10) + 1;
        emit({ type: 'balloon_pop', id: b.id, count: state.starCountCycle });
      }
    }
  }
  // Vertical jump physics (g = 14 m/s^2, Sim-verified ramp hang time) + smooth ramp/air pitch
  if (!p.onRamp && ((p.jumpY || 0) > 0 || (p.jumpVy || 0) > 0)) {
    p.jumpY = (p.jumpY || 0) + (p.jumpVy || 0) * dt;
    p.jumpVy = (p.jumpVy || 0) - 14.0 * dt;
    if (p.jumpY <= 0) {
      p.jumpY = 0;
      p.jumpVy = 0;
    }
  }
  const targetRampPitch = p.onRamp
    ? 0.232
    : ((p.jumpY || 0) > 0.04 ? clamp((p.jumpVy || 0) * 0.045, -0.20, 0.26) : 0);
  p.rampPitch = (p.rampPitch || 0) + (targetRampPitch - (p.rampPitch || 0)) * Math.min(1, dt * 14);
  p.yielding = yieldActive;

  const speedFactor = clamp(p.speed / 4.5, 0, 1);
  const playerTurn = fairyPull ? 0 : (-p.steer * cfg.maxSteerRate * speedFactor);
  let turnRate = playerTurn;

  if (state.guideEnabled && p.speed > 1.0) {
    const aim = track.sampleAtDistance(closest.s + 10.0);
    const desiredHeading = Math.atan2(-(aim.x - p.x), -(aim.z - p.z));
    const headingErr = wrapAngle(desiredHeading - p.heading);
    const halfRoad = track.roadWidth / 2;
    const edgePressure = clamp((Math.abs(closest.lateral) / halfRoad - 0.65) / 0.70, 0, 1);
    if (playerTurn * headingErr > 0) {
      // Player initiated a turn with the curve: blend into the apex so it feels effortless
      turnRate = playerTurn * 0.75 + clamp(headingErr, -1.2, 1.2) * (cfg.guideAssistStrength * 0.95);
    } else {
      const activeYield = 1 - clamp(Math.abs(p.steer), 0, 1) * (cfg.activeSteerYield ?? 0.85);
      const assistScale = cfg.guideAssistStrength * activeYield * (0.35 + edgePressure * 1.10);
      turnRate = playerTurn + clamp(headingErr, -1.2, 1.2) * assistScale;
    }
  }
  let turnDelta = turnRate * dt;

  const trackErr = wrapAngle(closest.heading - p.heading);
  if (Math.abs(trackErr) > Math.PI * 0.48) {
    // Gently auto-right cars facing backwards so toddlers never get stuck going the wrong way
    turnDelta += Math.sign(trackErr) * 3.8 * dt;
  }
  p.heading = wrapAngle(p.heading + turnDelta);

  const fx = -Math.sin(p.heading);
  const fz = -Math.cos(p.heading);
  p.x += fx * p.speed * dt;
  p.z += fz * p.speed * dt;
  p.wheelSpin += (p.speed / wheelRadius) * dt;
  if (p.speed > 0.5) {
    const dirtRate = p.offroad ? (cfg.offRoadDirtRate ?? 0.045) : (cfg.onRoadDirtRate ?? 0.012);
    p.dirt = clamp((p.dirt || 0) + dirtRate * dt, 0, 1);
  }

  if (fairyPull) {
    const cur = track.closestPoint(p.x, p.z);
    const nextLat = cur.lateral * Math.exp(-2.8 * dt);
    p.x = cur.x + cur.rx * nextLat;
    p.z = cur.z + cur.rz * nextLat;
    const alignErr = wrapAngle(cur.heading - p.heading);
    p.heading = wrapAngle(p.heading + alignErr * Math.min(1, 5.5 * dt));
    if (p.speed < 4.5) p.speed = Math.min(4.5, p.speed + 4.0 * dt);
  }
  const after = track.closestPoint(p.x, p.z);
  if (Math.abs(after.lateral) > cfg.roadGuardHalfWidth) {
    const clampedLat = Math.sign(after.lateral) * cfg.roadGuardHalfWidth;
    p.x = after.x + after.rx * clampedLat;
    p.z = after.z + after.rz * clampedLat;
    const alignErr = wrapAngle(after.heading - p.heading);
    p.heading = wrapAngle(p.heading + alignErr * Math.min(1, 3.0 * dt));
    p.lateral = clampedLat;
  } else {
    p.lateral = after.lateral;
  }
  p.trackS = after.s;

  // Collectible road stars (1..10 counting micro-learning)
  const r2 = cfg.starCollectRadius * cfg.starCollectRadius;
  for (const st of state.roadStars) {
    if (st.collected) continue;
    const dx = p.x - st.x;
    const dz = p.z - st.z;
    if (dx * dx + dz * dz <= r2) {
      st.collected = true;
      state.stars += 1;
      state.starCountCycle = (state.starCountCycle % 10) + 1;
      emit({ type: 'star_collected', count: state.starCountCycle });
      break;
    }
  }

  // Mid-lap checkpoint prevents fake laps from rocking across s = 0
  if (p.trackS > track.totalLength * 0.35 && p.trackS < track.totalLength * 0.70) {
    p.halfwayPassed = true;
  }
  if (p.halfwayPassed && prevS > track.totalLength * 0.75 && p.trackS < track.totalLength * 0.25) {
    p.halfwayPassed = false;
    state.laps += 1;
    state.stars += 3;
    for (const st of state.roadStars) st.collected = false;
    if (state.roadEncounters) {
      for (const d of state.roadEncounters.ducks) { d.phase = 'idle'; d.progress = 0; d.quackBoost = false; d.rewarded = false; }
      for (const lt of state.roadEncounters.lights) { lt.color = 'green'; lt.timer = 0; lt.armed = true; lt.rewarded = false; }
      for (const b of (state.roadEncounters.balloons || [])) { b.popped = false; }
    }
    emit({ type: 'lap_complete', laps: state.laps });
  }

  // Guide Car adaptive pacing + turn indicator lookahead
  let leadDist = g.trackS - p.trackS;
  if (leadDist < -track.totalLength * 0.5) leadDist += track.totalLength;
  if (leadDist > track.totalLength * 0.5) leadDist -= track.totalLength;

  if (state.guideEnabled) {
    let targetGuideSpeed = p.speed;
    if (leadDist < cfg.guideLeadTarget) {
      const gap = cfg.guideLeadTarget - leadDist;
      targetGuideSpeed = Math.max(p.speed + gap * 1.1, 4.5);
    } else if (leadDist > cfg.guideMaxLead) {
      targetGuideSpeed = 0;
    } else {
      targetGuideSpeed = Math.max(0, p.speed + (cfg.guideLeadTarget - leadDist) * 0.5);
    }
    // Leading Guide Car also obeys Red/Yellow Traffic Lights and Crossing Ducklings!
    let guideYielding = false;
    let guideStopS = null;
    const gEnc = state.roadEncounters;
    const gFwd = (a, b) => ((b - a) % track.totalLength + track.totalLength) % track.totalLength;
    if (gEnc) {
      for (const lt of gEnc.lights) {
        const gAhead = gFwd(g.trackS, lt.s);
        if ((lt.color === 'red' || lt.color === 'yellow') && gAhead >= 0.0 && gAhead <= 28.0) {
          const stopOffset = 5.2;
          const distToStop = Math.max(0, gAhead - stopOffset);
          const cap = distToStop <= 0.25 ? 0 : Math.sqrt(2 * 12.0 * distToStop);
          targetGuideSpeed = Math.min(targetGuideSpeed, cap);
          guideYielding = true;
          guideStopS = track.wrapS(lt.s - stopOffset);
        }
      }
      for (const d of gEnc.ducks) {
        const gAhead = gFwd(g.trackS, d.s);
        if (d.phase === 'crossing' && d.progress < 0.92 && gAhead >= 0.0 && gAhead <= 28.0) {
          const stopOffset = 5.8;
          const distToStop = Math.max(0, gAhead - stopOffset);
          const cap = distToStop <= 0.25 ? 0 : Math.sqrt(2 * 12.0 * distToStop);
          targetGuideSpeed = Math.min(targetGuideSpeed, cap);
          guideYielding = true;
          guideStopS = track.wrapS(d.s - stopOffset);
        }
      }
    }
    g.yielding = guideYielding;
    targetGuideSpeed = clamp(targetGuideSpeed, 0, cfg.maxSpeed * 1.15);
    if (guideYielding && g.speed > targetGuideSpeed) {
      g.speed = Math.max(targetGuideSpeed, g.speed - 28.0 * dt);
    } else {
      g.speed += (targetGuideSpeed - g.speed) * (1 - Math.exp(-5.0 * dt));
    }
    if (guideYielding && targetGuideSpeed === 0 && g.speed < 0.25) g.speed = 0;
    g.trackS = track.wrapS(g.trackS + g.speed * dt);
    if (guideStopS !== null) {
      const past = gFwd(guideStopS, g.trackS);
      if (past < 4.0) { g.trackS = guideStopS; g.speed = 0; }
    }
  } else {
    g.speed = 0;
  }

  const gs = track.sampleAtDistance(g.trackS);
  g.x = gs.x;
  g.z = gs.z;
  g.heading = gs.heading;
  g.wheelSpin += (g.speed / 0.36) * dt;

  const aheadTurn = track.lookaheadTurn(g.trackS, 4, 18);
  const absTurn = Math.abs(aheadTurn);
  if (state.guideEnabled && absTurn >= cfg.guideTurnThreshold) {
    g.turnSignal = aheadTurn > 0 ? 'left' : 'right';
    g.turnStrength = clamp((absTurn - cfg.guideTurnThreshold) / 0.75, 0.25, 1);
    g.steer = clamp(-aheadTurn * 0.9, -1, 1);
  } else {
    g.turnSignal = 'none';
    g.turnStrength = 0;
    g.steer = 0;
  }

  g.blinkOn = g.turnSignal !== 'none' && Math.floor(state.time * 4) % 2 === 0;
  return state;
}

export function setPlayerDirt(sim, value) {
  sim.player.dirt = clamp(Number(value) || 0, 0, 1);
}
