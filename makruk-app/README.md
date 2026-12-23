# หมากรุกไทย วิเคราะห์เกม

แอปวิเคราะห์หมากรุกไทยหลังจบเกม ทำงานบนเครื่องผู้ใช้ทั้งหมด ไม่ใช้เซิร์ฟเวอร์และไม่ใช้ LLM

## เปิดลองในคอม

```
python3 -m http.server 8000
```

แล้วเปิด http://localhost:8000 (เปิด index.html ตรง ๆ จะติดตั้งและใช้ออฟไลน์ไม่ได้)

## ติดตั้งบนมือถือ

1. อัปโหลดทั้งโฟลเดอร์ขึ้นโฮสต์ที่เป็น https เช่น GitHub Pages
2. เปิดลิงก์บนมือถือ แล้วเลือก "เพิ่มไปยังหน้าจอโฮม"
3. เปิดครั้งแรกตอนมีเน็ต หลังจากนั้นใช้ออฟไลน์ได้

## ทำเป็น APK

ต้องมี Node.js และ Android Studio ขั้นตอนนี้ยังไม่ได้ทดลอง

```
mkdir ../makruk-android && cd ../makruk-android
npm init -y
npm i @capacitor/core @capacitor/cli @capacitor/android
cp -r ../makruk-app www
npx cap init หมากรุกไทย th.makruk.analysis --web-dir www
npx cap add android
npx cap open android
```

แล้วเลือก Build APK ใน Android Studio

## อัปเดตเมื่อแก้โค้ดหรือเทรนโมเดลใหม่

```
pip install ziglang
python3 bridge/build.py path/to/thai-chess-main
```

แล้วเพิ่มเลข VERSION ใน sw.js คำสั่งนี้คอมไพล์ engine/*.cpp กับ models/makruk.nnue ของทีมโดยไม่แก้ไฟล์ในโปรเจกต์

## ไฟล์

| ไฟล์ | หน้าที่ |
|---|---|
| js/engine-wasm.js | โค้ด C++ ของทีมที่คอมไพล์แล้ว และโมเดล (สร้างจาก bridge/build.py) |
| bridge/engine_api.cpp | ตัวเชื่อมให้หน้าเว็บเรียก Board และ Engine ของทีม |
| bridge/compat/fstream | ให้โค้ดของทีมอ่านไฟล์โมเดลในเบราว์เซอร์ได้ |
| js/team.js, js/worker.js | ฝั่งหน้าเว็บของตัวเชื่อม |
| js/app.js, js/view.js | หน้าจอ การนำเข้า การให้คะแนนตาเดิน การเก็บเกม |

เอนจินที่ใช้: Eval C (NNUE) กับ Alpha-Beta

เกณฑ์ตาพลาดคิดจากโอกาสชนะที่เสียไป: 6% ไม่แม่น, 12% พลาด, 25% พลาดหนัก (ส่วนนี้ไม่ได้มาจากโค้ดของทีม)

ฟอนต์ Chonburi และ Anuphan ใช้สัญญาอนุญาต SIL Open Font License
