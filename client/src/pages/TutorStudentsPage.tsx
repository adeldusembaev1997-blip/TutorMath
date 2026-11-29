import { AlertTriangle, ArrowUpRight } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AuthPromptCard } from '../components/AuthPromptCard';
import { EmptyState, ErrorState, LoadingState } from '../components/StateFeedback';
import { useAsync } from '../hooks/useAsync';
import { useAuth } from '../hooks/useAuth';
import { useRenderCounter } from '../hooks/useRenderCounter';
import { api } from '../services/api';

export function TutorStudentsPage() {
  useRenderCounter('TutorStudentsPage');
  const { user, loading: authLoading } = useAuth();
  const [search, setSearch] = useState('');

  const { data, loading, error, refetch } = useAsync(
    async () => (user ? api.students.list() : []),
    [user?.id],
  );

  if (authLoading) return <LoadingState />;
  if (!user) return <AuthPromptCard preferredRole="TUTOR" title="База учеников доступна после входа" />;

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
          <p className="mt-0.5 text-xs text-[#6E6960]">Успеваемость, домашние задания и кривая забывания</p>
        </div>
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Поиск ученика..."
          className="w-full rounded-full border border-[#D8D2C5] bg-white px-4 py-2 text-sm outline-none focus:border-[#2554E8] sm:w-72"
        />
      </div>

      {loading && <LoadingState />}
      {error && <ErrorState message={error} onRetry={refetch} />}
      {!loading && !error && filtered.length === 0 && (
        <EmptyState title="Ученики не найдены" description="Попробуйте изменить поисковый запрос." />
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

                  <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl bg-[#FBF9F5] p-3 text-xs">
                    <div>
                      <p className="text-[#6E6960]">Средний балл</p>
                      <p className="mt-0.5 font-mono font-bold text-[#1A1917] tabular-nums">{student.avgScore}%</p>
                    </div>
                    <div>
                      <p className="text-[#6E6960]">Уроков</p>
                      <p className="mt-0.5 font-mono font-bold text-[#1A1917] tabular-nums">
                        {student.lessonsCompleted}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-4 border-t border-[#EFECE4] pt-3 text-xs">
                  {student.needsReviewCount > 0 ? (
                    <span className="inline-flex items-center gap-1 font-semibold text-[#F05A3E]">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      Повторить тем: {student.needsReviewCount}
                    </span>
                  ) : (
                    <span className="font-semibold text-[#12946B]">Память в норме</span>
                  )}
                </div>
              </Link>
          ))}
        </div>
      )}
    </div>
  );
}
