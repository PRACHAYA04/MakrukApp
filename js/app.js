// Screens and state of the app. One rule keeps the pages in step: st.i is the move being looked at, and every
// page (summary, review, compare) reads it and changes it only through goto().
const SPEED = [['เร็ว', 100], ['ปกติ', 300], ['ละเอียด', 1000]];
const SCREENS = ['home', 'import', 'record', 'games', 'result', 'review', 'line'];
// Saved on this device only.
const Store = {
  get(k) { try { return JSON.parse(localStorage.getItem('makruk.' + k)); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem('makruk.' + k, JSON.stringify(v)); return true; } catch (e) { return false; } },
  drop(k) { try { localStorage.removeItem('makruk.' + k); } catch (e) { /* nothing to remove */ } }
};
// Runs the team's search in a worker so the screen stays smooth. The search cannot be interrupted, so stopping
// it means starting a new worker. Where workers are not allowed it runs in the page, with shorter thinking.
class Engine {
  constructor() { this.id = 0; this.cb = null; this.last = null; this.busy = false; this.open(); }
  open() {
    this.up = false; this.busy = false; let w; try { w = this.w = new Worker('js/worker.js'); } catch (e) { this.w = null; return; }
    w.onmessage = (e) => { const d = e.data; if (d.ready) { this.up = true; return; } if (d.failed) return this.local(w); if (d.done) this.busy = false; if (d.id === this.id && this.cb) this.cb(d.res, d.done); };
    w.onerror = () => this.local(w); setTimeout(() => { if (this.w === w && !this.up) this.local(w); }, 8000);
  }
  local(w) { if (this.w !== w) return; w.terminate(); this.w = null; if (this.last) this.run(this.last); }
  run(job) {
    if (this.w) { this.busy = true; this.w.postMessage(job); return; }
    setTimeout(() => { if (job.id !== this.id) return; let r = null; runSearch({ ...job, ms: Math.min(job.ms, 1000) }, (x) => { r = x || r; }); if (job.id === this.id && this.cb) this.cb(r, true); }, 30);
  }
  ask(job, cb) { this.cb = cb; this.last = { ...job, id: ++this.id }; this.run(this.last); }
  stop() { this.cb = null; this.last = null; this.id++; if (this.w && this.busy) { this.w.terminate(); this.open(); } }
}
class Component extends View.Base {
  constructor(root, tpl) {
    super(root, tpl);
    const G = Store.get('games'), games = Array.isArray(G) ? G.filter((x) => x && x.id && Array.isArray(x.mv) && x.mv.length && Array.isArray(x.an) && x.an.length === x.mv.length + 1 && x.start && !replay(x.start, x.mv).bad) : [];
    const old = Store.get('board'), draft = Store.get('text') || (old && old.lst === START && Array.isArray(old.lmv) ? old.lmv.join(' ') : ''); Store.drop('board');
    this.state = { scr: 'home', id: 0, start: START, mv: [], an: null, i: 1, side: 1, k: 0, text: typeof draft === 'string' ? draft : '', undo: '', err: '', tm: SPEED[Store.get('speed')] ? Store.get('speed') : 1, sel: '', games, at: Store.get('at') || {}, note: '', pr: 0, ask: null };
    this.eng = new Engine(); this.job = null; const now = Store.get('now'); if (now) this.load(now);
    const h = location.hash.slice(1); if (SCREENS.includes(h)) this.state.scr = this.allowed(h) ? h : 'home';
    addEventListener('hashchange', () => { const x = location.hash.slice(1) || 'home'; if (this.state.ask) this.setState({ ask: null }); if (SCREENS.includes(x) && x !== this.state.scr) this.show(this.allowed(x) ? x : 'home'); });
    addEventListener('keydown', (e) => { if (e.key === 'Escape') this.answer(false); });
    this.draw();
  }
  allowed(s) { return s === 'result' ? !!this.state.id : s === 'review' || s === 'line' ? !!this.state.an : true; }
  // Changing page never touches the current move or a running analysis.
  show(scr, o = {}) {
    this.setState({ scr, sel: '', err: '', undo: '', ask: null, ...o }); if (location.hash.slice(1) !== scr) try { location.hash = scr; } catch (e) { /* the page still works without the address */ }
    if (scr === 'result') setTimeout(() => { const e = this.root.querySelector('.keys [aria-current="true"]'); if (e) e.scrollIntoView({ block: 'nearest' }); }, 30);
  }
  // Anything that loses data goes through here first. kind lets a running analysis close a question that no longer applies.
  confirm(t, s, y, go, kind = '') { this.back = document.activeElement; this.setState({ ask: { t, s, y, go, kind } }); setTimeout(() => { const e = document.getElementById('no'); if (e) e.focus(); }, 40); }
  answer(yes) { const a = this.state.ask; if (!a) return; this.setState({ ask: null }); if (yes) a.go(); else if (this.back && this.back.focus) this.back.focus(); }
  say(note) { clearTimeout(this.nt); this.setState({ note }); this.nt = setTimeout(() => this.setState({ note: '' }), 4500); }
  game() { const st = this.state, k = st.start + '|' + st.mv.join(' '); if (this.gk !== k) { this.gk = k; this.gv = replay(st.start, st.mv); } return this.gv; }
  rated() { const A = this.state.an; if (!A) return null; if (this.ja !== A) { this.ja = A; this.jv = judge(A, this.game()); } return this.jv; }
  draft() { const t = this.state.text; if (this.dk !== t) { this.dk = t; this.dv = checkRecord(t); } return this.dv; }
  goto(i) { const st = this.state, n = Math.max(1, Math.min(i, st.mv.length)); const at = { ...st.at, [st.id]: n }; if (st.id !== 'job') Store.set('at', at); this.setState({ i: n, k: 0, at }); }
  // Makes a saved game the current one, at the move where the person left it.
  load(id) {
    const x = id === 'sample' ? { start: START, mv: SAMPLE.m, an: SAMPLE.a } : this.state.games.find((g) => g.id === id); if (!x) return false;
    const L = reviewList(judge(x.an, replay(x.start, x.mv))), i = Math.max(1, Math.min(this.state.at[id] || L[0] || 1, x.mv.length));
    Object.assign(this.state, { id, start: x.start, mv: x.mv.slice(), an: x.an, i, k: 0, side: 1 }); Store.set('now', id); return true;
  }
  open(id) { if (this.load(id)) this.show('result'); }
  // The analysis runs on its own: the person may look at other pages or games meanwhile.
  analyse(d) {
    this.eng.stop(); const g = d.g, mv = g.names.map((x) => x.v), n = g.F.length, A = [], ms = SPEED[this.state.tm][1], job = this.job = { text: this.state.text };
    this.show('result', { id: 'job', start: START, mv, an: null, i: 1, k: 0, side: 1, pr: 0 });
    if (d.cut) this.say('เกมจบแล้วที่ตาที่ ' + turn(mv.length) + ' (' + g.end + ') ไม่ได้ใช้ ' + d.cut + ' ครั้งเดินที่เหลือ');
    const go = () => {
      if (this.job !== job) return; const k = A.length;
      if (k === n) return this.finish(job, g, mv, A);
      if (k === n - 1 && g.end) { A.push([g.win < 0 ? 0 : g.win ? -30000 : 30000, []]); return go(); }
      this.eng.ask({ start: START, moves: mv.slice(0, k), ms }, (res, done) => { if (this.job !== job || !done) return; A.push(res ? [res.s, res.pv.slice(0, 5)] : [0, []]); this.setState({ pr: A.length / n }); go(); });
    };
    go();
  }
  finish(job, g, mv, A) {
    this.job = null; const st = this.state, key = mv.join(' '), old = st.games.find((x) => x.start === START && x.mv.join(' ') === key), id = Date.now(), at = { ...st.at }; if (old) delete at[old.id]; delete at.job;
    const games = [{ id, start: START, mv, an: A, win: g.win, end: g.end }].concat(st.games.filter((x) => x !== old)).slice(0, 60), ok = Store.set('games', games); Store.set('at', at);
    const o = { games, at, pr: 1 }; if (st.text === job.text) { o.text = ''; Store.set('text', ''); } if (st.ask && st.ask.kind === 'job') o.ask = null; Object.assign(this.state, o);
    if (st.id === 'job' || (old && st.id === old.id)) this.load(id);
    this.say(ok ? 'วิเคราะห์เสร็จแล้ว เก็บไว้ใน "เกมของฉัน"' : 'เครื่องนี้เก็บเกมไว้ไม่ได้ คัดลอกบันทึกไว้ก่อนออก');
  }
  cancel() { this.job = null; this.eng.stop(); Object.assign(this.state, { id: 0, mv: [], an: null }); const now = Store.get('now'); if (now) this.load(now); this.show('import'); }
  remove(id) {
    const st = this.state, games = st.games.filter((x) => x.id !== id), at = { ...st.at }; delete at[id]; Store.set('games', games); Store.set('at', at); const o = { games, at };
    if (Store.get('now') === id) Store.drop('now'); if (st.id === id) Object.assign(o, { id: 0, mv: [], an: null, i: 1 }); this.setState(o);
  }
  imp() { const d = this.draft(); if (!d.ok) return this.setState({ err: d.err });
    if (this.job) return this.confirm('หยุดเกมที่กำลังวิเคราะห์ไหม', 'เอนจินวิเคราะห์ได้ทีละเกม เกมก่อนหน้าทำไปแล้ว ' + Math.round(this.state.pr * 100) + '% และจะไม่ถูกเก็บไว้', 'เริ่มเกมใหม่', () => this.analyse(d), 'job');
    this.analyse(d); }
  clear() {
    if (this.state.undo) return this.setText(this.state.undo); const t = this.state.text; if (!t.trim()) return this.setText('');
    this.confirm('ล้างบันทึกการเดินไหม', 'บันทึก ' + this.draft().g.names.length + ' ครั้งเดินจะถูกล้างออกจากช่องและกระดาน', 'ล้าง', () => this.setText('', t));
  }
  // The board can only show the part of a record that is right. Going on from there drops the rest, so ask.
  keepGood(go) { const d = this.draft(); if (d.ok || !d.g.names.length) return go(); this.confirm('ตัดส่วนที่ผิดออกไหม', d.err + ' ส่วนตั้งแต่ตรงนั้นไปจะถูกตัดออก', 'ตัดออก', go); }
  setText(t, undo = '') { Store.set('text', t); this.setState({ text: t, err: '', undo, sel: '' }); }
  file(e) {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return; if (f.size > 2e6) return this.setState({ err: 'ไฟล์ใหญ่เกินไป เลือกไฟล์ข้อความที่มีบันทึกการเดิน' });
    f.text().then((t) => { const r = parseRecord(t), d = checkRecord(t); if (!r.mv.length) return this.setState({ err: 'ไม่พบบันทึกการเดินในไฟล์นี้' }); const x = r.mv.concat(r.bad || []).join(' '), old = this.state.text.trim();
      const use = () => { this.setText(x); if (d.err) this.setState({ err: d.err }); else if (r.games > 1) this.say('ไฟล์นี้มี ' + r.games + ' เกม ใช้เกมแรก'); };
      if (old && old !== x) this.confirm('ใช้บันทึกจากไฟล์แทนของเดิมไหม', 'บันทึกที่อยู่ในช่องตอนนี้จะถูกแทนที่', 'ใช้จากไฟล์', use); else use(); }, () => this.setState({ err: 'เปิดไฟล์นี้ไม่ได้' }));
  }
  renderVals() {
    const st = this.state, set = (o) => this.setState(o), rec = st.scr === 'record', g = st.mv.length ? this.game() : null, J = g ? this.rated() : null, D = st.scr === 'import' || rec ? this.draft() : null;
    const lin = st.scr === 'line' && !!J, rev = st.scr === 'review' && !!J, brd = rec || lin || rev, n = g ? Math.max(1, Math.min(st.i, g.names.length)) : 1, last = g ? g.names[n - 1] : null, j = J ? J[n - 1] : null, L = J ? reviewList(J) : [];
    const head = (x) => (x.win >= 0 ? (x.win ? 'ดำชนะ' : 'ขาวชนะ') : x.end ? 'เสมอ' : 'ยังไม่จบเกม'), len = (m) => Math.ceil(m / 2) + ' ตา';
    const X = (s) => 15 + 45 * ((s & 7) + 0.5), Y = (s) => 15 + 45 * (7 - (s >> 3) + 0.5), box = (s, i) => 'M' + (X(s) - 22.5 + i) + ' ' + (Y(s) - 22.5 + i) + ' h' + (45 - 2 * i) + ' v' + (45 - 2 * i) + ' h-' + (45 - 2 * i) + ' Z';
    let B = { pcs: [], cells: [], lastP: 'M0 0', arrow: 'M0 0', chk: 'M0 0', sel: 'M0 0', dots: 'M0 0' }, W2 = null, k = 0;
    if (brd) {
      let fen, lv = '', hint = '', bad = null, ct = null, par = 0, legal = [], tg = [];
      if (rec) { const m = D.g.names.length; fen = D.g.F[m]; lv = m ? D.g.names[m - 1].v : ''; ct = D.g.C[m]; par = m % 2; }
      else if (lin) { const l = st.side ? st.an[n - 1][1] : [last.v].concat(st.an[n][1].slice(0, 4)); W2 = words(g.F[n - 1], l); k = Math.min(st.k, W2.o.length); fen = W2.F[k]; lv = k ? l[k - 1] : ''; hint = k < W2.o.length ? l[k] : ''; par = k % 2; }
      else { fen = g.F[n]; lv = last.v; bad = j.k ? j : null; hint = bad ? bad.bv : ''; ct = g.C[n]; par = n % 2; }
      const p = new Pos(fen); if (rec && !D.g.end) { legal = p.legal(); tg = st.sel ? legal.filter((m) => sqn(m & 63) === st.sel).map((m) => sqn((m >> 6) & 63)) : []; }
      const pcs = []; for (let r = 7; r >= 0; r--) for (let f = 0; f < 8; f++) { const s = r * 8 + f, q = p.q[s]; if (!q) continue; const mv = lv && sq(lv.slice(2, 4)) === s, o = mv ? sq(lv.slice(0, 2)) : s, t = PC[q].toLowerCase(), b = q >> 3;
        pcs.push({ o: SHAPES[t].o, b: SHAPES[t].b, g: SHAPES[t].g, e: SHAPES[t].e || 'M0 0', l: b ? '#F3DDB0' : '#3A1F10', fb: b ? 'url(#lxb)' : 'url(#lxw)', fg: 'url(#lxg)', x: X(s) - 22.5 + 'px', y: Y(s) - 22.5 + 'px', dx: X(o) - X(s) + 'px', dy: Y(o) - Y(s) + 'px', an: mv ? (par ? 'slideA' : 'slideB') + ' 0.3s ease-out' : 'none' }); }
      let arrow = 'M0 0'; if (hint) { const a = sq(hint.slice(0, 2)), b = sq(hint.slice(2, 4)), x1 = X(a), y1 = Y(a), d = Math.hypot(X(b) - x1, Y(b) - y1), u = (X(b) - x1) / d, v = (Y(b) - y1) / d, P = (t, h) => (x1 + u * t - v * h).toFixed(1) + ' ' + (y1 + v * t + u * h).toFixed(1); arrow = 'M' + P(8, 3) + ' L' + P(d - 13, 3) + ' L' + P(d - 13, 9) + ' L' + P(d - 1, 0) + ' L' + P(d - 13, -9) + ' L' + P(d - 13, -3) + ' L' + P(8, -3) + ' Z'; }
      const put = (v) => this.keepGood(() => this.setText(D.g.names.map((x) => x.v).concat(v).join(' ')));
      B = { pcs, arrow, dots: tg.map((s) => { const q = sq(s), r = p.q[q] ? 15 : 6; return 'M' + (X(q) - r) + ' ' + Y(q) + ' a' + r + ' ' + r + ' 0 1 0 ' + 2 * r + ' 0 a' + r + ' ' + r + ' 0 1 0 -' + 2 * r + ' 0 Z'; }).join(' ') || 'M0 0', sel: st.sel && rec ? box(sq(st.sel), 1.5) : 'M0 0',
        lastP: lv ? box(sq(lv.slice(0, 2)), 1) + ' ' + box(sq(lv.slice(2, 4)), 1) : 'M0 0', lastC: bad ? TINT[bad.k] : '#5FE0B0', chk: p.chk(p.side) ? box(p.k[p.side], 1) : 'M0 0',
        cells: Array.from({ length: 64 }, (_, i) => { const s = (7 - (i >> 3)) * 8 + (i & 7), q = sqn(s), c = p.q[s]; return { l: q + (c ? ' ' + NM[c & 7] + (c >> 3 ? 'ดำ' : 'ขาว') : ''), go: () => { if (!rec) return; if (tg.includes(q)) put(mvn(legal.find((m) => sqn(m & 63) === st.sel && sqn((m >> 6) & 63) === q))); else set({ sel: c && (c >> 3) === p.side && st.sel !== q && !D.g.end ? q : '' }); } }; }),
        hasB: !!bad, bg: bad ? MARK[bad.k] : '', bx: last ? Math.min(362, X(sq(last.v.slice(2, 4))) + 9) + 'px' : '0', by: last ? Math.max(1, Y(sq(last.v.slice(2, 4))) - 33) + 'px' : '0', bc: bad ? TINT[bad.k] : '#000', cntT: ct ? 'นับศักดิ์ ' + ct[0] + ' / ' + ct[1] : '', hasC: !!ct };
    }
    const cnt = (q, c) => J.filter((x, i) => (q < 0 ? x.star : x.k === q) && g.names[i].side === c).length, W = st.an ? st.an.map((a) => winProb(a[0])) : [0.5, 0.5], gx = (i) => i * 346 / (W.length - 1), gy = (w) => 4 + (1 - w) * 48, line = 'M' + W.map((w, i) => gx(i).toFixed(1) + ' ' + gy(w).toFixed(1)).join(' L');
    const score = (i) => g.end && g.win < 0 && i === g.names.length ? 'เสมอ' : lead(st.an[i][0]), nx = L.find((x) => x > n) || L[0], ends = W2 ? k >= W2.o.length : false, M = rec ? D.g.names.length : 0;
    const sec = (m) => { const s = Math.round(m * SPEED[st.tm][1] / 1000 * 1.1); return s < 60 ? Math.max(1, s) + ' วินาที' : Math.ceil(s / 60) + ' นาที'; };
    return {
      ...B, brd, home: st.scr === 'home', imp: st.scr === 'import', gamesO: st.scr === 'games', record: rec, result: st.scr === 'result', review: rev, liney: lin, inner: ['record', 'result', 'review', 'line'].includes(st.scr), tabsO: !rec, moves: rev || lin,
      title: rec ? 'เดินบนกระดาน' : rev || lin ? 'ตาที่ ' + turn(n) : 'สรุปเกม', backL: rec ? 'กลับไปหน้านำเข้าเกม' : 'หน้าแรก', back: () => this.show(rec ? 'import' : 'home'), recO: rec,
      tabs: [['result', 'สรุป'], ['review', 'ทบทวน'], ['line', 'เทียบตาเดิน']].map(([s, t]) => { const on = s === st.scr; return { t, on: on ? 'page' : 'false', c: on ? '#FFE9BE' : '#D3B48C', o: on ? 1 : 0, f: this.allowed(s) ? 1 : 0.45, go: () => (this.allowed(s) ? this.show(s) : this.say('รอให้วิเคราะห์เสร็จก่อน')) }; }),
      toHome: () => this.show('home'), toImp: () => this.show('import'), toRec: () => this.show('record'), toGames: () => this.show('games'), toSample: () => this.open('sample'),
      hasNow: !!g, nowT: g ? (J ? 'ทบทวนต่อ' : 'กำลังวิเคราะห์ ' + Math.round(st.pr * 100) + '%') : '', nowS: g ? head(g) + ' ' + len(g.names.length) + (J ? ' อยู่ที่ตาที่ ' + turn(n) : '') : '', toNow: () => this.show(J ? 'review' : 'result'),
      doImp: () => this.imp(), text: st.text, edit: (e) => this.setText(e.target.value), err: st.err, hasE: !!st.err, file: (e) => this.file(e), clrT: st.undo ? 'เอาคืน' : 'ล้างทั้งหมด', clrO: !st.text && !st.undo, clear: () => this.clear(),
      speeds: SPEED.map((x, i) => ({ t: x[0], on: i === st.tm ? 'true' : 'false', bg: i === st.tm ? '#2F6B57' : 'transparent', c: i === st.tm ? '#FFFFFF' : '#3A1F10', go: () => { Store.set('speed', i); set({ tm: i }); } })),
      est: D ? (D.g.names.length ? 'อ่านได้ ' + D.g.names.length + ' ครั้งเดิน' + (D.g.end ? ' ' + head(D.g) + ' (' + D.g.end + ')' : '') + ' วิเคราะห์ประมาณ ' + sec(D.g.names.length) : 'วางบันทึก เปิดไฟล์ หรือเดินบนกระดานก็ได้') : '',
      recT: rec ? (D.g.end ? head(D.g) + ' ' + D.g.end : 'ตาที่ ' + turn(M + 1) + ' เดิน') : '', recS: rec ? (M ? 'ล่าสุด: ' + D.g.names[M - 1].t : 'แตะหมาก แล้วแตะช่องที่จะไป') : '', recE: rec && !D.ok && !!st.text ? D.err + ' กระดานแสดงถึงก่อนหน้านั้น' : '', recB: !M, recBack: () => this.keepGood(() => this.setText(D.g.names.slice(0, -1).map((x) => x.v).join(' '))), recGo: () => { if (M) this.keepGood(() => { if (!D.ok) this.setText(D.g.names.map((x) => x.v).join(' ')); this.imp(); }); },
      glist: st.games.map((x) => ({ t: head(x) + ' ' + len(x.mv.length), d: new Date(x.id).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' }) + (st.at[x.id] ? ' ดูถึงตาที่ ' + turn(st.at[x.id]) : ''), bd: st.id === x.id ? '#E3B65B' : '#8A5A32', cur: st.id === x.id ? 'true' : 'false', go: () => this.open(x.id), dl: 'ลบเกม ' + head(x) + ' ' + len(x.mv.length), del: () => this.confirm('ลบเกมนี้ไหม', head(x) + ' ' + len(x.mv.length) + ' วันที่ ' + new Date(x.id).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' }) + ' ลบแล้วเอาคืนไม่ได้', 'ลบเกม', () => this.remove(x.id)) })), noG: !st.games.length,
      askO: !!st.ask, askT: st.ask ? st.ask.t : '', askS: st.ask ? st.ask.s : '', askY: st.ask ? st.ask.y : '', yes: () => this.answer(true), no: () => this.answer(false),
      note: st.note, hasN: !!st.note, copyO: st.scr === 'result', copy: () => { const no = () => this.say('คัดลอกไม่ได้ในเบราว์เซอร์นี้'); try { navigator.clipboard.writeText(st.mv.join(' ')).then(() => this.say('คัดลอกบันทึกการเดินแล้ว'), no); } catch (e) { no(); } },
      wait: !!g && !J, ready: !!J, pw: Math.round(st.pr * 100) + '%', cancel: () => this.confirm('หยุดวิเคราะห์ไหม', 'ผลที่ทำไปแล้ว ' + Math.round(st.pr * 100) + '% จะหายไป แต่บันทึกการเดินยังอยู่', 'หยุดวิเคราะห์', () => this.cancel(), 'job'), rT: g ? head(g) : '', rS: g ? (g.end ? g.end + ' ในตาที่ ' : 'บันทึกไว้ถึงตาที่ ') + Math.ceil(g.names.length / 2) : '', rF: g && g.win === 1 ? 'url(#lxb)' : 'url(#lxw)', rG: 'url(#lxg)', rC: '#F3DDB0',
      rows: J ? [['★', 'ตรงกับที่แนะนำ', TINT[0], -1], ['?!', 'ไม่แม่น', TINT[1], 1], ['?', 'พลาด', TINT[2], 2], ['??', 'พลาดหนัก', TINT[3], 3]].map((r) => ({ g: r[0], t: r[1], c: r[2], a: cnt(r[3], 0), b: cnt(r[3], 1) })) : [],
      kT: J ? (L.length ? 'ตาที่ควรทบทวน ' + L.length + ' ตา' : 'เกมนี้ไม่มีตาที่พลาด') : '', keys: L.map((i) => ({ n: 'ตาที่ ' + turn(i), m: g.names[i - 1].t, g: MARK[J[i - 1].k], c: TINT[J[i - 1].k], on: i === n ? 'true' : 'false', bg: i === n ? 'rgba(63,138,112,0.55)' : 'rgba(28,14,7,0.72)', bd: i === n ? '#E3B65B' : '#8A5A32', go: () => { this.goto(i); this.show('review'); } })),
      line, area: line + ' L346 28 L0 28 Z', cur: 'M' + gx(n) + ' 0 V56', gd: J ? L.map((i) => 'M' + (gx(i) - 4) + ' ' + gy(W[i]) + ' a4 4 0 1 0 8 0 a4 4 0 1 0 -8 0 Z').join(' ') || 'M0 0' : 'M0 0', max: g ? g.names.length : 1, pos: n, seek: (e) => this.goto(+e.target.value), hereT: g ? 'ตาที่ ' + turn(n) + ' ' + last.t : '', toRev: () => this.show('review'),
      ev: J ? score(n) : '', mvT: last ? last.t : '', cl: j ? (j.k ? LABEL[j.k] : j.star ? 'ตรงกับที่แนะนำ' : 'ดี') : '', clc: j ? ['#2F6B57', '#805600', '#A34A05', '#A8261C'][j.k] : '#2F6B57', bestT: j && j.k ? 'ควรเดิน' + j.bt : '', hasBest: !!(j && j.k),
      p0: n <= 1, n0: !g || n >= g.names.length, prev: () => this.goto(n - 1), nxt: () => this.goto(n + 1), nbO: !L.length, nbT: !L.length ? 'ไม่มีตาที่พลาด' : 'จุดพลาดถัดไป' + (L.includes(n) ? ' (' + (L.indexOf(n) + 1) + '/' + L.length + ')' : ''), nb: () => nx && this.goto(nx), toLine: () => { set({ side: 1, k: 0 }); this.show('line'); },
      sides: ['เดินจริง', 'ควรเดิน'].map((t, i) => ({ t: !j ? t : i && j.star ? 'ควรเดิน (ตรงกัน)' : t + ' ' + score(i ? n - 1 : n), on: i === st.side ? 'true' : 'false', bg: i === st.side ? '#F5E6C6' : 'transparent', c: i === st.side ? '#3A1F10' : '#F0D9B0', go: () => set({ side: i, k: 0 }) })),
      ln: W2 ? W2.o.map((t, i) => ({ t, b: i === k ? '#E7CD98' : 'transparent', f: i === k ? 700 : 400, o: i < k ? 0.62 : 1, go: () => set({ k: i + 1 }) })) : [], lxT: ends ? 'เริ่มใหม่' : 'เดินต่อ', lx: () => set({ k: ends ? 0 : k + 1 })
    };
  }
}

// Fit the 390-wide layout to any screen.
const root = document.getElementById('app');
function fit() { if (/^(TEXTAREA|INPUT)$/.test(document.activeElement?.tagName) && innerWidth === fit.w) return; fit.w = innerWidth; const w = innerWidth, h = innerHeight, z = Math.min(w / 390, h / 762); root.style.zoom = z; root.style.height = h / z + 'px'; }
addEventListener('resize', fit); addEventListener('focusout', () => setTimeout(fit, 250)); fit();
// The page itself only needs the board, so its search table is small. The worker uses the team default (64 MB).
Team.start(...ENGINE, 8).then(() => new Component(root, document.getElementById('ui')), () => { root.textContent = 'เบราว์เซอร์นี้เปิดเอนจินไม่ได้ ลองใช้ Chrome หรือ Safari รุ่นใหม่'; root.style.padding = '40px 24px'; });
