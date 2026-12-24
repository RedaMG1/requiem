// @ts-nocheck
import { readFile } from '../files';
/** Sons fabriqués sur place : vent, pas, tintement des bougies, cloche au loin. La musique est celle du jeu. */
export function createSound({ musical = true } = {}) {
  let ctx = null, out, music, noiseBuffer;
  const env = (node, at, peak, attack, decay) => { const g = ctx.createGain(); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(peak, at + attack); g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay); node.connect(g); g.connect(out); return g; };
  const tone = (f, peak, decay, type = 'sine', attack = 0.005, delay = 0) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; const t = ctx.currentTime + delay; env(o, t, peak, attack, decay); o.start(t); o.stop(t + attack + decay + 0.05); };
  const hiss = (peak, decay, freq, q = 1) => { const s = ctx.createBufferSource(); s.buffer = noiseBuffer; s.playbackRate.value = 0.8 + Math.random() * 0.4; const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q; s.connect(f); env(f, ctx.currentTime, peak, 0.004, decay); s.start(0, Math.random()); s.stop(ctx.currentTime + decay + 0.1); };
  const NOTES = [523.25, 587.33, 698.46, 783.99, 880, 1046.5, 1174.7]; let last = 0, step = 0;
  return {
    async start() {
      if (ctx) return void ctx.resume();
      ctx = new AudioContext(); out = ctx.createGain(); out.gain.value = 0.8; out.connect(ctx.destination);
      noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = noiseBuffer.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const wind = ctx.createBufferSource(); wind.buffer = noiseBuffer; wind.loop = true; const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 260; const g = ctx.createGain(); g.gain.value = 0.07; wind.connect(f); f.connect(g); g.connect(out); wind.start();
      const lfo = ctx.createOscillator(), depth = ctx.createGain(); lfo.frequency.value = 0.07; depth.gain.value = 0.035; lfo.connect(depth); depth.connect(g.gain); lfo.start();
      if (musical) try { const buffer = await ctx.decodeAudioData((await readFile('audio/music0.ogg')).buffer); music = ctx.createBufferSource(); music.buffer = buffer; music.loop = true; const mg = ctx.createGain(); mg.gain.setValueAtTime(0, ctx.currentTime); mg.gain.linearRampToValueAtTime(0.5, ctx.currentTime + 4); music.connect(mg); mg.connect(out); music.start(); } catch {}
    },
    mute(quiet) { if (out) out.gain.value = quiet ? 0 : 0.8; },
    pause() { ctx?.suspend(); }, resume() { ctx?.resume(); },
    step(run) { if (!ctx) return; hiss(run ? 0.16 : 0.09, 0.09, 380 + 120 * (step++ % 2), 1.2); tone(70, run ? 0.12 : 0.06, 0.07); },
    candle() { if (!ctx || ctx.currentTime - last < 0.07) return; last = ctx.currentTime; const n = NOTES[Math.floor(Math.random() * NOTES.length)]; tone(n, 0.05, 1.3); tone(n * 2.01, 0.018, 0.8); hiss(0.03, 0.2, 2600); },
    flame() { if (!ctx) return; [261.6, 392, 523.3, 783.9].forEach((n, i) => tone(n, 0.1, 2.4, 'triangle', 0.02, i * 0.09)); hiss(0.14, 0.8, 900, 0.6); },
    gate() { if (!ctx) return; tone(58, 0.35, 1.8, 'sawtooth', 0.05); hiss(0.2, 1.4, 320, 0.8); this.bell(); },
    bell() { if (!ctx) return; [[98, 0.16, 7], [196.6, 0.09, 5], [235, 0.07, 4], [294, 0.05, 3], [392, 0.03, 2.4]].forEach(([n, p, d]) => tone(n, p, d, 'sine', 0.004)); },
    clash() { if (!ctx) return; hiss(0.4, 0.5, 1800, 0.7); tone(110, 0.4, 0.9, 'sawtooth'); tone(116, 0.3, 0.9, 'square'); },
  };
}
