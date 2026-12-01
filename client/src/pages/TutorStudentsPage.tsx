import { AlertTriangle, ArrowUpRight, UserPlus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { AuthPromptCard } from '../components/AuthPromptCard';
import { EmptyState, ErrorState, LoadingState } from '../components/StateFeedback';
import { useAsync } from '../hooks/useAsync';
import { useAuth } from '../hooks/useAuth';
import { useRenderCounter } from '../hooks/useRenderCounter';
import { api } from '../services/api';
import { formatCurrency } from '../utils/format';

export function TutorStudentsPage() {
  useRenderCounter('TutorStudentsPage');
  const { user, loading: authLoading } = useAuth();
  const [search, setSearch] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [grade, setGrade] = useState('11 класс');
  const [goal, setGoal] = useState('ЕГЭ Профиль 80+');
  const [addMsg, setAddMsg] = useState<string | null>(null);
  const [addErr, setAddErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const { data, loading, error, refetch } = useAsync(
    async () => (user ? api.students.list() : []),
    [user?.id],
  );

  if (authLoading) return <LoadingState />;
  if (!user) return <AuthPromptCard preferredRole="TUTOR" title="База учеников доступна после входа" />;

  const handleAddStudent = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setAddMsg(null);
    setAddErr(null);
    try {
      await api.students.create({ fullName, email, grade, goal });
      setFullName('');
      setEmail('');
      setShowAdd(false);
      setAddMsg('Ученик добавлен в вашу базу (временный пароль для входа ученика: student1234)');
      refetch();
    } catch (err) {
      setAddErr(err instanceof Error ? err.message : 'Ошибка добавления ученика');
    } finally {
      setBusy(false);
    }
  };

  const filtered = (data ?? []).filter(
    (s) =>
      s.fullName.toLowerCase().includes(search.toLowerCase()) ||
      s.goal.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#1A1917]">Ученики</h1>
          <p className="mt-0.5 text-xs text-[#6E6960]">Успеваемость, корзина оплат, ДЗ и кривая забывания</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Поиск ученика..."
            className="w-full rounded-full border border-[#D8D2C5] bg-white px-4 py-2 text-sm outline-none focus:border-[#2554E8] sm:w-64"
          />
          {user.role === 'TUTOR' && (
            <button
              type="button"
              onClick={() => setShowAdd((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#2554E8] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#1D44C4]"
            >
              <UserPlus className="h-4 w-4" />
              {showAdd ? 'Скрыть форму' : 'Добавить ученика'}
            </button>
          )}
        </div>
      </div>

      {addMsg && (
        <p className="rounded-xl border border-[#12946B]/30 bg-[#EBF9F4] px-4 py-2.5 text-xs font-medium text-[#0E7252]">
          {addMsg}
        </p>
      )}
      {addErr && (
        <p className="rounded-xl border border-[#F05A3E]/30 bg-[#FFF5F2] px-4 py-2.5 text-xs font-medium text-[#D94326]">
          {addErr}
        </p>
      )}

      {user.role === 'TUTOR' && showAdd && (
        <form
          onSubmit={handleAddStudent}
          className="grid grid-cols-1 gap-3 rounded-2xl border border-[#1A1917] bg-white p-5 shadow-[4px_4px_0px_#1A1917] sm:grid-cols-5"
        >
          <input
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="ФИО ученика..."
            className="rounded-xl border border-[#D8D2C5] px-3 py-2 text-sm"
          />
          <input
            required
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="email@example.com"
            className="rounded-xl border border-[#D8D2C5] px-3 py-2 text-sm"
          />
          <input
            required
            value={grade}
            onChange={(e) => setGrade(e.target.value)}
            placeholder="Класс"
            className="rounded-xl border border-[#D8D2C5] px-3 py-2 text-sm"
          />
          <input
            required
            value={goal}
            onChange={(e) => setGoal(e.target.value)}
            placeholder="Цель обучения"
            className="rounded-xl border border-[#D8D2C5] px-3 py-2 text-sm"
          />
          <button
            type="submit"
            disabled={busy}
            className="rounded-full bg-[#2554E8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1D44C4] disabled:opacity-50"
          >
            {busy ? 'Создаём...' : 'Сохранить'}
          </button>
        </form>
      )}

      {loading && <LoadingState />}
      {error && <ErrorState message={error} onRetry={refetch} />}
      {!loading && !error && filtered.length === 0 && (
        <EmptyState title="Ученики не найдены" description="Попробуйте изменить поисковый запрос или добавьте ученика." />
      )}
      {!loading && !error && filtered.length > 0 && (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          {filtered.map((student) => (
            <Link
              key={student.id}
              to={`/tutor/students/${student.id}`}
              className="group flex flex-col justify-between rounded-2xl border border-[#E4DFD4] bg-white p-5 shadow-[0_2px_10px_rgba(26,25,23,0.04)] transition hover:border-[#1A1917]"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="font-display text-base font-bold text-[#1A1917] group-hover:text-[#2554E8]">
                      {student.fullName}
                    </h2>
                    <p className="mt-0.5 text-xs text-[#6E6960]">
                      {student.grade} · {student.goal}
                    </p>
                  </div>
                  <ArrowUpRight className="h-4 w-4 shrink-0 text-[#8D877B] transition group-hover:text-[#2554E8]" />
                </div>

                <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-[#FBF9F5] p-3 text-xs">
                  <div>
                    <p className="text-[#6E6960]">Балл</p>
                    <p className="mt-0.5 font-mono font-bold text-[#1A1917] tabular-nums">{student.avgScore}%</p>
                  </div>
                  <div>
                    <p className="text-[#6E6960]">Уроков</p>
                    <p className="mt-0.5 font-mono font-bold text-[#1A1917] tabular-nums">
                      {student.lessonsCompleted}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#6E6960]">К оплате</p>
                    <p
                      className={`mt-0.5 font-mono font-bold tabular-nums ${
                        student.pendingPayments > 0 ? 'text-[#D94326]' : 'text-[#12946B]'
                      }`}
                    >
                      {formatCurrency(student.pendingPayments)}
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#EFECE4] pt-3 text-xs">
                {student.needsReviewCount > 0 ? (
                  <span className="inline-flex items-center gap-1 font-semibold text-[#F05A3E]">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Повторить тем: {student.needsReviewCount}
                  </span>
                ) : (
                  <span className="font-semibold text-[#12946B]">Память в норме</span>
                )}
                {student.reportedAmount > 0 && (
                  <span className="rounded-full bg-[#FEF3C7] px-2 py-0.5 text-[10px] font-semibold text-[#B45309]">
                    Перевод на сверке
                  </span>
                )}
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
