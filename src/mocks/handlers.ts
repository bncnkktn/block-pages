import { delay, http, HttpResponse } from 'msw';
import type { Block, BlockContent, BlockType, PagePermission, PageShare, PageSummary } from '../types';
import { buildBlockTree, canMoveBlock, collectSubtreeIds, findBlockById } from '../utils/treeUtils';
import { loadDB, saveDB, stripPassword, type MockDatabase, type StoredPage, type StoredUser } from './db';
import { hashPassword, verifyPassword } from '../utils/hash';

const SIMULATED_DELAY_MS = 220;
const SESSION_DURATION_MS = 1000 * 60 * 60 * 4; // 4 hours

function randomId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function slugify(title: string): string {
  const base = title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
  return `${base || 'page'}-${Math.random().toString(36).slice(2, 6)}`;
}

function getAuthenticatedUser(request: Request, db: MockDatabase): { user?: StoredUser; error?: Response } {
  const authHeader = request.headers.get('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return {
      error: HttpResponse.json({ message: 'กรุณาเข้าสู่ระบบก่อนใช้งาน' }, { status: 401 }),
    };
  }
  const token = authHeader.slice(7).trim();
  const session = db.sessions[token];
  if (!session) {
    return {
      error: HttpResponse.json({ message: 'Session หมดอายุ กรุณาเข้าสู่ระบบใหม่' }, { status: 401 }),
    };
  }
  if (Date.now() > session.expiresAt) {
    delete db.sessions[token];
    saveDB(db);
    return {
      error: HttpResponse.json({ message: 'Session หมดอายุ กรุณาเข้าสู่ระบบใหม่' }, { status: 401 }),
    };
  }
  const user = db.users.find((u) => u.id === session.userId);
  if (!user || user.status !== 'active') {
    return {
      error: HttpResponse.json({ message: 'บัญชีนี้ถูกปิดการใช้งานหรือหมดอายุ' }, { status: 401 }),
    };
  }
  return { user };
}

function getPagePermission(user: StoredUser, page: StoredPage): PagePermission | null {
  if (user.role === 'super_admin') return 'admin';
  if (page.ownerId === user.id) return 'owner';
  const share = page.shares.find((s) => s.userId === user.id);
  return share ? share.role : null;
}

function canEditPermission(perm: PagePermission | null): boolean {
  return perm === 'admin' || perm === 'owner' || perm === 'editor';
}

function toPageSummary(page: StoredPage, db: MockDatabase, permission: PagePermission): PageSummary {
  const owner = db.users.find((u) => u.id === page.ownerId);
  const blockCount = db.blocks.filter((b) => b.pageId === page.id).length;
  return {
    id: page.id,
    title: page.title,
    slug: page.slug,
    ownerId: page.ownerId,
    ownerName: owner?.username ?? 'Unknown',
    isPublished: page.isPublished,
    shares: page.shares,
    permission,
    blockCount,
    createdAt: page.createdAt,
    updatedAt: page.updatedAt,
  };
}

export const handlers = [
  // Auth endpoints
  http.post('/api/auth/register', async ({ request }) => {
    await delay(SIMULATED_DELAY_MS);
    const body = (await request.json()) as {
      username?: string;
      email?: string;
      password?: string;
    };

    const username = (body.username ?? '').trim();
    const email = (body.email ?? '').trim().toLowerCase();
    const password = body.password ?? '';

    const errors: Record<string, string> = {};
    if (username.length < 4 || username.length > 20) {
      errors.username = 'Username ต้องมีความยาวระหว่าง 4 - 20 ตัวอักษร';
    }
    const isValidEmail =
      /^[a-zA-Z0-9._%+-]+@(?:[a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}$/.test(email) &&
      !email.includes('..') &&
      !email.startsWith('.') &&
      !email.includes('.@');
    if (!isValidEmail) {
      errors.email = 'รูปแบบ Email ไม่ถูกต้อง';
    }
    if (password.length < 8) {
      errors.password = 'Password ต้องมีความยาวอย่างน้อย 8 ตัวอักษร';
    }

    const db = loadDB();
    if (!errors.email && db.users.some((u) => u.email.toLowerCase() === email)) {
      errors.email = 'Email นี้ถูกใช้งานแล้ว กรุณาใช้ Email อื่น';
    }

    if (Object.keys(errors).length > 0) {
      return HttpResponse.json({ message: 'ข้อมูลไม่ถูกต้อง', errors }, { status: 400 });
    }

    const userId = randomId('user');
    const newUser: StoredUser = {
      id: userId,
      username,
      email,
      passwordHash: hashPassword(password, userId),
      role: 'general_user',
      status: 'pending',
      createdAt: new Date().toISOString(),
    };

    db.users.push(newUser);
    saveDB(db);

    return HttpResponse.json(
      {
        message: 'สมัครสมาชิกสำเร็จ กรุณารอ Super Admin ทำการ Active บัญชีก่อนเข้าสู่ระบบ',
        user: stripPassword(newUser),
      },
      { status: 201 }
    );
  }),

  http.post('/api/auth/login', async ({ request }) => {
    await delay(SIMULATED_DELAY_MS);
    const body = (await request.json()) as { email?: string; password?: string };
    const email = (body.email ?? '').trim().toLowerCase();
    const password = body.password ?? '';

    const db = loadDB();
    const user = db.users.find((u) => u.email.toLowerCase() === email);

    if (!user || !verifyPassword(password, user.passwordHash)) {
      return HttpResponse.json(
        { message: 'อีเมลหรือรหัสผ่านไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง' },
        { status: 401 }
      );
    }

    if (user.status === 'pending') {
      return HttpResponse.json(
        { message: 'บัญชีของคุณยังไม่ได้รับการ Active กรุณารอ Super Admin อนุมัติก่อนเข้าสู่ระบบ' },
        { status: 403 }
      );
    }

    if (user.status === 'inactive') {
      return HttpResponse.json(
        { message: 'บัญชีนี้ถูกปิดการใช้งาน กรุณาติดต่อ Super Admin' },
        { status: 403 }
      );
    }

    const token = randomId('tok');
    const expiresAt = Date.now() + SESSION_DURATION_MS;
    db.sessions[token] = { userId: user.id, expiresAt };
    saveDB(db);

    return HttpResponse.json({
      token,
      expiresAt,
      user: stripPassword(user),
    });
  }),

  // Force-expire current session (useful for testing Session Expiry flow)
  http.post('/api/auth/expire-session', async ({ request }) => {
    await delay(100);
    const authHeader = request.headers.get('Authorization');
    if (authHeader?.startsWith('Bearer ')) {
      const token = authHeader.slice(7).trim();
      const db = loadDB();
      if (db.sessions[token]) {
        db.sessions[token].expiresAt = Date.now() - 1000;
        saveDB(db);
      }
    }
    return HttpResponse.json({ ok: true });
  }),

  // Page management endpoints
  http.get('/api/pages', async ({ request }) => {
    await delay(SIMULATED_DELAY_MS);
    const db = loadDB();
    const { user, error } = getAuthenticatedUser(request, db);
    if (error || !user) return error!;

    const url = new URL(request.url);
    const search = (url.searchParams.get('search') ?? '').trim().toLowerCase();
    const pageParam = Math.max(1, Number(url.searchParams.get('page') ?? '1'));
    const limitParam = Math.max(1, Math.min(50, Number(url.searchParams.get('limit') ?? '8')));

    let accessible = db.pages
      .map((p) => {
        const perm = getPagePermission(user, p);
        return perm ? toPageSummary(p, db, perm) : null;
      })
      .filter((p): p is PageSummary => p !== null);

    if (search) {
      accessible = accessible.filter(
        (p) =>
          p.title.toLowerCase().includes(search) ||
          p.slug.toLowerCase().includes(search) ||
          p.ownerName.toLowerCase().includes(search)
      );
    }

    accessible.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());

    const total = accessible.length;
    const start = (pageParam - 1) * limitParam;
    const items = accessible.slice(start, start + limitParam);
    const hasMore = start + items.length < total;

    return HttpResponse.json({
      items,
      page: pageParam,
      limit: limitParam,
      total,
      hasMore,
    });
  }),

  http.post('/api/pages', async ({ request }) => {
    await delay(SIMULATED_DELAY_MS);
    const db = loadDB();
    const { user, error } = getAuthenticatedUser(request, db);
    if (error || !user) return error!;

    const body = (await request.json()) as { title?: string };
    const title = (body.title ?? '').trim() || 'หน้าใหม่ที่ไม่มีชื่อ';
    const now = new Date().toISOString();

    const newPage: StoredPage = {
      id: randomId('page'),
      title,
      slug: slugify(title),
      ownerId: user.id,
      isPublished: false,
      shares: [],
      createdAt: now,
      updatedAt: now,
    };

    const starterBlock: Block = {
      id: randomId('blk'),
      pageId: newPage.id,
      parentId: null,
      type: 'text',
      content: { text: '' },
      order: 0,
      version: 1,
      createdAt: now,
      updatedAt: now,
    };

    db.pages.unshift(newPage);
    db.blocks.push(starterBlock);
    saveDB(db);

    const perm = getPagePermission(user, newPage) ?? 'owner';
    return HttpResponse.json(
      {
        ...toPageSummary(newPage, db, perm),
        blocks: [starterBlock],
      },
      { status: 201 }
    );
  }),

  http.get('/api/pages/:id', async ({ request, params }) => {
    await delay(SIMULATED_DELAY_MS);
    const db = loadDB();
    const { user, error } = getAuthenticatedUser(request, db);
    if (error || !user) return error!;

    const page = db.pages.find((p) => p.id === params.id);
    if (!page) {
      return HttpResponse.json({ message: 'ไม่พบ Page ที่ต้องการ' }, { status: 404 });
    }

    const perm = getPagePermission(user, page);
    if (!perm) {
      return HttpResponse.json({ message: 'คุณไม่มีสิทธิ์เข้าถึง Page นี้' }, { status: 403 });
    }

    const pageBlocks = db.blocks.filter((b) => b.pageId === page.id);
    const tree = buildBlockTree(pageBlocks);

    return HttpResponse.json({
      ...toPageSummary(page, db, perm),
      blocks: tree,
    });
  }),

  http.patch('/api/pages/:id', async ({ request, params }) => {
    await delay(SIMULATED_DELAY_MS);
    const db = loadDB();
    const { user, error } = getAuthenticatedUser(request, db);
    if (error || !user) return error!;

    const page = db.pages.find((p) => p.id === params.id);
    if (!page) {
      return HttpResponse.json({ message: 'ไม่พบ Page ที่ต้องการ' }, { status: 404 });
    }

    const perm = getPagePermission(user, page);
    if (!canEditPermission(perm)) {
      return HttpResponse.json({ message: 'คุณไม่มีสิทธิ์แก้ไข Page นี้' }, { status: 403 });
    }

    const body = (await request.json()) as {
      title?: string;
      isPublished?: boolean;
      shares?: PageShare[];
    };

    if (typeof body.title === 'string') {
      const nextTitle = body.title.trim();
      if (nextTitle) {
        page.title = nextTitle;
      }
    }
    if (typeof body.isPublished === 'boolean') {
      page.isPublished = body.isPublished;
    }
    if (Array.isArray(body.shares)) {
      if (perm !== 'owner' && perm !== 'admin') {
        return HttpResponse.json({ message: 'เฉพาะเจ้าของ Page หรือ Super Admin เท่านั้นที่แชร์ได้' }, { status: 403 });
      }
      page.shares = body.shares.filter((s) => s.userId !== page.ownerId);
    }

    page.updatedAt = new Date().toISOString();
    saveDB(db);

    return HttpResponse.json(toPageSummary(page, db, perm!));
  }),

  http.delete('/api/pages/:id', async ({ request, params }) => {
    await delay(SIMULATED_DELAY_MS);
    const db = loadDB();
    const { user, error } = getAuthenticatedUser(request, db);
    if (error || !user) return error!;

    const idx = db.pages.findIndex((p) => p.id === params.id);
    if (idx === -1) {
      return HttpResponse.json({ message: 'ไม่พบ Page ที่ต้องการลบ' }, { status: 404 });
    }

    const page = db.pages[idx];
    const perm = getPagePermission(user, page);
    if (perm !== 'owner' && perm !== 'admin') {
      return HttpResponse.json({ message: 'เฉพาะเจ้าของ Page หรือ Super Admin เท่านั้นที่ลบได้' }, { status: 403 });
    }

    db.pages.splice(idx, 1);
    db.blocks = db.blocks.filter((b) => b.pageId !== page.id);
    saveDB(db);

    return HttpResponse.json({ ok: true, id: page.id });
  }),

  // Block endpoints
  http.post('/api/pages/:id/blocks', async ({ request, params }) => {
    await delay(SIMULATED_DELAY_MS);
    const db = loadDB();
    const { user, error } = getAuthenticatedUser(request, db);
    if (error || !user) return error!;

    const page = db.pages.find((p) => p.id === params.id);
    if (!page) {
      return HttpResponse.json({ message: 'ไม่พบ Page ที่ต้องการ' }, { status: 404 });
    }

    const perm = getPagePermission(user, page);
    if (!canEditPermission(perm)) {
      return HttpResponse.json({ message: 'คุณไม่มีสิทธิ์แก้ไข Page นี้' }, { status: 403 });
    }

    const body = (await request.json()) as {
      type: BlockType;
      content?: BlockContent;
      parent_id?: string | null;
      after_id?: string | null;
    };

    const parentId = body.parent_id ?? null;
    const afterId = body.after_id ?? null;
    const now = new Date().toISOString();

    const defaultContent: BlockContent =
      body.type === 'heading'
        ? { text: '', level: 2, ...body.content }
        : body.type === 'checklist'
          ? { text: '', checked: false, ...body.content }
          : body.type === 'toggle'
            ? { text: '', isOpen: true, ...body.content }
            : body.type === 'post'
              ? { text: '', authorName: user.username, createdAt: now, ...body.content }
              : body.type === 'image'
                ? { imageUrl: '', caption: '', ...body.content }
                : { text: '', ...body.content };

    const siblings = db.blocks
      .filter((b) => b.pageId === page.id && b.parentId === parentId)
      .sort((a, b) => a.order - b.order);

    let insertIndex = siblings.length;
    if (afterId === '__START__') {
      insertIndex = 0;
    } else if (afterId) {
      const idx = siblings.findIndex((s) => s.id === afterId);
      if (idx !== -1) insertIndex = idx + 1;
    }

    const newBlock: Block = {
      id: randomId('blk'),
      pageId: page.id,
      parentId,
      type: body.type,
      content: defaultContent,
      order: insertIndex,
      version: 1,
      createdAt: now,
      updatedAt: now,
    };

    siblings.splice(insertIndex, 0, newBlock);
    siblings.forEach((sib, idx) => {
      sib.order = idx;
    });

    db.blocks.push(newBlock);
    page.updatedAt = now;
    saveDB(db);

    return HttpResponse.json({ ...newBlock, children: [] }, { status: 201 });
  }),

  http.patch('/api/blocks/:id', async ({ request, params }) => {
    await delay(SIMULATED_DELAY_MS);
    const db = loadDB();
    const { user, error } = getAuthenticatedUser(request, db);
    if (error || !user) return error!;

    // Optional failure simulation header for testing retry UX
    if (request.headers.get('x-simulate-error') === '500') {
      return HttpResponse.json(
        { message: 'จำลองข้อผิดพลาดเครือข่าย: ไม่สามารถบันทึกได้ชั่วคราว' },
        { status: 500 }
      );
    }

    const block = db.blocks.find((b) => b.id === params.id);
    if (!block) {
      return HttpResponse.json({ message: 'ไม่พบ Block ที่ต้องการแก้ไข' }, { status: 404 });
    }

    const page = db.pages.find((p) => p.id === block.pageId);
    const perm = page ? getPagePermission(user, page) : null;
    if (!canEditPermission(perm)) {
      return HttpResponse.json({ message: 'คุณไม่มีสิทธิ์แก้ไข Block นี้' }, { status: 403 });
    }

    const body = (await request.json()) as {
      content?: BlockContent;
      type?: BlockType;
      version?: number;
      force?: boolean;
    };

    if (!body.force && typeof body.version === 'number' && body.version !== block.version) {
      return HttpResponse.json(
        {
          message: 'มีผู้ใช้อื่นแก้ไข Block นี้ไปก่อนแล้ว (409 Conflict) กรุณาตรวจสอบก่อนบันทึกทับ',
          latestBlock: block,
        },
        { status: 409 }
      );
    }

    if (body.type) {
      block.type = body.type;
    }
    if (body.content) {
      block.content = { ...block.content, ...body.content };
    }
    block.version += 1;
    block.updatedAt = new Date().toISOString();
    if (page) page.updatedAt = block.updatedAt;
    saveDB(db);

    return HttpResponse.json(block);
  }),

  // Simulate another user editing a block so reviewer can easily test 409 Conflict
  http.post('/api/blocks/:id/simulate-conflict', async ({ request, params }) => {
    await delay(100);
    const db = loadDB();
    const { user, error } = getAuthenticatedUser(request, db);
    if (error || !user) return error!;

    const block = db.blocks.find((b) => b.id === params.id);
    if (!block) {
      return HttpResponse.json({ message: 'ไม่พบ Block' }, { status: 404 });
    }
    block.version += 1;
    block.content = {
      ...block.content,
      text: `${block.content.text ?? ''} [แก้ไขโดยผู้ใช้อื่น v${block.version}]`.trim(),
    };
    block.updatedAt = new Date().toISOString();
    saveDB(db);

    return HttpResponse.json({ ok: true, version: block.version });
  }),

  http.post('/api/blocks/:id/move', async ({ request, params }) => {
    await delay(SIMULATED_DELAY_MS);
    const db = loadDB();
    const { user, error } = getAuthenticatedUser(request, db);
    if (error || !user) return error!;

    const block = db.blocks.find((b) => b.id === params.id);
    if (!block) {
      return HttpResponse.json({ message: 'ไม่พบ Block ที่ต้องการย้าย' }, { status: 404 });
    }

    const page = db.pages.find((p) => p.id === block.pageId);
    const perm = page ? getPagePermission(user, page) : null;
    if (!canEditPermission(perm)) {
      return HttpResponse.json({ message: 'คุณไม่มีสิทธิ์ย้าย Block นี้' }, { status: 403 });
    }

    const body = (await request.json()) as {
      parent_id: string | null;
      after_id: string | null;
      version?: number;
    };

    const pageBlocks = db.blocks.filter((b) => b.pageId === block.pageId);
    const tree = buildBlockTree(pageBlocks);
    const check = canMoveBlock(tree, block.id, body.parent_id ?? null);
    if (!check.allowed) {
      return HttpResponse.json({ message: check.reason ?? 'ไม่สามารถย้าย Block ได้' }, { status: 400 });
    }

    const oldParentId = block.parentId;
    const newParentId = body.parent_id ?? null;

    block.parentId = newParentId;
    block.version += 1;
    block.updatedAt = new Date().toISOString();

    // Reorder target siblings
    const targetSiblings = db.blocks
      .filter((b) => b.pageId === block.pageId && b.parentId === newParentId && b.id !== block.id)
      .sort((a, b) => a.order - b.order);

    let insertIndex = targetSiblings.length;
    if (body.after_id === '__START__') {
      insertIndex = 0;
    } else if (body.after_id) {
      const idx = targetSiblings.findIndex((s) => s.id === body.after_id);
      if (idx !== -1) insertIndex = idx + 1;
    }
    targetSiblings.splice(insertIndex, 0, block);
    targetSiblings.forEach((sib, idx) => {
      sib.order = idx;
    });

    // Reorder old parent siblings if parent changed
    if (oldParentId !== newParentId) {
      const oldSiblings = db.blocks
        .filter((b) => b.pageId === block.pageId && b.parentId === oldParentId)
        .sort((a, b) => a.order - b.order);
      oldSiblings.forEach((sib, idx) => {
        sib.order = idx;
      });
    }

    if (page) page.updatedAt = block.updatedAt;
    saveDB(db);

    const updatedTree = buildBlockTree(db.blocks.filter((b) => b.pageId === block.pageId));
    return HttpResponse.json({ block, blocks: updatedTree });
  }),

  http.delete('/api/blocks/:id', async ({ request, params }) => {
    await delay(SIMULATED_DELAY_MS);
    const db = loadDB();
    const { user, error } = getAuthenticatedUser(request, db);
    if (error || !user) return error!;

    const block = db.blocks.find((b) => b.id === params.id);
    if (!block) {
      return HttpResponse.json({ message: 'ไม่พบ Block ที่ต้องการลบ' }, { status: 404 });
    }

    const page = db.pages.find((p) => p.id === block.pageId);
    const perm = page ? getPagePermission(user, page) : null;
    if (!canEditPermission(perm)) {
      return HttpResponse.json({ message: 'คุณไม่มีสิทธิ์ลบ Block นี้' }, { status: 403 });
    }

    const pageBlocks = db.blocks.filter((b) => b.pageId === block.pageId);
    const tree = buildBlockTree(pageBlocks);
    const targetNode = findBlockById(tree, block.id);
    const idsToDelete = new Set(targetNode ? collectSubtreeIds(targetNode) : [block.id]);

    const deletedBlocks = db.blocks.filter((b) => idsToDelete.has(b.id));
    db.blocks = db.blocks.filter((b) => !idsToDelete.has(b.id));

    if (page) page.updatedAt = new Date().toISOString();
    saveDB(db);

    return HttpResponse.json({ ok: true, deletedIds: Array.from(idsToDelete), deletedBlocks });
  }),

  // Restore deleted blocks (for Undo delete)
  http.post('/api/pages/:id/blocks/restore', async ({ request, params }) => {
    await delay(150);
    const db = loadDB();
    const { user, error } = getAuthenticatedUser(request, db);
    if (error || !user) return error!;

    const page = db.pages.find((p) => p.id === params.id);
    if (!page) {
      return HttpResponse.json({ message: 'ไม่พบ Page' }, { status: 404 });
    }
    const perm = getPagePermission(user, page);
    if (!canEditPermission(perm)) {
      return HttpResponse.json({ message: 'ไม่มีสิทธิ์แก้ไข' }, { status: 403 });
    }

    const body = (await request.json()) as { blocks: Block[] };
    for (const blk of body.blocks) {
      if (!db.blocks.some((existing) => existing.id === blk.id)) {
        const { children: _children, ...flat } = blk;
        db.blocks.push(flat);
      }
    }
    saveDB(db);
    const updatedTree = buildBlockTree(db.blocks.filter((b) => b.pageId === page.id));
    return HttpResponse.json({ blocks: updatedTree });
  }),

  // Image upload endpoint
  http.post('/api/uploads', async ({ request }) => {
    await delay(500);
    const db = loadDB();
    const { user, error } = getAuthenticatedUser(request, db);
    if (error || !user) return error!;

    const body = (await request.json()) as { filename?: string; dataUrl?: string };
    if (!body.dataUrl || !body.dataUrl.startsWith('data:image/')) {
      return HttpResponse.json({ message: 'รองรับเฉพาะไฟล์รูปภาพเท่านั้น' }, { status: 400 });
    }
    if (body.dataUrl.length > 3 * 1024 * 1024) {
      return HttpResponse.json({ message: 'ขนาดไฟล์รูปภาพใหญ่เกินไป (สูงสุด 2 MB)' }, { status: 413 });
    }

    return HttpResponse.json(
      {
        id: randomId('img'),
        filename: body.filename ?? 'image.png',
        url: body.dataUrl,
      },
      { status: 201 }
    );
  }),

  // User management endpoints
  http.get('/api/users', async ({ request }) => {
    await delay(SIMULATED_DELAY_MS);
    const db = loadDB();
    const { user, error } = getAuthenticatedUser(request, db);
    if (error || !user) return error!;

    const url = new URL(request.url);
    const scope = url.searchParams.get('scope');

    // Allow active users directory for Share Modal
    if (scope === 'shareable') {
      const shareable = db.users
        .filter((u) => u.status === 'active' && u.id !== user.id)
        .map(stripPassword);
      return HttpResponse.json({ items: shareable });
    }

    if (user.role !== 'super_admin') {
      return HttpResponse.json({ message: 'เฉพาะ Super Admin เท่านั้นที่เข้าถึงหน้านี้ได้' }, { status: 403 });
    }

    return HttpResponse.json({ items: db.users.map(stripPassword) });
  }),

  http.patch('/api/users/:id', async ({ request, params }) => {
    await delay(SIMULATED_DELAY_MS);
    const db = loadDB();
    const { user, error } = getAuthenticatedUser(request, db);
    if (error || !user) return error!;

    if (user.role !== 'super_admin') {
      return HttpResponse.json({ message: 'เฉพาะ Super Admin เท่านั้นที่จัดการผู้ใช้ได้' }, { status: 403 });
    }

    const target = db.users.find((u) => u.id === params.id);
    if (!target) {
      return HttpResponse.json({ message: 'ไม่พบผู้ใช้งาน' }, { status: 404 });
    }

    const body = (await request.json()) as {
      username?: string;
      role?: 'super_admin' | 'general_user';
      status?: 'active' | 'pending' | 'inactive';
    };

    if (typeof body.username === 'string' && body.username.trim().length >= 4) {
      target.username = body.username.trim();
    }
    if (body.role) {
      target.role = body.role;
    }
    if (body.status) {
      target.status = body.status;
    }

    saveDB(db);
    return HttpResponse.json(stripPassword(target));
  }),

  http.delete('/api/users/:id', async ({ request, params }) => {
    await delay(SIMULATED_DELAY_MS);
    const db = loadDB();
    const { user, error } = getAuthenticatedUser(request, db);
    if (error || !user) return error!;

    if (user.role !== 'super_admin') {
      return HttpResponse.json({ message: 'เฉพาะ Super Admin เท่านั้นที่ลบผู้ใช้ได้' }, { status: 403 });
    }

    if (params.id === user.id) {
      return HttpResponse.json({ message: 'ไม่สามารถลบบัญชีของตัวเองได้' }, { status: 400 });
    }

    const idx = db.users.findIndex((u) => u.id === params.id);
    if (idx === -1) {
      return HttpResponse.json({ message: 'ไม่พบผู้ใช้งาน' }, { status: 404 });
    }

    db.users.splice(idx, 1);
    // Remove user from page shares
    for (const p of db.pages) {
      p.shares = p.shares.filter((s) => s.userId !== params.id);
    }
    saveDB(db);

    return HttpResponse.json({ ok: true, id: params.id });
  }),

  // Public published page endpoint
  http.get('/api/public/:slug', async ({ params }) => {
    await delay(SIMULATED_DELAY_MS);
    const db = loadDB();
    const page = db.pages.find((p) => p.slug === params.slug && p.isPublished);
    if (!page) {
      return HttpResponse.json(
        { message: 'ไม่พบหน้านี้ หรือหน้านี้ยังไม่ได้ถูก Publish' },
        { status: 404 }
      );
    }

    const pageBlocks = db.blocks.filter((b) => b.pageId === page.id);
    const tree = buildBlockTree(pageBlocks);

    return HttpResponse.json({
      ...toPageSummary(page, db, 'viewer'),
      blocks: tree,
    });
  }),
];
