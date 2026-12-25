import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Plus,
  Search,
  Globe,
  Lock,
  Pencil,
  Trash2,
  Share2,
  ExternalLink,
  FileText,
  X,
} from 'lucide-react';
import { api, ApiError } from '../services/api';
import type { PageSummary } from '../types';
import { SharePageModal } from '../components/SharePageModal';

const PAGE_LIMIT = 8;

export const PagesListPage: React.FC = () => {
  const navigate = useNavigate();
  const [pages, setPages] = useState<PageSummary[]>([]);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [pageNum, setPageNum] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Modals
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [creating, setCreating] = useState(false);

  const [renameTarget, setRenameTarget] = useState<PageSummary | null>(null);
  const [renameValue, setRenameValue] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<PageSummary | null>(null);
  const [shareTarget, setShareTarget] = useState<PageSummary | null>(null);

  const sentinelRef = useRef<HTMLDivElement | null>(null);

  // Debounce search input
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  const fetchPages = useCallback(async (nextPage: number, searchQuery: string, append: boolean) => {
    if (append) {
      setLoadingMore(true);
    } else {
      setLoading(true);
    }
    setError(null);
    try {
      const res = await api.listPages({
        search: searchQuery,
        page: nextPage,
        limit: PAGE_LIMIT,
      });
      setPages((prev) => (append ? [...prev, ...res.items] : res.items));
      setPageNum(res.page);
      setHasMore(res.hasMore);
      setTotal(res.total);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'ไม่สามารถโหลดรายการ Page ได้');
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, []);

  useEffect(() => {
    fetchPages(1, debouncedSearch, false);
  }, [debouncedSearch, fetchPages]);

  // Infinite scroll IntersectionObserver
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasMore || loading || loadingMore) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          fetchPages(pageNum + 1, debouncedSearch, true);
        }
      },
      { rootMargin: '120px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, loading, loadingMore, pageNum, debouncedSearch, fetchPages]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setCreating(true);
    try {
      const created = await api.createPage(newTitle.trim());
      setShowCreateModal(false);
      setNewTitle('');
      navigate(`/pages/${created.id}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'สร้าง Page ไม่สำเร็จ');
    } finally {
      setCreating(false);
    }
  };

  const handleRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renameTarget || !renameValue.trim()) return;
    try {
      const updated = await api.updatePage(renameTarget.id, { title: renameValue.trim() });
      setPages((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      setRenameTarget(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'เปลี่ยนชื่อไม่สำเร็จ');
    }
  };

  const handleTogglePublish = async (target: PageSummary) => {
    try {
      const updated = await api.updatePage(target.id, { isPublished: !target.isPublished });
      setPages((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'ตั้งค่า Publish ไม่สำเร็จ');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await api.deletePage(deleteTarget.id);
      setPages((prev) => prev.filter((p) => p.id !== deleteTarget.id));
      setTotal((prev) => Math.max(0, prev - 1));
      setDeleteTarget(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'ลบ Page ไม่สำเร็จ');
    }
  };

  const permissionBadge = (perm: PageSummary['permission']) => {
    const styles: Record<PageSummary['permission'], string> = {
      admin: 'bg-purple-100 text-purple-700',
      owner: 'bg-neutral-200/80 text-neutral-800',
      editor: 'bg-sky-100 text-sky-700',
      viewer: 'bg-slate-100 text-slate-600',
    };
    const labels: Record<PageSummary['permission'], string> = {
      admin: 'Admin',
      owner: 'Owner',
      editor: 'Editor',
      viewer: 'Viewer',
    };
    return (
      <span className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${styles[perm]}`}>
        {labels[perm]}
      </span>
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">รายการ Pages</h1>
          <p className="text-sm text-slate-500">ทั้งหมด {total} หน้า ที่คุณสามารถเข้าถึงได้</p>
        </div>

        <button
          type="button"
          onClick={() => setShowCreateModal(true)}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-white text-sm font-medium shadow-xs transition cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          สร้าง Page ใหม่
        </button>
      </div>

      {/* Search bar */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="ค้นหาชื่อ Page, slug หรือชื่อเจ้าของ..."
          className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-neutral-900/15"
        />
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
          {error}
        </div>
      )}

      {/* List */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-32 rounded-2xl bg-white border border-slate-200 animate-pulse" />
          ))}
        </div>
      ) : pages.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-2">
          <FileText className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="text-sm font-medium text-slate-600">ไม่พบ Page ที่ค้นหา</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {pages.map((p) => {
            const canEdit = p.permission === 'admin' || p.permission === 'owner' || p.permission === 'editor';
            const canManage = p.permission === 'admin' || p.permission === 'owner';

            return (
              <div
                key={p.id}
                className="bg-white rounded-2xl border border-slate-200 hover:border-neutral-400 transition p-5 flex flex-col justify-between gap-4 shadow-2xs"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <Link
                      to={`/pages/${p.id}`}
                      className="text-base font-semibold text-slate-900 hover:text-neutral-900 line-clamp-2"
                    >
                      {p.title}
                    </Link>
                    {permissionBadge(p.permission)}
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                    <span>เจ้าของ: {p.ownerName}</span>
                    <span>•</span>
                    <span>{p.blockCount} blocks</span>
                    <span>•</span>
                    {p.isPublished ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                        <Globe className="w-3.5 h-3.5" />
                        Published
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-slate-500">
                        <Lock className="w-3.5 h-3.5" />
                        Private
                      </span>
                    )}
                  </div>

                  {p.isPublished && (
                    <div className="mt-2">
                      <Link
                        to={`/p/${p.slug}`}
                        target="_blank"
                        className="inline-flex items-center gap-1 text-xs text-neutral-900 hover:underline font-mono"
                      >
                        /p/{p.slug}
                        <ExternalLink className="w-3 h-3" />
                      </Link>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                  <Link
                    to={`/pages/${p.id}`}
                    className="text-xs font-semibold text-neutral-900 hover:text-neutral-950"
                  >
                    {canEdit ? 'เปิดแก้ไข →' : 'เปิดอ่าน →'}
                  </Link>

                  {/* Viewer MUST NOT see any edit/manage buttons */}
                  {canEdit && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleTogglePublish(p)}
                        className={`px-2 py-1 rounded-lg text-xs font-medium transition cursor-pointer ${
                          p.isPublished
                            ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                        title="ตั้งค่า Publish"
                      >
                        {p.isPublished ? 'Unpublish' : 'Publish'}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setRenameTarget(p);
                          setRenameValue(p.title);
                        }}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-neutral-900 hover:bg-neutral-100 cursor-pointer"
                        title="เปลี่ยนชื่อ"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>

                      {canManage && (
                        <>
                          <button
                            type="button"
                            onClick={() => setShareTarget(p)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-neutral-900 hover:bg-neutral-100 cursor-pointer"
                            title="แชร์ Page"
                          >
                            <Share2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(p)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                            title="ลบ Page"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Infinite Scroll Sentinel */}
      <div ref={sentinelRef} className="py-4 text-center">
        {loadingMore && <span className="text-xs text-slate-500">กำลังโหลดเพิ่มเติม...</span>}
        {!loadingMore && hasMore && (
          <button
            type="button"
            onClick={() => fetchPages(pageNum + 1, debouncedSearch, true)}
            className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            โหลดเพิ่มเติม
          </button>
        )}
        {!loading && !hasMore && pages.length > 0 && (
          <span className="text-xs text-slate-400">แสดงครบทั้งหมดแล้ว ({pages.length} หน้า)</span>
        )}
      </div>

      {/* Create Page Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-slate-900">สร้าง Page ใหม่</h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="p-1 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">ชื่อ Page</label>
                <input
                  type="text"
                  autoFocus
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="เช่น คู่มือการ Deploy ระบบ"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-neutral-900/15"
                  required
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="px-4 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-white text-sm font-medium disabled:opacity-60 cursor-pointer"
                >
                  {creating ? 'กำลังสร้าง...' : 'สร้าง Page'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Rename Modal */}
      {renameTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl">
            <h2 className="text-lg font-bold text-slate-900 mb-4">เปลี่ยนชื่อ Page</h2>
            <form onSubmit={handleRenameSubmit} className="space-y-4">
              <input
                type="text"
                autoFocus
                value={renameValue}
                onChange={(e) => setRenameValue(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-neutral-900/15"
                required
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRenameTarget(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-white text-sm font-medium cursor-pointer"
                >
                  บันทึก
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirm Delete Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-xl">
            <h2 className="text-lg font-bold text-slate-900 mb-2">ยืนยันการลบ Page</h2>
            <p className="text-sm text-slate-600 mb-5">
              ต้องการลบหน้า <span className="font-semibold">&ldquo;{deleteTarget.title}&rdquo;</span> และ Block ทั้งหมดภายในหน้านี้ใช่หรือไม่?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-medium cursor-pointer"
              >
                ยืนยันลบ
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Share Modal */}
      {shareTarget && (
        <SharePageModal
          page={shareTarget}
          onClose={() => setShareTarget(null)}
          onUpdated={(updated) => {
            setPages((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
          }}
        />
      )}
    </div>
  );
};
