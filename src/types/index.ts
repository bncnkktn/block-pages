export type UserRole = 'super_admin' | 'general_user';
export type UserStatus = 'active' | 'pending' | 'inactive';

export interface User {
  id: string;
  username: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  createdAt: string;
}

export interface AuthSession {
  token: string;
  expiresAt: number;
  user: User;
}

export type PageShareRole = 'editor' | 'viewer';

export interface PageShare {
  userId: string;
  username: string;
  email: string;
  role: PageShareRole;
}

export type BlockType = 'heading' | 'text' | 'post' | 'image' | 'checklist' | 'toggle';

export interface BlockContent {
  text?: string;
  level?: 1 | 2 | 3; // for heading
  checked?: boolean; // for checklist
  imageUrl?: string; // for image
  caption?: string; // for image
  authorName?: string; // for post
  createdAt?: string; // for post
  isOpen?: boolean; // for toggle
}

export interface Block {
  id: string;
  pageId: string;
  parentId: string | null;
  type: BlockType;
  content: BlockContent;
  order: number;
  version: number;
  createdAt: string;
  updatedAt: string;
  children?: Block[];
}

export type PagePermission = 'admin' | 'owner' | 'editor' | 'viewer';

export interface PageSummary {
  id: string;
  title: string;
  slug: string;
  ownerId: string;
  ownerName: string;
  isPublished: boolean;
  shares: PageShare[];
  permission: PagePermission;
  blockCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface PageDetail extends PageSummary {
  blocks: Block[];
}

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error' | 'conflict';
