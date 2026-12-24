// Rebuilds the expected answers after the engine or the model changes:
//   node tests/make_fixtures.mjs path/to/thai-chess-main     (needs `make` there first)
// engine.json comes from the team's own ./makruk program; sample.js is the sample game analysed by the app's engine.
import fs from 'node:fs'; import { spawnSync } from 'node:child_process'; import { App } from './load.mjs';
const { Pos, SAMPLE, START, Team, runSearch, replay } = App, cwd = process.argv[2]; let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const F = []; for (let g = 0; g < 12; g++) { const p = new Pos(START); for (let i = 0; i < 150 && p.legal().length && !p.dead(); i++) { p.make(p.legal()[Math.floor(rnd() * p.legal().length)]); if (i % 10 === 9 && p.legal().length) F.push(p.fen()); } }
const ask = (L) => spawnSync('./makruk', { cwd, input: ['use eval C', ...L, 'quit', ''].join('\n'), encoding: 'utf8', maxBuffer: 1e9 }).stdout;
const rows = F.map((fen, i) => { const o = ask(['position ' + fen, 'eval', 'moves', ...(i % 3 ? [] : ['go depth 4'])]).split('makruk> ');
  const ev = +o.find((x) => x.startsWith('eval C') || /white is better\): /.test(x) && /only eval A/.test(x)).match(/white is better\): ([+-]?\d+)/)[1], mv = [...new Set(o.find((x) => /\d+ legal move/.test(x)).match(/\b[a-h][1-8][a-h][1-8]m?\b/g))].sort();
  const s = o.join('').split('\n').filter((x) => /^info depth/.test(x)).map((x) => x.replace(/ time \d+ nps \d+/, '').trim()); return { fen, ev, mv, search: s }; });
fs.writeFileSync(new URL('./data/engine.json', import.meta.url), '[\n' + rows.map((r) => JSON.stringify(r)).join(',\n') + '\n]\n');
const g = replay(START, SAMPLE.m), a = []; for (let k = 0; k < g.F.length; k++) { let r = null; if (k === g.F.length - 1 && g.end) { a.push([g.win < 0 ? 0 : g.win ? -30000 : 30000, []]); break; } runSearch({ start: START, moves: SAMPLE.m.slice(0, k), ms: 700 }, (x) => { r = x || r; }); a.push([r.s, r.pv.slice(0, 5)]); }
fs.writeFileSync(new URL('../js/sample.js', import.meta.url), "// Sample game from the team's games.txt, analysed by the engine in this app (tests/make_fixtures.mjs).\nconst SAMPLE = " + JSON.stringify({ m: SAMPLE.m, a }) + ';\n');
console.log('positions', rows.length, 'searches', rows.filter((r) => r.search.length).length, 'sample', a.length);
