// SHED SOUNDS (store, 2026-12-07): quiet sound under next week's sheds, all made here (no recordings) -- rain and
// thunder in the storm shed, wind in the snowed-in shed, a little 8-bit tune in the 8-bit shed, the lights' hum on the
// night shift, the forklift's beeps in the big shed, and the street out the garage door: birds, a dog, the paperboy's
// bell and the paper hitting you. Everything on the studio clock (the garage's lap is the 3D garage's, 150 s), nothing
// by chance. The overlay's volume and mute still rule; the remote has its own switch.
const LAP = 150;
// The 8-bit shed's tune: our own little loop (16 steps, Hz; 0 is a rest).
const TUNE = [523, 0, 659, 784, 0, 659, 523, 0, 587, 0, 698, 880, 0, 698, 587, 0, 523, 0, 659, 784, 1047, 0, 784, 659, 587, 659, 523, 0, 392, 0, 523, 0];
const BASS = [131, 131, 165, 165, 147, 147, 196, 196];

const HOLIDAY = new Set(['THE GINGERBREAD SHED', 'THE ICE RINK SHED', 'THE TOY WORKSHOP', 'THE TANGLED LIGHTS SHED', 'THE BURNT COOKIE SHED', 'THE CHIMNEY SHED', 'THE SNOW GLOBE SHED']);
export function createShedSounds(getCtx) {
  let bed = null, bedKind = '', lastStep = -1, lastU = -1, master = null;
  const ctx = () => { try { return getCtx(); } catch { return null; } };
  function out(a, vol) { if (!master || master.context !== a) { master = a.createGain(); master.connect(a.destination); } master.gain.value = vol; return master; }
  function noiseBuf(a) { const n = a.sampleRate * 2, b = a.createBuffer(1, n, a.sampleRate), d = b.getChannelData(0); let x = 1; for (let i = 0; i < n; i++) { x = (x * 16807) % 2147483647; d[i] = x / 1073741823.5 - 1; } return b; }
  // A steady bed of filtered noise (rain, wind, street hum), or a hum (the night shift's lights).
  function startBed(a, kind) {
    stopBed(); bedKind = kind; if (!kind) return;
    const g = a.createGain(); g.gain.value = 0; g.connect(out(a, master?.gain.value ?? 0));
    let src, f = a.createBiquadFilter(), lfo = null;
    if (kind === 'hum') { src = a.createOscillator(); src.type = 'sine'; src.frequency.value = 120; f.type = 'lowpass'; f.frequency.value = 400; }
    else { src = a.createBufferSource(); src.buffer = noiseBuf(a); src.loop = true;
      if (kind === 'rain') { f.type = 'highpass'; f.frequency.value = 900; }
      else if (kind === 'wind') { f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = 0.8; lfo = a.createOscillator(); lfo.frequency.value = 0.09; const lg = a.createGain(); lg.gain.value = 220; lfo.connect(lg).connect(f.frequency); lfo.start(); }
      else if (kind === 'fire') { f.type = 'bandpass'; f.frequency.value = 1400; f.Q.value = 0.6; }
      else { f.type = 'lowpass'; f.frequency.value = 260; } }
    src.connect(f).connect(g); src.start(); g.gain.linearRampToValueAtTime({ rain: 0.5, wind: 0.6, street: 0.35, hum: 0.12, fire: 0.25 }[kind] || 0.3, a.currentTime + 2);
    bed = { src, g, lfo };
  }
  function stopBed() { if (!bed) return; const { src, g, lfo } = bed; bed = null; bedKind = ''; try { g.gain.setTargetAtTime(0, g.context.currentTime, 0.4); setTimeout(() => { try { src.stop(); lfo?.stop(); g.disconnect(); } catch {} }, 2000); } catch {} }
  function blip(a, f, dur, when = 0, type = 'square', vol = 0.3) { const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + when; o.type = type; o.frequency.setValueAtTime(f, t); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); o.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.02); }
  function burst(a, dur, lp, vol = 0.6, when = 0) { const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(), t = a.currentTime + when; s.buffer = noiseBuf(a); f.type = 'lowpass'; f.frequency.value = lp; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); s.connect(f).connect(g).connect(master); s.start(t); s.stop(t + dur + 0.05); }
  const chirp = (a, when) => { for (let k = 0; k < 3; k++) { const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + when + k * 0.09; o.type = 'sine'; o.frequency.setValueAtTime(3200, t); o.frequency.exponentialRampToValueAtTime(4600, t + 0.06); g.gain.setValueAtTime(0.12, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.07); o.connect(g).connect(master); o.start(t); o.stop(t + 0.08); } };
  const bark = (a, when) => { for (let k = 0; k < 2; k++) { const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + when + k * 0.22; o.type = 'sawtooth'; o.frequency.setValueAtTime(520, t); o.frequency.exponentialRampToValueAtTime(260, t + 0.12); g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.14); o.connect(g).connect(master); o.start(t); o.stop(t + 0.16); } };
  // tick: shed (the dungeon's shed now, '' for none), vol (0..1, already the overlay's volume), tm (studio clock, seconds).
  let lastShed = '';
  function tick(shed, vol, tm) {
    const a = ctx(); if (!a || a.state === 'suspended') return;
    if (shed !== lastShed) { lastShed = shed; lastU = -1; lastStep = -1; }
    const want = !vol ? '' : { 'THE STORM SHED': 'rain', 'THE SNOWED-IN SHED': 'wind', 'THE NIGHT SHIFT SHED': 'hum', 'THE GARAGE': 'street', 'THE ICE RINK SHED': 'wind', 'THE SNOW GLOBE SHED': 'wind', 'THE CHIMNEY SHED': 'fire', 'THE TANGLED LIGHTS SHED': 'hum', 'THE TOY WORKSHOP': 'street', 'THE BURNT COOKIE SHED': 'fire', 'THE GINGERBREAD SHED': 'wind' }[shed] || '';
    out(a, vol * 0.5); if (want !== bedKind) startBed(a, want);
    if (!vol) { lastStep = -1; lastU = -1; return; }
    // The 8-bit shed's tune, on the clock (four steps a second), quietly.
    if (shed === 'THE 8-BIT SHED') { const st = Math.floor(tm * 4); if (st !== lastStep) { if (lastStep >= 0) { const n = TUNE[st % TUNE.length]; if (n) blip(a, n, 0.2, 0, 'square', 0.12); if (st % 4 === 0) blip(a, BASS[(st / 4) % BASS.length], 0.45, 0, 'triangle', 0.22); } lastStep = st; } return; }
    lastStep = -1;
    const u = ((tm % LAP) + LAP) % LAP, crossed = x => lastU >= 0 && ((lastU < x && u >= x) || (lastU > u && (x >= lastU || x < u)));
    if (shed === 'THE STORM SHED') { const k = tm % 37; if (lastU >= 0 && lastU % 37 > k) burst(a, 3, 160, 0.9); }
    if (shed === 'THE BIG SHED') { const k = tm % 40; if (lastU >= 0 && lastU % 40 > k) for (let i = 0; i < 6; i++) blip(a, 1180, 0.18, i * 0.45, 'square', 0.15); }
    // HOLIDAY HAVOC: sleigh bells go by every 30 s on the clock (quietly), in every holiday shed.
    if (HOLIDAY.has(shed)) { const k = tm % 30; if (lastU >= 0 && lastU % 30 > k) for (let i = 0; i < 10; i++) { blip(a, 2640 + (i % 3) * 180, 0.12, i * 0.11, 'triangle', 0.08); blip(a, 3960, 0.06, i * 0.11 + 0.03, 'sine', 0.05); } }
    if (shed === 'THE GARAGE') {
      // Birds while they're on the line (5-44 and 92-140), a few chirps in turn; the dogs; the paperboy's bell and the paper.
      for (const x of [8.5, 13.2, 19.7, 27.1, 33.4, 41, 96.5, 104.3, 113.8, 125.6, 133.1]) if (crossed(x)) chirp(a, 0);
      for (const x of [26, 28.4, 108.5]) if (crossed(x)) bark(a, 0);
      for (const x of [86.4, 138.4]) if (crossed(x)) { blip(a, 2100, 0.25, 0, 'sine', 0.18); blip(a, 2100, 0.25, 0.16, 'sine', 0.18); }
      if (crossed(90.0)) { burst(a, 0.18, 2400, 1.0); blip(a, 90, 0.2, 0, 'sine', 0.5); }
    }
    lastU = shed === 'THE STORM SHED' || shed === 'THE BIG SHED' || HOLIDAY.has(shed) ? tm : u;
  }
  return { tick, stop() { stopBed(); } };
}
