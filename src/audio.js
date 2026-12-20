// Real CC0 sample-based Web Audio soundscape (12 normalized .mp3 clips, ~220 KB total).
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

  const buffers = new Map();

  let masterGain = null;
  let engineSrc = null;
  let engineGain = null;
  let bgmSrc = null;
  let bgmGain = null;
  let birdsSrc = null;
  let birdsGain = null;
  let wavesSrc = null;
  let wavesGain = null;

  let revBoostUntil = 0;

  function ensureContext() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      masterGain = ctx.createGain();
      masterGain.gain.value = muted ? 0 : 0.9;
      masterGain.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    if (!loadStarted) {
      loadStarted = true;
      preloadAll();
    }
    return ctx;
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
    engineGain.gain.value = 0.05;
    engineSrc = ctx.createBufferSource();
    engineSrc.buffer = buffers.get('engine');
    engineSrc.loop = true;
    engineSrc.playbackRate.value = 0.82;
    engineSrc.connect(engineGain).connect(masterGain);
    engineSrc.start();
  }

  function startBgmLoop() {
    if (!ctx || !masterGain || bgmSrc || !buffers.has('bgm')) return;
    bgmGain = ctx.createGain();
    bgmGain.gain.value = 0.16;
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
    const wavesTarget = currentTheme === 'beach' ? 0.18 : 0.0;
    const birdsTarget =
      currentTheme === 'beach' ? 0.04 :
      currentTheme === 'city' ? 0.04 :
      0.14;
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
      masterGain.gain.setTargetAtTime(muted ? 0 : 0.9, ctx.currentTime, 0.06);
    }
  }

  function setTheme(theme) {
    currentTheme = theme || 'countryside';
    applyThemeAmbience();
  }

  function updateDriving(speed, offroad, throttle = 0, brake = 0) {
    if (!ctx || !engineSrc || !engineGain) return;
    const now = ctx.currentTime;
    const sp = Math.max(0, Math.min(1, speed / 20));
    const thr = Math.max(0, Math.min(1, throttle));
    const brk = Math.max(0, Math.min(1, brake));
    const revBoost = now < revBoostUntil ? 0.16 : 0;

    // Smooth real engine pitch & volume glide with speed + throttle
    const targetRate = 0.78 + sp * 0.62 + thr * 0.16 + revBoost - brk * 0.10;
    const targetGain = muted ? 0 : (0.06 + sp * 0.14 + thr * 0.09 + revBoost * 0.35 + (offroad ? 0.03 : 0));
    engineSrc.playbackRate.setTargetAtTime(Math.max(0.65, Math.min(1.75, targetRate)), now, 0.08);
    engineGain.gain.setTargetAtTime(targetGain, now, 0.09);
  }

  function playHorn() {
    playSample('horn', { gain: 0.52, rate: 0.98 + Math.random() * 0.05 });
  }

  function playGasRev() {
    if (muted) return;
    const ac = ensureContext();
    if (!ac) return;
    revBoostUntil = ac.currentTime + 0.28;
  }

  function playBrakeSound() {
    playSample('brake', { gain: 0.42, rate: 0.96 + Math.random() * 0.08 });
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
    playFairyChime,
    playBubblePop,
    playBlinkerTick,
    playStarChime,
    playLapChime,
    setMuted,
    isMuted() { return muted; },
    setVoiceEnabled() {},
  };
}
