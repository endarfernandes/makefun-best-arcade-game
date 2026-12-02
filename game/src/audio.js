// Synthesised sounds, no audio files: every effect is an oscillator (or a short noise burst)
// through the Web Audio API. The context is created lazily on the first user gesture —
// browsers block audio before one — and every call is guarded, so a missing or blocked
// AudioContext never breaks the game (headless screenshot runs have no sound at all).
export function createAudio() {
  let context = null;
  let master = null;
  let muted = false;

  function ensure() {
    if (context) return context;
    try {
      const AudioContext = window.AudioContext ?? window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = 0.22;
      master.connect(context.destination);
    } catch {
      context = null;
    }
    return context;
  }

  function tone(freq, dur, type, gain, slideTo) {
    if (muted) return;
    const ctx = ensure();
    if (!ctx || !master) return;
    try {
      if (ctx.state === 'suspended') void ctx.resume();
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(slideTo, 1), ctx.currentTime + dur);
      g.gain.setValueAtTime(gain, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
      osc.connect(g);
      g.connect(master);
      osc.start();
      osc.stop(ctx.currentTime + dur + 0.02);
    } catch {
      // Sound is garnish: a failed note never stops the game.
    }
  }

  function noise(dur, gain, lowpass) {
    if (muted) return;
    const ctx = ensure();
    if (!ctx || !master) return;
    try {
      if (ctx.state === 'suspended') void ctx.resume();
      const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      // Deterministic pseudo-noise (a tiny LCG), not Math.random: the game never reads the
      // wall clock or an unseeded random anywhere, so staged frames always reproduce.
      let s = 987654321;
      for (let i = 0; i < len; i += 1) {
        s = (s * 1103515245 + 12345) & 0x7fffffff;
        data[i] = (s / 0x7fffffff) * 2 - 1;
        data[i] *= 1 - i / len;
      }
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = lowpass;
      const g = ctx.createGain();
      g.gain.value = gain;
      src.connect(filter);
      filter.connect(g);
      g.connect(master);
      src.start();
    } catch {
      // See tone(): sound never breaks the game.
    }
  }

  return {
    /** True once a gesture has let the browser make sound. */
    get enabled() {
      return context !== null && !muted;
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    get muted() {
      return muted;
    },
    /** Call on the first gesture so later sounds are allowed. */
    unlock() {
      ensure();
    },
    flip() {
      noise(0.05, 0.5, 900);
    },
    bumper() {
      tone(880, 0.09, 'sine', 0.5);
      tone(1320, 0.06, 'sine', 0.25);
    },
    lighthouse() {
      tone(523, 0.16, 'triangle', 0.5);
      tone(784, 0.2, 'triangle', 0.4);
    },
    rollover() {
      tone(1175, 0.12, 'sine', 0.45);
    },
    ramp() {
      tone(440, 0.18, 'sine', 0.45, 880);
    },
    save() {
      tone(660, 0.1, 'square', 0.3);
      tone(880, 0.14, 'square', 0.3);
    },
    jackpot() {
      [523, 659, 784, 1047].forEach((freq, i) => {
        window.setTimeout(() => tone(freq, 0.22, 'triangle', 0.5), i * 90);
      });
    },
    multiball() {
      [392, 523, 659, 784].forEach((freq, i) => {
        window.setTimeout(() => tone(freq, 0.16, 'square', 0.28), i * 70);
      });
    },
    extraBall() {
      tone(1047, 0.25, 'sine', 0.5, 1568);
    },
    drain() {
      tone(392, 0.5, 'sawtooth', 0.3, 82);
    },
    over() {
      [330, 262, 196].forEach((freq, i) => {
        window.setTimeout(() => tone(freq, 0.3, 'triangle', 0.4), i * 160);
      });
    },
  };
}
