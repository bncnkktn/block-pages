import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Layers, CheckCircle2, UserPlus, Eye, EyeOff, Check, Circle, ShieldCheck } from 'lucide-react';
import { api, ApiError } from '../services/api';

interface FormErrors {
  username?: string;
  email?: string;
  password?: string;
}

export const RegisterPage: React.FC = () => {
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const passwordRules = {
    minLength: password.length >= 8,
    hasUpperAndLower: /[a-z]/.test(password) && /[A-Z]/.test(password),
    hasNumber: /\d/.test(password),
    hasSpecial: /[^A-Za-z0-9]/.test(password),
  };

  const strengthScore =
    (passwordRules.minLength ? 1 : 0) +
    (passwordRules.hasUpperAndLower ? 1 : 0) +
    (passwordRules.hasNumber ? 1 : 0) +
    (passwordRules.hasSpecial ? 1 : 0);

  const strengthLabel =
    strengthScore <= 1
      ? { text: 'ความปลอดภัยต่ำ', color: 'text-red-600', bar: 'bg-red-500' }
      : strengthScore <= 2
      ? { text: 'ความปลอดภัยปานกลาง', color: 'text-amber-600', bar: 'bg-amber-500' }
      : strengthScore === 3
      ? { text: 'ความปลอดภัยดี', color: 'text-blue-600', bar: 'bg-blue-500' }
      : { text: 'ความปลอดภัยสูง', color: 'text-emerald-600', bar: 'bg-emerald-500' };
  const [errors, setErrors] = useState<FormErrors>({});
  const [loading, setLoading] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const validateClient = (): FormErrors => {
    const next: FormErrors = {};
    const trimmedUser = username.trim();
    const trimmedEmail = email.trim();

    if (trimmedUser.length < 4 || trimmedUser.length > 20) {
      next.username = 'Username ต้องมีความยาวระหว่าง 4 - 20 ตัวอักษร';
    }
    const isValidEmail =
      /^[a-zA-Z0-9._%+-]+@(?:[a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}$/.test(trimmedEmail) &&
      !trimmedEmail.includes('..') &&
      !trimmedEmail.startsWith('.') &&
      !trimmedEmail.includes('.@');
    if (!isValidEmail) {
      next.email = 'กรุณากรอก Email ในรูปแบบที่ถูกต้อง';
    }
    if (password.length < 8) {
      next.password = 'Password ต้องมีความยาวอย่างน้อย 8 ตัวอักษร';
    }
    return next;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSuccessMessage(null);
    const clientErrors = validateClient();
    setErrors(clientErrors);
    if (Object.keys(clientErrors).length > 0) return;

    setLoading(true);
    try {
      const res = await api.register({
        username: username.trim(),
        email: email.trim(),
        password,
      });
      setSuccessMessage(res.message);
      setUsername('');
      setEmail('');
      setPassword('');
    } catch (err) {
      if (err instanceof ApiError) {
        const apiData = err.data as { errors?: FormErrors; message?: string } | undefined;
        if (apiData?.errors) {
          setErrors(apiData.errors);
        } else {
          setErrors({ email: err.message });
        }
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-sm border border-slate-200 p-6 sm:p-8">
        <div className="flex items-center gap-2.5 mb-6">
          <span className="w-10 h-10 rounded-xl bg-neutral-900 text-white flex items-center justify-center">
            <Layers className="w-5 h-5" />
          </span>
          <div>
            <h1 className="text-xl font-bold text-slate-900">สมัครสมาชิก</h1>
            <p className="text-xs text-slate-500">สร้างบัญชีเพื่อใช้งาน Block Pages</p>
          </div>
        </div>

        {successMessage ? (
          <div className="p-5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 space-y-3">
            <div className="flex items-center gap-2 font-semibold">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              <span>สมัครสมาชิกสำเร็จ</span>
            </div>
            <p className="text-sm leading-relaxed">{successMessage}</p>
            <Link
              to="/login"
              className="inline-flex items-center justify-center w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium transition"
            >
              กลับไปหน้าเข้าสู่ระบบ
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div>
              <label htmlFor="reg-username" className="block text-sm font-medium text-slate-700 mb-1">
                Username
              </label>
              <input
                id="reg-username"
                type="text"
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value);
                  if (errors.username) setErrors((prev) => ({ ...prev, username: undefined }));
                }}
                placeholder="ความยาว 4 - 20 ตัวอักษร"
                className={`w-full px-3.5 py-2.5 rounded-xl border text-sm focus:outline-none focus:ring-2 ${
                  errors.username
                    ? 'border-red-400 focus:ring-red-200'
                    : 'border-slate-300 focus:ring-neutral-900/15'
                }`}
              />
              {errors.username && (
                <p className="mt-1 text-xs text-red-600" role="alert">
                  {errors.username}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="reg-email" className="block text-sm font-medium text-slate-700 mb-1">
                Email
              </label>
              <input
                id="reg-email"
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
                }}
                placeholder="name@devflow.co.th"
                className={`w-full px-3.5 py-2.5 rounded-xl border text-sm focus:outline-none focus:ring-2 ${
                  errors.email
                    ? 'border-red-400 focus:ring-red-200'
                    : 'border-slate-300 focus:ring-neutral-900/15'
                }`}
              />
              {errors.email && (
                <p className="mt-1 text-xs text-red-600" role="alert">
                  {errors.email}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="reg-password" className="block text-sm font-medium text-slate-700 mb-1">
                Password
              </label>
              <div className="relative">
                <input
                  id="reg-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (errors.password) setErrors((prev) => ({ ...prev, password: undefined }));
                  }}
                  placeholder="อย่างน้อย 8 ตัวอักษร"
                  autoComplete="new-password"
                  className={`w-full px-3.5 py-2.5 pr-10 rounded-xl border text-sm focus:outline-none focus:ring-2 ${
                    errors.password
                      ? 'border-red-400 focus:ring-red-200'
                      : 'border-slate-300 focus:ring-neutral-900/15'
                  }`}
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
              {errors.password && (
                <p className="mt-1 text-xs text-red-600" role="alert">
                  {errors.password}
                </p>
              )}

              <div className="mt-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-600 inline-flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-neutral-700" />
                    เงื่อนไขการตั้งรหัสผ่าน
                  </span>
                  {password.length > 0 && (
                    <span className={`font-semibold ${strengthLabel.color}`}>{strengthLabel.text}</span>
                  )}
                </div>

                {password.length > 0 && (
                  <div className="grid grid-cols-4 gap-1">
                    {[1, 2, 3, 4].map((level) => (
                      <div
                        key={level}
                        className={`h-1.5 rounded-full transition-colors ${
                          strengthScore >= level ? strengthLabel.bar : 'bg-slate-200'
                        }`}
                      />
                    ))}
                  </div>
                )}

                <ul className="space-y-1 text-xs">
                  <li
                    className={`flex items-center gap-1.5 ${
                      passwordRules.minLength ? 'text-emerald-700 font-medium' : 'text-slate-500'
                    }`}
                  >
                    {passwordRules.minLength ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    ) : (
                      <Circle className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                    )}
                    <span>ความยาวอย่างน้อย 8 ตัวอักษร (จำเป็น)</span>
                  </li>
                  <li
                    className={`flex items-center gap-1.5 ${
                      passwordRules.hasUpperAndLower ? 'text-emerald-700' : 'text-slate-500'
                    }`}
                  >
                    {passwordRules.hasUpperAndLower ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    ) : (
                      <Circle className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                    )}
                    <span>มีตัวพิมพ์ใหญ่และพิมพ์เล็ก A-Z, a-z (แนะนำ)</span>
                  </li>
                  <li
                    className={`flex items-center gap-1.5 ${
                      passwordRules.hasNumber ? 'text-emerald-700' : 'text-slate-500'
                    }`}
                  >
                    {passwordRules.hasNumber ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    ) : (
                      <Circle className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                    )}
                    <span>มีตัวเลข 0-9 (แนะนำ)</span>
                  </li>
                  <li
                    className={`flex items-center gap-1.5 ${
                      passwordRules.hasSpecial ? 'text-emerald-700' : 'text-slate-500'
                    }`}
                  >
                    {passwordRules.hasSpecial ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    ) : (
                      <Circle className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                    )}
                    <span>มีอักขระพิเศษ เช่น !@#$% (แนะนำ)</span>
                  </li>
                </ul>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-white font-medium text-sm transition disabled:opacity-60 cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              {loading ? 'กำลังสมัครสมาชิก...' : 'สมัครสมาชิก'}
            </button>
          </form>
        )}

        <p className="mt-5 text-center text-sm text-slate-600">
          มีบัญชีอยู่แล้ว?{' '}
          <Link to="/login" className="font-semibold text-neutral-900 hover:text-neutral-950">
            เข้าสู่ระบบ
          </Link>
        </p>
      </div>
    </div>
  );
};
