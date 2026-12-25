import type {
  AuthSession,
  Block,
  BlockContent,
  BlockType,
  PageDetail,
  PageShare,
  PageSummary,
  User,
} from '../types';

const SESSION_KEY = 'devflow_auth_session_v1';

export class ApiError extends Error {
  status: number;
  data: unknown;

  constructor(message: string, status: number, data?: unknown) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

type UnauthorizedListener = (message: string) => void;
let onUnauthorized: UnauthorizedListener | null = null;

export function setUnauthorizedListener(listener: UnauthorizedListener | null): void {
  onUnauthorized = listener;
}

export function getStoredSession(): AuthSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as AuthSession;
  } catch {
    return null;
  }
}

export function setStoredSession(session: AuthSession | null): void {
  if (!session) {
    localStorage.removeItem(SESSION_KEY);
  } else {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  }
}

async function request<T>(
  url: string,
  options: RequestInit = {},
  skipAuthRedirect = false
): Promise<T> {
  const session = getStoredSession();
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (session?.token) {
    headers.set('Authorization', `Bearer ${session.token}`);
  }

  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    if (res.status === 401 && !skipAuthRedirect && onUnauthorized) {
      onUnauthorized((data as { message?: string }).message ?? 'Session หมดอายุ กรุณาเข้าสู่ระบบใหม่');
    }
    throw new ApiError(
      (data as { message?: string }).message ?? `Request failed (${res.status})`,
      res.status,
      data
    );
  }

  return data as T;
}

export const api = {
  // Auth
  register(payload: { username: string; email: string; password: string }) {
    return request<{ message: string; user: User }>(
      '/api/auth/register',
      { method: 'POST', body: JSON.stringify(payload) },
      true
    );
  },

  login(payload: { email: string; password: string }) {
    return request<AuthSession>(
      '/api/auth/login',
      { method: 'POST', body: JSON.stringify(payload) },
      true
    );
  },

  expireSession() {
    return request<{ ok: boolean }>('/api/auth/expire-session', { method: 'POST' }, true);
  },

  // Pages
  listPages(params: { search?: string; page?: number; limit?: number }) {
    const qs = new URLSearchParams();
    if (params.search) qs.set('search', params.search);
    if (params.page) qs.set('page', String(params.page));
    if (params.limit) qs.set('limit', String(params.limit));
    return request<{
      items: PageSummary[];
      page: number;
      limit: number;
      total: number;
      hasMore: boolean;
    }>(`/api/pages?${qs.toString()}`);
  },

  createPage(title: string) {
    return request<PageDetail>('/api/pages', {
      method: 'POST',
      body: JSON.stringify({ title }),
    });
  },

  getPage(id: string) {
    return request<PageDetail>(`/api/pages/${id}`);
  },

  updatePage(id: string, payload: { title?: string; isPublished?: boolean; shares?: PageShare[] }) {
    return request<PageSummary>(`/api/pages/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  deletePage(id: string) {
    return request<{ ok: boolean; id: string }>(`/api/pages/${id}`, {
      method: 'DELETE',
    });
  },

  // Blocks
  createBlock(
    pageId: string,
    payload: {
      type: BlockType;
      content?: BlockContent;
      parent_id?: string | null;
      after_id?: string | null;
    }
  ) {
    return request<Block>(`/api/pages/${pageId}/blocks`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateBlock(
    blockId: string,
    payload: { content?: BlockContent; type?: BlockType; version?: number; force?: boolean },
    simulateError = false
  ) {
    return request<Block>(`/api/blocks/${blockId}`, {
      method: 'PATCH',
      headers: simulateError ? { 'x-simulate-error': '500' } : undefined,
      body: JSON.stringify(payload),
    });
  },

  simulateBlockConflict(blockId: string) {
    return request<{ ok: boolean; version: number }>(`/api/blocks/${blockId}/simulate-conflict`, {
      method: 'POST',
    });
  },

  moveBlock(
    blockId: string,
    payload: { parent_id: string | null; after_id: string | null; version?: number }
  ) {
    return request<{ block: Block; blocks: Block[] }>(`/api/blocks/${blockId}/move`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  deleteBlock(blockId: string) {
    return request<{ ok: boolean; deletedIds: string[]; deletedBlocks: Block[] }>(
      `/api/blocks/${blockId}`,
      { method: 'DELETE' }
    );
  },

  restoreBlocks(pageId: string, blocks: Block[]) {
    return request<{ blocks: Block[] }>(`/api/pages/${pageId}/blocks/restore`, {
      method: 'POST',
      body: JSON.stringify({ blocks }),
    });
  },

  // Uploads with progress callback
  async uploadImage(file: File, onProgress: (pct: number) => void): Promise<{ url: string }> {
    onProgress(15);
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('ไม่สามารถอ่านไฟล์รูปภาพได้'));
      reader.readAsDataURL(file);
    });

    onProgress(45);
    await new Promise((r) => setTimeout(r, 180));
    onProgress(75);

    const res = await request<{ id: string; filename: string; url: string }>('/api/uploads', {
      method: 'POST',
      body: JSON.stringify({ filename: file.name, dataUrl }),
    });
    onProgress(100);
    return { url: res.url };
  },

  // Users
  listUsers(scope?: 'shareable') {
    const qs = scope ? `?scope=${scope}` : '';
    return request<{ items: User[] }>(`/api/users${qs}`);
  },

  updateUser(
    userId: string,
    payload: {
      username?: string;
      role?: 'super_admin' | 'general_user';
      status?: 'active' | 'pending' | 'inactive';
    }
  ) {
    return request<User>(`/api/users/${userId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  deleteUser(userId: string) {
    return request<{ ok: boolean; id: string }>(`/api/users/${userId}`, {
      method: 'DELETE',
    });
  },

  // Public page (no auth needed)
  getPublicPage(slug: string) {
    return request<PageDetail>(`/api/public/${slug}`, {}, true);
  },
};
