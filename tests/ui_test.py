"""Taps through the real app in a phone-sized browser.
   pip install playwright && playwright install chromium
   python3 tests/ui_test.py [folder for screenshots]"""
import functools, glob, http.server, json, pathlib, re, sys, threading, time
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = ROOT / "tests" / "data"
SHOTS = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(ROOT)))
threading.Thread(target=server.serve_forever, daemon=True).start()
URL = f"http://localhost:{server.server_port}/"
results = []


class App:
    def __init__(self, browser, w=390, h=780, sw="block", init=None):
        self.ctx = browser.new_context(viewport={"width": w, "height": h}, device_scale_factor=2, has_touch=True, is_mobile=True, locale="th-TH", service_workers=sw)
        if init: self.ctx.add_init_script(init)
        self.p = self.ctx.new_page(); self.p.set_default_timeout(6000); self.errors = []
        self.p.on("pageerror", lambda e: self.errors.append(str(e)))
        self.go()

    def go(self, h=""):
        self.p.goto("about:blank"); self.p.goto(URL + h); self.p.locator("#app button").first.wait_for(); self.wait(150)

    def wait(self, ms=120): self.p.wait_for_timeout(ms)
    def tap(self, name, exact=True): self.p.get_by_role("button", name=name, exact=exact).first.tap(); self.wait()
    def text(self): return self.p.inner_text("#app")
    def title(self): return self.p.inner_text("#app h1")
    def ls(self, k): return self.p.evaluate("k=>JSON.parse(localStorage.getItem('makruk.'+k))", k)
    def sample(self): self.tap("เกมของฉัน"); self.tap("ดูเกมตัวอย่าง")
    def load(self, f): self.tap("นำเข้าเกม"); self.p.set_input_files("input[type=file]", str(f)); self.wait(250)
    def done(self, s=90): self.p.get_by_text("ตรงกับที่แนะนำ").first.wait_for(timeout=s * 1000); self.wait()
    def asking(self): return self.p.get_by_role("alertdialog").count() == 1
    def shot(self, n):
        if SHOTS: self.wait(350); self.p.screenshot(path=str(SHOTS / f"{n}.png"))
    def pieces(self): return self.p.evaluate("()=>[...document.querySelectorAll('#app [aria-label]')].map(e=>e.getAttribute('aria-label')).filter(x=>/^[a-h][1-8] /.test(x)).join('|')")


def case(name):
    def deco(fn):
        def run(b, **k):
            t = time.time()
            try: fn(b); results.append((name, True, "")); print("ok  ", name, f"{time.time() - t:.1f}s")
            except Exception as e: results.append((name, False, str(e).split("\n")[0][:200])); print("FAIL", name, "->", str(e)[:300])
        CASES.append(run); return run
    return deco


CASES = []


@case("S01 เลือกตาจากหน้าสรุป แล้วหน้าทบทวนและเทียบตาเดินเปิดตาเดียวกัน")
def _(b):
    a = App(b); a.sample(); a.shot("1-summary"); r = a.p.locator(".keys button").nth(3); n = r.inner_text().split("ตาที่ ")[1].strip(); r.tap(); a.wait()
    assert a.title() == "ตาที่ " + n, a.title(); a.shot("2-review"); a.tap("เทียบตาเดิน"); assert a.title() == "ตาที่ " + n; a.shot("3-compare"); assert not a.errors, a.errors


@case("S02 เลื่อนตาในหน้าเทียบตาเดิน แล้วหน้าทบทวนกับสรุปตามไปด้วย")
def _(b):
    a = App(b); a.sample(); a.tap("เทียบตาเดิน"); t0 = a.title(); a.tap("เดินหน้าหนึ่งครั้งเดิน"); a.tap("เดินหน้าหนึ่งครั้งเดิน"); t = a.title(); assert t != t0
    s = a.p.inner_text("#app h1 + span"); a.tap("ทบทวน"); assert a.title() == t and a.p.inner_text("#app h1 + span") == s, "score differs between pages"; a.tap("สรุป"); assert t in a.text(), "summary does not show " + t


@case("S03 แตะกราฟในหน้าสรุป แล้วทุกหน้าย้ายไปตานั้น")
def _(b):
    a = App(b); a.sample(); a.p.get_by_label("เลือกตาจากกราฟ").evaluate("e=>{e.value=101;e.dispatchEvent(new Event('input',{bubbles:true}))}"); a.wait(); assert "ตาที่ 51 ขาว" in a.text()
    a.tap("ทบทวน"); assert a.title() == "ตาที่ 51 ขาว"; a.tap("เทียบตาเดิน"); assert a.title() == "ตาที่ 51 ขาว"


@case("S04 จำนวนและลำดับจุดพลาดในหน้าสรุปตรงกับปุ่มจุดพลาดถัดไป")
def _(b):
    a = App(b); a.sample(); keys = [x.split("ตาที่ ")[1].strip() for x in a.p.locator(".keys button").all_inner_texts()]; a.p.locator(".keys button").first.tap(); a.wait(); seen = []
    for _ in keys: seen.append(a.title().replace("ตาที่ ", "")); a.p.get_by_role("button", name=re.compile("^จุดพลาดถัดไป")).tap(); a.wait(60)
    assert seen == keys, (seen, keys); assert a.title() == "ตาที่ " + keys[0]
    n = int(re.search(r"ตาที่ควรทบทวน (\d+) ตา", (a.tap("สรุป"), a.text())[1])[1]); assert n == len(keys)


@case("S05 รายการในหน้าสรุปไฮไลต์ตาที่กำลังดูอยู่")
def _(b):
    a = App(b); a.sample(); a.p.locator(".keys button").nth(5).tap(); a.wait(); t = a.title(); a.tap("สรุป"); a.wait(200); c = a.p.locator('.keys [aria-current="true"]'); assert c.count() == 1 and t in c.inner_text(); assert c.is_visible(); a.shot("4-summary-current")


@case("S06 ออกไปหน้าแรกแล้วกดทบทวนต่อ กลับมาที่เดิม")
def _(b):
    a = App(b); a.sample(); a.tap("ทบทวน"); a.tap("เดินหน้าหนึ่งครั้งเดิน"); t = a.title(); a.tap("หน้าแรก"); assert t in a.text(); a.shot("5-home"); a.tap("ทบทวนต่อ", False); assert a.title() == t


@case("S07 ปิดแอปแล้วเปิดใหม่ เกมและตาที่ดูค้างไว้ยังอยู่")
def _(b):
    a = App(b); a.sample(); a.tap("ทบทวน"); a.tap("เดินหน้าหนึ่งครั้งเดิน"); t = a.title(); a.go(); assert t in a.text(); a.tap("ทบทวนต่อ", False); assert a.title() == t


@case("S08 แต่ละเกมจำตาที่ดูค้างไว้ของตัวเอง")
def _(b):
    a = App(b); a.load(DATA / "game1_short_40.txt"); a.tap("เร็ว"); a.tap("วิเคราะห์เกม"); a.done(); a.tap("ทบทวน"); a.p.get_by_label("เลื่อนไปครั้งเดินที่ต้องการ").evaluate("e=>{e.value=9;e.dispatchEvent(new Event('input',{bubbles:true}))}"); a.wait(); assert a.title() == "ตาที่ 5 ขาว"
    a.tap("หน้าแรก"); a.sample(); a.tap("ทบทวน"); s = a.title(); assert s != "ตาที่ 5 ขาว"; a.tap("หน้าแรก"); a.tap("เกมของฉัน"); assert "ดูถึงตาที่ 5 ขาว" in a.text(); a.shot("6-games"); a.tap("ยังไม่จบเกม", False); a.tap("ทบทวน"); assert a.title() == "ตาที่ 5 ขาว"


@case("S09 ปุ่มย้อนกลับของมือถือถอยทีละหน้า ไม่ออกจากแอป")
def _(b):
    a = App(b); a.sample(); a.tap("ทบทวน"); a.tap("เทียบตาเดิน"); t = a.title(); a.p.go_back(); a.wait(); assert a.p.get_by_label("เลื่อนไปครั้งเดินที่ต้องการ").count() == 1 and a.title() == t; a.p.go_back(); a.wait(); assert a.title() == "สรุปเกม"


@case("S10 กระดานกับช่องข้อความเป็นบันทึกเดียวกัน")
def _(b):
    a = App(b); a.tap("นำเข้าเกม"); a.p.fill("#mv", "e3e4 d6d5"); a.wait(); a.tap("เดินบนกระดาน"); assert "ตาที่ 2 ขาว เดิน" in a.text(); a.tap("g1 ม้าขาว"); a.tap("e2"); a.shot("7-record"); a.tap("กลับไปหน้านำเข้าเกม"); assert a.p.input_value("#mv") == "e3e4 d6d5 g1e2"
    a.tap("เดินบนกระดาน"); a.tap("ถอยหนึ่งครั้ง"); a.tap("กลับไปหน้านำเข้าเกม"); assert a.p.input_value("#mv") == "e3e4 d6d5"


@case("S11 สลับ เดินจริง / ควรเดิน แล้วกระดานเปลี่ยนตาม และแตะบรรทัดไหนไปตานั้น")
def _(b):
    a = App(b); a.sample(); a.p.locator(".keys button").nth(3).tap(); a.tap("เทียบตาเดิน"); p0 = a.pieces(); a.p.locator("ol button").nth(1).tap(); a.wait(); p1 = a.pieces(); assert p1 != p0; a.tap("เดินจริง", False); assert a.pieces() == p0; a.p.locator("ol button").nth(1).tap(); a.wait(); assert a.pieces() not in (p0, p1)


@case("F01 ไม่มีโหมดกระดานวิเคราะห์ และหน้าเดินบนกระดานไม่บอกตาที่ดีที่สุด")
def _(b):
    a = App(b); assert a.p.get_by_role("button", name="เดินบนกระดาน").count() == 0; a.sample(); assert a.p.locator("nav button").all_inner_texts() == ["สรุป", "ทบทวน", "เทียบตาเดิน"]; a.tap("ทบทวน"); assert "ลองเดินต่อ" not in a.text()
    a.tap("หน้าแรก"); a.tap("นำเข้าเกม"); a.tap("เดินบนกระดาน"); a.wait(1500); assert "ดีที่สุด" not in a.text() and "FEN" not in a.text()


@case("F02 เดินผิดกฎบนกระดานไม่ได้ และเดินผิดฝั่งไม่ได้")
def _(b):
    a = App(b); a.tap("นำเข้าเกม"); a.tap("เดินบนกระดาน"); a.tap("e3 เบี้ยขาว"); a.tap("e5"); a.tap("d6 เบี้ยดำ"); a.tap("d5"); a.tap("กลับไปหน้านำเข้าเกม"); assert a.p.input_value("#mv") == ""


@case("F03 เดินเกมบนกระดาน 40 ครั้ง แล้ววิเคราะห์ ได้บันทึกตรงทุกตา")
def _(b):
    a = App(b); mv = (DATA / "game1_short_40.txt").read_text().split(); a.tap("นำเข้าเกม"); a.tap("เร็ว"); a.tap("เดินบนกระดาน")
    for m in mv:
        for q in (m[:2], m[2:4]): a.p.locator(f'#app button[aria-label^="{q}"]').first.tap()
        a.wait(25)
    a.tap("วิเคราะห์เกม"); a.shot("8-progress"); a.done(); assert a.ls("games")[0]["mv"] == mv; assert a.ls("text") == ""; assert 'เก็บไว้ใน "เกมของฉัน"' in a.text()


@case("F04 ออกจากหน้าระหว่างวิเคราะห์ เอนจินทำต่อจนเสร็จ ไม่ค้าง")
def _(b):
    a = App(b); a.load(DATA / "game1_short_40.txt"); a.tap("เร็ว"); a.tap("วิเคราะห์เกม"); a.wait(300); a.tap("หน้าแรก"); assert "กำลังวิเคราะห์" in a.text(); a.sample(); t = a.title(); a.p.wait_for_function("(JSON.parse(localStorage['makruk.games']||'[]')).length===1", timeout=60000); a.wait(); assert "ดำชนะ" in a.text() and a.title() == t, "finishing must not replace the game being viewed"
    a.tap("หน้าแรก"); a.tap("เกมของฉัน"); a.tap("ยังไม่จบเกม", False); assert "ตรงกับที่แนะนำ" in a.text()


@case("F05 หยุดวิเคราะห์กลางคัน บันทึกที่นำเข้าไม่หาย")
def _(b):
    a = App(b); a.load(DATA / "game3_black_wins.txt"); t = a.p.input_value("#mv"); a.tap("วิเคราะห์เกม"); a.wait(400); a.tap("หยุด แล้วกลับไปแก้บันทึก"); a.tap("หยุดวิเคราะห์"); assert a.p.input_value("#mv") == t; a.tap("กลับหน้าแรก"); assert "กำลังวิเคราะห์" not in a.text()


@case("F06 ปิดแอประหว่างวิเคราะห์ เปิดใหม่บันทึกยังอยู่")
def _(b):
    a = App(b); a.load(DATA / "game3_black_wins.txt"); t = a.p.input_value("#mv"); a.tap("วิเคราะห์เกม"); a.wait(300); a.go(); a.tap("นำเข้าเกม"); assert a.p.input_value("#mv") == t


@case("F07 กดแท็บอื่นก่อนวิเคราะห์เสร็จ บอกให้รอ ไม่ล่ม")
def _(b):
    a = App(b); a.load(DATA / "game3_black_wins.txt"); a.tap("วิเคราะห์เกม"); a.tap("ทบทวน"); assert "รอให้วิเคราะห์เสร็จก่อน" in a.text() and a.title() == "สรุปเกม" and not a.errors


@case("F08 วิเคราะห์เกมเดิมซ้ำ ไม่มีรายการซ้ำ")
def _(b):
    a = App(b)
    for _ in range(2): a.load(DATA / "game1_short_40.txt"); a.tap("เร็ว"); a.tap("วิเคราะห์เกม"); a.done(); a.tap("หน้าแรก")
    assert len(a.ls("games")) == 1


@case("F09 ข้อความผิดบอกจุดที่ผิด และไม่เริ่มวิเคราะห์")
def _(b):
    a = App(b); a.tap("นำเข้าเกม"); a.tap("วิเคราะห์เกม"); assert "ยังไม่มีบันทึกการเดิน" in a.text(); a.p.fill("#mv", "e3e4 d6d5 a1h8"); a.tap("วิเคราะห์เกม"); assert "ครั้งเดินที่ 3 (a1h8)" in a.text(); a.shot("9-error"); a.p.fill("#mv", "e3e4 abc"); a.tap("วิเคราะห์เกม"); assert '"abc"' in a.text()


@case("F10 ล้างแล้วเอาคืนได้")
def _(b):
    a = App(b); a.tap("นำเข้าเกม"); a.p.fill("#mv", "e3e4 d6d5"); a.wait(); a.tap("ล้างทั้งหมด"); a.tap("ล้าง"); assert a.p.input_value("#mv") == ""; a.tap("เอาคืน"); assert a.p.input_value("#mv") == "e3e4 d6d5"


@case("F11 ไฟล์หลายเกมใช้เกมแรกและแจ้งให้รู้ ไฟล์ที่ไม่ใช่บันทึกถูกปฏิเสธ")
def _(b):
    a = App(b); a.load(DATA / "match_file.txt"); assert "ไฟล์นี้มี 2 เกม ใช้เกมแรก" in a.text(); assert a.p.input_value("#mv").startswith("d3d4"); a.p.set_input_files("input[type=file]", files=[{"name": "x.txt", "mimeType": "text/plain", "buffer": b"hello world"}]); a.wait(200); assert "ไม่พบบันทึกการเดินในไฟล์นี้" in a.text()


@case("F12 ลบเกมที่เปิดอยู่ แอปไม่อ้างเกมที่ไม่มีแล้ว")
def _(b):
    a = App(b); a.load(DATA / "game1_short_40.txt"); a.tap("เร็ว"); a.tap("วิเคราะห์เกม"); a.done(); a.tap("หน้าแรก"); a.tap("เกมของฉัน"); a.tap("ลบเกม ยังไม่จบเกม", False); assert len(a.ls("games")) == 1; a.tap("ลบเกม"); assert a.ls("games") == []; a.tap("กลับหน้าแรก"); assert "ทบทวนต่อ" not in a.text(); a.go("#review"); assert "นำเข้าเกม" in a.text() and not a.errors


@case("F13 ปุ่มตาแรกและตาสุดท้ายกดเลยขอบไม่ได้")
def _(b):
    a = App(b); a.sample(); a.tap("ทบทวน"); s = a.p.get_by_label("เลื่อนไปครั้งเดินที่ต้องการ"); set_ = lambda v: (s.evaluate("(e,v)=>{e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}))}", v), a.wait()); set_(1); assert a.p.get_by_label("ถอยหนึ่งครั้งเดิน").is_disabled(); set_(220); assert a.p.get_by_label("เดินหน้าหนึ่งครั้งเดิน").is_disabled() and "ดำชนะ" in a.text(); a.tap("เทียบตาเดิน"); assert not a.errors


@case("F14 ข้อมูลเก่าหรือเสียในเครื่องไม่ทำให้แอปล่ม และเกมเก่ายังเปิดได้")
def _(b):
    a = App(b, init="if(location.protocol!=='about:'&&!localStorage['makruk.seen']){localStorage['makruk.seen']='1';localStorage['makruk.games']=JSON.stringify([{id:5,start:'rnsmksnr/8/pppppppp/8/8/PPPPPPPP/8/RNSKMSNR w - - 0 1',mv:['e3e4'],an:[[0,['g1e2']],[-20,[]]],win:-1,end:''},{id:6,mv:'x'},null]);localStorage['makruk.at']='{\"5\":99}';localStorage['makruk.speed']='9';localStorage['makruk.now']='77';localStorage['makruk.board']=JSON.stringify({lst:'rnsmksnr/8/pppppppp/8/8/PPPPPPPP/8/RNSKMSNR w - - 0 1',lmv:['e3e4','d6d5']})}")
    a.tap("นำเข้าเกม"); assert a.p.input_value("#mv") == "e3e4 d6d5", "draft from the old board mode is kept"; a.tap("กลับหน้าแรก"); a.tap("เกมของฉัน"); a.tap("ยังไม่จบเกม", False); a.tap("ทบทวน"); assert a.title() == "ตาที่ 1 ขาว" and not a.errors, a.errors


@case("F15 เครื่องที่เก็บข้อมูลไม่ได้ ยังใช้งานได้และแจ้งให้รู้")
def _(b):
    a = App(b, init="Storage.prototype.setItem=()=>{throw new Error('full')}"); a.load(DATA / "game1_short_40.txt"); a.tap("เร็ว"); a.tap("วิเคราะห์เกม"); a.done(); assert "เก็บเกมไว้ไม่ได้" in a.text(); a.tap("ทบทวน"); assert not a.errors


@case("F16 เบราว์เซอร์ที่ไม่มี Web Worker ยังวิเคราะห์ได้")
def _(b):
    a = App(b, init="window.Worker=undefined"); a.load(DATA / "game1_short_40.txt"); a.tap("เร็ว"); a.tap("วิเคราะห์เกม"); a.done(); assert len(a.ls("games")) == 1


@case("F17 ใช้แบบออฟไลน์ได้หลังเปิดครั้งแรก")
def _(b):
    a = App(b, sw="allow"); a.p.evaluate("navigator.serviceWorker.ready.then(()=>1)"); a.wait(800); a.ctx.set_offline(True); a.p.reload(); a.wait(700); a.load(DATA / "game1_short_40.txt"); a.tap("เร็ว"); a.tap("วิเคราะห์เกม"); a.done(); a.ctx.set_offline(False)


@case("C01 ลบเกมต้องยืนยันก่อน กดยกเลิก แตะพื้นหลัง หรือปุ่มย้อนกลับแล้วเกมไม่หาย")
def _(b):
    a = App(b); a.load(DATA / "game1_short_40.txt"); a.tap("เร็ว"); a.tap("วิเคราะห์เกม"); a.done(); a.tap("หน้าแรก"); a.tap("เกมของฉัน"); d = lambda: a.tap("ลบเกม ยังไม่จบเกม", False)
    d(); assert a.asking(); a.wait(4600); a.shot("10-confirm"); a.tap("ยกเลิก"); d(); a.p.touchscreen.tap(195, 40); a.wait(); assert not a.asking(); d(); a.p.go_back(); a.wait(); assert not a.asking(); assert len(a.ls("games")) == 1
    a.go("#games"); d(); a.p.keyboard.press("Escape"); a.wait(); assert not a.asking() and len(a.ls("games")) == 1; d(); a.tap("ลบเกม"); assert a.ls("games") == []


@case("C02 ล้างบันทึกต้องยืนยันก่อน ทั้งหน้านำเข้าและหน้ากระดาน")
def _(b):
    a = App(b); a.tap("นำเข้าเกม"); a.p.fill("#mv", "e3e4 d6d5"); a.wait(); a.tap("ล้างทั้งหมด"); assert a.asking(); a.tap("ยกเลิก"); assert a.p.input_value("#mv") == "e3e4 d6d5"; a.tap("เดินบนกระดาน"); a.tap("ล้างทั้งหมด"); assert a.asking(); a.tap("ล้าง"); assert "ตาที่ 1 ขาว เดิน" in a.text()


@case("C03 หยุดวิเคราะห์ต้องยืนยัน กดยกเลิกแล้วเอนจินทำต่อจนเสร็จ")
def _(b):
    a = App(b); a.load(DATA / "game1_short_40.txt"); a.tap("เร็ว"); a.tap("วิเคราะห์เกม"); a.wait(200); a.tap("หยุด แล้วกลับไปแก้บันทึก"); assert a.asking(); a.tap("ยกเลิก"); a.done(); assert len(a.ls("games")) == 1


@case("C04 วิเคราะห์เสร็จระหว่างที่ถามอยู่ กล่องถามปิดเองและผลไม่หาย")
def _(b):
    a = App(b); a.load(DATA / "game1_short_40.txt"); a.tap("เร็ว"); a.tap("วิเคราะห์เกม"); a.tap("หยุด แล้วกลับไปแก้บันทึก"); a.done(); assert not a.asking() and len(a.ls("games")) == 1


@case("C05 เปิดไฟล์ทับบันทึกเดิมต้องยืนยัน")
def _(b):
    a = App(b); a.tap("นำเข้าเกม"); a.p.fill("#mv", "e3e4 d6d5"); a.wait(); f = str(DATA / "game1_short_40.txt"); a.p.set_input_files("input[type=file]", f); a.wait(250); assert a.asking(); a.tap("ยกเลิก"); assert a.p.input_value("#mv") == "e3e4 d6d5"; a.p.set_input_files("input[type=file]", f); a.wait(250); a.tap("ใช้จากไฟล์"); assert a.p.input_value("#mv").startswith("h1h2")


@case("C06 เริ่มวิเคราะห์เกมใหม่ขณะอีกเกมยังไม่เสร็จต้องยืนยัน")
def _(b):
    a = App(b); a.load(DATA / "game3_black_wins.txt"); a.tap("วิเคราะห์เกม"); a.wait(300); a.tap("หน้าแรก"); a.tap("นำเข้าเกม"); a.p.fill("#mv", "e3e4 d6d5"); a.wait(); a.tap("วิเคราะห์เกม"); assert a.asking(); a.tap("เริ่มเกมใหม่"); a.done(); assert [len(g["mv"]) for g in a.ls("games")] == [2]


@case("C07 เดินต่อบนกระดานจากบันทึกที่มีส่วนผิด ถามก่อนตัดส่วนที่ผิด")
def _(b):
    a = App(b); a.tap("นำเข้าเกม"); a.p.fill("#mv", "e3e4 d6d5 a1h8 g8e7"); a.wait(); a.tap("เดินบนกระดาน"); a.tap("g1 ม้าขาว"); a.tap("e2"); assert a.asking(); a.tap("ยกเลิก"); assert a.ls("text") == "e3e4 d6d5 a1h8 g8e7"; a.tap("ถอยหนึ่งครั้ง"); a.tap("ตัดออก"); assert a.ls("text") == "e3e4"


@case("V01 ทุกหน้าพอดีจอ ไม่มีปุ่มล้นหรือถูกตัด (6 ขนาดจอ)")
def _(b):
    bad = []
    for w, h in ((320, 568), (360, 640), (390, 664), (390, 844), (430, 932), (1280, 800)):
        a = App(b, w, h)
        def check(n):
            o = a.p.evaluate("()=>[...document.querySelectorAll('#app button,#app h1,#app textarea')].filter(e=>!e.closest('.keys')&&e.offsetWidth).map(e=>[e.getBoundingClientRect(),e]).filter(([r])=>r.bottom>innerHeight+1||r.right>innerWidth+1||r.top<-1||r.left<-1).map(([r,e])=>(e.innerText||e.getAttribute('aria-label')||e.id).slice(0,20)+' '+Math.round(r.bottom))")
            if o: bad.append((w, h, n, o[:3]))
        check("home"); a.tap("นำเข้าเกม"); check("import"); a.tap("เดินบนกระดาน"); check("record"); a.tap("กลับไปหน้านำเข้าเกม"); a.tap("กลับหน้าแรก"); a.sample(); check("summary"); a.tap("ทบทวน"); check("review"); a.tap("เทียบตาเดิน"); check("compare"); a.tap("หน้าแรก"); check("home2"); a.ctx.close()
    assert not bad, bad


if SHOTS: SHOTS.mkdir(parents=True, exist_ok=True)
with sync_playwright() as p:
    local = glob.glob("/opt/pw-browsers/chromium-*/chrome-linux*/chrome"); browser = p.chromium.launch(**({"executable_path": local[0]} if local else {}))
    for c in CASES: c(browser)
    browser.close()
bad = [r for r in results if not r[1]]
print(f"\n{len(results) - len(bad)}/{len(results)} passed")
sys.exit(1 if bad else 0)
