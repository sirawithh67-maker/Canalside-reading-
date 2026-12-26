# อ่านริมคลอง

เว็บถามตอบภาษาไทยสำหรับห้องสมุดชุมชนสมมติ ผู้ใช้ถามเรื่องบริการของห้องสมุดและเปิดดูข้อความอ้างอิงจากคำตอบได้

## เปิดใช้งาน

ใช้ Python 3.10 ขึ้นไปและ Ollama ที่รองรับ Qwen3.5 เปิด Ollama ไว้ก่อนเริ่ม FastAPI จากโฟลเดอร์โครงการ

```powershell
python -m pip install -r requirements.txt
ollama pull embeddinggemma
ollama pull qwen3.5:4b
python -m uvicorn main:app --host 127.0.0.1 --port 8765
```

เปิด [หน้าเว็บถามตอบ](http://127.0.0.1:8765/) หรือ [Swagger UI](http://127.0.0.1:8765/docs) พอร์ต 8765 ใช้เลี่ยงพอร์ต 8000 ที่มีโปรแกรมอื่นใช้อยู่บนเครื่องนี้

ค่าเริ่มต้นของ Ollama คือ `http://127.0.0.1:11434` เปลี่ยนได้ด้วยตัวแปรสภาพแวดล้อม `OLLAMA_URL` ตัวแปร `RAG_CHAT_MODEL` และ `RAG_EMBED_MODEL` ใช้เปลี่ยนชื่อโมเดลก่อนเริ่ม API

## ฐานความรู้

| เอกสาร | ตัวอย่างคำถาม |
| --- | --- |
| [การสมัครสมาชิก](knowledge/membership.md) | สมัครบัตรสมาชิกต้องใช้เอกสารอะไร? |
| [การยืมและคืนหนังสือ](knowledge/loans.md) | ยืมหนังสือได้กี่เล่มและกี่วัน? |
| [เวลาเปิดและการเดินทาง](knowledge/hours.md) | วันจันทร์เปิดไหม? |
| [การจองห้องอ่านกลุ่ม](knowledge/rooms.md) | จองห้องอ่านกลุ่มได้กี่ชั่วโมง? |
| [การยืมอีบุ๊ก](knowledge/ebooks.md) | อีบุ๊กคืนอัตโนมัติไหม? |
| [กิจกรรมและการลงทะเบียน](knowledge/events.md) | นิทานสำหรับเด็กจัดเมื่อไหร่? |

## การทำงานของ RAG

1. API อ่านเอกสาร Markdown แล้วแบ่งข้อความตามหัวข้อย่อย ได้ 14 ส่วนจาก 6 เอกสาร
2. เมื่อค้นครั้งแรก Ollama ใช้ `embeddinggemma` สร้างเวกเตอร์ของทุกส่วนและเก็บในหน่วยความจำของ API
3. ระบบสร้างเวกเตอร์ของคำถามแล้วเรียงส่วนข้อความตาม cosine similarity ส่ง 4 ส่วนแรกให้โมเดลตามค่าเริ่มต้น ฐานความรู้มีขนาดเล็กจึงเปรียบเทียบเวกเตอร์ทั้งหมดได้โดยตรงใน Python
4. `qwen3.5:4b` ตอบโดยใช้ข้อความที่ค้นได้และระบุหมายเลขส่วนที่ใช้ API ตรวจหมายเลขแล้วคืนชื่อเอกสาร หัวข้อ และข้อความต้นฉบับ หากหลักฐานไม่พอ คำตอบจะแจ้งว่าไม่พบข้อมูล

โครงการใช้โมเดลตอบคำถาม 4B บน Ollama เทียบกับ `qwen3:1.7b` ในบทเรียน โดยใช้ `embeddinggemma` สำหรับการค้นคืนเหมือนบทเรียน การโหลดโมเดลครั้งแรกอาจใช้เวลาตามทรัพยากรของเครื่อง [หน้ารุ่น Qwen3.5 4B](https://ollama.com/library/qwen3.5:4b) · [บทเรียน RAG Service](https://melivecode.com/th/article/ai-as-a-service/06-rag-service)

แก้เอกสารใน `knowledge/` แล้วเริ่ม API ใหม่เพื่ออ่านข้อมูลและสร้างดัชนีใหม่ แต่ละไฟล์ใช้ `#` เป็นชื่อเอกสารและ `##` เป็นหัวข้อย่อย

## REST API

| เมธอด | เส้นทาง | ผลลัพธ์ |
| --- | --- | --- |
| `GET` | `/health` | สถานะ Ollama รายชื่อโมเดล และจำนวนเอกสาร |
| `GET` | `/documents` | เอกสารและหัวข้อย่อยทั้งหมด |
| `GET` | `/documents/{document_id}` | เอกสารตามรหัส เช่น `loans` |
| `POST` | `/search` | ข้อความที่ค้นพบและคะแนนความคล้าย |
| `POST` | `/ask` | คำตอบพร้อมแหล่งอ้างอิง โมเดล และเวลาตอบ |

ส่ง JSON นี้ให้ `/ask` หรือ `/search` ผ่าน Swagger UI ได้

```json
{
  "question": "ยืมหนังสือได้กี่เล่มและกี่วัน?",
  "top_k": 4
}
```

`top_k` เป็นตัวเลือกตั้งแต่ 1–6 ค่าเริ่มต้นคือ 4 คำถามต้องยาว 2–500 ตัวอักษรหลังตัดช่องว่างหัวท้าย

## ผลทดสอบบนเครื่อง

- ทดสอบหน้าเว็บใน Chrome ที่ขนาดเดสก์ท็อปและมือถือ เปิดอ่านเอกสารทั้ง 6 รายการจากหน้าเดียวได้
- ถามว่า “ยืมหนังสือได้กี่เล่มและกี่วัน” ผ่านหน้าเว็บ `qwen3.5:4b` ตอบว่า “สมาชิกยืมหนังสือได้สูงสุด 5 เล่ม เป็นเวลา 14 วันต่อเล่ม” พร้อมลิงก์ไปยังเอกสารการยืมและคืนหนังสือ ใช้เวลา 29.1 วินาทีในการทดสอบรอบนี้
- ทดสอบ `/search` ด้วยคำถามครอบคลุมทั้ง 6 หัวข้อ ได้เอกสารตรงหัวข้อเป็นผลลัพธ์อันดับแรกครบทั้ง 6 คำถาม
- ถามเรื่องบริการสั่งพิซซ่าผ่าน `/ask` ระบบแจ้งว่าไม่พบข้อมูลและคืนรายการแหล่งอ้างอิงว่าง

## ภาพประกอบ

[web/library.webp](web/library.webp) สร้างด้วย ImageGen จากพรอมป์ต์นี้

> Photorealistic editorial website hero photo, landscape 3:2 composition. A quiet small Thai community library beside a Bangkok canal. View from the timber reading room, teak shelving and unmarked books to the right, an open book on a honey-colored wooden reading desk lower foreground, left open window framing a calm canal and tropical foliage. Late afternoon amber light, rich forest green and muted warm cream palette. Refined realistic architecture photography, cinematic yet inviting. No people, no legible lettering, no graphics, no watermarks.
