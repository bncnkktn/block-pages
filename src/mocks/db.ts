import type { Block, PageShare, User } from '../types';
import { hashPassword } from '../utils/hash';

export interface StoredUser extends User {
  passwordHash: string;
}

export interface StoredPage {
  id: string;
  title: string;
  slug: string;
  ownerId: string;
  isPublished: boolean;
  shares: PageShare[];
  createdAt: string;
  updatedAt: string;
}

export interface MockDatabase {
  users: StoredUser[];
  pages: StoredPage[];
  blocks: Block[];
  sessions: Record<string, { userId: string; expiresAt: number }>;
}

const STORAGE_KEY = 'devflow_block_pages_db_v3';
const LEGACY_STORAGE_KEYS = ['devflow_block_pages_db_v1', 'devflow_block_pages_db_v2'];

function createSeedDatabase(): MockDatabase {
  const now = new Date('2026-12-20T09:00:00+07:00').toISOString();

  const users: StoredUser[] = [
    {
      id: 'user-admin',
      username: 'superadmin',
      email: 'admin@devflow.co.th',
      passwordHash: hashPassword('Password123!', 'user-admin'),
      role: 'super_admin',
      status: 'active',
      createdAt: now,
    },
    {
      id: 'user-alice',
      username: 'alice_editor',
      email: 'alice@devflow.co.th',
      passwordHash: hashPassword('Password123!', 'user-alice'),
      role: 'general_user',
      status: 'active',
      createdAt: now,
    },
    {
      id: 'user-bob',
      username: 'bob_viewer',
      email: 'bob@devflow.co.th',
      passwordHash: hashPassword('Password123!', 'user-bob'),
      role: 'general_user',
      status: 'active',
      createdAt: now,
    },
    {
      id: 'user-pending',
      username: 'newbie_pending',
      email: 'pending@devflow.co.th',
      passwordHash: hashPassword('Password123!', 'user-pending'),
      role: 'general_user',
      status: 'pending',
      createdAt: now,
    },
  ];

  const pages: StoredPage[] = [
    {
      id: 'page-1',
      title: 'คู่มือเริ่มต้นใช้งาน Block Pages (DevFlow)',
      slug: 'getting-started-devflow',
      ownerId: 'user-alice',
      isPublished: true,
      shares: [
        {
          userId: 'user-bob',
          username: 'bob_viewer',
          email: 'bob@devflow.co.th',
          role: 'viewer',
        },
      ],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'page-2',
      title: 'แผนงาน Sprint Q1 2027 - ทีม Frontend',
      slug: 'sprint-q1-2027-frontend',
      ownerId: 'user-alice',
      isPublished: false,
      shares: [
        {
          userId: 'user-bob',
          username: 'bob_viewer',
          email: 'bob@devflow.co.th',
          role: 'editor',
        },
      ],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'page-3',
      title: 'Release Notes v2.4 - Public Announcement',
      slug: 'release-notes-v2-4',
      ownerId: 'user-bob',
      isPublished: true,
      shares: [
        {
          userId: 'user-alice',
          username: 'alice_editor',
          email: 'alice@devflow.co.th',
          role: 'viewer',
        },
      ],
      createdAt: now,
      updatedAt: now,
    },
  ];

  // Seed additional pages so Infinite Scroll ("โหลดเพิ่มเมื่อเลื่อนลง") works smoothly
  const extraTitles = [
    'Design System & Component Guidelines',
    'API Integration Checklist (MSW & REST)',
    'Onboarding Checklist พนักงานใหม่ทีม BPA',
    'QA Staging Audit Template',
    'สรุปการประชุม Weekly Sync #12',
    'Security & XSS Prevention Guidelines',
    'Performance Benchmark - 300+ Blocks Test',
    'แนวทางการเขียน TypeScript Strict Mode',
    'โครงสร้าง Database & Tree Indexing',
    'คู่มือการ Deploy ระบบบน Vercel',
    'Incident Response Runbook',
    'แผนพัฒนาฟีเจอร์ Realtime Collaboration',
    'User Feedback Summary - December 2026',
    'Architecture Decision Record (ADR-001)',
    'คู่มือการใช้งาน Keyboard Shortcuts',
  ];

  extraTitles.forEach((title, idx) => {
    const num = idx + 4;
    const ownerId = idx % 2 === 0 ? 'user-alice' : 'user-bob';
    const otherUser =
      ownerId === 'user-alice'
        ? { userId: 'user-bob', username: 'bob_viewer', email: 'bob@devflow.co.th', role: 'viewer' as const }
        : { userId: 'user-alice', username: 'alice_editor', email: 'alice@devflow.co.th', role: 'editor' as const };
    pages.push({
      id: `page-${num}`,
      title,
      slug: `doc-${num}-${title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '') || 'page'}`,
      ownerId,
      isPublished: idx % 3 === 0,
      shares: idx % 2 === 0 ? [otherUser] : [],
      createdAt: new Date(Date.now() - num * 3600_000).toISOString(),
      updatedAt: new Date(Date.now() - num * 1800_000).toISOString(),
    });
  });

  const blocks: Block[] = [
    {
      id: 'blk-1',
      pageId: 'page-1',
      parentId: null,
      type: 'heading',
      content: { text: 'ยินดีต้อนรับสู่ Block Pages', level: 1 },
      order: 0,
      version: 1,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'blk-2',
      pageId: 'page-1',
      parentId: null,
      type: 'text',
      content: {
        text: 'พิมพ์ "/" ที่ต้นบรรทัด หรือกดปุ่ม "+" เพื่อเพิ่ม Block ใหม่ รองรับการลากสลับลำดับและลากเข้า-ออก Toggle ได้สูงสุด 3 ชั้น',
      },
      order: 1,
      version: 1,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'blk-3',
      pageId: 'page-1',
      parentId: null,
      type: 'post',
      content: {
        text: 'อัปเดตล่าสุด: ระบบรองรับ Autosave, Optimistic Locking (409 Conflict) และ Undo/Redo ด้วย Ctrl+Z / Ctrl+Shift+Z เรียบร้อยแล้ว',
        authorName: 'alice_editor',
        createdAt: now,
      },
      order: 2,
      version: 1,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'blk-4',
      pageId: 'page-1',
      parentId: null,
      type: 'checklist',
      content: { text: 'ทดสอบพิมพ์แก้ไขข้อความแบบ Inline Edit', checked: true },
      order: 3,
      version: 1,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'blk-5',
      pageId: 'page-1',
      parentId: null,
      type: 'checklist',
      content: { text: 'ลองลาก Drag & Drop สลับลำดับหรือลากเข้า Toggle', checked: false },
      order: 4,
      version: 1,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'blk-6',
      pageId: 'page-1',
      parentId: null,
      type: 'toggle',
      content: { text: 'รายละเอียดโครงสร้าง Toggle (ชั้นที่ 1)', isOpen: true },
      order: 5,
      version: 1,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'blk-7',
      pageId: 'page-1',
      parentId: 'blk-6',
      type: 'text',
      content: { text: 'ข้อความภายใน Toggle ชั้นที่ 1 - สามารถแก้ไขและลากออกมานอก Toggle ได้' },
      order: 0,
      version: 1,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'blk-8',
      pageId: 'page-1',
      parentId: 'blk-6',
      type: 'toggle',
      content: { text: 'Toggle ซ้อนชั้นที่ 2', isOpen: true },
      order: 1,
      version: 1,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'blk-9',
      pageId: 'page-1',
      parentId: 'blk-8',
      type: 'checklist',
      content: { text: 'รายการใน Toggle ชั้นที่ 2 (รองรับลึกสุด 3 ชั้น)', checked: false },
      order: 0,
      version: 1,
      createdAt: now,
      updatedAt: now,
    },
    // Page 2 blocks
    {
      id: 'blk-p2-1',
      pageId: 'page-2',
      parentId: null,
      type: 'heading',
      content: { text: 'เป้าหมาย Sprint Q1 2027', level: 2 },
      order: 0,
      version: 1,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'blk-p2-2',
      pageId: 'page-2',
      parentId: null,
      type: 'checklist',
      content: { text: 'พัฒนา Block Editor พร้อม Drag & Drop', checked: true },
      order: 1,
      version: 1,
      createdAt: now,
      updatedAt: now,
    },
    // Page 3 blocks
    {
      id: 'blk-p3-1',
      pageId: 'page-3',
      parentId: null,
      type: 'heading',
      content: { text: 'Release Notes v2.4', level: 1 },
      order: 0,
      version: 1,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'blk-p3-2',
      pageId: 'page-3',
      parentId: null,
      type: 'text',
      content: { text: 'หน้านี้ถูก Publish แล้ว สามารถเปิดอ่านได้จาก /p/release-notes-v2-4 โดยไม่ต้องเข้าสู่ระบบ' },
      order: 1,
      version: 1,
      createdAt: now,
      updatedAt: now,
    },
  ];

  // Seed 310 blocks in "Performance Benchmark - 300+ Blocks Test" (page-10) for Optional #3
  blocks.push({
    id: 'blk-perf-0',
    pageId: 'page-10',
    parentId: null,
    type: 'heading',
    content: { text: 'Performance Benchmark (310 Blocks) - ลองพิมพ์แก้ไขได้ลื่นไม่หน่วง', level: 1 },
    order: 0,
    version: 1,
    createdAt: now,
    updatedAt: now,
  });
  for (let i = 1; i <= 309; i++) {
    blocks.push({
      id: `blk-perf-${i}`,
      pageId: 'page-10',
      parentId: null,
      type: i % 5 === 0 ? 'checklist' : 'text',
      content:
        i % 5 === 0
          ? { text: `รายการทดสอบ Performance #${i}`, checked: i % 10 === 0 }
          : { text: `Block ลำดับที่ ${i} - ทดสอบการพิมพ์และบันทึกอัตโนมัติบนหน้าที่มีมากกว่า 300 Blocks` },
      order: i,
      version: 1,
      createdAt: now,
      updatedAt: now,
    });
  }

  return { users, pages, blocks, sessions: {} };
}

export function loadDB(): MockDatabase {
  try {
    // Remove legacy storage versions so no plaintext passwords or outdated seeds persist
    LEGACY_STORAGE_KEYS.forEach((k) => localStorage.removeItem(k));
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw) as MockDatabase;
    }
  } catch {
    // ignore corrupted storage
  }
  const seed = createSeedDatabase();
  saveDB(seed);
  return seed;
}

export function saveDB(db: MockDatabase): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch {
    // ignore storage quota errors
  }
}

export function resetDB(): MockDatabase {
  const seed = createSeedDatabase();
  saveDB(seed);
  return seed;
}

export function stripPassword(user: StoredUser): User {
  const { passwordHash: _passwordHash, ...safe } = user;
  return safe;
}
