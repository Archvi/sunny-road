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
  let muted = false;
  let currentTheme = 'countryside';

  // Continuous sound nodes (created lazily on unlock)
  let masterGain = null;
  let engineOsc1 = null;
  let engineOsc2 = null;
  let engineFilter = null;
  let brakeHissGain = null;
  let sharedNoiseBuf = null;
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
    engFilter.frequency.value = 360;
    engineFilter = engFilter;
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
    sharedNoiseBuf = noiseBuf;
    // 2b. Soft continuous brake pad hiss while braking at speed
    const brkSrc = ctx.createBufferSource();
    brkSrc.buffer = noiseBuf;
    brkSrc.loop = true;
    const brkFilter = ctx.createBiquadFilter();
    brkFilter.type = 'bandpass';
    brkFilter.frequency.value = 1600;
    brkFilter.Q.value = 2.4;
    brakeHissGain = ctx.createGain();
    brakeHissGain.gain.value = 0.0;
    brkSrc.connect(brkFilter).connect(brakeHissGain).connect(masterGain);
    brkSrc.start();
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

  function updateDriving(speed = 0, onRoad = true, throttle = 0, brake = 0) {
    if (!ctx || !engineOsc1 || !engineGain || !offroadGain) return;
    const now = ctx.currentTime;
    const norm = Math.min(1, Math.max(0, speed / 14));
    const baseHz = 54 + norm * 88 + throttle * 32 - brake * 10;
    engineOsc1.frequency.setTargetAtTime(Math.max(42, baseHz), now, 0.07);
    engineOsc2.frequency.setTargetAtTime(Math.max(84, baseHz * 2.01), now, 0.07);
    if (engineFilter) {
      engineFilter.frequency.setTargetAtTime(320 + norm * 380 + throttle * 460, now, 0.08);
    }
    engineGain.gain.setTargetAtTime(muted ? 0 : (0.035 + norm * 0.065 + throttle * 0.055), now, 0.07);
    offroadGain.gain.setTargetAtTime((!muted && !onRoad && speed > 1.0) ? 0.05 : 0.0, now, 0.08);
    if (brakeHissGain) {
      const hiss = (!muted && brake > 0.1 && speed > 0.8) ? Math.min(0.065, 0.02 + norm * 0.045) : 0.0;
      brakeHissGain.gain.setTargetAtTime(hiss, now, 0.05);
    }
  }

  // Real-world accelerator rev-up sound (multi-harmonic engine surge + air intake whoosh)
  function playGasRev(strength = 1.0) {
    if (muted) return;
    unlock();
    if (!ctx || !masterGain) return;
    const now = ctx.currentTime;
    const s = Math.max(0.4, Math.min(1.5, strength));
    const flt = ctx.createBiquadFilter();
    flt.type = "lowpass";
    flt.frequency.setValueAtTime(280, now);
    flt.frequency.exponentialRampToValueAtTime(980 * s, now + 0.14);
    flt.frequency.exponentialRampToValueAtTime(380, now + 0.44);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.exponentialRampToValueAtTime(0.18 * Math.min(1.2, s), now + 0.05);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
    flt.connect(g).connect(masterGain);

    for (const [type, mult] of [["sawtooth", 1], ["triangle", 2.01]]) {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(68 * mult, now);
      osc.frequency.exponentialRampToValueAtTime(165 * s * mult, now + 0.16);
      osc.frequency.exponentialRampToValueAtTime(92 * mult, now + 0.45);
      osc.connect(flt);
      osc.start(now);
      osc.stop(now + 0.48);
    }
    if (sharedNoiseBuf) {
      const n = ctx.createBufferSource();
      n.buffer = sharedNoiseBuf;
      const nf = ctx.createBiquadFilter();
      nf.type = "bandpass";
      nf.frequency.setValueAtTime(700, now);
      nf.frequency.exponentialRampToValueAtTime(1800, now + 0.14);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.001, now);
      ng.gain.exponentialRampToValueAtTime(0.06, now + 0.04);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      n.connect(nf).connect(ng).connect(masterGain);
      n.start(now);
      n.stop(now + 0.26);
    }
  }

  // Real-world brake pedal press: hydraulic thump + soft tire/pad brake hiss
  function playBrakeSound(speed = 6) {
    if (muted) return;
    unlock();
    if (!ctx || !masterGain) return;
    const now = ctx.currentTime;
    // Pedal mechanical thump
    const th = ctx.createOscillator();
    const thg = ctx.createGain();
    th.type = "sine";
    th.frequency.setValueAtTime(125, now);
    th.frequency.exponentialRampToValueAtTime(46, now + 0.12);
    thg.gain.setValueAtTime(0.18, now);
    thg.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    th.connect(thg).connect(masterGain);
    th.start(now);
    th.stop(now + 0.16);

    // Tire/pad brake hiss-squeak scaled by speed
    if (sharedNoiseBuf && speed > 0.6) {
      const n = ctx.createBufferSource();
      n.buffer = sharedNoiseBuf;
      const nf = ctx.createBiquadFilter();
      nf.type = "bandpass";
      nf.Q.value = 3.2;
      nf.frequency.setValueAtTime(2100, now);
      nf.frequency.exponentialRampToValueAtTime(850, now + 0.28);
      const ng = ctx.createGain();
      const vol = Math.min(0.12, 0.03 + (speed / 14) * 0.09);
      ng.gain.setValueAtTime(0.001, now);
      ng.gain.exponentialRampToValueAtTime(vol, now + 0.03);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.30);
      n.connect(nf).connect(ng).connect(masterGain);
      n.start(now);
      n.stop(now + 0.32);
    }
  }

  // Real-world paint brush / spray swoosh for Garage Finger-Paint mini-game
  function playPaintStroke(progress = 0.5) {
    if (muted) return;
    unlock();
    if (!ctx || !masterGain || !sharedNoiseBuf) return;
    const now = ctx.currentTime;
    const n = ctx.createBufferSource();
    n.buffer = sharedNoiseBuf;
    const nf = ctx.createBiquadFilter();
    nf.type = "bandpass";
    nf.Q.value = 1.8;
    const startF = 1100 + progress * 900;
    nf.frequency.setValueAtTime(startF, now);
    nf.frequency.exponentialRampToValueAtTime(startF * 1.45, now + 0.10);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.001, now);
    ng.gain.exponentialRampToValueAtTime(0.075, now + 0.025);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    n.connect(nf).connect(ng).connect(masterGain);
    n.start(now);
    n.stop(now + 0.14);
  }

  // Real-world socket wrench ratchet click for Wheel Bolt mini-game
  function playWrenchClick(step = 1) {
    if (muted) return;
    unlock();
    if (!ctx || !masterGain) return;
    const now = ctx.currentTime;
    const base = 620 + step * 140;
    [0, 0.055].forEach((dt, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(base * (i ? 1.25 : 1), now + dt);
      osc.frequency.exponentialRampToValueAtTime(base * 0.65, now + dt + 0.04);
      g.gain.setValueAtTime(0.14, now + dt);
      g.gain.exponentialRampToValueAtTime(0.001, now + dt + 0.045);
      osc.connect(g).connect(masterGain);
      osc.start(now + dt);
      osc.stop(now + dt + 0.05);
    });
  }

  // Bouncy rubber stamp pop for Stickers & Toppers
  function playPopStamp() {
    if (muted) return;
    unlock();
    if (!ctx || !masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(260, now);
    osc.frequency.exponentialRampToValueAtTime(680, now + 0.08);
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(g).connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.15);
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

  // Magical sparkling fairy harp chime when the Road Elf swoops in!
  function playFairyChime() {
    if (muted) return;
    unlock();
    if (!ctx || !masterGain) return;
    const now = ctx.currentTime;
    [1046.5, 1318.5, 1568.0, 1975.5, 2093.0].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      const t = now + i * 0.065;
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.exponentialRampToValueAtTime(0.11, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
      osc.connect(g).connect(masterGain);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  // Cheerful soap bubble pop for Car Wash mini-game
  function playBubblePop(progress = 0.5) {
    if (muted) return;
    unlock();
    if (!ctx || !masterGain) return;
    const now = ctx.currentTime;
    const base = 360 + progress * 440 + Math.random() * 90;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.9, now + 0.065);
    g.gain.setValueAtTime(0.001, now);
    g.gain.exponentialRampToValueAtTime(0.12, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
    osc.connect(g).connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.09);
  }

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
