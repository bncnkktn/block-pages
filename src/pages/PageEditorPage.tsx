import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Globe,
  Lock,
  Share2,
  ExternalLink,
  Eye,
  Bug,
  AlertTriangle,
  PanelLeft,
  FileText,
  Search,
  Link2,
  Check,
  Plus,
} from 'lucide-react';
import { api, ApiError } from '../services/api';
import type { PageDetail, PageSummary, SaveStatus } from '../types';
import { BlockEditor } from '../components/BlockEditor';
import { BlockReadOnlyView } from '../components/BlockReadOnlyView';
import { SharePageModal } from '../components/SharePageModal';

export const PageEditorPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [page, setPage] = useState<PageDetail | null>(null);
  const [titleInput, setTitleInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showShare, setShowShare] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [editorSaveStatus, setEditorSaveStatus] = useState<SaveStatus>('idle');

  // Notion-style collapsible + hover-peek sidebar
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const [sidebarPeek, setSidebarPeek] = useState(false);
  const [sidebarPages, setSidebarPages] = useState<PageSummary[]>([]);
  const [sidebarSearch, setSidebarSearch] = useState('');
  const [creatingQuickPage, setCreatingQuickPage] = useState(false);

  // QA Demo toggles for testing error retry & 409 conflict
  const [simulateSaveError, setSimulateSaveError] = useState(false);
  const [conflictSimulatedMsg, setConflictSimulatedMsg] = useState<string | null>(null);

  const loadSidebarPages = useCallback(async () => {
    try {
      const res = await api.listPages({ page: 1, limit: 50 });
      setSidebarPages(res.items);
    } catch {
      // ignore sidebar fetch errors
    }
  }, []);

  const loadPage = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.getPage(id);
      setPage(res);
      setTitleInput(res.title);
      setEditorSaveStatus('idle');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'ไม่สามารถโหลดหน้านี้ได้');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadPage();
    loadSidebarPages();
  }, [loadPage, loadSidebarPages]);

  const filteredSidebarPages = useMemo(() => {
    const q = sidebarSearch.trim().toLowerCase();
    if (!q) return sidebarPages;
    return sidebarPages.filter((p) => p.title.toLowerCase().includes(q));
  }, [sidebarPages, sidebarSearch]);

  const handleQuickCreatePage = async () => {
    setCreatingQuickPage(true);
    try {
      const created = await api.createPage('หน้าใหม่ (Untitled)');
      await loadSidebarPages();
      navigate(`/pages/${created.id}`);
    } catch {
      // ignore
    } finally {
      setCreatingQuickPage(false);
    }
  };

  const handleSaveTitle = async () => {
    if (!page || !titleInput.trim() || titleInput.trim() === page.title) return;
    try {
      const updated = await api.updatePage(page.id, { title: titleInput.trim() });
      setPage((prev) => (prev ? { ...prev, ...updated } : prev));
      setSidebarPages((prev) =>
        prev.map((p) => (p.id === updated.id ? { ...p, title: updated.title } : p))
      );
    } catch {
      // ignore
    }
  };

  const handleTogglePublish = async () => {
    if (!page) return;
    try {
      const updated = await api.updatePage(page.id, { isPublished: !page.isPublished });
      setPage((prev) => (prev ? { ...prev, ...updated } : prev));
      setSidebarPages((prev) =>
        prev.map((p) => (p.id === updated.id ? { ...p, isPublished: updated.isPublished } : p))
      );
    } catch {
      // ignore
    }
  };

  const handleCopyPublicLink = () => {
    if (!page) return;
    const url = `${window.location.origin}/p/${page.slug}`;
    navigator.clipboard?.writeText(url).catch(() => {
      // ignore clipboard errors
    });
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleSimulateConflict = async () => {
    if (!page || page.blocks.length === 0) return;
    const firstBlock = page.blocks[0];
    try {
      const res = await api.simulateBlockConflict(firstBlock.id);
      setConflictSimulatedMsg(
        `จำลองผู้ใช้อื่นแก้ Block แรกเป็น v${res.version} แล้ว - ลองพิมพ์แก้ที่ Block แรกเพื่อดูการแจ้งเตือน 409 Conflict`
      );
      window.setTimeout(() => setConflictSimulatedMsg(null), 6000);
    } catch {
      // ignore
    }
  };

  const isViewer = page?.permission === 'viewer';
  const canManage = page?.permission === 'owner' || page?.permission === 'admin';

  const showSidebar = sidebarOpen || sidebarPeek;

  return (
    <div className="relative">
      {/* Left-edge hover zone to peek Sidebar when collapsed (like Notion) */}
      {!sidebarOpen && (
        <div
          onMouseEnter={() => setSidebarPeek(true)}
          className="hidden md:block fixed top-14 left-0 bottom-0 w-3 z-20"
        />
      )}

      {/* Notion-style Flush-Left (pinned) / Floating (hover-peek) Sidebar */}
      <aside
        aria-hidden={!showSidebar}
        onMouseLeave={() => {
          if (!sidebarOpen) setSidebarPeek(false);
        }}
        className={`fixed left-0 z-20 w-64 flex flex-col transition-all duration-200 ease-out ${
          sidebarOpen
            ? 'top-14 bottom-0 bg-[#f7f7f5] border-r border-neutral-200 translate-x-0'
            : sidebarPeek
              ? 'top-16 bottom-3 bg-white border border-neutral-200 rounded-r-2xl shadow-xl translate-x-0'
              : 'top-16 bottom-3 bg-white border border-neutral-200 rounded-r-2xl shadow-xl -translate-x-full pointer-events-none'
        }`}
      >
        <div className="p-3 border-b border-neutral-200/70 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-neutral-500 uppercase tracking-wide">
              Pages ({sidebarPages.length})
            </span>
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={handleQuickCreatePage}
                disabled={creatingQuickPage}
                title="สร้างหน้าใหม่"
                className="p-1 rounded-md hover:bg-neutral-200/70 text-neutral-500 hover:text-neutral-900 cursor-pointer disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setSidebarOpen((prev) => !prev);
                  setSidebarPeek(false);
                }}
                title={sidebarOpen ? 'ซ่อน Sidebar' : 'ตรึง Sidebar ค้างไว้'}
                className="p-1 rounded-md hover:bg-neutral-200/70 text-neutral-500 hover:text-neutral-900 cursor-pointer"
              >
                <PanelLeft className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={sidebarSearch}
              onChange={(e) => setSidebarSearch(e.target.value)}
              placeholder="ค้นหาหน้า..."
              className="w-full pl-8 pr-2.5 py-1.5 rounded-lg bg-white border border-neutral-200 text-xs focus:outline-none focus:ring-2 focus:ring-neutral-900/15"
            />
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto p-2 space-y-0.5">
          {filteredSidebarPages.length === 0 ? (
            <div className="px-3 py-4 text-center text-xs text-neutral-400">ไม่พบหน้าที่ค้นหา</div>
          ) : (
            filteredSidebarPages.map((item) => {
              const isActive = item.id === id;
              return (
                <Link
                  key={item.id}
                  to={`/pages/${item.id}`}
                  className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs transition ${
                    isActive
                      ? 'bg-neutral-200/80 text-neutral-900 font-semibold'
                      : 'text-neutral-600 hover:bg-neutral-200/50 hover:text-neutral-900'
                  }`}
                >
                  <FileText
                    className={`w-3.5 h-3.5 shrink-0 ${
                      isActive ? 'text-neutral-800' : 'text-neutral-400'
                    }`}
                  />
                  <span className="truncate flex-1">{item.title}</span>
                  {item.isPublished && (
                    <span
                      title="Published"
                      className="w-1.5 h-1.5 rounded-full shrink-0 bg-emerald-500"
                    />
                  )}
                </Link>
              );
            })
          )}
        </nav>
      </aside>

      {/* Main Content Area (smooth padding shift when sidebar opens/closes) */}
      <div
        className={`transition-[padding] duration-200 ease-out ${
          sidebarOpen ? 'md:pl-64' : 'pl-0'
        }`}
      >
        <div className="max-w-4xl mx-auto space-y-4">
        {/* Sticky Notion-style Top Action Bar */}
        <div className="sticky top-14 z-10 -mx-2 px-2 py-2.5 bg-[#fbfbfa]/95 backdrop-blur-sm border-b border-neutral-200/70 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {!sidebarOpen && (
              <button
                type="button"
                onMouseEnter={() => setSidebarPeek(true)}
                onClick={() => {
                  setSidebarOpen(true);
                  setSidebarPeek(false);
                }}
                title="แสดง Sidebar รายการหน้า"
                className="inline-flex p-1.5 rounded-lg hover:bg-neutral-200/70 text-neutral-600 hover:text-neutral-900 cursor-pointer shrink-0"
              >
                <PanelLeft className="w-4 h-4" />
              </button>
            )}
            <Link
              to="/pages"
              className="inline-flex items-center gap-1 text-xs font-medium text-neutral-500 hover:text-neutral-900 shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Pages</span>
            </Link>
            {page && (
              <>
                <span className="text-neutral-300 text-xs">/</span>
                <span className="text-xs font-medium text-neutral-800 truncate max-w-[160px] sm:max-w-[260px]">
                  {titleInput || page.title}
                </span>
              </>
            )}
          </div>

          {/* Viewer MUST NOT see any edit or management buttons */}
          {page &&
            (isViewer ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-neutral-200/80 text-neutral-700 text-xs font-medium">
                <Eye className="w-3.5 h-3.5" />
                โหมดอ่านอย่างเดียว (Viewer)
              </span>
            ) : (
              <div className="flex flex-wrap items-center gap-1.5">
                {editorSaveStatus === 'saving' && (
                  <span className="hidden sm:inline-block w-2 h-2 rounded-full bg-blue-500 animate-pulse mr-1" title="กำลังบันทึก..." />
                )}
                {editorSaveStatus === 'saved' && (
                  <span className="hidden sm:inline-block w-2 h-2 rounded-full bg-emerald-500 mr-1" title="บันทึกแล้ว" />
                )}
                <button
                  type="button"
                  onClick={handleTogglePublish}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer ${
                    page.isPublished
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                      : 'bg-white border-neutral-300 text-neutral-700 hover:bg-neutral-50'
                  }`}
                >
                  {page.isPublished ? (
                    <>
                      <Globe className="w-3.5 h-3.5" />
                      Published
                    </>
                  ) : (
                    <>
                      <Lock className="w-3.5 h-3.5" />
                      Publish
                    </>
                  )}
                </button>

                {page.isPublished && (
                  <>
                    <button
                      type="button"
                      onClick={handleCopyPublicLink}
                      title="คัดลอกลิงก์ Public"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-neutral-300 text-neutral-700 text-xs font-medium hover:bg-neutral-50 cursor-pointer"
                    >
                      {copiedLink ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          <span className="text-emerald-700">คัดลอกแล้ว</span>
                        </>
                      ) : (
                        <>
                          <Link2 className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">คัดลอกลิงก์</span>
                        </>
                      )}
                    </button>
                    <Link
                      to={`/p/${page.slug}`}
                      target="_blank"
                      title="เปิดลิงก์ Public"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-neutral-100 text-neutral-800 text-xs font-medium hover:bg-neutral-200"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </Link>
                  </>
                )}

                {canManage && (
                  <button
                    type="button"
                    onClick={() => setShowShare(true)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-white text-xs font-medium cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    แชร์ ({page.shares.length})
                  </button>
                )}
              </div>
            ))}
        </div>

        {/* Loading Skeleton */}
        {loading ? (
          <div className="bg-white rounded-2xl border border-neutral-200 p-6 sm:p-8 space-y-5 animate-pulse">
            <div className="h-8 w-2/3 bg-neutral-200 rounded-lg" />
            <div className="h-3 w-1/3 bg-neutral-100 rounded" />
            <div className="border-t border-neutral-100 pt-5 space-y-3">
              <div className="h-4 w-full bg-neutral-100 rounded" />
              <div className="h-4 w-5/6 bg-neutral-100 rounded" />
              <div className="h-4 w-4/6 bg-neutral-100 rounded" />
            </div>
          </div>
        ) : error || !page ? (
          <div className="bg-white rounded-2xl border border-neutral-200 p-10 text-center space-y-3">
            <p className="text-sm text-red-600">{error ?? 'ไม่พบหน้าที่ต้องการ'}</p>
            <Link to="/pages" className="text-sm font-semibold text-neutral-900 hover:underline">
              ← กลับหน้ารายการ Pages
            </Link>
          </div>
        ) : (
          <>
            {/* QA Simulation Helpers (Editors/Owners/Admins only) */}
            {!isViewer && (
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 rounded-xl bg-neutral-100/80 border border-neutral-200 text-xs text-neutral-600">
                <span className="font-medium">เครื่องมือจำลองทดสอบระบบ (QA):</span>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={simulateSaveError}
                      onChange={(e) => setSimulateSaveError(e.target.checked)}
                      className="rounded border-neutral-300 text-red-600"
                    />
                    <Bug className="w-3.5 h-3.5 text-red-500" />
                    จำลอง Save Fail (500)
                  </label>
                  <button
                    type="button"
                    onClick={handleSimulateConflict}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-800 font-medium cursor-pointer"
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                    จำลอง Conflict (409) ที่ Block แรก
                  </button>
                </div>
              </div>
            )}

            {conflictSimulatedMsg && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs">
                {conflictSimulatedMsg}
              </div>
            )}

            {/* Notion-style Open Canvas (no heavy outer card border) */}
            <div className="px-2 sm:px-6 py-4 space-y-5">
              <div className="border-b border-neutral-100 pb-4">
                {isViewer ? (
                  <h1 className="text-3xl font-bold text-neutral-900">{page.title}</h1>
                ) : (
                  <input
                    type="text"
                    aria-label="ชื่อ Page"
                    value={titleInput}
                    onChange={(e) => setTitleInput(e.target.value)}
                    onBlur={handleSaveTitle}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.currentTarget.blur();
                      }
                    }}
                    className="w-full text-2xl sm:text-3xl font-bold text-neutral-900 bg-transparent focus:outline-none focus:ring-2 focus:ring-neutral-200 rounded-lg px-1 -mx-1"
                  />
                )}
                <div className="mt-2 text-xs text-neutral-400 flex flex-wrap items-center gap-2">
                  <span>เจ้าของ: {page.ownerName}</span>
                  <span>•</span>
                  <span className="font-mono">slug: /p/{page.slug}</span>
                </div>
              </div>

              {isViewer ? (
                <BlockReadOnlyView blocks={page.blocks} />
              ) : (
                <BlockEditor
                  pageId={page.id}
                  initialBlocks={page.blocks}
                  simulateSaveError={simulateSaveError}
                  onStatusChange={setEditorSaveStatus}
                />
              )}
            </div>

            {showShare && (
              <SharePageModal
                page={page}
                onClose={() => setShowShare(false)}
                onUpdated={(updated) => setPage((prev) => (prev ? { ...prev, ...updated } : prev))}
              />
            )}
          </>
        )}
        </div>
      </div>
    </div>
  );
};
