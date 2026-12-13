// Every sound is synthesised in WebAudio — sword clashes, bow twangs,
// nova booms, heal chimes, coin sparkles and a quiet vale drone. No audio
// files, no network. Starts on the first user gesture; M mutes.
export function makeAudio() {
  let ctx = null;
  let master = null;
  let muted = false;
  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
    drone();
    return true;
  }
  function tone(freq, dur, type = 'sine', gain = 0.16, slideTo = null, delay = 0) {
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g); g.connect(master);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }
  function noise(dur, gain = 0.12, freq = 1200, delay = 0) {
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const len = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource(); src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass'; filter.frequency.value = freq; filter.Q.value = 0.8;
    const g = ctx.createGain(); g.gain.value = gain;
    src.connect(filter); filter.connect(g); g.connect(master);
    src.start(t0);
  }
  function drone() {
    // A soft two-note vale drone under everything.
    for (const [freq, gain] of [[98, 0.035], [147, 0.022], [196, 0.014]]) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle'; osc.frequency.value = freq;
      g.gain.value = gain;
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.value = 0.07; lfoGain.gain.value = gain * 0.5;
      lfo.connect(lfoGain); lfoGain.connect(g.gain);
      osc.connect(g); g.connect(master);
      osc.start(); lfo.start();
    }
  }
  return {
    get muted() { return muted; },
    unlock() { ensure(); },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    select() { tone(660, 0.07, 'triangle', 0.08); },
    move() { noise(0.14, 0.05, 500); tone(220, 0.12, 'triangle', 0.05, 180); },
    sword() { noise(0.12, 0.16, 3200); tone(1400, 0.16, 'square', 0.045, 700); },
    bow() { tone(900, 0.14, 'triangle', 0.1, 300); noise(0.08, 0.06, 2000); },
    nova() { noise(0.45, 0.22, 300); tone(120, 0.45, 'sine', 0.24, 45); },
    heal() { [523, 659, 784].forEach((f, i) => tone(f, 0.22, 'sine', 0.1, null, i * 0.08)); },
    shield() { tone(392, 0.25, 'triangle', 0.12, 523); },
    miss() { noise(0.16, 0.07, 1600); tone(500, 0.14, 'sine', 0.05, 320); },
    hurt() { tone(180, 0.16, 'sawtooth', 0.1, 110); },
    death() { tone(330, 0.5, 'triangle', 0.14, 82); noise(0.3, 0.08, 700); },
    coin() { tone(1320, 0.09, 'square', 0.05); tone(1760, 0.14, 'square', 0.05, null, 0.07); },
    turn() { tone(440, 0.1, 'triangle', 0.07); tone(587, 0.12, 'triangle', 0.07, null, 0.08); },
    enemyTurn() { tone(233, 0.16, 'triangle', 0.09); tone(175, 0.2, 'triangle', 0.09, null, 0.1); },
    victory() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.34, 'triangle', 0.13, null, i * 0.13)); },
    defeat() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.4, 'triangle', 0.12, null, i * 0.16)); },
  };
}
