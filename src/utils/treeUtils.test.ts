import { describe, it, expect } from 'vitest';
import type { Block } from '../types';
import {
  buildBlockTree,
  canMoveBlock,
  findBlockById,
  isDescendant,
  moveBlockInTree,
  removeBlockFromTree,
  updateBlockInTree,
} from './treeUtils';

function makeBlock(overrides: Partial<Block> & { id: string }): Block {
  return {
    pageId: 'page-1',
    parentId: null,
    type: 'text',
    content: { text: overrides.id },
    order: 0,
    version: 1,
    createdAt: '2026-12-23T00:00:00Z',
    updatedAt: '2026-12-23T00:00:00Z',
    ...overrides,
  };
}

describe('treeUtils', () => {
  it('builds a sorted nested tree from flat blocks', () => {
    const flat: Block[] = [
      makeBlock({ id: 'b2', order: 1 }),
      makeBlock({ id: 't1', type: 'toggle', order: 0 }),
      makeBlock({ id: 'c2', parentId: 't1', order: 1 }),
      makeBlock({ id: 'c1', parentId: 't1', order: 0 }),
    ];

    const tree = buildBlockTree(flat);
    expect(tree.map((b) => b.id)).toEqual(['t1', 'b2']);
    expect(tree[0].children?.map((b) => b.id)).toEqual(['c1', 'c2']);
  });

  it('prevents moving a toggle into its own descendant', () => {
    const flat: Block[] = [
      makeBlock({ id: 't1', type: 'toggle', order: 0 }),
      makeBlock({ id: 't2', type: 'toggle', parentId: 't1', order: 0 }),
    ];
    const tree = buildBlockTree(flat);

    expect(isDescendant(tree, 't1', 't2')).toBe(true);
    const res = canMoveBlock(tree, 't1', 't2');
    expect(res.allowed).toBe(false);
    expect(res.reason).toContain('ห้ามวาง Toggle');
  });

  it('enforces max toggle nesting depth of 3 levels', () => {
    const flat: Block[] = [
      makeBlock({ id: 't1', type: 'toggle', order: 0 }), // depth 0
      makeBlock({ id: 't2', type: 'toggle', parentId: 't1', order: 0 }), // depth 1
      makeBlock({ id: 't3', type: 'toggle', parentId: 't2', order: 0 }), // depth 2
      makeBlock({ id: 't4', type: 'toggle', parentId: 't3', order: 0 }), // depth 3 (max)
      makeBlock({ id: 'leaf', type: 'text', order: 1 }),
    ];
    const tree = buildBlockTree(flat);

    // Moving leaf under t3 (depth 2 -> leaf becomes depth 3) is allowed
    expect(canMoveBlock(tree, 'leaf', 't3').allowed).toBe(true);
    // Moving leaf under t4 (depth 3 -> leaf would be depth 4) is disallowed
    const res = canMoveBlock(tree, 'leaf', 't4');
    expect(res.allowed).toBe(false);
    expect(res.reason).toContain('สูงสุด 3 ชั้น');
  });

  it('rejects moving a block under a non-toggle block', () => {
    const flat: Block[] = [
      makeBlock({ id: 'b1', type: 'text', order: 0 }),
      makeBlock({ id: 'b2', type: 'text', order: 1 }),
    ];
    const tree = buildBlockTree(flat);
    expect(canMoveBlock(tree, 'b2', 'b1').allowed).toBe(false);
  });

  it('moves a block into and out of a toggle cleanly', () => {
    const flat: Block[] = [
      makeBlock({ id: 't1', type: 'toggle', order: 0 }),
      makeBlock({ id: 'b1', type: 'text', order: 1 }),
    ];
    let tree = buildBlockTree(flat);

    tree = moveBlockInTree(tree, 'b1', 't1', null);
    expect(tree.length).toBe(1);
    expect(tree[0].children?.map((c) => c.id)).toEqual(['b1']);

    tree = moveBlockInTree(tree, 'b1', null, 't1');
    expect(tree.map((b) => b.id)).toEqual(['t1', 'b1']);
    expect(tree[0].children?.length).toBe(0);
  });

  it('updates and removes blocks immutably', () => {
    const flat: Block[] = [
      makeBlock({ id: 't1', type: 'toggle', order: 0 }),
      makeBlock({ id: 'c1', parentId: 't1', order: 0 }),
    ];
    let tree = buildBlockTree(flat);

    tree = updateBlockInTree(tree, 'c1', (b) => ({
      ...b,
      content: { ...b.content, text: 'updated' },
    }));
    expect(findBlockById(tree, 'c1')?.content.text).toBe('updated');

    tree = removeBlockFromTree(tree, 't1');
    expect(tree.length).toBe(0);
  });
});
