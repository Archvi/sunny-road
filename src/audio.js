// Real CC0 sample-based Web Audio soundscape + procedural tire/road/cornering audio.
// Sound starts ON on first user tap (muted = false); parents can mute anytime via 🔊.

const AUDIO_BASE = new URL('../art/audio/', import.meta.url);

const CLIP_FILES = {
  engine:  'engine_loop.mp3',
  horn:    'horn.mp3',
  brake:   'brake.mp3',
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
  let engineSrc = null;
  let engineGain = null;
  // Warm synth engine body so revving is rich and audible from frame 1 (even before mp3 finishes decoding)
  let engineOsc = null;
  let engineOscFilter = null;
  let engineOscGain = null;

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

  function ensureContext() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      masterGain = ctx.createGain();
      masterGain.gain.value = muted ? 0 : 0.92;
      masterGain.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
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
    // 1. Warm low-pass engine purr layer (supplements engine_loop.mp3 and works instantly)
    if (!engineOsc) {
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 62;
      engineOscFilter = ctx.createBiquadFilter();
      engineOscFilter.type = 'lowpass';
      engineOscFilter.frequency.value = 180;
      engineOscFilter.Q.value = 1.4;
      engineOscGain = ctx.createGain();
      engineOscGain.gain.value = 0.0;
      engineOsc.connect(engineOscFilter).connect(engineOscGain).connect(masterGain);
      engineOsc.start();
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
      tireRollSrc.connect(tireRollFilter).connect(tireRollGain).connect(masterGain);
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
      tireOffroadSrc.connect(tireOffroadFilter).connect(tireOffroadGain).connect(masterGain);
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
      tireScuffSrc.connect(tireScuffFilter).connect(tireScuffGain).connect(masterGain);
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
        if (key === 'engine') startEngineLoop();
        if (key === 'bgm') startBgmLoop();
        if (key === 'birds' || key === 'waves') startAmbienceLoops();
      } catch {
        // Ignore single clip load failure so the rest of the game audio keeps working
      }
    }));
  }

  function startEngineLoop() {
    if (!ctx || !masterGain || engineSrc || !buffers.has('engine')) return;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0.08;
    engineSrc = ctx.createBufferSource();
    engineSrc.buffer = buffers.get('engine');
    engineSrc.loop = true;
    engineSrc.playbackRate.value = 0.85;
    engineSrc.connect(engineGain).connect(masterGain);
    engineSrc.start();
  }

  function startBgmLoop() {
    if (!ctx || !masterGain || bgmSrc || !buffers.has('bgm')) return;
    bgmGain = ctx.createGain();
    bgmGain.gain.value = 0.11;
    bgmSrc = ctx.createBufferSource();
    bgmSrc.buffer = buffers.get('bgm');
    bgmSrc.loop = true;
    bgmSrc.connect(bgmGain).connect(masterGain);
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
      birdsSrc.connect(birdsGain).connect(masterGain);
      birdsSrc.start();
    }
    if (!wavesSrc && buffers.has('waves')) {
      wavesGain = ctx.createGain();
      wavesGain.gain.value = 0.0;
      wavesSrc = ctx.createBufferSource();
      wavesSrc.buffer = buffers.get('waves');
      wavesSrc.loop = true;
      wavesSrc.connect(wavesGain).connect(masterGain);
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
    if (muted) return;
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
    src.connect(g).connect(masterGain);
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

  function updateDriving(speed, offroad, throttle = 0, brake = 0, steer = 0, jumpY = 0, paused = false) {
    if (!ctx) return;
    if (!engineSrc && buffers.has('engine')) startEngineLoop();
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

    // 1. Sampled engine loop (clearly audible vroom that rises with speed & gas!)
    if (engineSrc && engineGain) {
      const targetRate = 0.82 + sp * 0.88 + thr * 0.22 + revBoost - brk * 0.12;
      const targetGain = (muted || paused)
        ? 0.04
        : (0.14 + sp * 0.30 + thr * 0.14 + revBoost * 0.28 + (offroad ? 0.04 : 0));
      engineSrc.playbackRate.setTargetAtTime(Math.max(0.65, Math.min(1.9, targetRate)), now, 0.07);
      engineGain.gain.setTargetAtTime(muted ? 0 : targetGain, now, 0.08);
    }

    // 2. Warm synth engine body (fills low-end purr + guarantees instant engine audio)
    if (engineOsc && engineOscFilter && engineOscGain) {
      const oscFreq = 56 + sp * 92 + thr * 28 + revBoost * 55 - brk * 10;
      const oscGain = (muted || paused)
        ? 0.0
        : (0.045 + sp * 0.085 + thr * 0.05 + revBoost * 0.06);
      engineOsc.frequency.setTargetAtTime(oscFreq, now, 0.06);
      engineOscFilter.frequency.setTargetAtTime(170 + sp * 280 + thr * 140, now, 0.07);
      engineOscGain.gain.setTargetAtTime(oscGain, now, 0.08);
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

  function playHorn() {
    playSample('horn', { gain: 0.52, rate: 0.98 + Math.random() * 0.05 });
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

  function speak() {}

  return {
    unlock,
    speak,
    setTheme,
    updateDriving,
    playHorn,
    playGasRev,
    playBrakeSound,
    playPaintStroke,
    playWrenchClick,
    playPopStamp,
    playBubblePop,
    playFairyChime,
    playBlinkerTick,
    playStarChime,
    playLapChime,
    setMuted,
    isMuted() { return muted; },
    setVoiceEnabled() {},
    // Debug snapshot for live verification
    _debugState() {
      return {
        state: ctx?.state || 'none',
        engineLoaded: buffers.has('engine'),
        engineGain: engineGain ? Number(engineGain.gain.value.toFixed(3)) : 0,
        engineOscGain: engineOscGain ? Number(engineOscGain.gain.value.toFixed(3)) : 0,
        tireRollGain: tireRollGain ? Number(tireRollGain.gain.value.toFixed(3)) : 0,
        tireOffroadGain: tireOffroadGain ? Number(tireOffroadGain.gain.value.toFixed(3)) : 0,
        tireScuffGain: tireScuffGain ? Number(tireScuffGain.gain.value.toFixed(3)) : 0,
      };
    },
  };
}
