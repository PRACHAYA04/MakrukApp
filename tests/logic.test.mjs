// node --test tests/        (Node 18 or newer, nothing to install)
import test from 'node:test'; import assert from 'node:assert/strict'; import { App, data } from './load.mjs';
const { Team, Pos, mvn, runSearch, SAMPLE, START, replay, parseRecord, checkRecord, turn, lead, words, judge, reviewList, winProb } = App;
const FIX = JSON.parse(data('engine.json')), G = (f) => data(f).trim().split(/\s+/);
const make = (fen, list) => { const p = new Pos(fen); for (const v of list) { const m = p.legal().find((x) => mvn(x) === v); assert.ok(m !== undefined, v); p.make(m); } return p; };

test('E01 คะแนน Eval C ตรงกับโปรแกรม makruk ของทีมทุกตำแหน่ง', () => { for (const r of FIX) { const p = new Pos(r.fen); assert.equal(p.ev() * (p.side ? -1 : 1), r.ev, r.fen); } });
test('E02 ตาที่เดินได้ตรงกับโปรแกรมของทีมทุกตำแหน่ง', () => { for (const r of FIX) assert.deepEqual(new Pos(r.fen).legal().map(mvn).sort(), r.mv, r.fen); });
test('E03 ผลค้นหา Alpha-Beta ความลึก 1-4 ตรงกับโปรแกรมของทีม (คะแนน จำนวนโหนด เส้นเดิน)', () => { let n = 0; for (const r of FIX.filter((x) => x.search.length)) { new Pos(r.fen); const o = []; Team.line = (x) => { if (/^info depth/.test(x)) o.push(x.replace(/ time \d+ nps \d+/, '').trim()); }; Team.x.think(0, 4); Team.line = null; assert.deepEqual(o, r.search, r.fen); n++; } assert.ok(n > 10); });
test('E04 ค้นหาแล้วกระดานไม่เปลี่ยน และเส้นที่แนะนำเดินได้จริงทุกครั้ง', () => { for (const r of FIX.slice(0, 20)) { let out; runSearch({ start: r.fen, moves: [], ms: 40 }, (x, d) => { if (d) out = x; }); assert.ok(out && out.pv[0]); assert.equal(words(r.fen, out.pv).o.length, out.pv.length); } });

test('R01 ตำแหน่งเริ่ม ขาวเดินได้ 23 แบบ', () => assert.equal(new Pos(START).legal().length, 23));
test('R02 เบี้ยถึงแถว 6 ต้องหงายเป็นเม็ด', () => { const p = new Pos('4k3/8/8/P7/8/8/8/3K4 w - - 0 1'); const m = p.legal().filter((x) => mvn(x).startsWith('a5')); assert.deepEqual(m.map(mvn), ['a5a6m']); p.make(m[0]); assert.equal(p.q[40], 4); });
test('R03 ไม่ใส่ m ต่อท้ายเบี้ยหงายก็อ่านได้', () => { const r = replay('4k3/8/8/P7/8/8/8/3K3R w - - 0 1', ['a5a6']); assert.equal(r.names[0].v, 'a5a6m'); });
test('R04 รุกจน: เกม 2 ขาวชนะ เกม 3 ดำชนะ', () => { const a = replay(START, G('game2_white_wins.txt')), b = replay(START, G('game3_black_wins.txt')); assert.deepEqual([a.end, a.win, a.names.length], ['รุกจน', 0, 183]); assert.deepEqual([b.end, b.win, b.names.length], ['รุกจน', 1, 220]); });
test('R05 อับเป็นเสมอ', () => { const r = replay('k7/7R/1K6/8/8/8/8/8 w - - 0 1', ['h7b7']); assert.deepEqual([r.end, r.win], ['อับ', -1]); });
test('R06 เดินซ้ำ 3 ครั้งเป็นเสมอ', () => { const r = replay(START, G('game4_draw.txt')); assert.deepEqual([r.end, r.win], ['เดินซ้ำ 3 ครั้ง', -1]); });
test('R07 หมากไม่พอรุกจนเป็นเสมอ', () => { const r = replay('4k3/8/8/8/8/4n3/4K3/8 w - - 0 1', ['e2e3']); assert.equal(r.end, 'หมากไม่พอรุกจน'); });
test('R08 นับศักดิ์เริ่มและครบแล้วเสมอ', () => { let p = new Pos('4k3/8/8/8/8/8/8/R2K4 b - - 0 1'); const mv = []; let r; for (let i = 0; i < 80; i++) { const L = p.legal(); if (!L.length) break; const seen = L.map((m) => { const q = make('4k3/8/8/8/8/8/8/R2K4 b - - 0 1', mv); q.make(m); return [m, q]; }).filter(([, q]) => !q.s.insufficient && !q.s.repeated && q.legal().length); const [m, q] = seen[(i * 7) % seen.length]; mv.push(mvn(m)); p = q; if (q.s.counted) break; } r = replay('4k3/8/8/8/8/8/8/R2K4 b - - 0 1', mv); assert.match(r.end, /^นับครบ \d+$/); assert.equal(r.win, -1); assert.ok(r.C.some(Boolean)); });
test('R09 ตาที่ผิดกฎถูกปฏิเสธ พร้อมบอกครั้งเดิน', () => { const r = replay(START, ['e3e4', 'e6e4']); assert.deepEqual([r.bad, r.n], ['e6e4', 1]); });

test('I01 บันทึกปกติ', () => { const d = checkRecord('e3e4 d6d5 g1e2'); assert.ok(d.ok); assert.equal(d.g.names.length, 3); });
test('I02 ตัวใหญ่ จุลภาค ขึ้นบรรทัด ขีดกลาง และ BOM', () => assert.deepEqual(parseRecord('\uFEFFE3E4, d6-d5\r\ng1e2').mv, ['e3e4', 'd6d5', 'g1e2']));
test('I03 มีเลขตาและผลเกมปนมา', () => { const r = parseRecord('1. e3e4 d6d5 2.g1e2 g8e7 1-0'); assert.deepEqual([r.mv, r.bad], [['e3e4', 'd6d5', 'g1e2', 'g8e7'], '']); });
test('I04 ไฟล์ games.txt หลายเกม ใช้เกมแรกและบอกจำนวน', () => { const r = parseRecord('draw | e3e4 d6d5\nwhite wins | d3d4 e6e5'); assert.deepEqual([r.mv, r.games], [['e3e4', 'd6d5'], 2]); });
test('I05 ไฟล์ผลแข่งของทีม (opening / moves) ต่อตาเปิดให้ครบ', () => { const d = checkRecord(data('match_file.txt')); assert.equal(d.games, 2); assert.ok(d.ok, d.err); assert.equal(d.g.names[0].v, 'd3d4'); });
test('I06 ช่องว่างเปล่า', () => { const d = checkRecord('  \n '); assert.equal(d.ok, false); assert.match(d.err, /ยังไม่มีบันทึก/); });
test('I07 คำที่อ่านไม่ได้ บอกคำนั้น และเก็บส่วนที่ถูกไว้', () => { const d = checkRecord('e3e4 hello d6d5'); assert.match(d.err, /hello/); assert.equal(d.g.names.length, 1); });
test('I08 ตาผิดกฎ บอกลำดับครั้งเดิน', () => { const d = checkRecord('e3e4 d6d5 a1h8'); assert.match(d.err, /ครั้งเดินที่ 3 \(a1h8\)/); assert.equal(d.g.names.length, 2); });
test('I09 มีตาต่อหลังเกมจบ ตัดออกและบอกจำนวน', () => { const d = checkRecord(data('game2_white_wins.txt') + ' a1a2 a2a3'); assert.ok(d.ok); assert.equal(d.cut, 2); });
test('I10 บันทึกยาวเกิน 800 ครั้งไม่ทำให้แอปล่ม', () => { const c = ['g1e2', 'g8e7', 'e2g1', 'e7g8']; const d = checkRecord(Array.from({ length: 1200 }, (_, i) => c[i % 4]).join(' ')); assert.ok(d.g.end || !d.ok); });

test('A01 ชื่อตา ขาว/ดำ ถูกต้อง', () => assert.deepEqual([1, 2, 47, 48].map(turn), ['1 ขาว', '1 ดำ', '24 ขาว', '24 ดำ']));
test('A02 คะแนนเป็นคำอ่านถูกฝ่าย', () => assert.deepEqual([135, -1196, 0, 29995, -29990, 30000, -30000].map(lead), ['ขาวนำ 1.35', 'ดำนำ 11.96', 'เท่ากัน', 'ขาวรุกจนใน 3', 'ดำรุกจนใน 5', 'ขาวชนะ', 'ดำชนะ']));
test('A03 โอกาสชนะอยู่ในช่วง 0-1 และเพิ่มตามคะแนน', () => { let p = -1; for (let s = -30000; s <= 30000; s += 500) { const w = winProb(s); assert.ok(w >= p && w >= 0 && w <= 1); p = w; } });
test('A04 เดินตรงกับที่แนะนำไม่ถูกนับว่าพลาด แม้คะแนนตก', () => { const g = replay(START, ['e3e4']); assert.deepEqual(judge([[0, ['e3e4']], [-900, []]], g).map((x) => [x.k, x.star]), [[0, true]]); });
test('A05 คิดความพลาดถูกฝั่งทั้งขาวและดำ', () => { const g = replay(START, ['e3e4', 'd6d5']); const J = judge([[0, ['g1e2']], [-500, ['g8e7']], [300, []]], g); assert.deepEqual(J.map((x) => x.k), [3, 3]); assert.deepEqual(judge([[0, ['g1e2']], [500, ['g8e7']], [100, []]], replay(START, ['e3e4', 'd6d5'])).map((x) => x.k), [0, 0]); });
test('A06 ไม่มีเส้นแนะนำก็ไม่ล่ม', () => assert.equal(judge([[0, []], [-900, []]], replay(START, ['e3e4']))[0].k, 0));
test('A07 เกมตัวอย่างข้อมูลครบทุกตา และเส้นแนะนำเดินได้จริง', () => { const g = replay(START, SAMPLE.m); assert.equal(SAMPLE.a.length, g.F.length); SAMPLE.a.forEach((a, i) => assert.equal(words(g.F[i], a[1]).o.length, a[1].length)); assert.ok(reviewList(judge(SAMPLE.a, g)).length); });
