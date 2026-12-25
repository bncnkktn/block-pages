import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSortable } from '@dnd-kit/sortable';
import { useDroppable } from '@dnd-kit/core';
import {
  GripVertical,
  Plus,
  Trash2,
  ChevronDown,
  ChevronRight,
  Upload,
  ArrowUp,
  ArrowDown,
  CornerUpLeft,
  RefreshCw,
} from 'lucide-react';
import type { Block, BlockContent, BlockType } from '../types';
import { MAX_TOGGLE_DEPTH } from '../utils/treeUtils';
import { BlockTypeMenu, type BlockTypeOption } from './BlockTypeMenu';
import { api } from '../services/api';

interface BlockItemProps {
  block: Block;
  depth: number;
  isFirstInParent: boolean;
  isLastInParent: boolean;
  activeDragId: string | null;
  overId: string | null;
  failedBlockIds?: Record<string, unknown>;
  onContentChange: (blockId: string, patch: Partial<BlockContent>) => void;
  onConvertType: (blockId: string, type: BlockType, content: BlockContent) => void;
  onAddAfter: (parentId: string | null, afterId: string | null, option: BlockTypeOption) => void;
  onDelete: (blockId: string) => void;
  onMoveSibling: (blockId: string, direction: 'up' | 'down') => void;
  onOutdent: (blockId: string) => void;
  onFocusRelative: (blockId: string, direction: 'prev' | 'next') => void;
  registerInputRef: (blockId: string, el: HTMLInputElement | HTMLTextAreaElement | null) => void;
}

const isSafeImageUrl = (url?: string): boolean => {
  if (!url) return false;
  return (
    url.startsWith('data:image/') ||
    url.startsWith('https://') ||
    url.startsWith('http://') ||
    url.startsWith('/')
  );
};

const BlockItemInner: React.FC<BlockItemProps> = ({
  block,
  depth,
  isFirstInParent,
  isLastInParent,
  activeDragId,
  overId,
  failedBlockIds,
  onContentChange,
  onConvertType,
  onAddAfter,
  onDelete,
  onMoveSibling,
  onOutdent,
  onFocusRelative,
  registerInputRef,
}) => {
  const { attributes, listeners, setNodeRef, isDragging } = useSortable({
    id: block.id,
  });

  const isDropTarget = Boolean(activeDragId && activeDragId !== block.id && overId === block.id);
  const isSaveFailed = Boolean(failedBlockIds && failedBlockIds[block.id]);

  const { setNodeRef: setToggleDropRef, isOver: isOverToggle } = useDroppable({
    id: `toggle-drop:${block.id}`,
    disabled: block.type !== 'toggle' || depth >= MAX_TOGGLE_DEPTH,
  });

  const [showAddMenu, setShowAddMenu] = useState(false);
  const [showActionMenu, setShowActionMenu] = useState(false);
  const [showTurnIntoMenu, setShowTurnIntoMenu] = useState(false);
  const [actionCoords, setActionCoords] = useState<{ top: number; left: number } | null>(null);
  const [slashQuery, setSlashQuery] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const addBtnRef = useRef<HTMLButtonElement | null>(null);
  const dragHandleRef = useRef<HTMLButtonElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const actionMenuRef = useRef<HTMLDivElement | null>(null);

  // Notion-style drag: do NOT shift/transform nested blocks (prevents any overlap in nested Toggles).
  // DragOverlay + crisp drop indicator line show exact placement instead.
  const style: React.CSSProperties = {
    opacity: isDragging ? 0.35 : 1,
  };

  useLayoutEffect(() => {
    if (!showActionMenu || !dragHandleRef.current) {
      setActionCoords(null);
      return;
    }
    const updatePos = () => {
      const rect = dragHandleRef.current?.getBoundingClientRect();
      if (!rect || (rect.width === 0 && rect.height === 0)) return;
      const menuHeight = 220;
      const menuWidth = 224;
      const spaceBelow = window.innerHeight - rect.bottom;
      const top =
        spaceBelow < menuHeight && rect.top > menuHeight
          ? Math.max(8, rect.top - menuHeight - 6)
          : Math.min(window.innerHeight - menuHeight - 8, rect.bottom + 6);
      const left = Math.min(Math.max(8, rect.left), window.innerWidth - menuWidth - 8);
      setActionCoords({ top, left });
    };
    updatePos();
    window.addEventListener('scroll', updatePos, true);
    window.addEventListener('resize', updatePos);
    return () => {
      window.removeEventListener('scroll', updatePos, true);
      window.removeEventListener('resize', updatePos);
    };
  }, [showActionMenu]);

  useEffect(() => {
    if (!showActionMenu) return;
    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (actionMenuRef.current?.contains(target)) return;
      if (dragHandleRef.current?.contains(target)) return;
      setShowActionMenu(false);
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowActionMenu(false);
    };
    document.addEventListener('mousedown', handleMouseDown, true);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown, true);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [showActionMenu]);

  const handleTextChange = (val: string) => {
    onContentChange(block.id, { text: val });
    if (val.startsWith('/')) {
      setSlashQuery(val.slice(1));
    } else if (slashQuery !== null) {
      setSlashQuery(null);
    }
  };

  const handleSlashSelect = (option: BlockTypeOption) => {
    setSlashQuery(null);
    onConvertType(block.id, option.type, {
      ...option.defaultContent,
      text: '',
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    if (e.key === 'Escape') {
      setSlashQuery(null);
      setShowAddMenu(false);
      return;
    }
    if (e.altKey && e.key === 'ArrowUp') {
      e.preventDefault();
      onMoveSibling(block.id, 'up');
      return;
    }
    if (e.altKey && e.key === 'ArrowDown') {
      e.preventDefault();
      onMoveSibling(block.id, 'down');
      return;
    }
    if (e.key === 'ArrowUp' && !e.shiftKey) {
      const target = e.currentTarget;
      if (target.selectionStart === 0 && target.selectionEnd === 0) {
        e.preventDefault();
        onFocusRelative(block.id, 'prev');
      }
      return;
    }
    if (e.key === 'ArrowDown' && !e.shiftKey) {
      const target = e.currentTarget;
      if (target.selectionStart === target.value.length) {
        e.preventDefault();
        onFocusRelative(block.id, 'next');
      }
      return;
    }
    if (e.key === 'Enter' && !e.shiftKey && block.type !== 'post') {
      if (slashQuery !== null) return;
      e.preventDefault();
      onAddAfter(block.parentId, block.id, {
        key: block.type === 'checklist' ? 'checklist' : 'text',
        type: block.type === 'checklist' ? 'checklist' : 'text',
        label: block.type === 'checklist' ? 'Checklist' : 'Text',
        description: '',
        keywords: '',
        defaultContent: block.type === 'checklist' ? { text: '', checked: false } : { text: '' },
        icon: null,
      });
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setUploadError('รองรับเฉพาะไฟล์รูปภาพเท่านั้น');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setUploadError('ขนาดรูปภาพต้องไม่เกิน 2 MB');
      return;
    }
    setUploadError(null);
    setUploadProgress(5);
    try {
      const res = await api.uploadImage(file, (pct) => setUploadProgress(pct));
      onContentChange(block.id, { imageUrl: res.url });
    } catch {
      setUploadError('อัปโหลดรูปภาพไม่สำเร็จ กรุณาลองใหม่');
    } finally {
      setTimeout(() => setUploadProgress(null), 500);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const renderBlockBody = () => {
    switch (block.type) {
      case 'heading': {
        const level = block.content.level ?? 2;
        const sizeClass =
          level === 1
            ? 'text-2xl sm:text-3xl font-bold'
            : level === 2
              ? 'text-xl sm:text-2xl font-bold'
              : 'text-lg font-semibold';
        return (
          <div className="flex items-center gap-2 w-full">
            <select
              aria-label="ระดับหัวข้อ"
              value={level}
              onChange={(e) =>
                onContentChange(block.id, { level: Number(e.target.value) as 1 | 2 | 3 })
              }
              className="px-1.5 py-1 rounded-md border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 shrink-0"
            >
              <option value={1}>H1</option>
              <option value={2}>H2</option>
              <option value={3}>H3</option>
            </select>
            <input
              ref={(el) => registerInputRef(block.id, el)}
              type="text"
              value={block.content.text ?? ''}
              onChange={(e) => handleTextChange(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={`Heading ${level}... (พิมพ์ / เพื่อเปลี่ยนชนิด)`}
              className={`w-full bg-transparent text-slate-900 focus:outline-none ${sizeClass}`}
            />
          </div>
        );
      }

      case 'text':
        return (
          <textarea
            ref={(el) => registerInputRef(block.id, el)}
            rows={Math.max(1, (block.content.text ?? '').split('\n').length)}
            value={block.content.text ?? ''}
            onChange={(e) => handleTextChange(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="พิมพ์ข้อความ หรือพิมพ์ '/' เพื่อเลือกชนิด Block..."
            className="w-full bg-transparent text-sm sm:text-base text-slate-800 leading-relaxed resize-none focus:outline-none"
          />
        );

      case 'post':
        return (
          <div className="w-full rounded-xl bg-neutral-50 border border-neutral-200 p-3.5 space-y-2">
            <div className="flex items-center justify-between text-xs text-neutral-800 font-medium">
              <span>Post โดย {block.content.authorName || 'ผู้เขียน'}</span>
              <span>
                {block.content.createdAt
                  ? new Date(block.content.createdAt).toLocaleString('th-TH', {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })
                  : ''}
              </span>
            </div>
            <textarea
              ref={(el) => registerInputRef(block.id, el)}
              rows={Math.max(2, (block.content.text ?? '').split('\n').length)}
              value={block.content.text ?? ''}
              onChange={(e) => handleTextChange(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="เขียนเนื้อหาโพสต์..."
              className="w-full bg-white/80 rounded-lg p-2.5 text-sm text-slate-800 border border-neutral-200 focus:outline-none focus:ring-2 focus:ring-neutral-900/15 resize-y"
            />
          </div>
        );

      case 'checklist':
        return (
          <div className="flex items-center gap-2.5 w-full">
            <input
              type="checkbox"
              aria-label="ติ๊กถูก Checklist"
              checked={Boolean(block.content.checked)}
              onChange={(e) => onContentChange(block.id, { checked: e.target.checked })}
              className="w-4 h-4 rounded border-slate-300 text-neutral-900 focus:ring-neutral-900/15 cursor-pointer shrink-0"
            />
            <input
              ref={(el) => registerInputRef(block.id, el)}
              type="text"
              value={block.content.text ?? ''}
              onChange={(e) => handleTextChange(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="รายการ Checklist..."
              className={`w-full bg-transparent text-sm focus:outline-none ${
                block.content.checked ? 'line-through text-slate-400' : 'text-slate-800'
              }`}
            />
          </div>
        );

      case 'image':
        return (
          <div className="w-full space-y-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />

            {isSafeImageUrl(block.content.imageUrl) ? (
              <div className="space-y-2">
                <img
                  src={block.content.imageUrl}
                  alt={block.content.caption || 'Uploaded'}
                  className="max-w-full max-h-80 rounded-xl border border-slate-200 object-contain bg-slate-50"
                />
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={block.content.caption ?? ''}
                    onChange={(e) => onContentChange(block.id, { caption: e.target.value })}
                    placeholder="คำอธิบายรูปภาพ (Caption)..."
                    className="flex-1 text-xs text-slate-600 bg-slate-50 px-2.5 py-1.5 rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-neutral-900/15"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                  >
                    เปลี่ยนรูป
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full py-6 px-4 rounded-xl border-2 border-dashed border-slate-300 hover:border-neutral-400 bg-slate-50/70 hover:bg-neutral-100 transition flex flex-col items-center gap-1.5 text-slate-500 cursor-pointer"
              >
                <Upload className="w-5 h-5 text-neutral-700" />
                <span className="text-xs font-medium">คลิกเพื่ออัปโหลดรูปภาพ</span>
              </button>
            )}

            {uploadProgress !== null && (
              <div className="space-y-1">
                <div className="flex justify-between text-[11px] text-blue-600 font-medium">
                  <span>กำลังอัปโหลดรูปภาพ...</span>
                  <span>{uploadProgress}%</span>
                </div>
                <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-blue-600 transition-all duration-200"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            )}

            {uploadError && <p className="text-xs text-red-600">{uploadError}</p>}
          </div>
        );

      case 'toggle': {
        const isOpen = block.content.isOpen !== false;
        const canNestMore = depth < MAX_TOGGLE_DEPTH;
        return (
          <div className="w-full rounded-xl border border-slate-200 bg-slate-50/60 p-2.5">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label={isOpen ? 'พับ Toggle' : 'กาง Toggle'}
                onClick={() => onContentChange(block.id, { isOpen: !isOpen })}
                className="p-1 rounded hover:bg-slate-200/70 text-slate-600 cursor-pointer"
              >
                {isOpen ? (
                  <ChevronDown className="w-4 h-4" />
                ) : (
                  <ChevronRight className="w-4 h-4" />
                )}
              </button>
              <input
                ref={(el) => registerInputRef(block.id, el)}
                type="text"
                value={block.content.text ?? ''}
                onChange={(e) => handleTextChange(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={`หัวข้อ Toggle (ชั้นที่ ${depth + 1}/${MAX_TOGGLE_DEPTH})...`}
                className="w-full bg-transparent text-sm font-semibold text-slate-800 focus:outline-none"
              />
            </div>

            {isOpen && (
              <div className="mt-2 pl-4 border-l-2 border-neutral-200 space-y-2">
                {block.children && block.children.length > 0 ? (
                  block.children.map((child, idx) => (
                    <BlockItem
                      key={child.id}
                      block={child}
                      depth={depth + 1}
                      isFirstInParent={idx === 0}
                      isLastInParent={idx === block.children!.length - 1}
                      activeDragId={activeDragId}
                      overId={overId}
                      failedBlockIds={failedBlockIds}
                      onContentChange={onContentChange}
                      onConvertType={onConvertType}
                      onAddAfter={onAddAfter}
                      onDelete={onDelete}
                      onMoveSibling={onMoveSibling}
                      onOutdent={onOutdent}
                      onFocusRelative={onFocusRelative}
                      registerInputRef={registerInputRef}
                    />
                  ))
                ) : (
                  <div className="text-xs text-slate-400 italic py-1">
                    ยังไม่มี Block ลูกภายใน Toggle นี้
                  </div>
                )}

                {canNestMore && (
                  <div
                    ref={setToggleDropRef}
                    className={`rounded-lg border border-dashed px-3 py-2 text-[11px] flex items-center justify-between transition ${
                      isOverToggle
                        ? 'border-blue-500 bg-blue-50 text-blue-700 font-semibold ring-2 ring-blue-200'
                        : 'border-slate-300 text-slate-500 bg-white/70'
                    }`}
                  >
                    <span>
                      {isOverToggle
                        ? 'ปล่อยเพื่อวางลงใน Toggle นี้'
                        : 'ลาก Block มาวางที่นี่ หรือกดเพิ่มด้านขวา'}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onAddAfter(block.id, null, {
                          key: 'text',
                          type: 'text',
                          label: 'Text',
                          description: '',
                          keywords: '',
                          defaultContent: { text: '' },
                          icon: null,
                        })
                      }
                      className="inline-flex items-center gap-1 text-neutral-900 hover:text-neutral-950 font-medium cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      เพิ่มใน Toggle
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        );
      }

      default:
        return null;
    }
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      data-block-id={block.id}
      className={`group relative rounded-xl border px-2 py-1.5 transition ${
        isDragging
          ? 'border-dashed border-neutral-400 bg-neutral-100/70'
          : isSaveFailed
            ? 'border-transparent border-l-2 border-l-red-400 bg-red-50/40 rounded-l-sm'
            : 'border-transparent hover:border-slate-200 hover:bg-slate-50/40'
      }`}
    >
      <div className="flex items-start gap-1.5">
        {/* Left Controls: + and Notion-style Drag/Action Handle */}
        <div className="flex items-center gap-0.5 pt-1 opacity-60 group-hover:opacity-100 transition shrink-0">
          <button
            ref={addBtnRef}
            type="button"
            aria-label="เพิ่ม Block ด้านล่าง"
            onClick={() => {
              setShowActionMenu(false);
              setShowTurnIntoMenu(false);
              setShowAddMenu((prev) => !prev);
            }}
            className="p-1 rounded hover:bg-slate-200 text-slate-500 hover:text-neutral-900 cursor-pointer"
            title="เพิ่ม Block ด้านล่าง (+)"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <button
            ref={dragHandleRef}
            type="button"
            aria-label="ลากเพื่อจัดลำดับ หรือคลิกเปิดเมนู"
            {...attributes}
            {...listeners}
            onClick={() => {
              setShowAddMenu(false);
              setShowTurnIntoMenu(false);
              setShowActionMenu((prev) => !prev);
            }}
            className="p-1 rounded hover:bg-slate-200 text-slate-400 hover:text-slate-700 cursor-grab active:cursor-grabbing"
            title="ลากเพื่อย้าย หรือคลิกเพื่อเปิดเมนู Block"
          >
            <GripVertical className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Block Body */}
        <div ref={bodyRef} className="flex-1 min-w-0 relative">
          {renderBlockBody()}

          {slashQuery !== null && (
            <BlockTypeMenu
              anchorEl={bodyRef.current}
              filter={slashQuery}
              allowToggle={depth < MAX_TOGGLE_DEPTH}
              onSelect={handleSlashSelect}
              onClose={() => setSlashQuery(null)}
            />
          )}

          {showAddMenu && (
            <BlockTypeMenu
              anchorEl={addBtnRef.current}
              allowToggle={depth < MAX_TOGGLE_DEPTH}
              onSelect={(opt) => {
                setShowAddMenu(false);
                onAddAfter(block.parentId, block.id, opt);
              }}
              onClose={() => setShowAddMenu(false)}
            />
          )}

          {showTurnIntoMenu && (
            <BlockTypeMenu
              anchorEl={dragHandleRef.current}
              title="เปลี่ยนเป็น (Turn into)"
              allowToggle={depth < MAX_TOGGLE_DEPTH}
              onSelect={(opt) => {
                setShowTurnIntoMenu(false);
                onConvertType(block.id, opt.type, {
                  ...opt.defaultContent,
                  text: block.content.text ?? '',
                });
              }}
              onClose={() => setShowTurnIntoMenu(false)}
            />
          )}

          {showActionMenu &&
            actionCoords &&
            typeof document !== 'undefined' &&
            createPortal(
              <div
                ref={actionMenuRef}
                role="menu"
                style={{
                  position: 'fixed',
                  top: actionCoords.top,
                  left: actionCoords.left,
                  zIndex: 9999,
                }}
                className="w-56 rounded-xl bg-white border border-slate-200 shadow-xl py-1.5 text-xs"
              >
                <div className="px-3 py-1 text-[11px] font-semibold text-slate-400 uppercase">
                  จัดการ Block ({block.type})
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowActionMenu(false);
                    setShowTurnIntoMenu(true);
                  }}
                  className="w-full px-3 py-2 text-left hover:bg-slate-100 flex items-center justify-between text-slate-700 cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <RefreshCw className="w-3.5 h-3.5 text-slate-500" />
                    เปลี่ยนชนิด (Turn into)
                  </span>
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                </button>
                <button
                  type="button"
                  disabled={isFirstInParent}
                  onClick={() => {
                    setShowActionMenu(false);
                    onMoveSibling(block.id, 'up');
                  }}
                  className="w-full px-3 py-2 text-left hover:bg-slate-100 disabled:opacity-40 flex items-center justify-between text-slate-700 cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <ArrowUp className="w-3.5 h-3.5 text-slate-500" />
                    เลื่อนขึ้น
                  </span>
                  <span className="text-[10px] text-slate-400">Alt+↑</span>
                </button>
                <button
                  type="button"
                  disabled={isLastInParent}
                  onClick={() => {
                    setShowActionMenu(false);
                    onMoveSibling(block.id, 'down');
                  }}
                  className="w-full px-3 py-2 text-left hover:bg-slate-100 disabled:opacity-40 flex items-center justify-between text-slate-700 cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <ArrowDown className="w-3.5 h-3.5 text-slate-500" />
                    เลื่อนลง
                  </span>
                  <span className="text-[10px] text-slate-400">Alt+↓</span>
                </button>
                {block.parentId && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowActionMenu(false);
                      onOutdent(block.id);
                    }}
                    className="w-full px-3 py-2 text-left hover:bg-slate-100 flex items-center gap-2 text-slate-700 cursor-pointer"
                  >
                    <CornerUpLeft className="w-3.5 h-3.5 text-slate-500" />
                    ย้ายออกจาก Toggle
                  </button>
                )}
                <div className="my-1 border-t border-slate-100" />
                <button
                  type="button"
                  onClick={() => {
                    setShowActionMenu(false);
                    onDelete(block.id);
                  }}
                  className="w-full px-3 py-2 text-left hover:bg-red-50 flex items-center gap-2 text-red-600 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  ลบ Block
                </button>
              </div>,
              document.body
            )}
        </div>

        {/* Right Subtle Quick Delete (keeps hover clean like Notion) */}
        <div className="flex items-center gap-0.5 pt-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition shrink-0">
          {block.parentId && (
            <button
              type="button"
              onClick={() => onOutdent(block.id)}
              className="p-1 rounded hover:bg-slate-200 text-slate-400 hover:text-neutral-900 cursor-pointer"
              title="ย้ายออกจาก Toggle"
            >
              <CornerUpLeft className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            aria-label="ลบ Block"
            onClick={() => onDelete(block.id)}
            className="p-1 rounded hover:bg-red-50 text-slate-400 hover:text-red-600 cursor-pointer"
            title="ลบ Block"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Notion-style Drop Indicator Line (zero layout shift / zero overlap) */}
      {isDropTarget && (
        <div className="pointer-events-none absolute -bottom-1 left-2 right-2 z-30 flex items-center">
          <span className="w-2 h-2 rounded-full bg-blue-500 -ml-1 shrink-0" />
          <div className="h-[2px] w-full bg-blue-500 rounded-full" />
        </div>
      )}
    </div>
  );
};

export const BlockItem = React.memo(BlockItemInner);
