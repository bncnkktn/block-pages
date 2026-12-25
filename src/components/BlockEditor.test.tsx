import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { BlockEditor } from './BlockEditor';
import { api, ApiError } from '../services/api';
import type { Block } from '../types';

const sampleBlocks: Block[] = [
  {
    id: 'blk-1',
    pageId: 'page-1',
    parentId: null,
    type: 'text',
    content: { text: 'Hello Block Pages' },
    order: 0,
    version: 1,
    createdAt: '2026-12-23T00:00:00Z',
    updatedAt: '2026-12-23T00:00:00Z',
    children: [],
  },
];

describe('BlockEditor component', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders blocks and opens slash menu when typing "/" at start of line', async () => {
    render(<BlockEditor pageId="page-1" initialBlocks={sampleBlocks} />);

    const textarea = screen.getByDisplayValue('Hello Block Pages');
    fireEvent.change(textarea, { target: { value: '/' } });

    expect(await screen.findByRole('listbox', { name: 'เลือกชนิด Block' })).toBeInTheDocument();
    expect(screen.getByText('Heading 1')).toBeInTheDocument();
    expect(screen.getByText('Toggle')).toBeInTheDocument();
  });

  it('keeps XSS script tags as plain text and does not inject script elements', () => {
    const xssBlock: Block[] = [
      {
        ...sampleBlocks[0],
        content: { text: '<script>window.__xss = true;</script>' },
      },
    ];
    const { container } = render(<BlockEditor pageId="page-1" initialBlocks={xssBlock} />);
    expect(container.querySelector('script')).toBeNull();
    expect(screen.getByDisplayValue('<script>window.__xss = true;</script>')).toBeInTheDocument();
  });

  it('deletes a block and shows Undo toast', async () => {
    vi.spyOn(api, 'deleteBlock').mockResolvedValue({
      ok: true,
      deletedIds: ['blk-1'],
      deletedBlocks: sampleBlocks,
    });

    render(<BlockEditor pageId="page-1" initialBlocks={sampleBlocks} />);
    const deleteBtn = screen.getByRole('button', { name: 'ลบ Block' });
    fireEvent.click(deleteBtn);

    expect(await screen.findByRole('button', { name: 'เลิกทำ (Undo)' })).toBeInTheDocument();
  });

  it('displays 409 conflict banner without silently overwriting when API returns 409', async () => {
    vi.spyOn(api, 'updateBlock').mockRejectedValue(
      new ApiError('Conflict', 409, {
        latestBlock: {
          ...sampleBlocks[0],
          version: 2,
          content: { text: 'Edited by another user' },
        },
      })
    );

    render(<BlockEditor pageId="page-1" initialBlocks={sampleBlocks} />);
    const textarea = screen.getByDisplayValue('Hello Block Pages');
    fireEvent.change(textarea, { target: { value: 'My local edit' } });

    await waitFor(
      () => {
        expect(screen.getByText(/HTTP 409 Conflict/)).toBeInTheDocument();
      },
      { timeout: 2000 }
    );
    expect(screen.getByDisplayValue('My local edit')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'โหลดเวอร์ชันล่าสุด' })).toBeInTheDocument();
  });
});
