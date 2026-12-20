// Pure deterministic simulation for the 3D Kids Car Game (ages 3-6).
// Zero Three.js dependency — ready for unit tests and @Sim headless sweeps.

export const WHEEL_TUNING = {
  small:  { radius: 0.30, roadSpeedMult: 1.16, accelMult: 1.22, offroadMult: 0.72, mudMult: 0.62, steerMult: 1.10, label: 'Racing Wheels', steam: 'Smooth racing wheels zip fastest on paved roads!' },
  medium: { radius: 0.38, roadSpeedMult: 1.00, accelMult: 1.00, offroadMult: 1.00, mudMult: 0.80, steerMult: 1.00, label: 'All-Round Wheels', steam: 'Balanced wheels feel smooth on road and grass!' },
  big:    { radius: 0.48, roadSpeedMult: 0.90, accelMult: 0.94, offroadMult: 1.48, mudMult: 0.96, steerMult: 0.94, label: 'Monster Wheels', steam: 'Big monster wheels plow right through grass and mud!' },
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

export function applyTuning(state, { wheelSize, engineTier } = {}) {
  if (wheelSize && WHEEL_TUNING[wheelSize]) state.tuning.wheelSize = wheelSize;
  if (engineTier && ENGINE_TUNING[engineTier]) state.tuning.engineTier = Number(engineTier);
  const w = WHEEL_TUNING[state.tuning.wheelSize];
  const e = ENGINE_TUNING[state.tuning.engineTier];
  state.cfg.maxSpeed = +(e.maxSpeed * w.roadSpeedMult).toFixed(2);
  state.cfg.autoCruiseSpeed = +(e.autoCruise * w.roadSpeedMult).toFixed(2);
  state.cfg.accel = +(DEFAULT_CONFIG.accel * w.accelMult).toFixed(2);
  state.cfg.offroadMaxSpeed = +Math.min(state.cfg.maxSpeed, DEFAULT_CONFIG.offroadMaxSpeed * w.offroadMult).toFixed(2);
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
  } else if (f.cooldown <= 0 && Math.abs(p.lateral) > 6.0 && p.speed > 0.3) {
    f.offroadTime += dt;
    if (f.offroadTime >= 1.2) {
      f.active = true;
      f.timer = 1.4;
      f.offroadTime = 0;
      fairyPull = true;
      state.lastEvent = { type: 'fairy_rescue_start' };
    }
  } else {
    f.offroadTime = Math.max(0, f.offroadTime - dt * 2.0);
  }

  const effThrottle = fairyPull ? Math.max(throttle, 0.4) : throttle;
  const effBrake = fairyPull ? 0 : brake;
  const targetMax = (p.onRoad || fairyPull) ? cfg.maxSpeed : cfg.offroadMaxSpeed;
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
      state.lastEvent = { type: 'star_collected', count: state.starCountCycle };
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
    state.lastEvent = { type: 'lap_complete', laps: state.laps };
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
    targetGuideSpeed = clamp(targetGuideSpeed, 0, cfg.maxSpeed * 1.15);
    g.speed += (targetGuideSpeed - g.speed) * (1 - Math.exp(-5.0 * dt));
    g.trackS = track.wrapS(g.trackS + g.speed * dt);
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
