import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { FileText, Users, LogOut, Clock, Layers } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const AppLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, logout, simulateSessionExpiry } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6">
            <Link to="/pages" className="flex items-center gap-2 font-semibold text-slate-900">
              <span className="w-8 h-8 rounded-lg bg-neutral-900 text-white flex items-center justify-center">
                <Layers className="w-4 h-4" />
              </span>
              <span>Block Pages</span>
            </Link>

            <nav className="flex items-center gap-1">
              <Link
                to="/pages"
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition ${
                  location.pathname.startsWith('/pages')
                    ? 'bg-neutral-100 text-neutral-800'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <FileText className="w-4 h-4" />
                Pages
              </Link>

              {user?.role === 'super_admin' && (
                <Link
                  to="/admin/users"
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition ${
                    location.pathname.startsWith('/admin/users')
                      ? 'bg-neutral-100 text-neutral-800'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <Users className="w-4 h-4" />
                  จัดการผู้ใช้งาน
                </Link>
              )}
            </nav>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={simulateSessionExpiry}
              title="จำลอง Session หมดอายุ (401)"
              className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-200 transition cursor-pointer"
            >
              <Clock className="w-3.5 h-3.5" />
              ทดสอบ Session หมดอายุ
            </button>

            {user && (
              <div className="flex items-center gap-2 pl-2 border-l border-slate-200">
                <div className="text-right hidden sm:block">
                  <div className="text-xs font-semibold text-slate-800">{user.username}</div>
                  <div className="text-[11px] text-slate-500">
                    {user.role === 'super_admin' ? 'Super Admin' : 'General User'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium text-slate-600 hover:text-red-600 hover:bg-red-50 transition cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span className="hidden sm:inline">ออกจากระบบ</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6">{children}</main>
    </div>
  );
};
