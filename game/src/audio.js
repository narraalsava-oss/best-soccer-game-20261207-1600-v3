// audio.js — one job: every sound is synthesized with WebAudio, no audio files.
// Kick thump, whistle, crowd roar, UI click. Silent until the first gesture.
export function makeAudio() {
  let ctx = null;
  let crowdGain = null;
  let crowdSrc = null;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
      // Looping crowd bed: filtered noise, swells with excitement.
      const len = ctx.sampleRate * 2;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * 0.25;
      crowdSrc = ctx.createBufferSource();
      crowdSrc.buffer = buf;
      crowdSrc.loop = true;
      const filt = ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.value = 420;
      crowdGain = ctx.createGain();
      crowdGain.gain.value = 0.02;
      crowdSrc.connect(filt).connect(crowdGain).connect(ctx.destination);
      crowdSrc.start();
    } catch {
      ctx = null;
    }
    return ctx;
  }

  function blip(freq, dur, type, vol, slideTo) {
    if (!ensure() || ctx.state === 'suspended') return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
    g.gain.setValueAtTime(vol, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + dur);
  }

  return {
    unlock() {
      ensure();
      if (ctx && ctx.state === 'suspended') void ctx.resume();
    },
    kick(power) {
      blip(150, 0.09, 'sine', 0.35 + power * 0.4, 55);
    },
    whistle(long) {
      blip(2350, long ? 0.5 : 0.18, 'square', 0.06);
      if (long) setTimeout(() => blip(2350, 0.4, 'square', 0.06), 220);
    },
    click() {
      blip(660, 0.06, 'triangle', 0.12, 880);
    },
    cheer(big) {
      if (!ensure() || ctx.state === 'suspended') return;
      if (crowdGain) {
        crowdGain.gain.cancelScheduledValues(ctx.currentTime);
        crowdGain.gain.setValueAtTime(big ? 0.22 : 0.1, ctx.currentTime);
        crowdGain.gain.exponentialRampToValueAtTime(0.03, ctx.currentTime + 2.2);
      }
      blip(520, 0.5, 'sawtooth', 0.05, 780);
    },
    save() {
      blip(300, 0.25, 'triangle', 0.14, 520);
    },
    setExcitement(level) {
      if (crowdGain && ctx && ctx.state === 'running') {
        crowdGain.gain.setTargetAtTime(0.02 + level * 0.05, ctx.currentTime, 0.4);
      }
    },
  };
}
