import React, { useState } from 'react';
import { ChevronDown, ChevronRight, CheckSquare, Square } from 'lucide-react';
import type { Block } from '../types';

/**
 * Pure read-only block renderer (used by Public /p/:slug AND Viewer role).
 * Renders all text strictly as plain React text nodes (XSS-safe) with ZERO edit controls.
 */
const ReadOnlyBlockItem: React.FC<{ block: Block; depth: number }> = ({ block, depth }) => {
  const [open, setOpen] = useState(block.content.isOpen !== false);

  const renderContent = () => {
    switch (block.type) {
      case 'heading': {
        const level = block.content.level ?? 2;
        const cls =
          level === 1
            ? 'text-3xl font-bold text-slate-900 mt-4 mb-2'
            : level === 2
              ? 'text-2xl font-bold text-slate-900 mt-3 mb-1.5'
              : 'text-xl font-semibold text-slate-800 mt-2 mb-1';
        return <div className={cls}>{block.content.text || ''}</div>;
      }
      case 'text':
        return (
          <p className="text-slate-700 leading-relaxed whitespace-pre-wrap break-words">
            {block.content.text || ''}
          </p>
        );
      case 'post':
        return (
          <div className="p-4 rounded-xl bg-neutral-100/60 border border-neutral-200 space-y-1.5">
            <div className="flex items-center justify-between text-xs text-neutral-800 font-medium">
              <span>โดย {block.content.authorName || 'ไม่ระบุผู้เขียน'}</span>
              <span>
                {block.content.createdAt
                  ? new Date(block.content.createdAt).toLocaleString('th-TH', {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })
                  : ''}
              </span>
            </div>
            <p className="text-sm text-slate-800 whitespace-pre-wrap break-words">
              {block.content.text || ''}
            </p>
          </div>
        );
      case 'checklist':
        return (
          <div className="flex items-start gap-2.5 py-0.5">
            {block.content.checked ? (
              <CheckSquare className="w-4 h-4 text-neutral-900 mt-1 shrink-0" />
            ) : (
              <Square className="w-4 h-4 text-slate-400 mt-1 shrink-0" />
            )}
            <span
              className={`text-sm leading-relaxed whitespace-pre-wrap break-words ${
                block.content.checked ? 'line-through text-slate-400' : 'text-slate-700'
              }`}
            >
              {block.content.text || ''}
            </span>
          </div>
        );
      case 'image': {
        const safeSrc =
          block.content.imageUrl &&
          (block.content.imageUrl.startsWith('data:image/') ||
            block.content.imageUrl.startsWith('https://') ||
            block.content.imageUrl.startsWith('http://') ||
            block.content.imageUrl.startsWith('/'))
            ? block.content.imageUrl
            : '';
        return (
          <figure className="my-2">
            {safeSrc ? (
              <img
                src={safeSrc}
                alt={block.content.caption || 'Uploaded image'}
                className="max-w-full rounded-xl border border-slate-200 max-h-96 object-contain"
              />
            ) : (
              <div className="p-6 rounded-xl bg-slate-100 text-xs text-slate-400 text-center">
                ยังไม่มีรูปภาพ
              </div>
            )}
            {block.content.caption && (
              <figcaption className="mt-1.5 text-xs text-slate-500 text-center">
                {block.content.caption}
              </figcaption>
            )}
          </figure>
        );
      }
      case 'toggle':
        return (
          <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-3">
            <button
              type="button"
              onClick={() => setOpen((prev) => !prev)}
              className="flex items-center gap-2 w-full text-left font-medium text-slate-800 cursor-pointer"
            >
              {open ? (
                <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
              ) : (
                <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
              )}
              <span className="whitespace-pre-wrap break-words">{block.content.text || 'Toggle'}</span>
            </button>
            {open && block.children && block.children.length > 0 && (
              <div className="mt-2.5 pl-5 border-l-2 border-slate-200 space-y-2.5">
                {block.children.map((child) => (
                  <ReadOnlyBlockItem key={child.id} block={child} depth={depth + 1} />
                ))}
              </div>
            )}
          </div>
        );
      default:
        return null;
    }
  };

  return <div>{renderContent()}</div>;
};

export const BlockReadOnlyView: React.FC<{ blocks: Block[] }> = ({ blocks }) => {
  if (blocks.length === 0) {
    return <p className="text-sm text-slate-400 italic">หน้านี้ยังไม่มีเนื้อหา</p>;
  }
  return (
    <div className="space-y-3">
      {blocks.map((block) => (
        <ReadOnlyBlockItem key={block.id} block={block} depth={0} />
      ))}
    </div>
  );
};
