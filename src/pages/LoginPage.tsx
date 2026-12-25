import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Layers, AlertCircle, LogIn, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ApiError } from '../services/api';

const DEMO_ACCOUNTS = [
  { label: 'Super Admin', email: 'admin@devflow.co.th', password: 'Password123!' },
  { label: 'General User 1 (Alice)', email: 'alice@devflow.co.th', password: 'Password123!' },
  { label: 'General User 2 (Bob)', email: 'bob@devflow.co.th', password: 'Password123!' },
  { label: 'Pending User (ยังไม่อนุมัติ)', email: 'pending@devflow.co.th', password: 'Password123!' },
];

export const LoginPage: React.FC = () => {
  const { login, expiredMessage, clearExpiredMessage } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    clearExpiredMessage();

    if (!email.trim() || !password) {
      setError('กรุณากรอก Email และ Password ให้ครบถ้วน');
      return;
    }

    setLoading(true);
    try {
      await login(email.trim(), password);
      navigate('/pages');
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('เกิดข้อผิดพลาดในการเข้าสู่ระบบ กรุณาลองใหม่');
      }
    } finally {
      setLoading(false);
    }
  };

  const fillDemo = (demoEmail: string, demoPassword: string) => {
    setEmail(demoEmail);
    setPassword(demoPassword);
    setError(null);
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-sm border border-slate-200 p-6 sm:p-8">
        <div className="flex items-center gap-2.5 mb-6">
          <span className="w-10 h-10 rounded-xl bg-neutral-900 text-white flex items-center justify-center">
            <Layers className="w-5 h-5" />
          </span>
          <div>
            <h1 className="text-xl font-bold text-slate-900">เข้าสู่ระบบ Block Pages</h1>
            <p className="text-xs text-slate-500">ระบบจัดการเนื้อหาแบบ Block (DevFlow)</p>
          </div>
        </div>

        {expiredMessage && (
          <div className="mb-4 p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-sm flex items-start gap-2">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{expiredMessage}</span>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="login-email" className="block text-sm font-medium text-slate-700 mb-1">
              Email
            </label>
            <input
              id="login-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@devflow.co.th"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-neutral-900/15 focus:border-neutral-900"
              autoComplete="email"
            />
          </div>

          <div>
            <label htmlFor="login-password" className="block text-sm font-medium text-slate-700 mb-1">
              Password
            </label>
            <div className="relative">
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3.5 py-2.5 pr-10 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-neutral-900/15 focus:border-neutral-900"
                autoComplete="current-password"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
                className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-white font-medium text-sm transition disabled:opacity-60 cursor-pointer"
          >
            <LogIn className="w-4 h-4" />
            {loading ? 'กำลังเข้าสู่ระบบ...' : 'เข้าสู่ระบบ'}
          </button>
        </form>

        <p className="mt-5 text-center text-sm text-slate-600">
          ยังไม่มีบัญชีใช่ไหม?{' '}
          <Link to="/register" className="font-semibold text-neutral-900 hover:text-neutral-950">
            สมัครสมาชิก
          </Link>
        </p>

        <div className="mt-6 pt-5 border-t border-slate-200">
          <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2.5">
            บัญชีสำหรับทดสอบ (คลิกเพื่อกรอกอัตโนมัติ)
          </div>
          <div className="grid grid-cols-1 gap-1.5">
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.email}
                type="button"
                onClick={() => fillDemo(acc.email, acc.password)}
                className="text-left px-3 py-2 rounded-lg border border-slate-200 hover:border-neutral-400 hover:bg-neutral-100 transition text-xs cursor-pointer flex items-center justify-between"
              >
                <span className="font-medium text-slate-700">{acc.label}</span>
                <span className="text-slate-500 font-mono">{acc.email}</span>
              </button>
            ))}
          </div>
          <div className="mt-3 text-center">
            <Link
              to="/p/getting-started-devflow"
              className="text-xs text-neutral-900 hover:underline"
            >
              หรือเปิดดูหน้า Public ตัวอย่าง (/p/getting-started-devflow) โดยไม่ต้องล็อกอิน
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};
