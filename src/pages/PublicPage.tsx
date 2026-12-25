import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Globe, Layers, AlertCircle } from 'lucide-react';
import { api, ApiError } from '../services/api';
import type { PageDetail } from '../types';
import { BlockReadOnlyView } from '../components/BlockReadOnlyView';

export const PublicPage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const [page, setPage] = useState<PageDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!slug) return;
    setLoading(true);
    setError(null);
    api
      .getPublicPage(slug)
      .then((res) => setPage(res))
      .catch((err) => {
        setError(err instanceof ApiError ? err.message : 'ไม่พบหน้าที่ต้องการ');
      })
      .finally(() => setLoading(false));
  }, [slug]);

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2 font-semibold text-slate-900">
            <span className="w-7 h-7 rounded-lg bg-neutral-900 text-white flex items-center justify-center">
              <Layers className="w-4 h-4" />
            </span>
            <span>Block Pages</span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-100 text-emerald-700">
              <Globe className="w-3 h-3" />
              Public View
            </span>
          </div>
          <Link to="/login" className="text-xs font-semibold text-neutral-900 hover:underline">
            เข้าสู่ระบบ
          </Link>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-8">
        {loading ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
            กำลังโหลดเนื้อหา...
          </div>
        ) : error || !page ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-3">
            <AlertCircle className="w-10 h-10 text-red-400 mx-auto" />
            <h1 className="text-lg font-bold text-slate-900">ไม่สามารถเปิดหน้านี้ได้</h1>
            <p className="text-sm text-slate-500">{error ?? 'ไม่พบหน้านี้หรือยังไม่ได้ Publish'}</p>
            <Link
              to="/login"
              className="inline-flex px-4 py-2 rounded-xl bg-neutral-900 text-white text-sm font-medium hover:bg-neutral-800"
            >
              กลับหน้าเข้าสู่ระบบ
            </Link>
          </div>
        ) : (
          <article className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-10 shadow-2xs space-y-6">
            <div className="border-b border-slate-100 pb-4">
              <h1 className="text-3xl font-bold text-slate-900">{page.title}</h1>
              <div className="mt-2 text-xs text-slate-500 flex items-center gap-3">
                <span>ผู้สร้าง: {page.ownerName}</span>
                <span>•</span>
                <span>
                  อัปเดตล่าสุด:{' '}
                  {new Date(page.updatedAt).toLocaleString('th-TH', {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  })}
                </span>
              </div>
            </div>

            <BlockReadOnlyView blocks={page.blocks} />
          </article>
        )}
      </main>
    </div>
  );
};
