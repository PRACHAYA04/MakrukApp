// The page's side of the bridge: loads the team's compiled C++ engine and gives the screens the same small API
// they used before (Pos, replay, runSearch). No chess rule or evaluation is written here.
const PC = '.PNSMRK..pnsmrk';
const sqn = (s) => 'abcdefgh'[s & 7] + ((s >> 3) + 1);
const mvn = (m) => sqn(m & 63) + sqn((m >> 6) & 63) + (m >> 12 ? 'm' : '');
const bytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
const Team = {
  x: null, line: null, owner: null,
  mem() { return new Uint8Array(this.x.memory.buffer); },
  async start(evaluation, search, tableMb = 64) {
    let rest = ''; const dv = () => new DataView(this.x.memory.buffer), no = () => 52;
    const wasi = {
      fd_write: (fd, iov, n, res) => { const d = dv(); let sum = 0, s = ''; for (let i = 0; i < n; i++) { const p = d.getUint32(iov + i * 8, true), l = d.getUint32(iov + i * 8 + 4, true); s += new TextDecoder().decode(this.mem().slice(p, p + l)); sum += l; } d.setUint32(res, sum, true);
        rest += s; const L = rest.split('\n'); rest = L.pop(); if (this.line) L.forEach((x) => this.line(x)); return 0; },
      clock_time_get: (id, prec, p) => { dv().setBigUint64(p, BigInt(Math.round((id ? performance.now() : Date.now()) * 1e6)), true); return 0; },
      environ_sizes_get: (a, b) => { dv().setUint32(a, 0, true); dv().setUint32(b, 0, true); return 0; }, environ_get: () => 0,
      random_get: (p, n) => { crypto.getRandomValues(this.mem().subarray(p, p + n)); return 0; }, proc_exit: (c) => { throw new Error('engine stopped: ' + c); }, fd_prestat_get: () => 8, fd_close: () => 0
    };
    const { instance } = await WebAssembly.instantiate(bytes(ENGINE_WASM), { wasi_snapshot_preview1: new Proxy(wasi, { get: (o, k) => o[k] || no, has: () => true }) });
    this.x = instance.exports; if (this.x._initialize) this.x._initialize();
    for (const name in MODEL_FILES) { const b = bytes(MODEL_FILES[name]); this.write(name); const p = this.x.add_file(b.length); this.mem().set(b, p); }
    this.write(evaluation + ' ' + search); if (!this.x.use_engine(tableMb)) throw new Error(this.read());
  },
  write(s) { const b = new TextEncoder().encode(s + '\0'), p = this.x.input(); this.mem().set(b.slice(0, 4095), p); },
  read() { const m = this.mem(), p = this.x.output(); let e = p; while (m[e]) e++; return new TextDecoder().decode(m.slice(p, e)); },
  state() { this.x.state(); return JSON.parse(this.read()); }
};
const ENGINE = ['C', 'alphabeta'];
// One position. The team's Board keeps the history, so repetition and counting are its own.
class Pos {
  constructor(fen) { this.start = fen; this.moves = []; Team.write(fen); Team.x.load(); Team.owner = this; this.take(); }
  hold() { if (Team.owner === this) return; Team.write(this.start); Team.x.load(); for (const m of this.moves) Team.x.play(m & 63, (m >> 6) & 63); Team.owner = this; }
  take() { const s = this.s = Team.state(); this.q = s.q; this.side = s.side; this.k = s.k; }
  legal() { return this.s.legal; }
  chk(c) { return !!this.s.check[c]; }
  dead() { return !!this.s.insufficient; }
  fen() { return this.s.fen; }
  ev() { this.hold(); return Team.x.evaluate_now(); }
  make(m) { this.hold(); Team.x.play(m & 63, (m >> 6) & 63); this.moves.push(m); this.take(); }
}
// Think about a position reached from `start` by `moves`. cb(result, done), scores from White's side.
function runSearch(job, cb) {
  const p = new Pos(job.start); for (const v of job.moves) { const m = p.legal().find((x) => mvn(x) === v); if (m === undefined) return cb(null, true); p.make(m); }
  if (!p.legal().length) return cb(null, true);
  const sg = p.side ? -1 : 1;
  Team.line = (t) => { const m = t.match(/^info depth (\d+) score (cp|mate) (-?\d+) nodes (\d+).* pv ?(.*)$/); if (!m || !m[5]) return; const v = +m[3]; cb({ s: sg * (m[2] === 'cp' ? v : v > 0 ? 30001 - 2 * v : -30000 - 2 * v), d: +m[1], pv: m[5].split(' ') }, false); };
  Team.x.think(job.ms, 0); Team.line = null; const r = JSON.parse(Team.read());
  cb(r.ok ? { s: sg * r.score, d: r.depth, pv: r.pv.split(' ') } : null, true);
}
