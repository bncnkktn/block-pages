import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  KeyboardSensor,
  closestCenter,
  pointerWithin,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import {
  Plus,
  RotateCcw,
  RotateCw,
  AlertTriangle,
  RefreshCw,
  CheckCircle2,
  Loader2,
  WifiOff,
} from 'lucide-react';
import type { Block, BlockContent, BlockType, SaveStatus } from '../types';
import {
  canMoveBlock,
  findBlockById,
  flattenBlockTree,
  insertBlockInTree,
  moveBlockInTree,
  removeBlockFromTree,
  updateBlockInTree,
} from '../utils/treeUtils';
import { api, ApiError } from '../services/api';
import { BlockItem } from './BlockItem';
import { BlockTypeMenu, type BlockTypeOption } from './BlockTypeMenu';

interface BlockEditorProps {
  pageId: string;
  initialBlocks: Block[];
  simulateSaveError?: boolean;
  onStatusChange?: (status: SaveStatus) => void;
}

interface ConflictState {
  blockId: string;
  localContent: BlockContent;
  latestBlock: Block;
}

interface PendingFailedSave {
  blockId: string;
  content: BlockContent;
  version: number;
}

export const BlockEditor: React.FC<BlockEditorProps> = ({
  pageId,
  initialBlocks,
  simulateSaveError = false,
  onStatusChange,
}) => {
  const [blocks, setBlocks] = useState<Block[]>(initialBlocks);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');
  const [errorToast, setErrorToast] = useState<string | null>(null);
  const [failedSaves, setFailedSaves] = useState<Record<string, PendingFailedSave>>({});
  const [conflict, setConflict] = useState<ConflictState | null>(null);
  const [undoDeletePayload, setUndoDeletePayload] = useState<{
    blocks: Block[];
    label: string;
  } | null>(null);
  const [showBottomMenu, setShowBottomMenu] = useState(false);
  const [activeDragId, setActiveDragId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);
  const bottomAddBtnRef = useRef<HTMLButtonElement | null>(null);

  const collisionDetectionStrategy: CollisionDetection = useCallback((args) => {
    const pointerCollisions = pointerWithin(args);
    if (pointerCollisions.length > 0) {
      const toggleDrop = pointerCollisions.find((c) => String(c.id).startsWith('toggle-drop:'));
      if (toggleDrop) return [toggleDrop];
      return pointerCollisions;
    }
    return closestCenter(args);
  }, []);

  // Undo / Redo stacks (Ctrl+Z / Ctrl+Shift+Z)
  const [past, setPast] = useState<Block[][]>([]);
  const [future, setFuture] = useState<Block[][]>([]);

  const blocksRef = useRef<Block[]>(blocks);
  blocksRef.current = blocks;

  const timersRef = useRef<Record<string, number>>({});
  const inputRefs = useRef<Record<string, HTMLInputElement | HTMLTextAreaElement | null>>({});

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor)
  );

  useEffect(() => {
    setBlocks(initialBlocks);
    setPast([]);
    setFuture([]);
    setConflict(null);
    setFailedSaves({});
    setSaveStatus('idle');
  }, [pageId, initialBlocks]);

  useEffect(() => {
    onStatusChange?.(saveStatus);
  }, [saveStatus, onStatusChange]);

  // Cleanup debounce timers on unmount
  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      Object.values(timers).forEach((t) => window.clearTimeout(t));
    };
  }, []);

  const pushHistory = useCallback((snapshot: Block[]) => {
    setPast((prev) => [...prev.slice(-29), snapshot]);
    setFuture([]);
  }, []);

  const showNotice = useCallback((msg: string) => {
    setErrorToast(msg);
    window.setTimeout(() => {
      setErrorToast((curr) => (curr === msg ? null : curr));
    }, 4000);
  }, []);

  const registerInputRef = useCallback(
    (blockId: string, el: HTMLInputElement | HTMLTextAreaElement | null) => {
      inputRefs.current[blockId] = el;
    },
    []
  );

  // Debounced autosave to API
  const persistBlockContent = useCallback(
    async (blockId: string, content: BlockContent, version: number, force = false) => {
      setSaveStatus('saving');
      try {
        const updated = await api.updateBlock(
          blockId,
          { content, version, force },
          simulateSaveError
        );
        setBlocks((prev) =>
          updateBlockInTree(prev, blockId, (b) => ({
            ...b,
            version: updated.version,
            updatedAt: updated.updatedAt,
          }))
        );
        setFailedSaves((prev) => {
          const next = { ...prev };
          delete next[blockId];
          return next;
        });
        setConflict((prev) => (prev?.blockId === blockId ? null : prev));
        setSaveStatus('saved');
      } catch (err) {
        if (err instanceof ApiError && err.status === 409) {
          const data = err.data as { latestBlock?: Block } | undefined;
          if (data?.latestBlock) {
            setConflict({
              blockId,
              localContent: content,
              latestBlock: data.latestBlock,
            });
          }
          setSaveStatus('conflict');
        } else {
          setFailedSaves((prev) => ({
            ...prev,
            [blockId]: { blockId, content, version },
          }));
          setSaveStatus('error');
        }
      }
    },
    [simulateSaveError]
  );

  const handleContentChange = useCallback(
    (blockId: string, patch: Partial<BlockContent>) => {
      const target = findBlockById(blocksRef.current, blockId);
      if (!target) return;

      // Record one Undo snapshot at the start of each typing burst
      if (!timersRef.current[blockId]) {
        pushHistory(blocksRef.current);
      }

      const mergedContent: BlockContent = { ...target.content, ...patch };
      const currentVersion = target.version;

      setBlocks((prev) =>
        updateBlockInTree(prev, blockId, (b) => ({
          ...b,
          content: mergedContent,
        }))
      );

      setSaveStatus('saving');
      if (timersRef.current[blockId]) {
        window.clearTimeout(timersRef.current[blockId]);
      }

      timersRef.current[blockId] = window.setTimeout(() => {
        delete timersRef.current[blockId];
        persistBlockContent(blockId, mergedContent, currentVersion, false);
      }, 600);
    },
    [persistBlockContent, pushHistory]
  );

  const handleRetryFailedSaves = useCallback(async () => {
    const entries = Object.values(failedSaves);
    for (const item of entries) {
      await persistBlockContent(item.blockId, item.content, item.version, false);
    }
  }, [failedSaves, persistBlockContent]);

  const handleConvertType = useCallback(
    async (blockId: string, type: BlockType, content: BlockContent) => {
      const target = findBlockById(blocksRef.current, blockId);
      if (!target) return;
      pushHistory(blocksRef.current);

      setBlocks((prev) =>
        updateBlockInTree(prev, blockId, (b) => ({
          ...b,
          type,
          content,
        }))
      );

      setSaveStatus('saving');
      try {
        const updated = await api.updateBlock(blockId, {
          type,
          content,
          version: target.version,
        });
        setBlocks((prev) =>
          updateBlockInTree(prev, blockId, (b) => ({
            ...b,
            version: updated.version,
            content: updated.content,
          }))
        );
        setSaveStatus('saved');
      } catch {
        setSaveStatus('error');
      }
    },
    [pushHistory]
  );

  const handleAddAfter = useCallback(
    async (parentId: string | null, afterId: string | null, option: BlockTypeOption) => {
      pushHistory(blocksRef.current);
      setSaveStatus('saving');
      try {
        const created = await api.createBlock(pageId, {
          type: option.type,
          content: option.defaultContent,
          parent_id: parentId,
          after_id: afterId,
        });
        setBlocks((prev) => insertBlockInTree(prev, created, parentId, afterId));
        setSaveStatus('saved');
        window.setTimeout(() => {
          inputRefs.current[created.id]?.focus();
        }, 40);
      } catch (err) {
        setSaveStatus('error');
        showNotice(err instanceof ApiError ? err.message : 'เพิ่ม Block ไม่สำเร็จ');
      }
    },
    [pageId, pushHistory, showNotice]
  );

  const handleDelete = useCallback(
    async (blockId: string) => {
      const target = findBlockById(blocksRef.current, blockId);
      if (!target) return;
      pushHistory(blocksRef.current);

      if (timersRef.current[blockId]) {
        window.clearTimeout(timersRef.current[blockId]);
        delete timersRef.current[blockId];
      }

      setBlocks((prev) => removeBlockFromTree(prev, blockId));
      setSaveStatus('saving');
      try {
        const res = await api.deleteBlock(blockId);
        setUndoDeletePayload({
          blocks: res.deletedBlocks,
          label: target.content.text?.slice(0, 28) || target.type,
        });
        setSaveStatus('saved');
      } catch (err) {
        setSaveStatus('error');
        showNotice(err instanceof ApiError ? err.message : 'ลบ Block ไม่สำเร็จ');
      }
    },
    [pushHistory, showNotice]
  );

  const handleUndoDelete = useCallback(async () => {
    if (!undoDeletePayload) return;
    setSaveStatus('saving');
    try {
      const res = await api.restoreBlocks(pageId, undoDeletePayload.blocks);
      setBlocks(res.blocks);
      setUndoDeletePayload(null);
      setSaveStatus('saved');
    } catch {
      setSaveStatus('error');
    }
  }, [pageId, undoDeletePayload]);

  const executeMove = useCallback(
    async (blockId: string, targetParentId: string | null, afterId: string | null) => {
      const check = canMoveBlock(blocksRef.current, blockId, targetParentId);
      if (!check.allowed) {
        showNotice(check.reason ?? 'ไม่สามารถย้าย Block ไปยังตำแหน่งนี้ได้');
        return;
      }

      const moving = findBlockById(blocksRef.current, blockId);
      if (!moving) return;

      pushHistory(blocksRef.current);
      setBlocks((prev) => moveBlockInTree(prev, blockId, targetParentId, afterId));
      setSaveStatus('saving');
      try {
        const res = await api.moveBlock(blockId, {
          parent_id: targetParentId,
          after_id: afterId,
          version: moving.version,
        });
        setBlocks(res.blocks);
        setSaveStatus('saved');
      } catch (err) {
        setSaveStatus('error');
        showNotice(err instanceof ApiError ? err.message : 'ย้าย Block ไม่สำเร็จ');
      }
    },
    [pushHistory, showNotice]
  );

  const handleDragStart = useCallback((event: DragStartEvent) => {
    setActiveDragId(String(event.active.id));
    setOverId(null);
  }, []);

  const handleDragOver = useCallback((event: DragOverEvent) => {
    setOverId(event.over ? String(event.over.id) : null);
  }, []);

  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      setActiveDragId(null);
      setOverId(null);
      const { active, over } = event;
      if (!over || active.id === over.id) return;

      const activeId = String(active.id);
      const overId = String(over.id);

      // Dropped directly onto a Toggle drop zone
      if (overId.startsWith('toggle-drop:')) {
        const targetToggleId = overId.replace('toggle-drop:', '');
        executeMove(activeId, targetToggleId, null);
        return;
      }

      const overBlock = findBlockById(blocksRef.current, overId);
      if (!overBlock) return;

      const targetParentId = overBlock.parentId;
      const siblings = targetParentId
        ? findBlockById(blocksRef.current, targetParentId)?.children ?? []
        : blocksRef.current;

      const activeIndex = siblings.findIndex((s) => s.id === activeId);
      const overIndex = siblings.findIndex((s) => s.id === overId);

      // Determine afterId based on drag direction
      let afterId: string | null = overId;
      if (activeIndex !== -1 && activeIndex > overIndex) {
        // Moving upwards -> place before overBlock
        afterId = overIndex === 0 ? '__START__' : siblings[overIndex - 1].id;
      }

      executeMove(activeId, targetParentId, afterId);
    },
    [executeMove]
  );

  const handleMoveSibling = useCallback(
    (blockId: string, direction: 'up' | 'down') => {
      const target = findBlockById(blocksRef.current, blockId);
      if (!target) return;
      const siblings = target.parentId
        ? findBlockById(blocksRef.current, target.parentId)?.children ?? []
        : blocksRef.current;
      const idx = siblings.findIndex((s) => s.id === blockId);
      if (idx === -1) return;

      if (direction === 'up' && idx > 0) {
        const afterId = idx - 1 === 0 ? '__START__' : siblings[idx - 2].id;
        executeMove(blockId, target.parentId, afterId);
      } else if (direction === 'down' && idx < siblings.length - 1) {
        const afterId = siblings[idx + 1].id;
        executeMove(blockId, target.parentId, afterId);
      }
    },
    [executeMove]
  );

  const handleOutdent = useCallback(
    (blockId: string) => {
      const target = findBlockById(blocksRef.current, blockId);
      if (!target || !target.parentId) return;
      const parent = findBlockById(blocksRef.current, target.parentId);
      if (!parent) return;
      executeMove(blockId, parent.parentId, parent.id);
    },
    [executeMove]
  );

  const flattened = useMemo(() => flattenBlockTree(blocks, 0, true), [blocks]);
  const sortableIds = useMemo(() => flattened.map((f) => f.block.id), [flattened]);
  const headings = useMemo(
    () =>
      flattened
        .filter((f) => f.block.type === 'heading' && (f.block.content.text ?? '').trim().length > 0)
        .map((f) => ({
          id: f.block.id,
          text: f.block.content.text!.trim(),
          level: f.block.content.level ?? 2,
        })),
    [flattened]
  );

  const scrollToBlock = useCallback((blockId: string) => {
    const el = document.querySelector(`[data-block-id="${blockId}"]`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, []);

  const handleFocusRelative = useCallback(
    (blockId: string, direction: 'prev' | 'next') => {
      const idx = flattened.findIndex((f) => f.block.id === blockId);
      if (idx === -1) return;
      const nextIdx = direction === 'prev' ? idx - 1 : idx + 1;
      const nextBlock = flattened[nextIdx]?.block;
      if (nextBlock) {
        inputRefs.current[nextBlock.id]?.focus();
      }
    },
    [flattened]
  );

  const syncSnapshotToApi = useCallback(
    (snapshot: Block[]) => {
      const flat = flattenBlockTree(snapshot, 0, true).map((f) => f.block);
      if (flat.length === 0) return;
      api
        .restoreBlocks(pageId, flat)
        .then(() => setSaveStatus('saved'))
        .catch(() => {
          // ignore background sync errors in undo/redo
        });
    },
    [pageId]
  );

  // Global Undo / Redo keyboard shortcuts (Ctrl+Z / Ctrl+Shift+Z)
  const handleUndo = useCallback(() => {
    if (past.length === 0) return;
    const previous = past[past.length - 1];
    setPast((prev) => prev.slice(0, -1));
    setFuture((prev) => [blocksRef.current, ...prev.slice(0, 29)]);
    setBlocks(previous);
    syncSnapshotToApi(previous);
  }, [past, syncSnapshotToApi]);

  const handleRedo = useCallback(() => {
    if (future.length === 0) return;
    const next = future[0];
    setFuture((prev) => prev.slice(1));
    setPast((prev) => [...prev.slice(-29), blocksRef.current]);
    setBlocks(next);
    syncSnapshotToApi(next);
  }, [future, syncSnapshotToApi]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && key === 'z') {
        if (e.shiftKey) {
          if (future.length > 0) {
            e.preventDefault();
            handleRedo();
          }
        } else if (past.length > 0) {
          e.preventDefault();
          handleUndo();
        }
      } else if ((e.ctrlKey || e.metaKey) && key === 'y') {
        if (future.length > 0) {
          e.preventDefault();
          handleRedo();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [past.length, future.length, handleUndo, handleRedo]);

  const activeDragBlock = useMemo(
    () => (activeDragId ? findBlockById(blocks, activeDragId) : null),
    [activeDragId, blocks]
  );

  const failedCount = Object.keys(failedSaves).length;

  return (
    <div className="space-y-4">
      {/* Sticky Editor Status & Undo/Redo Bar */}
      <div className="sticky top-[104px] z-10 -mx-2 sm:-mx-6 px-2 sm:px-6 py-2.5 bg-[#fbfbfa]/95 backdrop-blur-sm flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200/70">
        <div className="flex items-center gap-2.5 text-xs">
          {saveStatus === 'saving' && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-50 border border-blue-200 text-blue-700 font-medium">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              กำลังบันทึก...
            </span>
          )}
          {saveStatus === 'saved' && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 font-medium">
              <CheckCircle2 className="w-3.5 h-3.5" />
              บันทึกแล้ว
            </span>
          )}
          {saveStatus === 'error' && (
            <span className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-red-50 border border-red-200 text-red-700 font-medium">
              <WifiOff className="w-3.5 h-3.5" />
              บันทึกไม่สำเร็จ ({failedCount} รายการ)
              <button
                type="button"
                onClick={handleRetryFailedSaves}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-600 hover:bg-red-700 text-white text-[11px] cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                ลองใหม่
              </button>
            </span>
          )}
          {saveStatus === 'conflict' && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 font-medium">
              <AlertTriangle className="w-3.5 h-3.5" />
              พบการแก้ไขชนกัน (409 Conflict)
            </span>
          )}
          {saveStatus === 'idle' && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-neutral-100 border border-neutral-200 text-neutral-600 font-medium">
              พร้อมแก้ไข (บันทึกอัตโนมัติ)
            </span>
          )}
          <span className="text-[11px] text-neutral-400 hidden sm:inline">
            {flattened.length} blocks
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={past.length === 0}
            onClick={handleUndo}
            title="Undo (Ctrl+Z)"
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 text-xs text-slate-600 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Undo
          </button>
          <button
            type="button"
            disabled={future.length === 0}
            onClick={handleRedo}
            title="Redo (Ctrl+Shift+Z)"
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 text-xs text-slate-600 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
          >
            <RotateCw className="w-3.5 h-3.5" />
            Redo
          </button>
        </div>
      </div>

      {/* 409 Conflict Floating Card (always visible regardless of scroll position) */}
      {conflict && (
        <div
          role="alert"
          className="fixed bottom-5 right-5 z-50 w-[92vw] max-w-md p-4 rounded-2xl bg-amber-50 border border-amber-300 text-amber-900 shadow-xl space-y-2.5"
        >
          <div className="flex items-center gap-2 font-semibold text-sm">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>มีผู้ใช้อื่นแก้ไข Block นี้ไปก่อนแล้ว (HTTP 409 Conflict)</span>
          </div>
          <p className="text-xs text-amber-800">
            ระบบยังไม่ได้บันทึกทับเพื่อป้องกันข้อมูลสูญหาย เวอร์ชันล่าสุดบนเซิร์ฟเวอร์ (v
            {conflict.latestBlock.version}):{' '}
            <span className="font-mono bg-amber-100 px-1.5 py-0.5 rounded">
              {conflict.latestBlock.content.text || '(ว่าง)'}
            </span>
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setBlocks((prev) =>
                  updateBlockInTree(prev, conflict.blockId, (b) => ({
                    ...b,
                    content: conflict.latestBlock.content,
                    version: conflict.latestBlock.version,
                  }))
                );
                setConflict(null);
                setSaveStatus('saved');
              }}
              className="px-3 py-1.5 rounded-lg bg-white border border-amber-300 text-xs font-medium text-amber-900 hover:bg-amber-100 cursor-pointer"
            >
              โหลดเวอร์ชันล่าสุด
            </button>
            <button
              type="button"
              onClick={() =>
                persistBlockContent(
                  conflict.blockId,
                  conflict.localContent,
                  conflict.latestBlock.version,
                  true
                )
              }
              className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-xs font-medium text-white cursor-pointer"
            >
              บันทึกทับด้วยข้อความของฉัน
            </button>
          </div>
        </div>
      )}

      {/* Floating Error Notice Toast (always visible regardless of scroll position) */}
      {errorToast && (
        <div
          role="alert"
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-white border border-red-200 text-neutral-800 shadow-lg text-xs sm:text-sm font-medium max-w-[90vw]"
        >
          <AlertTriangle className="w-4 h-4 text-red-500 shrink-0" />
          <span>{errorToast}</span>
          <button
            type="button"
            onClick={() => setErrorToast(null)}
            className="ml-1 text-neutral-400 hover:text-neutral-700 text-xs cursor-pointer"
          >
            ปิด
          </button>
        </div>
      )}

      {/* Sortable Blocks List */}
      <DndContext
        sensors={sensors}
        collisionDetection={collisionDetectionStrategy}
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
        onDragCancel={() => {
          setActiveDragId(null);
          setOverId(null);
        }}
        onDragEnd={handleDragEnd}
      >
        <SortableContext items={sortableIds} strategy={verticalListSortingStrategy}>
          <div className="space-y-1.5">
            {blocks.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-400">
                ยังไม่มี Block ในหน้านี้ กดปุ่มด้านล่างเพื่อเริ่มต้น
              </div>
            ) : (
              blocks.map((block, idx) => (
                <BlockItem
                  key={block.id}
                  block={block}
                  depth={0}
                  isFirstInParent={idx === 0}
                  isLastInParent={idx === blocks.length - 1}
                  activeDragId={activeDragId}
                  overId={overId}
                  failedBlockIds={failedSaves}
                  onContentChange={handleContentChange}
                  onConvertType={handleConvertType}
                  onAddAfter={handleAddAfter}
                  onDelete={handleDelete}
                  onMoveSibling={handleMoveSibling}
                  onOutdent={handleOutdent}
                  onFocusRelative={handleFocusRelative}
                  registerInputRef={registerInputRef}
                />
              ))
            )}
          </div>
        </SortableContext>

        <DragOverlay dropAnimation={null}>
          {activeDragBlock ? (
            <div className="rounded-xl bg-white/95 border border-neutral-400 shadow-xl px-3.5 py-2.5 text-sm text-slate-800 max-w-md truncate pointer-events-none">
              <span className="inline-block mr-2 px-1.5 py-0.5 rounded bg-neutral-100 text-neutral-800 text-[10px] font-semibold uppercase">
                {activeDragBlock.type}
              </span>
              <span>{activeDragBlock.content.text || '(ไม่มีข้อความ)'}</span>
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>

      {/* Bottom Add Block Button */}
      <div className="relative pt-2">
        <button
          ref={bottomAddBtnRef}
          type="button"
          onClick={() => setShowBottomMenu((prev) => !prev)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-dashed border-slate-300 hover:border-neutral-400 text-xs font-medium text-slate-600 hover:text-neutral-900 hover:bg-neutral-100 transition cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          เพิ่ม Block ใหม่
        </button>

        {showBottomMenu && (
          <BlockTypeMenu
            anchorEl={bottomAddBtnRef.current}
            onSelect={(opt) => {
              setShowBottomMenu(false);
              handleAddAfter(null, null, opt);
            }}
            onClose={() => setShowBottomMenu(false)}
          />
        )}
      </div>

      {/* Notion-style Floating Heading Outline (Right Edge Minimap) */}
      {headings.length > 0 && (
        <div className="hidden xl:block fixed right-5 top-1/2 -translate-y-1/2 z-20 group">
          {/* Compact Minimap Bars */}
          <div className="flex flex-col items-end gap-2 py-2 px-1.5 cursor-pointer">
            {headings.map((h) => (
              <span
                key={h.id}
                className={`block h-[2px] rounded-full bg-neutral-300 group-hover:bg-neutral-500 transition-all ${
                  h.level === 1 ? 'w-5' : h.level === 2 ? 'w-3.5' : 'w-2.5'
                }`}
              />
            ))}
          </div>

          {/* Hover Popover Outline Card */}
          <div className="pointer-events-none opacity-0 translate-x-2 group-hover:pointer-events-auto group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-200 absolute right-0 top-1/2 -translate-y-1/2 w-56 max-h-80 overflow-y-auto rounded-xl bg-white/95 backdrop-blur border border-neutral-200 shadow-lg p-2.5 space-y-0.5">
            <div className="px-2 py-1 text-[10px] font-semibold text-neutral-400 uppercase tracking-wide">
              สารบัญหัวข้อ (Outline)
            </div>
            {headings.map((h) => (
              <button
                key={h.id}
                type="button"
                onClick={() => scrollToBlock(h.id)}
                className={`w-full text-left text-xs py-1 px-2 rounded-md text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900 truncate transition cursor-pointer ${
                  h.level === 1 ? 'font-medium' : h.level === 2 ? 'pl-4' : 'pl-6 text-neutral-500'
                }`}
              >
                {h.text}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Undo Delete Toast */}
      {undoDeletePayload && (
        <div className="fixed bottom-5 right-5 z-50 bg-slate-900 text-white px-4 py-3 rounded-xl shadow-lg flex items-center gap-3 text-sm">
          <span>ลบ Block &ldquo;{undoDeletePayload.label}&rdquo; แล้ว</span>
          <button
            type="button"
            onClick={handleUndoDelete}
            className="px-2.5 py-1 rounded-lg bg-neutral-700 hover:bg-neutral-600 text-white text-xs font-semibold cursor-pointer"
          >
            เลิกทำ (Undo)
          </button>
          <button
            type="button"
            onClick={() => setUndoDeletePayload(null)}
            className="text-slate-400 hover:text-white text-xs cursor-pointer"
          >
            ปิด
          </button>
        </div>
      )}
    </div>
  );
};
