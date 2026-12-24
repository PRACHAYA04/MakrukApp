// Everything that is not drawing: playing a record through, reading text, rating moves. Tested by tests/logic.test.mjs.
const START = 'rnsmksnr/8/pppppppp/8/8/PPPPPPPP/8/RNSKMSNR w - - 0 1';
const NM = ['', 'เบี้ย', 'ม้า', 'โคน', 'เม็ด', 'เรือ', 'ขุน'];
const sq = (s) => (s.charCodeAt(0) - 97) + (+s[1] - 1) * 8;
const find = (p, v) => p.legal().find((x) => mvn(x) === v || mvn(x) === v + 'm');
const LABEL = ['', 'ไม่แม่น', 'พลาด', 'พลาดหนัก'], MARK = ['', '?!', '?', '??'], TINT = ['#2F6B57', '#D9A21B', '#D9731B', '#C2362B'];
// Plays a game through the team's Board. F = FEN after each move, C = counting state, end/win = how it ended.
function replay(start, mv) {
  const p = new Pos(start), F = [p.fen()], names = [], C = []; let end = '', win = -1;
  const count = () => { const [mode, now, lim] = p.s.count; C.push(mode ? [now + (/ count=\d+,\d+,\d+,\d+,1/.test(p.fen()) ? 1 : 0), lim] : null); };
  count();
  for (const v of mv) {
    if (names.length >= 800) return { bad: v, n: names.length };
    const m = find(p, v); if (m === undefined) return { bad: v, n: names.length };
    const a = p.q[m & 63], b = p.q[(m >> 6) & 63]; names.push({ v: mvn(m), t: NM[a & 7] + ' ' + sqn(m & 63) + (b ? ' กิน' + NM[b & 7] + ' ' : ' ไป ') + sqn((m >> 6) & 63) + (m >> 12 ? ' หงาย' : ''), cap: b, side: p.side });
    p.make(m); count(); F.push(p.fen()); const s = p.s;
    if (!s.legal.length) { if (p.chk(p.side)) { win = p.side ^ 1; end = 'รุกจน'; } else end = 'อับ'; }
    else if (s.insufficient) end = 'หมากไม่พอรุกจน'; else if (s.counted) end = 'นับครบ ' + s.count[2]; else if (s.repeated) end = 'เดินซ้ำ 3 ครั้ง';
    if (end) break;
  }
  return { F, names, C, end, win, p };
}
// Reads a pasted or opened record. Accepts plain moves, numbered moves, "name | moves" lines (games.txt) and
// "opening: / moves:" blocks (the match files). Only the first game is used; `games` says how many there were.
function parseRecord(text) {
  const L = text.replace(/^\uFEFF/, '').split(/\r?\n/), M = L.filter((x) => /^\s*moves:/i.test(x)), P = L.filter((x) => x.includes('|') && /[a-h][1-8]-?[a-h][1-8]/i.test(x.split('|').pop()));
  let body = text, games = 1;
  if (M.length) { const k = L.indexOf(M[0]); let op = ''; for (let i = k - 1; i >= 0 && !/^\s*moves:/i.test(L[i]); i--) if (/^\s*opening:/i.test(L[i])) { op = L[i]; break; } body = (op + ' ' + M[0]).replace(/(opening|moves):/gi, ' '); games = M.length; }
  else if (P.length) { body = P[0].split('|').pop(); games = P.length; }
  const mv = []; let bad = '';
  for (let t of body.replace(/^\uFEFF/, '').toLowerCase().split(/[\s,;]+/)) {
    t = t.replace(/^\d+\.+/, ''); if (!t || /^(1-0|0-1|1\/2-1\/2|1\/2|\*)$/.test(t)) continue;
    const m = t.match(/^([a-h][1-8])[-x]?([a-h][1-8])(m?)$/); if (!m) { bad = t; break; } mv.push(m[1] + m[2] + m[3]);
  }
  return { mv, bad, games };
}
// Checks a record. ok = can be analysed; g holds the part that could be played even when something is wrong.
function checkRecord(text) {
  const r = parseRecord(text); let g = replay(START, r.mv), err = '', cut = 0;
  if (g.bad) { err = 'ครั้งเดินที่ ' + (g.n + 1) + ' (' + g.bad + ') ' + (g.n >= 800 ? 'เกินที่รับได้ 800 ครั้ง' : 'เดินไม่ได้ในตำแหน่งนั้น'); g = replay(START, r.mv.slice(0, g.n)); }
  else if (r.bad) err = 'อ่านคำว่า "' + r.bad.slice(0, 20) + '" ไม่ได้ ใช้รูปแบบ e3e4 คั่นด้วยช่องว่าง';
  else if (!r.mv.length) err = 'ยังไม่มีบันทึกการเดิน ตัวอย่างรูปแบบ: e3e4 d6d5';
  else cut = r.mv.length - g.names.length;
  return { g, err, ok: !err, cut, games: r.games };
}
const winProb = (s) => s > 29000 ? 1 : s < -29000 ? 0 : 1 / (1 + Math.exp(-s / 400));
const turn = (n) => Math.ceil(n / 2) + (n % 2 ? ' ขาว' : ' ดำ');
// Score in words, from White's side.
function lead(s) {
  const who = s > 0 ? 'ขาว' : 'ดำ', a = Math.abs(s); if (a >= 30000) return who + 'ชนะ'; if (a > 29000) return who + 'รุกจนใน ' + Math.ceil((30000 - a) / 2);
  return a < 1 ? 'เท่ากัน' : who + 'นำ ' + (a / 100).toFixed(2);
}
// The moves of a line in words, and the position after each.
function words(f, l) { const p = new Pos(f), F = [p.fen()], o = []; for (const v of l) { const m = find(p, v); if (m === undefined) break; const c = p.q[(m >> 6) & 63] & 7; o.push(NM[p.q[m & 63] & 7] + ' ' + v.slice(0, 2) + (c ? ' กิน' + NM[c] + ' ' : ' ไป ') + v.slice(2, 4) + (m >> 12 ? ' หงาย' : '')); p.make(m); F.push(p.fen()); } return { o, F }; }
// Rates every move by how much winning chance it gave away. A[i] = [score, best line] before move i + 1.
function judge(A, g) {
  return g.names.map((m, i) => {
    const b = A[i][1], star = b[0] === m.v, loss = star || !b[0] ? 0 : (winProb(A[i][0]) - winProb(A[i + 1][0])) * (m.side ? -1 : 1);
    return { k: loss >= 0.25 ? 3 : loss >= 0.12 ? 2 : loss >= 0.06 ? 1 : 0, star, bv: b[0] || '', bt: b[0] ? words(g.F[i], [b[0]]).o[0] || '' : '' };
  });
}
// The moves worth reviewing (1-based). The summary list and the "next" button both use this one list.
const reviewList = (J) => J.map((q, i) => q.k > 1 ? i + 1 : 0).filter(Boolean);
