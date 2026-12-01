// Tiny WebAudio synth: SFX + a looping sea-shanty style tune. No audio files needed.
(function () {
  let ctx = null, master = null, musicGain = null, sfxGain = null, muted = false, timer = null, step = 0, nextT = 0, song = null;
  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    ctx = new AC(); master = ctx.createGain(); master.gain.value = muted ? 0 : 0.8; master.connect(ctx.destination);
    musicGain = ctx.createGain(); musicGain.gain.value = 0.22; musicGain.connect(master);
    sfxGain = ctx.createGain(); sfxGain.gain.value = 0.6; sfxGain.connect(master);
    // iOS unlock
    const b = ctx.createBuffer(1, 1, 22050), s = ctx.createBufferSource(); s.buffer = b; s.connect(ctx.destination); s.start(0);
  }
  let noiseBuf = null;
  function noise() { if (!noiseBuf) { noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } const s = ctx.createBufferSource(); s.buffer = noiseBuf; return s; }
  function tone(type, f0, f1, dur, vol, t0, dest) {
    const t = t0 || ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(dest || sfxGain); o.start(t); o.stop(t + dur + 0.02);
  }
  function nz(freq, q, dur, vol, sweep) {
    const t = ctx.currentTime, s = noise(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = 'bandpass'; f.frequency.setValueAtTime(freq, t); if (sweep) f.frequency.exponentialRampToValueAtTime(sweep, t + dur); f.Q.value = q;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(sfxGain); s.start(t); s.stop(t + dur + 0.02);
  }
  const SFX = {
    swish: () => nz(1800, 1.2, 0.16, 0.5, 5000),
    hit: () => { tone('square', 180, 60, 0.12, 0.25); nz(900, 0.8, 0.1, 0.5); },
    clang: () => { tone('triangle', 1400, 1200, 0.18, 0.18); tone('square', 2100, 1900, 0.08, 0.08); },
    coin: () => { const t = ctx.currentTime; tone('square', 988, 0, 0.07, 0.12, t); tone('square', 1319, 0, 0.18, 0.12, t + 0.07); },
    gem: () => { const t = ctx.currentTime; [784, 988, 1175, 1568].forEach((f, i) => tone('triangle', f, 0, 0.12, 0.15, t + i * 0.05)); },
    health: () => { const t = ctx.currentTime; [523, 659, 784].forEach((f, i) => tone('sine', f, 0, 0.18, 0.2, t + i * 0.07)); },
    shoot: () => { nz(700, 0.5, 0.25, 0.9, 200); tone('square', 120, 40, 0.15, 0.3); },
    jump: () => tone('sine', 300, 620, 0.14, 0.15),
    hurt: () => { tone('sawtooth', 260, 90, 0.25, 0.2); },
    enemyDie: () => { tone('sawtooth', 200, 50, 0.4, 0.15); nz(500, 1, 0.3, 0.3, 120); },
    roar: () => { tone('sawtooth', 90, 45, 0.9, 0.3); nz(300, 0.6, 0.8, 0.4, 80); },
    magic: () => { tone('sine', 400, 1200, 0.3, 0.12); tone('triangle', 600, 1800, 0.25, 0.08); },
    slam: () => { tone('sine', 80, 30, 0.5, 0.6); nz(200, 0.5, 0.5, 0.7, 60); },
    barrel: () => { nz(400, 1.5, 0.2, 0.6, 150); tone('triangle', 160, 80, 0.15, 0.2); },
    win: () => { const t = ctx.currentTime; [392, 523, 659, 784, 1047].forEach((f, i) => tone('square', f, 0, 0.25, 0.1, t + i * 0.12)); },
    lose: () => { const t = ctx.currentTime; [392, 330, 262, 196].forEach((f, i) => tone('triangle', f, 0, 0.35, 0.15, t + i * 0.2)); },
  };
  function play(n) { if (!ctx || muted) return; try { SFX[n] && SFX[n](); } catch (e) { } }
  // ---- music ----
  const N = (s) => s.split(' ').map((x) => (x === '-' ? 0 : 440 * Math.pow(2, (parseInt(x, 10) - 9) / 12)));
  const SONGS = {
    // semitone offsets from A4-ish table (0 = C4). 6/8 jig feel, D minor
    sea: { bpm: 300, mel: N('2 5 9 9 7 5 4 7 10 10 9 7 5 9 12 12 10 9 7 5 4 2 4 5 2 5 9 9 7 5 4 7 10 9 7 4 2 4 5 4 2 - 2 - - -'), bass: N('-10 -10 -10 -7 -7 -7 -9 -9 -9 -10 -10 -10') },
    boss: { bpm: 380, mel: N('2 2 5 2 8 7 2 2 5 2 9 8 2 2 14 11 8 7 5 4 13 13 11 8 9 11 8'), bass: N('-10 -10 -11 -11 -13 -13 -10 -10 -12 -12 -11 -11') },
    calm: { bpm: 200, mel: N('9 - 7 5 4 - 2 - 4 5 7 - 9 - - - 12 - 10 9 7 - 5 - 4 2 4 - 2 - - -'), bass: N('-10 -10 -7 -7 -12 -12 -10 -10') },
  };
  function schedule() {
    if (!ctx || !song) return;
    const spb = 60 / song.bpm;
    while (nextT < ctx.currentTime + 0.25) {
      const m = song.mel[step % song.mel.length];
      if (m) tone('triangle', m, 0, spb * 1.6, 0.35, nextT, musicGain);
      if (step % 2 === 0) { const b = song.bass[(step / 2 | 0) % song.bass.length]; if (b) tone('sine', b / 2, 0, spb * 1.8, 0.5, nextT, musicGain); }
      if (step % 3 === 0) { // little percussion
        const s = noise(), f = ctx.createBiquadFilter(), g = ctx.createGain(); f.type = 'highpass'; f.frequency.value = 6000; g.gain.setValueAtTime(0.06, nextT); g.gain.exponentialRampToValueAtTime(0.001, nextT + 0.05); s.connect(f); f.connect(g); g.connect(musicGain); s.start(nextT); s.stop(nextT + 0.06);
      }
      nextT += spb; step++;
    }
  }
  function music(name) {
    if (!ctx) return; song = name ? SONGS[name] : null; step = 0; nextT = ctx.currentTime + 0.05;
    if (!timer) timer = setInterval(schedule, 80);
  }
  function setMuted(m) { muted = m; if (master) master.gain.value = m ? 0 : 0.8; try { localStorage.setItem('pg_muted', m ? '1' : '0'); } catch (e) { } }
  try { muted = localStorage.getItem('pg_muted') === '1'; } catch (e) { }
  window.Snd = { init, play, music, setMuted, get muted() { return muted; } };
})();
