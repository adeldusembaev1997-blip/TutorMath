import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useRenderCounter } from '../hooks/useRenderCounter';

export function AuthPage() {
  useRenderCounter('AuthPage');
  const navigate = useNavigate();
  const { login, register, demoLogin } = useAuth();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [role, setRole] = useState<'TUTOR' | 'STUDENT'>('STUDENT');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const redirectByRole = (r: 'TUTOR' | 'STUDENT') => {
    navigate(r === 'TUTOR' ? '/tutor/dashboard' : '/student/cabinet');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      if (mode === 'login') {
        const user = await login(email, password);
        redirectByRole(user.role);
      } else {
        const user = await register({ email, password, fullName, role });
        redirectByRole(user.role);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка авторизации');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemo = async (demoRole: 'TUTOR' | 'STUDENT') => {
    setSubmitting(true);
    setError(null);
    try {
      const user = await demoLogin(demoRole);
      redirectByRole(user.role);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка демо-входа');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-md py-4">
      <div className="rounded-2xl border border-[#1A1917] bg-white p-7 shadow-[5px_5px_0px_#1A1917]">
        <div className="mb-6 flex rounded-full border border-[#E4DFD4] bg-[#FBF9F5] p-1">
          <button
            type="button"
            onClick={() => setMode('login')}
            className={`flex-1 rounded-full py-1.5 text-xs font-semibold transition ${
              mode === 'login' ? 'bg-[#1A1917] text-white' : 'text-[#5C5850]'
            }`}
          >
            Вход
          </button>
          <button
            type="button"
            onClick={() => setMode('register')}
            className={`flex-1 rounded-full py-1.5 text-xs font-semibold transition ${
              mode === 'register' ? 'bg-[#1A1917] text-white' : 'text-[#5C5850]'
            }`}
          >
            Регистрация
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'register' && (
            <>
              <div className="grid grid-cols-2 gap-2">
                {(['STUDENT', 'TUTOR'] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRole(r)}
                    className={`rounded-xl border py-2 text-xs font-semibold transition ${
                      role === r
                        ? 'border-[#2554E8] bg-[#2554E8]/10 text-[#2554E8]'
                        : 'border-[#E4DFD4] text-[#5C5850]'
                    }`}
                  >
                    {r === 'TUTOR' ? 'Я репетитор' : 'Я ученик'}
                  </button>
                ))}
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5C5850]">Имя и фамилия</label>
                <input
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full rounded-xl border border-[#D8D2C5] px-3.5 py-2 text-sm outline-none focus:border-[#2554E8]"
                  placeholder="Иван Иванов"
                />
              </div>
            </>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-[#5C5850]">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border border-[#D8D2C5] px-3.5 py-2 text-sm outline-none focus:border-[#2554E8]"
              placeholder="tutor@tutormath.ru"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5C5850]">Пароль</label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl border border-[#D8D2C5] px-3.5 py-2 text-sm outline-none focus:border-[#2554E8]"
              placeholder="••••••"
            />
          </div>

          {error && <p className="rounded-xl bg-[#FFF5F2] p-2.5 text-xs text-[#D94326]">{error}</p>}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-full bg-[#2554E8] py-2.5 text-sm font-semibold text-white transition hover:bg-[#1D44C4] disabled:opacity-60"
          >
            {submitting ? 'Выполняется...' : mode === 'login' ? 'Войти' : 'Создать аккаунт'}
          </button>
        </form>

        <div className="mt-6 border-t border-[#EFECE4] pt-5">
          <p className="mb-3 text-center text-[11px] font-semibold uppercase tracking-wider text-[#6E6960]">
            Быстрый демо-вход
          </p>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={submitting}
              onClick={() => handleDemo('TUTOR')}
              className="rounded-xl border border-[#E4DFD4] bg-[#FBF9F5] p-3 text-left transition hover:border-[#2554E8]"
            >
              <p className="text-xs font-semibold text-[#1A1917]">Репетитор</p>
              <p className="mt-0.5 text-[11px] text-[#6E6960]">Прогноз и уроки</p>
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => handleDemo('STUDENT')}
              className="rounded-xl border border-[#E4DFD4] bg-[#FBF9F5] p-3 text-left transition hover:border-[#12946B]"
            >
              <p className="text-xs font-semibold text-[#1A1917]">Ученик</p>
              <p className="mt-0.5 text-[11px] text-[#6E6960]">Уроки, ДЗ и темы</p>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
