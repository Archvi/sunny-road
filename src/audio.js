// Real CC0 sample-based Web Audio soundscape + procedural tire/road/cornering audio.
// Sound starts ON on first user tap (muted = false); parents can mute anytime via 🔊.

const AUDIO_BASE = new URL('../art/audio/', import.meta.url);

const CLIP_FILES = {
  engineLow:  'engine_idle.mp3?v=70',
  engineHigh: 'engine_loop.mp3?v=70',
  horn:    'horn.mp3',
  brake:   'brake.mp3?v=70',
  bgm:     'bgm_ukulele.mp3',
  birds:   'amb_birds.mp3',
  waves:   'amb_waves.mp3',
  star:    'star.mp3',
  fairy:   'fairy.mp3',
  bubble:  'bubble.mp3',
  brush:   'brush.mp3',
  wrench:  'wrench.mp3',
  pop:     'pop.mp3',
};

export function createAudio() {
  let ctx = null;
  let muted = false;
  let currentTheme = 'countryside';
  let loadStarted = false;
  let iosUnlocked = false;

  const buffers = new Map();

  let masterGain = null;
  let sfxBus = null;
  let musicBus = null;
  let sfxEnabled = true;
  let musicEnabled = true;
  let engineSrc = null;
  let engineGain = null;
  // Real CC0 dual-layer sports car engine (Maserati GranTurismo Ferrari V8 Sport Mode, low + high RPM)
  let sportLowSrc = null, sportLowGain = null, sportLowFilter = null;
  let sportHighSrc = null, sportHighGain = null;
  // Continuous brake pad friction + light sporty brake squeal while decelerating
  let brakePadSrc = null, brakePadFilter = null, brakePadGain = null;
  let brakeSquealSrc = null, brakeSquealFilter = null, brakeSquealGain = null;
  let wasBrakingHard = false;
  const GEAR_TABLES = {
    4: [0, 4.2, 8.4, 13.5, 20.0],
    5: [0, 3.2, 6.2, 9.5, 13.5, 20.0],
    6: [0, 2.8, 5.4, 8.2, 11.4, 15.4, 20.0],
    8: [0, 2.6, 5.1, 7.6, 10.1, 12.6, 15.0, 17.2, 20.0],
  };
  const ENGINE_TUNING_DEFAULTS = { engineGain: 1.0, highRateMin: 0.80, highRateMax: 1.40, shiftCutMs: 0, popGain: 0.08, gearCount: 5 };
  const ENGINE_TUNING_RANGES = { engineGain: [0.2, 2.0], highRateMin: [0.4, 1.0], highRateMax: [1.0, 2.4], shiftCutMs: [0, 250], popGain: [0, 0.6] };
  const engineTuning = { ...ENGINE_TUNING_DEFAULTS };
  let GEAR_BOUNDS = GEAR_TABLES[engineTuning.gearCount];
  let lastHighRate = engineTuning.highRateMin;
  let lastSpeed = 0;
  let launchTestStart = -1;
  let lastUpdateTime = 0;
  let resumeHooksInstalled = false;
  let currentGear = 1;
  let smoothedRpm = 950;
  let shiftDipUntil = 0;
  let downshiftBlipUntil = 0;

  // Procedural tire rolling + off-road grass/gravel + cornering tire scuff
  let tireNoiseBuf = null;
  let tireRollSrc = null;
  let tireRollFilter = null;
  let tireRollGain = null;
  let tireOffroadSrc = null;
  let tireOffroadFilter = null;
  let tireOffroadGain = null;
  let tireScuffSrc = null;
  let tireScuffFilter = null;
  let tireScuffGain = null;

  let bgmSrc = null;
  let bgmGain = null;
  let birdsSrc = null;
  let birdsGain = null;
  let wavesSrc = null;
  let wavesGain = null;

  let revBoostUntil = 0;
  let wasAirborne = false;

  let pausedForBackground = false;

  function pauseForBackground() {
    pausedForBackground = true;
    if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {});
    try {
      const synth = window.speechSynthesis;
      if (synth && (synth.speaking || synth.pending)) synth.pause();
    } catch {}
  }

  function resumeAudio() {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    const wasBackground = pausedForBackground;
    pausedForBackground = false;
    if (wasBackground) {
      try { window.speechSynthesis && window.speechSynthesis.resume(); } catch {}
    }
    if (!ctx || muted) return;
    if (ctx.state !== 'running' && ctx.state !== 'closed') {
      ctx.resume().catch(() => {});
    }
  }

  function installResumeHooks() {
    if (resumeHooksInstalled || typeof document === 'undefined' || typeof window === 'undefined') return;
    resumeHooksInstalled = true;
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') pauseForBackground();
      else resumeAudio();
    });
    window.addEventListener('pagehide', pauseForBackground);
    window.addEventListener('pageshow', resumeAudio);
    window.addEventListener('focus', resumeAudio);
    // iOS Safari may refuse resume() outside a user gesture after backgrounding
    window.addEventListener('pointerdown', resumeAudio, { capture: true, passive: true });
    window.addEventListener('touchend', resumeAudio, { capture: true, passive: true });
  }

  function ensureContext() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      masterGain = ctx.createGain();
      masterGain.gain.value = muted ? 0 : 0.92;
      masterGain.connect(ctx.destination);
      // v63 Parent Gate: separate Music / SFX buses under the master mute.
      try { if (typeof navigator !== 'undefined' && navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
      sfxBus = ctx.createGain();
      sfxBus.gain.value = sfxEnabled ? 1 : 0;
      sfxBus.connect(masterGain);
      musicBus = ctx.createGain();
      musicBus.gain.value = musicEnabled ? 1 : 0;
      musicBus.connect(masterGain);
    }
    if (ctx.state !== 'running' && ctx.state !== 'closed') {
      ctx.resume().catch(() => {});
    }
    if (!ctx.onstatechange) {
      ctx.onstatechange = () => {
        if (document.visibilityState === 'visible' && !pausedForBackground) resumeAudio();
        if (document.visibilityState === 'hidden' && ctx && ctx.state === 'running') ctx.suspend().catch(() => {});
      };
    }
    installResumeHooks();
    // iOS Safari requires a synchronous 1-sample start inside a user gesture to unlock Web Audio reliably
    if (!iosUnlocked && ctx) {
      try {
        const silent = ctx.createBuffer(1, 1, 22050);
        const s = ctx.createBufferSource();
        s.buffer = silent;
        s.connect(ctx.destination);
        s.start(0);
        iosUnlocked = true;
      } catch {}
    }
    startSynthEngineAndTires();
    if (!loadStarted) {
      loadStarted = true;
      preloadAll();
    }
    return ctx;
  }

  function createTireNoiseBuffer(ac) {
    const len = ac.sampleRate * 2;
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const data = buf.getChannelData(0);
    // Pink-ish road noise with gentle periodic tread modulation
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      const pink = (b0 + b1 + b2 + white * 0.09) * 1.6;
      data[i] = Math.max(-1, Math.min(1, pink));
    }
    return buf;
  }

  function startSynthEngineAndTires() {
    if (!ctx || !masterGain) return;
    // 1. Continuous brake pad friction + light sporty squeal (active only when braking while moving)
    if (!tireNoiseBuf) {
      tireNoiseBuf = createTireNoiseBuffer(ctx);
    }
    if (!brakePadSrc) {
      brakePadSrc = ctx.createBufferSource();
      brakePadSrc.buffer = tireNoiseBuf;
      brakePadSrc.loop = true;
      brakePadFilter = ctx.createBiquadFilter();
      brakePadFilter.type = 'bandpass';
      brakePadFilter.frequency.value = 1100;
      brakePadFilter.Q.value = 1.4;
      brakePadGain = ctx.createGain();
      brakePadGain.gain.value = 0.0;
      brakePadSrc.connect(brakePadFilter).connect(brakePadGain).connect(sfxBus);
      brakePadSrc.start();
    }
    if (!brakeSquealSrc) {
      brakeSquealSrc = ctx.createBufferSource();
      brakeSquealSrc.buffer = tireNoiseBuf;
      brakeSquealSrc.loop = true;
      brakeSquealFilter = ctx.createBiquadFilter();
      brakeSquealFilter.type = 'bandpass';
      brakeSquealFilter.frequency.value = 2350;
      brakeSquealFilter.Q.value = 9.5;
      brakeSquealGain = ctx.createGain();
      brakeSquealGain.gain.value = 0.0;
      brakeSquealSrc.connect(brakeSquealFilter).connect(brakeSquealGain).connect(sfxBus);
      brakeSquealSrc.start();
    }
    // 2. Tire road roll, off-road gravel/grass rumble, and cornering scuff
    if (!tireNoiseBuf) {
      tireNoiseBuf = createTireNoiseBuffer(ctx);
    }
    if (!tireRollSrc) {
      tireRollSrc = ctx.createBufferSource();
      tireRollSrc.buffer = tireNoiseBuf;
      tireRollSrc.loop = true;
      tireRollFilter = ctx.createBiquadFilter();
      tireRollFilter.type = 'bandpass';
      tireRollFilter.frequency.value = 340;
      tireRollFilter.Q.value = 0.85;
      tireRollGain = ctx.createGain();
      tireRollGain.gain.value = 0.0;
      tireRollSrc.connect(tireRollFilter).connect(tireRollGain).connect(sfxBus);
      tireRollSrc.start();
    }
    if (!tireOffroadSrc) {
      tireOffroadSrc = ctx.createBufferSource();
      tireOffroadSrc.buffer = tireNoiseBuf;
      tireOffroadSrc.loop = true;
      tireOffroadFilter = ctx.createBiquadFilter();
      tireOffroadFilter.type = 'lowpass';
      tireOffroadFilter.frequency.value = 240;
      tireOffroadFilter.Q.value = 1.6;
      tireOffroadGain = ctx.createGain();
      tireOffroadGain.gain.value = 0.0;
      tireOffroadSrc.connect(tireOffroadFilter).connect(tireOffroadGain).connect(sfxBus);
      tireOffroadSrc.start();
    }
    if (!tireScuffSrc) {
      tireScuffSrc = ctx.createBufferSource();
      tireScuffSrc.buffer = tireNoiseBuf;
      tireScuffSrc.loop = true;
      tireScuffFilter = ctx.createBiquadFilter();
      tireScuffFilter.type = 'bandpass';
      tireScuffFilter.frequency.value = 1280;
      tireScuffFilter.Q.value = 4.2;
      tireScuffGain = ctx.createGain();
      tireScuffGain.gain.value = 0.0;
      tireScuffSrc.connect(tireScuffFilter).connect(tireScuffGain).connect(sfxBus);
      tireScuffSrc.start();
    }
  }

  async function preloadAll() {
    const entries = Object.entries(CLIP_FILES);
    await Promise.all(entries.map(async ([key, file]) => {
      try {
        const url = new URL(file, AUDIO_BASE).href;
        const res = await fetch(url);
        if (!res.ok) return;
        const arr = await res.arrayBuffer();
        if (!ctx) return;
        const buf = await ctx.decodeAudioData(arr);
        buffers.set(key, buf);
        if (key === 'engineLow' || key === 'engineHigh') startEngineLoop();
        if (key === 'bgm') startBgmLoop();
        if (key === 'birds' || key === 'waves') startAmbienceLoops();
      } catch {
        // Ignore single clip load failure so the rest of the game audio keeps working
      }
    }));
  }

  function startEngineLoop() {
    if (!ctx || !masterGain) return;
    if (!sportLowSrc && buffers.has('engineLow')) {
      sportLowFilter = ctx.createBiquadFilter();
      sportLowFilter.type = 'lowpass';
      sportLowFilter.frequency.value = 2200;
      sportLowGain = ctx.createGain();
      sportLowGain.gain.value = 0.0;
      sportLowSrc = ctx.createBufferSource();
      const lowBuf = buffers.get('engineLow');
      sportLowSrc.buffer = lowBuf;
      sportLowSrc.loop = true;
      sportLowSrc.playbackRate.value = 0.90;
      sportLowSrc.connect(sportLowFilter).connect(sportLowGain).connect(sfxBus);
      sportLowSrc.start();
    }
    if (!sportHighSrc && buffers.has('engineHigh')) {
      sportHighGain = ctx.createGain();
      sportHighGain.gain.value = 0.0;
      sportHighSrc = ctx.createBufferSource();
      const highBuf = buffers.get('engineHigh');
      sportHighSrc.buffer = highBuf;
      sportHighSrc.loop = true;
      sportHighSrc.playbackRate.value = 0.78;
      sportHighSrc.connect(sportHighGain).connect(sfxBus);
      sportHighSrc.start();
    }
  }

  function startBgmLoop() {
    if (!ctx || !masterGain || bgmSrc || !buffers.has('bgm')) return;
    bgmGain = ctx.createGain();
    bgmGain.gain.value = 0.11;
    bgmSrc = ctx.createBufferSource();
    bgmSrc.buffer = buffers.get('bgm');
    bgmSrc.loop = true;
    bgmSrc.connect(bgmGain).connect(musicBus);
    bgmSrc.start();
  }

  function startAmbienceLoops() {
    if (!ctx || !masterGain) return;
    if (!birdsSrc && buffers.has('birds')) {
      birdsGain = ctx.createGain();
      birdsGain.gain.value = 0.0;
      birdsSrc = ctx.createBufferSource();
      birdsSrc.buffer = buffers.get('birds');
      birdsSrc.loop = true;
      birdsSrc.connect(birdsGain).connect(musicBus);
      birdsSrc.start();
    }
    if (!wavesSrc && buffers.has('waves')) {
      wavesGain = ctx.createGain();
      wavesGain.gain.value = 0.0;
      wavesSrc = ctx.createBufferSource();
      wavesSrc.buffer = buffers.get('waves');
      wavesSrc.loop = true;
      wavesSrc.connect(wavesGain).connect(musicBus);
      wavesSrc.start();
    }
    applyThemeAmbience();
  }

  function applyThemeAmbience() {
    if (!ctx) return;
    const now = ctx.currentTime;
    const wavesTarget = currentTheme === 'beach' ? 0.15 : 0.0;
    const birdsTarget =
      currentTheme === 'beach' ? 0.04 :
      currentTheme === 'city' ? 0.04 :
      0.11;
    if (wavesGain) wavesGain.gain.setTargetAtTime(wavesTarget, now, 0.35);
    if (birdsGain) birdsGain.gain.setTargetAtTime(birdsTarget, now, 0.35);
  }

  function playSample(key, { gain = 0.5, rate = 1.0, delay = 0 } = {}) {
    if (muted || !sfxEnabled) return;
    const ac = ensureContext();
    if (!ac || !masterGain) return;
    const buf = buffers.get(key);
    if (!buf) return;
    const now = ac.currentTime + delay;
    const src = ac.createBufferSource();
    const g = ac.createGain();
    src.buffer = buf;
    src.playbackRate.setValueAtTime(Math.max(0.5, Math.min(2.2, rate)), now);
    g.gain.setValueAtTime(gain, now);
    src.connect(g).connect(sfxBus);
    src.start(now);
  }

  function unlock() {
    ensureContext();
  }

  function setMuted(m) {
    muted = Boolean(m);
    if (!muted) ensureContext();
    if (ctx && masterGain) {
      masterGain.gain.setTargetAtTime(muted ? 0 : 0.92, ctx.currentTime, 0.06);
    }
  }

  function setTheme(theme) {
    currentTheme = theme || 'countryside';
    applyThemeAmbience();
  }

  function playGearShiftPop(gear) {
    if (muted || !ctx || !masterGain) return;
    const now = ctx.currentTime;
    // Tight Porsche PDK upshift exhaust burble (warm low-mid, subtle)
    const o = ctx.createOscillator();
    const f = ctx.createBiquadFilter();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(165 + gear * 12, now);
    o.frequency.exponentialRampToValueAtTime(72, now + 0.075);
    f.type = 'lowpass';
    f.frequency.value = 520;
    g.gain.setValueAtTime(Math.max(0.0001, engineTuning.popGain), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    o.connect(f).connect(g).connect(sfxBus);
    o.start(now);
    o.stop(now + 0.085);
  }

  function updateDriving(speed, offroad, throttle = 0, brake = 0, steer = 0, jumpY = 0, paused = false) {
    if (!ctx) return;
    // Debug launch test: simulated 0 -> 18 m/s sweep and back to idle over 5 s
    if (launchTestStart >= 0) {
      const t = ctx.currentTime - launchTestStart;
      if (t >= 5) launchTestStart = -1;
      else {
        speed = t < 3.2 ? 18 * (t / 3.2) : 18 * (1 - (t - 3.2) / 1.8);
        throttle = t < 3.2 ? 1 : 0;
        brake = t < 3.2 ? 0 : 0.6;
        paused = false;
      }
    }
    if ((!sportLowSrc && buffers.has('engineLow')) || (!sportHighSrc && buffers.has('engineHigh'))) startEngineLoop();
    if (!tireRollSrc) startSynthEngineAndTires();

    const now = ctx.currentTime;
    const absSpeed = Math.max(0, speed || 0);
    const sp = Math.max(0, Math.min(1, absSpeed / 16));
    const thr = Math.max(0, Math.min(1, throttle || 0));
    const brk = Math.max(0, Math.min(1, brake || 0));
    const absSteer = Math.min(1, Math.abs(steer || 0));
    const airborne = (jumpY || 0) > 0.14;
    const revBoost = now < revBoostUntil ? 0.20 : 0;

    // Tiny tire-touchdown thump when landing from a Rainbow Jump!
    if (wasAirborne && !airborne && !muted && !paused) {
      playSample('pop', { gain: 0.26, rate: 0.65 });
    }
    wasAirborne = airborne;

    // Porsche 8-speed PDK transmission: smooth rev sweep per gear (950 RPM idle -> 3,100..8,200 RPM)
    let nextGear = currentGear;
    let upshifted = false;
    const gearCount = engineTuning.gearCount;
    if (currentGear > gearCount) currentGear = gearCount;
    while (nextGear < gearCount && absSpeed > GEAR_BOUNDS[nextGear] + 0.22) nextGear++;
    while (nextGear > 1 && absSpeed < GEAR_BOUNDS[nextGear - 1] - 0.45) nextGear--;
    if (nextGear !== currentGear) {
      if (nextGear > currentGear && !paused && absSpeed > 1.8) {
        shiftDipUntil = now + engineTuning.shiftCutMs / 1000;
        playGearShiftPop(nextGear);
        upshifted = true;
      } else if (nextGear < currentGear && !paused && absSpeed > 2.0) {
        downshiftBlipUntil = now + 0.085;
      }
      currentGear = nextGear;
    }
    const dtAudio = lastUpdateTime > 0 ? Math.max(0.001, Math.min(0.1, now - lastUpdateTime)) : 0.016;
    lastUpdateTime = now;
    const blipRpm = now < downshiftBlipUntil ? 450 : 0;
    const shifting = engineTuning.shiftCutMs > 0 && now < shiftDipUntil;
    const shiftCut = shifting ? 0.70 : 1.0;
    const gainTau = shifting ? 0.015 : 0.03;

    // Continuous speed-driven RPM curve so the reference sports rev loop sweeps smoothly without sawtooth dropouts
    const speedNorm = Math.max(0, Math.min(1, absSpeed / 18.0));
    const targetRpm = absSpeed < 0.25
      ? (950 + thr * 1450 + revBoost * 2400)
      : (1600 + speedNorm * 6600 + thr * 380 + revBoost * 1100 + blipRpm - brk * 300);
    // Time-based flywheel smoothing (consistent across 30/60/120 Hz displays)
    const alpha = 1 - Math.exp(-dtAudio / 0.04);
    smoothedRpm += (Math.max(900, Math.min(8600, targetRpm)) - smoothedRpm) * alpha;
    const rpmNorm = Math.max(0, Math.min(1, (smoothedRpm - 950) / 7250));
    // Standstill idle fades out smoothly by ~3.2 m/s while engine_loop carries driving from low speed
    const idleMix = Math.max(0, 1 - absSpeed / 3.2);
    const driveMix = Math.max(0, Math.min(1, (absSpeed - 0.15) / 1.4 + thr * 0.35 + revBoost * 0.5));

    // 1. Real CC0 dual-layer sports car engine (idle at standstill -> reference rev loop primary while driving)
    if (sportLowSrc && sportLowGain && sportLowFilter) {
      const lowRate = 0.90 + rpmNorm * 0.55;
      const lowGain = (muted || paused)
        ? 0.0
        : (0.18 + thr * 0.06 + revBoost * 0.08) * idleMix * shiftCut * engineTuning.engineGain;
      sportLowSrc.playbackRate.setTargetAtTime(Math.max(0.75, Math.min(1.65, lowRate)), now, 0.015);
      sportLowFilter.frequency.setTargetAtTime(1400 + rpmNorm * 2400 + thr * 600, now, 0.04);
      sportLowGain.gain.setTargetAtTime(lowGain, now, gainTau);
    }
    if (sportHighSrc && sportHighGain) {
      const highRate = engineTuning.highRateMin + rpmNorm * (engineTuning.highRateMax - engineTuning.highRateMin);
      lastHighRate = highRate;
      lastSpeed = absSpeed;
      const highGain = (muted || paused)
        ? 0.0
        : (0.16 + 0.22 * rpmNorm + thr * 0.07 + revBoost * 0.10) * driveMix * shiftCut * engineTuning.engineGain;
      sportHighSrc.playbackRate.setTargetAtTime(Math.max(0.45, Math.min(2.20, highRate)), now, 0.015);
      sportHighGain.gain.setTargetAtTime(highGain, now, gainTau);
    }

    // 2. Tactile brake sound (continuous pad friction + light sporty squeal while braking & moving)
    const brakingMoving = !muted && !paused && !airborne && brk > 0.15 && absSpeed > 0.45;
    if (brakingMoving && !wasBrakingHard && absSpeed > 2.2) {
      playSample('brake', { gain: 0.34, rate: 0.92 + sp * 0.22 });
    }
    wasBrakingHard = brakingMoving;
    if (brakePadFilter && brakePadGain && brakeSquealFilter && brakeSquealGain) {
      const brakeIntensity = brakingMoving ? brk * Math.min(1, absSpeed / 7.5) : 0;
      brakePadFilter.frequency.setTargetAtTime(850 + sp * 700, now, 0.05);
      brakePadGain.gain.setTargetAtTime(brakeIntensity * 0.22, now, 0.045);
      brakeSquealFilter.frequency.setTargetAtTime(2150 + sp * 520, now, 0.05);
      brakeSquealGain.gain.setTargetAtTime(brakeIntensity * (absSpeed > 2.0 ? 0.085 : 0.03), now, 0.045);
    }

    // 3. Asphalt tire rolling sound (scales smoothly with wheel speed; silent when parked or airborne)
    if (tireRollFilter && tireRollGain) {
      const rollGain = (muted || paused || airborne || absSpeed < 0.4)
        ? 0.0
        : (0.04 + sp * 0.22) * (offroad ? 0.55 : 1.0);
      tireRollFilter.frequency.setTargetAtTime(260 + sp * 480, now, 0.08);
      tireRollGain.gain.setTargetAtTime(rollGain, now, 0.07);
    }

    // 4. Off-road grass/gravel tire rumble
    if (tireOffroadFilter && tireOffroadGain) {
      const offGain = (muted || paused || airborne || !offroad || absSpeed < 0.4)
        ? 0.0
        : (0.09 + sp * 0.24);
      tireOffroadFilter.frequency.setTargetAtTime(180 + sp * 220, now, 0.08);
      tireOffroadGain.gain.setTargetAtTime(offGain, now, 0.07);
    }

    // 5. Cornering tire scuff/chirp when turning sharply at speed on road
    if (tireScuffFilter && tireScuffGain) {
      const cornerIntensity = (!airborne && !offroad && absSpeed > 4.5 && absSteer > 0.35)
        ? Math.min(1, (absSteer - 0.35) / 0.65) * Math.min(1, (absSpeed - 4.5) / 9.0)
        : 0;
      const scuffGain = (muted || paused) ? 0.0 : cornerIntensity * 0.14;
      tireScuffFilter.frequency.setTargetAtTime(1150 + sp * 380, now, 0.06);
      tireScuffGain.gain.setTargetAtTime(scuffGain, now, 0.06);
    }
  }

  // === v61 Wave 2A/2C: playful fuel boing, glug-glug bubbles, sticker pop ===
  function playFuelBoing() {
    if (muted) return;
    const ac = ensureContext();
    if (!ac || !masterGain) return;
    const t0 = ac.currentTime + 0.01;
    const o = ac.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(330, t0);
    o.frequency.exponentialRampToValueAtTime(180, t0 + 0.12);
    o.frequency.exponentialRampToValueAtTime(260, t0 + 0.26);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.28, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.32);
    o.connect(g).connect(sfxBus);
    o.start(t0); o.stop(t0 + 0.34);
  }
  function playFuelGlug(level = 0) {
    if (muted) return;
    const ac = ensureContext();
    if (!ac || !masterGain) return;
    const t0 = ac.currentTime + 0.005;
    const base = 220 + Math.max(0, Math.min(1, level)) * 260;
    for (let i = 0; i < 2; i++) {
      const t = t0 + i * 0.09;
      const o = ac.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(base * (i ? 1.12 : 1), t);
      o.frequency.exponentialRampToValueAtTime(base * (i ? 1.7 : 1.5), t + 0.07);
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.22, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.085);
      o.connect(g).connect(sfxBus);
      o.start(t); o.stop(t + 0.09);
    }
  }
  function playStickerPop() {
    playSample('pop', { gain: 0.6, rate: 1.35 });
    if (muted) return;
    const ac = ensureContext();
    if (!ac || !masterGain) return;
    const t0 = ac.currentTime + 0.03;
    [1320, 1760, 2200].forEach((f, i) => {
      const t = t0 + i * 0.05;
      const o = ac.createOscillator();
      o.type = 'triangle';
      o.frequency.setValueAtTime(f, t);
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.12, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      o.connect(g).connect(sfxBus);
      o.start(t); o.stop(t + 0.18);
    });
  }

  // === v60 Wave 2B: Horn & Sound Studio — 4 synthesized kid-friendly horns ===
  const HORN_STYLES = ['duck', 'rev', 'giggle', 'yawn', 'party']; // 'party' = v63 bonus Turbo Party Horn
  let hornStyle = null; // null = classic horn sample (nothing equipped yet)
  function setHornStyle(style) {
    hornStyle = HORN_STYLES.includes(style) ? style : null;
  }
  function getHornStyle() { return hornStyle; }

  function hornEnv(g, t0, dur, peak, attack = 0.015) {
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + attack);
    g.gain.setValueAtTime(peak, t0 + Math.max(attack, dur * 0.55));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  }

  function synthDuckQuack(ac, t0) {
    // Cheerful bouncy double-quack: sawtooth through a bandpass formant with fast pitch bend.
    for (let i = 0; i < 2; i++) {
      const t = t0 + i * 0.24;
      const o = ac.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(520, t);
      o.frequency.exponentialRampToValueAtTime(760, t + 0.045);
      o.frequency.exponentialRampToValueAtTime(430, t + 0.19);
      const bp = ac.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 2.2;
      bp.frequency.setValueAtTime(900, t);
      bp.frequency.exponentialRampToValueAtTime(1900, t + 0.05);
      bp.frequency.exponentialRampToValueAtTime(1050, t + 0.19);
      const lp = ac.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 3200;
      const g = ac.createGain();
      hornEnv(g, t, 0.2, 0.34, 0.012);
      o.connect(bp).connect(lp).connect(g).connect(sfxBus);
      o.start(t);
      o.stop(t + 0.22);
    }
  }

  function synthRaceRev(ac, t0) {
    // Playful mini race-car double rev blip: warm triangle + soft sawtooth, pitch up-down-up.
    const lp = ac.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(700, t0);
    lp.frequency.exponentialRampToValueAtTime(2200, t0 + 0.16);
    lp.frequency.exponentialRampToValueAtTime(900, t0 + 0.34);
    lp.frequency.exponentialRampToValueAtTime(2400, t0 + 0.52);
    lp.Q.value = 0.8;
    lp.connect(sfxBus);
    const sweep = (o) => {
      o.frequency.setValueAtTime(95, t0);
      o.frequency.exponentialRampToValueAtTime(260, t0 + 0.17);
      o.frequency.exponentialRampToValueAtTime(120, t0 + 0.34);
      o.frequency.exponentialRampToValueAtTime(300, t0 + 0.53);
      o.frequency.exponentialRampToValueAtTime(150, t0 + 0.68);
    };
    const tri = ac.createOscillator(); tri.type = 'triangle'; sweep(tri);
    const saw = ac.createOscillator(); saw.type = 'sawtooth'; sweep(saw);
    const triG = ac.createGain(); triG.gain.value = 0.7;
    const sawG = ac.createGain(); sawG.gain.value = 0.22;
    const env = ac.createGain();
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.exponentialRampToValueAtTime(0.36, t0 + 0.03);
    env.gain.setValueAtTime(0.30, t0 + 0.30);
    env.gain.exponentialRampToValueAtTime(0.38, t0 + 0.5);
    env.gain.setValueAtTime(0.32, t0 + 0.58);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.7);
    tri.connect(triG).connect(env);
    saw.connect(sawG).connect(env);
    env.connect(lp);
    tri.start(t0); saw.start(t0);
    tri.stop(t0 + 0.72); saw.stop(t0 + 0.72);
  }

  function synthGiggleChime(ac, t0) {
    // Bright xylophone/bell giggle: 4 rapid bouncy pentatonic chimes with a tiny bell partial.
    const notes = [1046.5, 1318.5, 1568.0, 1760.0];
    notes.forEach((f, i) => {
      const t = t0 + i * 0.11;
      const o = ac.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(f * 1.03, t);
      o.frequency.exponentialRampToValueAtTime(f, t + 0.05);
      const o2 = ac.createOscillator();
      o2.type = 'triangle';
      o2.frequency.setValueAtTime(f * 3.01, t);
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.30, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
      const g2 = ac.createGain();
      g2.gain.setValueAtTime(0.0001, t);
      g2.gain.exponentialRampToValueAtTime(0.05, t + 0.006);
      g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
      o.connect(g).connect(sfxBus);
      o2.connect(g2).connect(sfxBus);
      o.start(t); o.stop(t + 0.28);
      o2.start(t); o2.stop(t + 0.14);
    });
  }

  function synthSleepyYawn(ac, t0) {
    // Comical gentle descending trombone/sine yawn with soft vibrato.
    const dur = 1.05;
    const o = ac.createOscillator();
    o.type = 'sine';
    const o2 = ac.createOscillator();
    o2.type = 'triangle';
    for (const osc of [o, o2]) {
      osc.frequency.setValueAtTime(300, t0);
      osc.frequency.exponentialRampToValueAtTime(420, t0 + 0.22);
      osc.frequency.exponentialRampToValueAtTime(250, t0 + 0.7);
      osc.frequency.exponentialRampToValueAtTime(175, t0 + dur);
    }
    const vib = ac.createOscillator();
    vib.type = 'sine';
    vib.frequency.setValueAtTime(4.5, t0);
    vib.frequency.linearRampToValueAtTime(6.0, t0 + dur);
    const vibG = ac.createGain();
    vibG.gain.setValueAtTime(0, t0);
    vibG.gain.linearRampToValueAtTime(9, t0 + 0.35);
    vibG.gain.linearRampToValueAtTime(5, t0 + dur);
    vib.connect(vibG);
    vibG.connect(o.frequency);
    vibG.connect(o2.frequency);
    const lp = ac.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(600, t0);
    lp.frequency.exponentialRampToValueAtTime(1500, t0 + 0.25);
    lp.frequency.exponentialRampToValueAtTime(500, t0 + dur);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.30, t0 + 0.18);
    g.gain.setValueAtTime(0.28, t0 + 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    const g2 = ac.createGain();
    g2.gain.value = 0.25;
    o.connect(lp);
    o2.connect(g2).connect(lp);
    lp.connect(g).connect(sfxBus);
    o.start(t0); o2.start(t0); vib.start(t0);
    o.stop(t0 + dur + 0.02); o2.stop(t0 + dur + 0.02); vib.stop(t0 + dur + 0.02);
  }

  // v63 bonus reward: cheerful party-horn fanfare (three rising toots + sparkle).
  function synthPartyHorn(ac, t0) {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => {
      const t = t0 + i * 0.13;
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = i === 3 ? 'triangle' : 'sawtooth';
      o.frequency.setValueAtTime(f * 0.94, t);
      o.frequency.exponentialRampToValueAtTime(f, t + 0.05);
      const dur = i === 3 ? 0.42 : 0.14;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.16, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(sfxBus || masterGain);
      o.start(t);
      o.stop(t + dur + 0.02);
    });
  }

  function playHorn(style) {
    const pick = HORN_STYLES.includes(style) ? style : hornStyle;
    if (!pick) {
      playSample('horn', { gain: 0.52, rate: 0.98 + Math.random() * 0.05 });
      return;
    }
    if (muted) return;
    const ac = ensureContext();
    if (!ac || !masterGain) return;
    const t0 = ac.currentTime + 0.01;
    if (pick === 'duck') synthDuckQuack(ac, t0);
    else if (pick === 'rev') synthRaceRev(ac, t0);
    else if (pick === 'giggle') synthGiggleChime(ac, t0);
    else if (pick === 'yawn') synthSleepyYawn(ac, t0);
    else if (pick === 'party') synthPartyHorn(ac, t0);
  }

  function playGasRev() {
    if (muted) return;
    const ac = ensureContext();
    if (!ac) return;
    revBoostUntil = ac.currentTime + 0.32;
  }

  function playBrakeSound() {
    playSample('brake', { gain: 0.44, rate: 0.96 + Math.random() * 0.08 });
  }

  function playPaintStroke(progress = 0.5) {
    playSample('brush', { gain: 0.44, rate: 0.92 + progress * 0.26 });
  }

  function playWrenchClick(count = 1) {
    playSample('wrench', { gain: 0.50, rate: 0.92 + (count % 5) * 0.08 });
  }

  function playPopStamp(pitch = 1.0) {
    playSample('pop', { gain: 0.54, rate: pitch });
  }

  function playBubblePop(progress = 0.5) {
    playSample('bubble', { gain: 0.48, rate: 0.88 + progress * 0.34 + Math.random() * 0.08 });
  }

  function playFairyChime() {
    playSample('fairy', { gain: 0.52, rate: 1.0 });
  }

  function playBlinkerTick(on) {
    playSample('pop', { gain: 0.14, rate: on ? 1.35 : 1.05 });
  }

  function playStarChime(count = 0) {
    playSample('star', { gain: 0.48, rate: 0.95 + (count % 6) * 0.06 });
  }

  function playLapChime() {
    playSample('star', { gain: 0.52, rate: 1.05, delay: 0 });
    playSample('fairy', { gain: 0.56, rate: 1.04, delay: 0.18 });
  }

  function playTurboBoost() {
    if (muted) return;
    const ac = ensureContext();
    if (!ac || !masterGain) return;
    const now = ac.currentTime;
    revBoostUntil = now + 0.9;
    // Rising filtered turbo whoosh
    if (!tireNoiseBuf) tireNoiseBuf = createTireNoiseBuffer(ac);
    const ns = ac.createBufferSource();
    ns.buffer = tireNoiseBuf;
    const flt = ac.createBiquadFilter();
    flt.type = 'bandpass';
    flt.Q.value = 1.8;
    flt.frequency.setValueAtTime(320, now);
    flt.frequency.exponentialRampToValueAtTime(2400, now + 0.42);
    const ng = ac.createGain();
    ng.gain.setValueAtTime(0.001, now);
    ng.gain.linearRampToValueAtTime(0.42, now + 0.08);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
    ns.connect(flt).connect(ng).connect(sfxBus);
    ns.start(now);
    ns.stop(now + 0.58);
    // Bright rising arcade power chord
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(freq, now + i * 0.055);
      g.gain.setValueAtTime(0.001, now + i * 0.055);
      g.gain.linearRampToValueAtTime(0.16, now + i * 0.055 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.24);
      o.connect(g).connect(sfxBus);
      o.start(now + i * 0.055);
      o.stop(now + i * 0.055 + 0.26);
    });
  }

  function playMudSplash() {
    if (muted) return;
    const ac = ensureContext();
    if (!ac || !masterGain) return;
    const now = ac.currentTime;
    // Wet mud splash noise burst sweeping down
    if (!tireNoiseBuf) tireNoiseBuf = createTireNoiseBuffer(ac);
    const ns = ac.createBufferSource();
    ns.buffer = tireNoiseBuf;
    const flt = ac.createBiquadFilter();
    flt.type = 'bandpass';
    flt.Q.value = 1.1;
    flt.frequency.setValueAtTime(1100, now);
    flt.frequency.exponentialRampToValueAtTime(220, now + 0.34);
    const ng = ac.createGain();
    ng.gain.setValueAtTime(0.001, now);
    ng.gain.linearRampToValueAtTime(0.55, now + 0.03);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    ns.connect(flt).connect(ng).connect(sfxBus);
    ns.start(now);
    ns.stop(now + 0.40);
    // Squelchy bubbly mud plops
    [220, 165, 290].forEach((f0, i) => {
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = 'sine';
      const t0 = now + i * 0.06;
      o.frequency.setValueAtTime(f0, t0);
      o.frequency.exponentialRampToValueAtTime(f0 * 0.42, t0 + 0.14);
      g.gain.setValueAtTime(0.24, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.16);
      o.connect(g).connect(sfxBus);
      o.start(t0);
      o.stop(t0 + 0.17);
    });
  }

  function playRainbowJump() {
    if (muted) return;
    const ac = ensureContext();
    if (!ac || !masterGain) return;
    const now = ac.currentTime;
    // Joyful upward slide-whistle whoosh
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(300, now);
    o.frequency.exponentialRampToValueAtTime(980, now + 0.36);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.22, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    o.connect(g).connect(sfxBus);
    o.start(now);
    o.stop(now + 0.44);
    // Sparkling rainbow arpeggio
    [659.25, 783.99, 987.77, 1318.5].forEach((freq, i) => {
      const s = ac.createOscillator();
      const sg = ac.createGain();
      s.type = 'triangle';
      const t0 = now + 0.06 + i * 0.055;
      s.frequency.setValueAtTime(freq, t0);
      sg.gain.setValueAtTime(0.16, t0);
      sg.gain.exponentialRampToValueAtTime(0.001, t0 + 0.24);
      s.connect(sg).connect(sfxBus);
      s.start(t0);
      s.stop(t0 + 0.26);
    });
  }

  function speak() {}

  // Friendly spoken cue (tyre counting, red-light countdown) via speechSynthesis when available.
  // Never throws (headless Chrome, missing voices); returns true if speech was started.
  function speakKid(text, { rate = 0.95, pitch = 1.25 } = {}) {
    if (muted || !sfxEnabled) return false;
    try {
      const synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
      if (!synth || typeof window.SpeechSynthesisUtterance !== 'function') return false;
      const u = new window.SpeechSynthesisUtterance(String(text));
      u.rate = rate;
      u.pitch = pitch;
      u.volume = 1;
      u.lang = 'en-US';
      try { synth.cancel(); } catch {}
      synth.speak(u);
      return true;
    } catch {
      return false;
    }
  }

  return {
    unlock,
    speak,
    speakKid,
    setTheme,
    updateDriving,
    playHorn,
    setHornStyle,
    getHornStyle,
    playGasRev,
    playBrakeSound,
    playPaintStroke,
    playWrenchClick,
    playWrench: playWrenchClick, // v68 alias used by the 4. Fix ratchet tighten
    playPopStamp,
    playBubblePop,
    playFairyChime,
    playBlinkerTick,
    playStarChime,
    playFuelBoing,
    playFuelGlug,
    playStickerPop,
    playLapChime,
    playTurboBoost,
    playMudSplash,
    playRainbowJump,
    setMuted,
    isMuted() { return muted; },
    setSfxEnabled(on) {
      sfxEnabled = Boolean(on);
      if (ctx && sfxBus) sfxBus.gain.setTargetAtTime(sfxEnabled ? 1 : 0, ctx.currentTime, 0.04);
      if (!sfxEnabled) { try { window.speechSynthesis && window.speechSynthesis.cancel(); } catch {} }
    },
    getSfxEnabled() { return sfxEnabled; },
    setMusicEnabled(on) {
      musicEnabled = Boolean(on);
      if (ctx && musicBus) musicBus.gain.setTargetAtTime(musicEnabled ? 1 : 0, ctx.currentTime, 0.08);
    },
    getMusicEnabled() { return musicEnabled; },
    setVoiceEnabled() {},
    // Debug snapshot for live verification
    getEngineTuning() { return { ...engineTuning }; },
    setEngineTuning(patch = {}) {
      for (const [k, v] of Object.entries(patch)) {
        if (!(k in engineTuning) || !Number.isFinite(Number(v))) continue;
        if (k === 'gearCount') {
          if (GEAR_TABLES[Number(v)]) engineTuning.gearCount = Number(v);
          continue;
        }
        const [lo, hi] = ENGINE_TUNING_RANGES[k];
        engineTuning[k] = Math.max(lo, Math.min(hi, Number(v)));
      }
      GEAR_BOUNDS = GEAR_TABLES[engineTuning.gearCount];
      if (currentGear > engineTuning.gearCount) currentGear = engineTuning.gearCount;
      return { ...engineTuning };
    },
    resetEngineTuning() { return this.setEngineTuning(ENGINE_TUNING_DEFAULTS); },
    getEngineTelemetry() {
      return {
        gear: currentGear,
        rpm: Math.round(smoothedRpm),
        speed: Number(lastSpeed.toFixed(2)),
        highRate: Number(lastHighRate.toFixed(2)),
        idleLoaded: buffers.has('engineLow'),
        highLoaded: buffers.has('engineHigh'),
        launchTest: launchTestStart >= 0,
      };
    },
    triggerLaunchTest() {
      unlock();
      if (ctx) launchTestStart = ctx.currentTime;
    },
    _debugState() {
      return {
        state: ctx?.state || 'none',
        engineLoaded: buffers.has('engine'),
        engineGain: engineGain ? Number(engineGain.gain.value.toFixed(3)) : 0,
        engineOscGain: typeof engineOscGain !== 'undefined' && engineOscGain ? Number(engineOscGain.gain.value.toFixed(3)) : 0,
        tireRollGain: tireRollGain ? Number(tireRollGain.gain.value.toFixed(3)) : 0,
        tireOffroadGain: tireOffroadGain ? Number(tireOffroadGain.gain.value.toFixed(3)) : 0,
        tireScuffGain: tireScuffGain ? Number(tireScuffGain.gain.value.toFixed(3)) : 0,
      };
    },
  };
}
