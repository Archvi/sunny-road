// Zero-dependency cheerful Web Audio synthesizer + kid-friendly Web Speech API voice.

const NUMBER_WORDS = ['', 'One!', 'Two!', 'Three!', 'Four!', 'Five!', 'Six!', 'Seven!', 'Eight!', 'Nine!', 'Ten! Great job!'];
const PENTATONIC = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];

export function createAudio() {
  let ctx = null;
  let muted = true;
  let voiceEnabled = true;

  function unlock() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) ctx = new AC();
    }
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function speak(text) {
    if (muted || !voiceEnabled || !text || typeof window.speechSynthesis === 'undefined') return;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'en-US';
      u.rate = 0.96;
      u.pitch = 1.18;
      window.speechSynthesis.speak(u);
    } catch {
      // Ignore speech synthesis errors on restricted browsers
    }
  }

  function playHorn() {
    if (muted || !ctx) return;
    const now = ctx.currentTime;
    for (const freq of [440, 554.37]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.14, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.30);
    }
  }

  function playBlinkerTick(high = true) {
    if (muted || !ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(high ? 680 : 520, now);
    gain.gain.setValueAtTime(0.04, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  function playStarChime(count = 1) {
    if (muted) return;
    if (ctx) {
      const now = ctx.currentTime;
      const f = PENTATONIC[(count - 1) % PENTATONIC.length];
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 1.25, now + 0.14);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.16, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.28);
    }
    if (NUMBER_WORDS[count]) speak(NUMBER_WORDS[count]);
  }

  function playLapChime() {
    if (muted || !ctx) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + idx * 0.09;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.exponentialRampToValueAtTime(0.14, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.38);
    });
  }

  return {
    unlock,
    speak,
    playHorn,
    playBlinkerTick,
    playStarChime,
    playLapChime,
    setMuted(v) { muted = Boolean(v); if (muted && typeof window !== 'undefined' && window.speechSynthesis) { try { window.speechSynthesis.cancel(); } catch {} } },
    isMuted() { return muted; },
    setVoiceEnabled(v) { voiceEnabled = Boolean(v); },
  };
}
