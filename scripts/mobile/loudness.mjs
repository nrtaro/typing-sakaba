// 効果音の大きさを、スマホの小さなスピーカーに近づけて測る（音は出さない）。
// 使い方：node scripts/mobile/loudness.mjs [元のURL（開発サーバー）]
// 出口（全体の音量・リミッターのあと）の音に、低い音を弱め（500Hz）、耳につく高さ（2.5kHz前後）を強める補正をかけ、
// 0.05秒ごとの強さの最大（短い音の耳へのつき方）と、0.4秒ごとの強さの最大（音の量感）を dB で出す。
import { open, sleep } from './cdp.mjs';
const base = process.argv[2] ?? 'http://localhost:5292';
setTimeout(() => process.exit(1), 60000).unref();
const p = await open('about:blank', { width: 375, height: 812 });
await p.goto(`${base}/?input=flick&slot=loud`);
await sleep(1500);
const rows = await p.js(`await (async()=>{
  const { MobileSound } = await import('/src/mobile/sound.ts'); const { Sound } = await import('/src/ui/audio.ts');
  const { DEFAULT_SETTINGS } = await import('/src/core/save.ts');
  const bgm = await (await fetch('/assets/bgm/morning.ogg')).arrayBuffer();
  const plays = { 'BGM（朝）': async (s, ac) => { const n = ac.createBufferSource(); n.buffer = await ac.decodeAudioData(bgm.slice(0)); n.connect(s.music); n.start(0, 20); }, '打鍵（正しい字）': (s) => s.key(1), 'ミス': (s) => s.miss(), '怒り': (s) => s.angry(), '素材が足りない': (s) => s.lack(), '料理を出す': (s) => s.serve(), '売上': (s) => s.coin(), '決定': (s) => s.select(), '負け・逃げられた': (s) => s.loss(), '毒きのこ': (s) => s.poison(), '魚がかかる': (s) => s.bite(), '獲物・収穫': (s) => s.gain('fishing'), '狩りの矢': (s) => s.shot(), '来店・時間帯の鐘': (s) => s.bell() };
  const out = [];
  for (const [name, play] of Object.entries(plays)) {
    const row = { name };
    for (const [ver, C] of [['PC版', Sound], ['スマホ版', MobileSound]]) {
      const ac = new OfflineAudioContext(1, 48000 * 1.6, 48000);
      const s = new C({ ...DEFAULT_SETTINGS });
      Object.defineProperty(ac, 'state', { value: 'running' });
      const dest = ac.createBiquadFilter(); dest.type = 'highpass'; dest.frequency.value = 500;
      const pk = ac.createBiquadFilter(); pk.type = 'peaking'; pk.frequency.value = 2500; pk.gain.value = 5; pk.Q.value = 0.8;
      dest.connect(pk).connect(ac.destination);
      s.build(new Proxy(ac, { get: (t, k) => { if (k === 'destination') return dest; const v = t[k]; return typeof v === 'function' ? v.bind(t) : v; } }));
      s.apply({ ...DEFAULT_SETTINGS });
      s.ac = new Proxy(ac, { get: (t, k) => { if (k === 'currentTime') return 0.3; if (k === 'destination') return dest; const v = t[k]; return typeof v === 'function' ? v.bind(t) : v; } });
      try { await play(s, ac); } catch (e) { row[ver] = String(e).slice(0, 60); continue; }
      const d = (await ac.startRendering()).getChannelData(0);
      const top = (sec) => { const n = Math.round(48000 * sec); let m = 0; for (let i = 0; i + n <= d.length; i += n >> 2) { let q = 0; for (let j = i; j < i + n; j++) q += d[j] * d[j]; m = Math.max(m, q / n); } return Math.round(100 * Math.log10(m)) / 10; };
      row[ver + ' 短'] = top(0.05); row[ver + ' 量'] = top(0.4);
    }
    out.push(row);
  }
  return out;
})()`);
console.table(rows);
await p.close();
