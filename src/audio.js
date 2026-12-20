// Zero-dependency cozy Web Audio world soundscape (no robotic TTS voice cues).
// Starts muted by default; tapping 🔇 → 🔊 brings the whole world alive:
// - Dynamic toy car engine purr (pitch glides with speed) + soft grass rustle off-road
// - Gentle marimba/kalimba background music loop
// - Per-theme living scene ambience (countryside birds, city hum, beach waves, dino valley)

const PENTATONIC = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
const BGM_MELODY = [
  523.25, 659.25, 783.99, 659.25, 587.33, 659.25, 523.25, 0,
  659.25, 783.99, 880.0,  783.99, 659.25, 587.33, 523.25, 0,
];

export function createAudio() {
  let ctx = null;
  let muted = true;
  let currentTheme = 'countryside';

  // Continuous sound nodes (created lazily on unlock)
  let masterGain = null;
  let engineOsc1 = null;
  let engineOsc2 = null;
  let engineGain = null;
  let offroadGain = null;
  let ambGain = null;
  let ambFilter = null;
  let bgmTimer = null;
  let ambTimer = null;
  let bgmStep = 0;

  function makeNoiseBuffer(ac, seconds = 2) {
    const len = ac.sampleRate * seconds;
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  function startContinuousGraph() {
    if (!ctx || masterGain) return;
    masterGain = ctx.createGain();
    masterGain.gain.value = muted ? 0 : 0.85;
    masterGain.connect(ctx.destination);

    // 1. Dynamic toy car engine (warm filtered triangle + sub sine)
    const engFilter = ctx.createBiquadFilter();
    engFilter.type = 'lowpass';
    engFilter.frequency.value = 340;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0.0;

    engineOsc1 = ctx.createOscillator();
    engineOsc1.type = 'triangle';
    engineOsc1.frequency.value = 58;
    engineOsc2 = ctx.createOscillator();
    engineOsc2.type = 'sine';
    engineOsc2.frequency.value = 116;

    engineOsc1.connect(engFilter);
    engineOsc2.connect(engFilter);
    engFilter.connect(engineGain).connect(masterGain);
    engineOsc1.start();
    engineOsc2.start();

    // 2. Soft off-road grass/sand rustle
    const noiseBuf = makeNoiseBuffer(ctx, 2);
    const offSrc = ctx.createBufferSource();
    offSrc.buffer = noiseBuf;
    offSrc.loop = true;
    const offFilter = ctx.createBiquadFilter();
    offFilter.type = 'bandpass';
    offFilter.frequency.value = 950;
    offFilter.Q.value = 0.9;
    offroadGain = ctx.createGain();
    offroadGain.gain.value = 0.0;
    offSrc.connect(offFilter).connect(offroadGain).connect(masterGain);
    offSrc.start();

    // 3. Soft continuous scene bed (wind / ocean waves / distant city / jungle breeze)
    const ambSrc = ctx.createBufferSource();
    ambSrc.buffer = noiseBuf;
    ambSrc.loop = true;
    ambFilter = ctx.createBiquadFilter();
    ambFilter.type = 'lowpass';
    ambFilter.frequency.value = 420;
    ambGain = ctx.createGain();
    ambGain.gain.value = 0.025;
    ambSrc.connect(ambFilter).connect(ambGain).connect(masterGain);
    ambSrc.start();

    // 4. Gentle kalimba/marimba BG music loop
    bgmTimer = window.setInterval(() => {
      if (muted || !ctx || ctx.state !== 'running') return;
      const freq = BGM_MELODY[bgmStep % BGM_MELODY.length];
      bgmStep++;
      if (!freq) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.045, now + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
      osc.connect(g).connect(masterGain);
      osc.start(now);
      osc.stop(now + 0.44);
    }, 460);

    // 5. Living theme scene details (birds, waves, city bells, friendly dino rumbles)
    ambTimer = window.setInterval(() => {
      if (muted || !ctx || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      if (currentTheme === 'countryside') {
        // Cheerful bird chirp
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        const base = 1800 + Math.random() * 600;
        osc.frequency.setValueAtTime(base, now);
        osc.frequency.exponentialRampToValueAtTime(base * 1.35, now + 0.09);
        osc.frequency.exponentialRampToValueAtTime(base * 0.95, now + 0.17);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.exponentialRampToValueAtTime(0.028, now + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);
        osc.connect(g).connect(masterGain);
        osc.start(now);
        osc.stop(now + 0.21);
      } else if (currentTheme === 'beach') {
        // Soft rolling ocean wave swell
        if (ambGain && ambFilter) {
          ambFilter.frequency.setTargetAtTime(520, now, 0.8);
          ambGain.gain.setTargetAtTime(0.065, now, 0.9);
          ambGain.gain.setTargetAtTime(0.02, now + 1.4, 0.9);
        }
      } else if (currentTheme === 'city') {
        // Gentle distant tram bell / city chime
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(987.77, now);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.exponentialRampToValueAtTime(0.022, now + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
        osc.connect(g).connect(masterGain);
        osc.start(now);
        osc.stop(now + 0.38);
      } else if (currentTheme === 'dino') {
        // Friendly distant low dino rumble
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sawtooth';
        const f = ctx.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.value = 180;
        osc.frequency.setValueAtTime(92, now);
        osc.frequency.exponentialRampToValueAtTime(64, now + 0.65);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.exponentialRampToValueAtTime(0.035, now + 0.14);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.7);
        osc.connect(f).connect(g).connect(masterGain);
        osc.start(now);
        osc.stop(now + 0.74);
      }
    }, 3200);
  }

  function unlock() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) ctx = new AC();
    }
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      startContinuousGraph();
    }
  }

  function setTheme(themeKey) {
    currentTheme = themeKey || 'countryside';
    if (!ctx || !ambFilter || !ambGain) return;
    const now = ctx.currentTime;
    if (currentTheme === 'beach') {
      ambFilter.frequency.setTargetAtTime(480, now, 0.3);
      ambGain.gain.setTargetAtTime(0.04, now, 0.3);
    } else if (currentTheme === 'city') {
      ambFilter.frequency.setTargetAtTime(260, now, 0.3);
      ambGain.gain.setTargetAtTime(0.022, now, 0.3);
    } else if (currentTheme === 'dino') {
      ambFilter.frequency.setTargetAtTime(340, now, 0.3);
      ambGain.gain.setTargetAtTime(0.03, now, 0.3);
    } else {
      ambFilter.frequency.setTargetAtTime(400, now, 0.3);
      ambGain.gain.setTargetAtTime(0.024, now, 0.3);
    }
  }

  function updateDriving(speed = 0, onRoad = true, throttle = 0) {
    if (!ctx || !engineOsc1 || !engineGain || !offroadGain) return;
    const now = ctx.currentTime;
    const norm = Math.min(1, Math.max(0, speed / 14));
    const baseHz = 52 + norm * 78 + throttle * 14;
    engineOsc1.frequency.setTargetAtTime(baseHz, now, 0.08);
    engineOsc2.frequency.setTargetAtTime(baseHz * 2.01, now, 0.08);
    engineGain.gain.setTargetAtTime(muted ? 0 : (0.028 + norm * 0.055), now, 0.09);
    offroadGain.gain.setTargetAtTime((!muted && !onRoad && speed > 1.0) ? 0.045 : 0.0, now, 0.08);
  }

  // No robotic voice cues — cozy world soundscape only
  function speak() {}

  function playHorn() {
    if (muted || !ctx || !masterGain) return;
    const now = ctx.currentTime;
    for (const freq of [440, 554.37]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.14, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.connect(gain).connect(masterGain);
      osc.start(now);
      osc.stop(now + 0.30);
    }
  }

  function playBlinkerTick(high = true) {
    if (muted || !ctx || !masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(high ? 680 : 520, now);
    gain.gain.setValueAtTime(0.035, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    osc.connect(gain).connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  function playStarChime(count = 1) {
    if (muted || !ctx || !masterGain) return;
    const now = ctx.currentTime;
    const f = PENTATONIC[(count - 1) % PENTATONIC.length];
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(f, now);
    osc.frequency.exponentialRampToValueAtTime(f * 1.5, now + 0.16);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.15, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    osc.connect(gain).connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.34);
  }

  function playLapChime() {
    if (muted || !ctx || !masterGain) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.09;
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.exponentialRampToValueAtTime(0.13, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      osc.connect(gain).connect(masterGain);
      osc.start(t);
      osc.stop(t + 0.38);
    });
  }

  function setMuted(v) {
    muted = Boolean(v);
    if (!muted) unlock();
    if (masterGain && ctx) {
      masterGain.gain.setTargetAtTime(muted ? 0 : 0.85, ctx.currentTime, 0.05);
    }
  }

  return {
    unlock,
    speak,
    setTheme,
    updateDriving,
    playHorn,
    playBlinkerTick,
    playStarChime,
    playLapChime,
    setMuted,
    isMuted() { return muted; },
    setVoiceEnabled() {},
  };
}
