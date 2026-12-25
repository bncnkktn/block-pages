import type { Block } from '../types';

export const MAX_TOGGLE_DEPTH = 3;

/**
 * Build a nested tree of blocks from a flat list, sorted by `order`.
 */
export function buildBlockTree(flatBlocks: Block[]): Block[] {
  const map = new Map<string, Block>();
  const roots: Block[] = [];

  for (const block of flatBlocks) {
    map.set(block.id, { ...block, children: [] });
  }

  for (const block of map.values()) {
    if (block.parentId && map.has(block.parentId)) {
      map.get(block.parentId)!.children!.push(block);
    } else {
      roots.push(block);
    }
  }

  const sortRecursive = (nodes: Block[]) => {
    nodes.sort((a, b) => a.order - b.order);
    for (const node of nodes) {
      if (node.children && node.children.length > 0) {
        sortRecursive(node.children);
      }
    }
  };

  sortRecursive(roots);
  return roots;
}

/**
 * Flatten a nested block tree into a list of blocks with depth metadata.
 */
export interface FlattenedBlock {
  block: Block;
  depth: number;
}

export function flattenBlockTree(
  tree: Block[],
  depth = 0,
  respectCollapsed = false
): FlattenedBlock[] {
  const result: FlattenedBlock[] = [];
  for (const node of tree) {
    result.push({ block: node, depth });
    const hasChildren = node.children && node.children.length > 0;
    const isExpanded = !respectCollapsed || node.type !== 'toggle' || node.content.isOpen !== false;
    if (hasChildren && isExpanded) {
      result.push(...flattenBlockTree(node.children!, depth + 1, respectCollapsed));
    }
  }
  return result;
}

/**
 * Find a block by ID in a nested tree.
 */
export function findBlockById(tree: Block[], id: string): Block | null {
  for (const node of tree) {
    if (node.id === id) return node;
    if (node.children && node.children.length > 0) {
      const found = findBlockById(node.children, id);
      if (found) return found;
    }
  }
  return null;
}

/**
 * Check whether `potentialDescendantId` is inside `ancestorId`'s subtree (or equal to it).
 * Used to prevent dragging a toggle block into its own child.
 */
export function isDescendant(
  tree: Block[],
  ancestorId: string,
  potentialDescendantId: string
): boolean {
  if (ancestorId === potentialDescendantId) return true;
  const ancestor = findBlockById(tree, ancestorId);
  if (!ancestor || !ancestor.children) return false;
  return findBlockById(ancestor.children, potentialDescendantId) !== null;
}

/**
 * Return the nesting depth of a block (root = 0, child of root toggle = 1, etc.).
 */
export function getBlockDepth(tree: Block[], targetId: string, currentDepth = 0): number {
  for (const node of tree) {
    if (node.id === targetId) return currentDepth;
    if (node.children && node.children.length > 0) {
      const found = getBlockDepth(node.children, targetId, currentDepth + 1);
      if (found !== -1) return found;
    }
  }
  return -1;
}

/**
 * Return the maximum subtree height below a block (leaf = 0, parent of leaf = 1, etc.).
 */
export function getSubtreeHeight(block: Block): number {
  if (!block.children || block.children.length === 0) return 0;
  let maxChildHeight = 0;
  for (const child of block.children) {
    const h = 1 + getSubtreeHeight(child);
    if (h > maxChildHeight) maxChildHeight = h;
  }
  return maxChildHeight;
}

/**
 * Validate whether `blockId` can be moved under `targetParentId`.
 * Rules:
 * 1. Cannot move a block into itself or its own descendant.
 * 2. Target parent (if non-null) must exist and be a `toggle` block.
 * 3. Resulting depth of deepest descendant must not exceed MAX_TOGGLE_DEPTH (3 levels: depth 0, 1, 2, 3).
 */
export function canMoveBlock(
  tree: Block[],
  blockId: string,
  targetParentId: string | null
): { allowed: boolean; reason?: string } {
  const movingBlock = findBlockById(tree, blockId);
  if (!movingBlock) {
    return { allowed: false, reason: 'ไม่พบ Block ที่ต้องการย้าย' };
  }

  if (targetParentId === null) {
    return { allowed: true };
  }

  if (isDescendant(tree, blockId, targetParentId)) {
    return { allowed: false, reason: 'ห้ามวาง Toggle ไว้ใน Block ลูกของตัวเอง' };
  }

  const targetParent = findBlockById(tree, targetParentId);
  if (!targetParent) {
    return { allowed: false, reason: 'ไม่พบ Toggle ปลายทาง' };
  }
  if (targetParent.type !== 'toggle') {
    return { allowed: false, reason: 'สามารถย้ายเข้าได้เฉพาะ Block ชนิด Toggle เท่านั้น' };
  }

  const parentDepth = getBlockDepth(tree, targetParentId);
  const newDepth = parentDepth + 1;
  const subtreeHeight = getSubtreeHeight(movingBlock);

  if (
    newDepth + subtreeHeight > MAX_TOGGLE_DEPTH ||
    (movingBlock.type === 'toggle' && newDepth >= MAX_TOGGLE_DEPTH)
  ) {
    return {
      allowed: false,
      reason: `Toggle ซ้อนกันได้สูงสุด ${MAX_TOGGLE_DEPTH} ชั้น`,
    };
  }

  return { allowed: true };
}

/**
 * Update a single block in a nested tree immutably.
 */
export function updateBlockInTree(
  tree: Block[],
  blockId: string,
  updater: (block: Block) => Block
): Block[] {
  return tree.map((node) => {
    if (node.id === blockId) {
      return updater(node);
    }
    if (node.children && node.children.length > 0) {
      return {
        ...node,
        children: updateBlockInTree(node.children, blockId, updater),
      };
    }
    return node;
  });
}

/**
 * Remove a block (and its subtree) from a nested tree immutably.
 */
export function removeBlockFromTree(tree: Block[], blockId: string): Block[] {
  return tree
    .filter((node) => node.id !== blockId)
    .map((node) =>
      node.children && node.children.length > 0
        ? { ...node, children: removeBlockFromTree(node.children, blockId) }
        : node
    );
}

/**
 * Insert a block into a tree under `parentId` right after `afterId` (or at the end if `afterId` is null).
 */
export function insertBlockInTree(
  tree: Block[],
  newBlock: Block,
  parentId: string | null,
  afterId: string | null
): Block[] {
  const insertIntoList = (list: Block[]): Block[] => {
    const next = [...list];
    if (afterId === null) {
      next.push(newBlock);
    } else if (afterId === '__START__') {
      next.unshift(newBlock);
    } else {
      const idx = next.findIndex((b) => b.id === afterId);
      if (idx === -1) {
        next.push(newBlock);
      } else {
        next.splice(idx + 1, 0, newBlock);
      }
    }
    return next.map((item, i) => ({ ...item, order: i }));
  };

  if (parentId === null) {
    return insertIntoList(tree);
  }

  return tree.map((node) => {
    if (node.id === parentId) {
      return {
        ...node,
        children: insertIntoList(node.children ?? []),
      };
    }
    if (node.children && node.children.length > 0) {
      return {
        ...node,
        children: insertBlockInTree(node.children, newBlock, parentId, afterId),
      };
    }
    return node;
  });
}

/**
 * Move an existing block (preserving its children) to `targetParentId` after `afterId`.
 */
export function moveBlockInTree(
  tree: Block[],
  blockId: string,
  targetParentId: string | null,
  afterId: string | null
): Block[] {
  const validation = canMoveBlock(tree, blockId, targetParentId);
  if (!validation.allowed) return tree;

  const movingBlock = findBlockById(tree, blockId);
  if (!movingBlock) return tree;

  const withoutBlock = removeBlockFromTree(tree, blockId);
  const updatedBlock: Block = {
    ...movingBlock,
    parentId: targetParentId,
  };

  return insertBlockInTree(withoutBlock, updatedBlock, targetParentId, afterId);
}

/**
 * Collect a block ID and all of its descendant IDs.
 */
export function collectSubtreeIds(block: Block): string[] {
  const ids = [block.id];
  if (block.children) {
    for (const child of block.children) {
      ids.push(...collectSubtreeIds(child));
    }
  }
  return ids;
}
