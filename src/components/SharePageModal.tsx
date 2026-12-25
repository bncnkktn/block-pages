import React, { useEffect, useMemo, useState } from 'react';
import { X, UserPlus, Trash2, Share2, Crown } from 'lucide-react';
import { api } from '../services/api';
import type { PageShare, PageShareRole, PageSummary, User } from '../types';

interface SharePageModalProps {
  page: PageSummary;
  onClose: () => void;
  onUpdated: (updated: PageSummary) => void;
}

export const SharePageModal: React.FC<SharePageModalProps> = ({ page, onClose, onUpdated }) => {
  const [users, setUsers] = useState<User[]>([]);
  const [shares, setShares] = useState<PageShare[]>(page.shares);
  const [selectedUserId, setSelectedUserId] = useState('');
  const [selectedRole, setSelectedRole] = useState<PageShareRole>('viewer');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api
      .listUsers('shareable')
      .then((res) => {
        // Exclude page owner and super_admin (they already have full access)
        const filtered = res.items.filter(
          (u) => u.id !== page.ownerId && u.role !== 'super_admin'
        );
        setUsers(filtered);
      })
      .catch(() => {
        // ignore
      });
  }, [page.ownerId]);

  const availableUsers = useMemo(
    () => users.filter((u) => !shares.some((s) => s.userId === u.id)),
    [users, shares]
  );

  useEffect(() => {
    if (availableUsers.length > 0 && !availableUsers.some((u) => u.id === selectedUserId)) {
      setSelectedUserId(availableUsers[0].id);
    } else if (availableUsers.length === 0) {
      setSelectedUserId('');
    }
  }, [availableUsers, selectedUserId]);

  const handleAddShare = () => {
    const target = availableUsers.find((u) => u.id === selectedUserId);
    if (!target) return;
    setShares((prev) => [
      ...prev,
      {
        userId: target.id,
        username: target.username,
        email: target.email,
        role: selectedRole,
      },
    ]);
  };

  const handleChangeRole = (userId: string, role: PageShareRole) => {
    setShares((prev) => prev.map((s) => (s.userId === userId ? { ...s, role } : s)));
  };

  const handleRemove = (userId: string) => {
    setShares((prev) => prev.filter((s) => s.userId !== userId));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const updated = await api.updatePage(page.id, { shares });
      onUpdated(updated);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-neutral-900/40 backdrop-blur-[1px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-neutral-200 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-neutral-900 flex items-center gap-2">
              <Share2 className="w-4 h-4 text-neutral-700 shrink-0" />
              <span className="truncate">แชร์หน้า &ldquo;{page.title}&rdquo;</span>
            </h2>
            <p className="text-xs text-neutral-500 mt-0.5">
              กำหนดสิทธิ์ให้ผู้ใช้อื่นเข้ามาดูหรือร่วมแก้ไขหน้านี้
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่างแชร์"
            className="p-1.5 rounded-lg hover:bg-neutral-100 text-neutral-500 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Invite Section */}
        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-neutral-600">
            เชิญผู้ใช้งานเพิ่ม
          </label>
          <div className="flex flex-wrap sm:flex-nowrap gap-2">
            <select
              value={selectedUserId}
              onChange={(e) => setSelectedUserId(e.target.value)}
              disabled={availableUsers.length === 0}
              className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-neutral-300 text-sm bg-white disabled:bg-neutral-50 disabled:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-neutral-900/15"
            >
              {availableUsers.length === 0 ? (
                <option value="">แชร์ให้ผู้ใช้ที่ Active ครบทุกคนแล้ว</option>
              ) : (
                availableUsers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.username} ({u.email})
                  </option>
                ))
              )}
            </select>
            <select
              value={selectedRole}
              onChange={(e) => setSelectedRole(e.target.value as PageShareRole)}
              disabled={availableUsers.length === 0}
              className="px-3 py-2 rounded-xl border border-neutral-300 text-sm bg-white disabled:bg-neutral-50 disabled:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-neutral-900/15"
            >
              <option value="editor">Editor (แก้ไขได้)</option>
              <option value="viewer">Viewer (อ่านอย่างเดียว)</option>
            </select>
            <button
              type="button"
              onClick={handleAddShare}
              disabled={!selectedUserId}
              className="inline-flex items-center justify-center gap-1 px-3.5 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-white text-sm font-medium disabled:opacity-40 cursor-pointer shrink-0"
            >
              <UserPlus className="w-4 h-4" />
              เพิ่ม
            </button>
          </div>
        </div>

        {/* Access List Section */}
        <div className="space-y-1.5">
          <div className="text-xs font-semibold text-neutral-600">
            ผู้ที่มีสิทธิ์เข้าถึงหน้านี้ ({shares.length + 1} คน)
          </div>
          <div className="border border-neutral-200 rounded-xl divide-y divide-neutral-100 max-h-56 overflow-y-auto">
            {/* Owner Row */}
            <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 bg-neutral-50/70">
              <div className="min-w-0">
                <div className="text-sm font-medium text-neutral-900 truncate flex items-center gap-1.5">
                  <Crown className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                  <span>{page.ownerName}</span>
                </div>
                <div className="text-xs text-neutral-500">เจ้าของหน้า</div>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-neutral-200/70 text-neutral-700 text-xs font-medium shrink-0">
                Owner
              </span>
            </div>

            {shares.length === 0 ? (
              <div className="p-4 text-center text-xs text-neutral-400">
                ยังไม่ได้แชร์ให้ผู้ใช้อื่น
              </div>
            ) : (
              shares.map((s) => (
                <div
                  key={s.userId}
                  className="px-3.5 py-2.5 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-neutral-800 truncate">
                      {s.username}
                    </div>
                    <div className="text-xs text-neutral-500 truncate">{s.email}</div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <select
                      value={s.role}
                      onChange={(e) => handleChangeRole(s.userId, e.target.value as PageShareRole)}
                      className="px-2.5 py-1 rounded-lg border border-neutral-300 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-neutral-900/15"
                    >
                      <option value="editor">Editor (แก้ไขได้)</option>
                      <option value="viewer">Viewer (อ่านอย่างเดียว)</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => handleRemove(s.userId)}
                      className="p-1.5 rounded-lg text-neutral-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                      title="ลบสิทธิ์"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
          <p className="text-[11px] text-neutral-400">
            * Super Admin สามารถเข้าถึงได้ทุกหน้าโดยอัตโนมัติ
          </p>
        </div>

        <div className="flex justify-end gap-2 pt-1 border-t border-neutral-100">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-neutral-300 text-sm font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
          >
            ยกเลิก
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="px-4 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-white text-sm font-medium disabled:opacity-60 cursor-pointer"
          >
            {saving ? 'กำลังบันทึก...' : 'บันทึกการแชร์'}
          </button>
        </div>
      </div>
    </div>
  );
};
