# Block Pages

ระบบจัดการเนื้อหาแบบ Block พัฒนาด้วย React, TypeScript, Vite, Tailwind CSS, dnd-kit และ MSW (Mock Service Worker)

- **Live Demo:** https://block-pages-fawn.vercel.app
- **Public Page ตัวอย่าง:** https://block-pages-fawn.vercel.app/p/getting-started-devflow

## บัญชีสำหรับทดสอบ (Test Accounts)

รหัสผ่านทุกบัญชีคือ `Password123!` (มีปุ่มคลิกกรอกอัตโนมัติในหน้า Login)

| Role | Username | Email | Password | หมายเหตุ |
| :--- | :--- | :--- | :--- | :--- |
| Super Admin | `superadmin` | `admin@devflow.co.th` | `Password123!` | จัดการผู้ใช้งาน (Active / แก้ไข / ลบ) และเข้าถึงทุก Page |
| General User 1 | `alice_editor` | `alice@devflow.co.th` | `Password123!` | เจ้าของ Page หลัก (สร้าง แก้ไข แชร์ และ Publish) |
| General User 2 | `bob_viewer` | `bob@devflow.co.th` | `Password123!` | เป็น Viewer ใน Page 1 และ Editor ใน Page 2 |
| Pending User | `newbie_pending` | `pending@devflow.co.th` | `Password123!` | บัญชีที่ยังไม่ได้ Active |

- ตัวอย่างลิงก์ Public (ไม่ต้องเข้าสู่ระบบ): `/p/getting-started-devflow`
- ตัวอย่างหน้าสำหรับทดสอบ 300+ Blocks: `Performance Benchmark - 300+ Blocks Test`

## ขอบเขตการทำงาน

- **Auth & Roles:** สมัครสมาชิกพร้อม Validation และ Password strength, รอ Super Admin Active, Login พร้อม Session expiry (401), และแยกสิทธิ์ Super Admin / General User / Viewer
- **Page Management:** ค้นหา, Infinite Scroll, สร้าง/เปลี่ยนชื่อ/ลบ (ยืนยันก่อนลบ), แชร์สิทธิ์ Editor/Viewer, Publish เป็นลิงก์ `/p/:slug`, และ Sidebar สลับหน้า
- **Block Editor:** รองรับ 6 ชนิด (`heading` H1-H3, `text`, `post`, `image` พร้อม progress bar, `checklist`, `toggle` ซ้อนสูงสุด 3 ชั้น), เพิ่มจาก `+` และ `/`, Inline Edit, Drag & Drop (`dnd-kit`), ลบพร้อม Undo, Debounced Autosave + Retry (500) + แจ้งเตือน Conflict (409), ป้องกัน XSS, Undo/Redo (`Ctrl+Z` / `Ctrl+Shift+Z`), และคีย์บอร์ด
- **Mock API (MSW):** ทำงานผ่าน Service Worker เก็บข้อมูลลง `localStorage` (เข้ารหัสรหัสผ่านด้วย salted SHA-256) พร้อมความหน่วงจำลอง

## วิธีรันและทดสอบ

```bash
npm install
npm run dev
npm test
npm run build
```
