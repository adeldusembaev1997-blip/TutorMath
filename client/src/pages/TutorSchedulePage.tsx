import { CalendarPlus, Check, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { AuthPromptCard } from '../components/AuthPromptCard';
import { EmptyState, ErrorState, LoadingState } from '../components/StateFeedback';
import { useAsync } from '../hooks/useAsync';
import { useAuth } from '../hooks/useAuth';
import { useRenderCounter } from '../hooks/useRenderCounter';
import { api } from '../services/api';
import { formatCurrency, formatDateTime } from '../utils/format';

export function TutorSchedulePage() {
  useRenderCounter('TutorSchedulePage');
  const { user, loading: authLoading } = useAuth();
  const [filter, setFilter] = useState<'ALL' | 'SCHEDULED' | 'COMPLETED'>('SCHEDULED');
  const [showForm, setShowForm] = useState(false);

  const [studentId, setStudentId] = useState('');
  const [subject, setSubject] = useState('Математика (ЕГЭ)');
  const [topicTitle, setTopicTitle] = useState('');
  const [dateTime, setDateTime] = useState(() => {
    const d = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);
    return `${d.toISOString().slice(0, 10)}T16:00`;
  });
  const [formMsg, setFormMsg] = useState<string | null>(null);
  const [completingId, setCompletingId] = useState<string | null>(null);
  const [scoreVal, setScoreVal] = useState(88);

  const lessonsQuery = useAsync(async () => (user ? api.lessons.list() : []), [user?.id]);
  const studentsQuery = useAsync(async () => (user ? api.students.list() : []), [user?.id]);

  if (authLoading) return <LoadingState />;
  if (!user) return <AuthPromptCard preferredRole="TUTOR" title="Расписание доступно после входа" />;

  const handleStatusChange = async (id: string, status: 'COMPLETED' | 'CANCELLED') => {
    await api.lessons.update(id, {
      status,
      score: status === 'COMPLETED' ? scoreVal : undefined,
    });
    setCompletingId(null);
    lessonsQuery.refetch();
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setFormMsg(null);
    const chosenStudent = studentId || studentsQuery.data?.[0]?.id;
    if (!chosenStudent) return;
    try {
      await api.lessons.create({
        studentId: chosenStudent,
        subject,
        topicTitle,
        startTime: new Date(`${dateTime}:00.000Z`).toISOString(),
      });
      setTopicTitle('');
      setShowForm(false);
      setFormMsg('Занятие добавлено в расписание');
      lessonsQuery.refetch();
    } catch (err) {
      setFormMsg(err instanceof Error ? err.message : 'Ошибка создания урока');
    }
  };

  const lessons = (lessonsQuery.data ?? []).filter((l) => (filter === 'ALL' ? true : l.status === filter));

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#1A1917]">Расписание</h1>
          <p className="mt-0.5 text-xs text-[#6E6960]">Назначение, проведение и оценка уроков</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex gap-1 rounded-full border border-[#E4DFD4] bg-white p-1">
            {(['SCHEDULED', 'COMPLETED', 'ALL'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  filter === tab ? 'bg-[#1A1917] text-white' : 'text-[#5C5850] hover:text-[#1A1917]'
                }`}
              >
                {tab === 'ALL' ? 'Все' : tab === 'SCHEDULED' ? 'Предстоящие' : 'Проведённые'}
              </button>
            ))}
          </div>

          {user.role === 'TUTOR' && (
            <button
              type="button"
              onClick={() => setShowForm((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#2554E8] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#1D44C4]"
            >
              <CalendarPlus className="h-4 w-4" />
              {showForm ? 'Скрыть форму' : 'Назначить урок'}
            </button>
          )}
        </div>
      </div>

      {formMsg && (
        <p className="rounded-xl border border-[#12946B]/30 bg-[#EBF9F4] px-4 py-2 text-xs font-medium text-[#0E7252]">
          {formMsg}
        </p>
      )}

      {user.role === 'TUTOR' && showForm && (
        <form
          onSubmit={handleCreate}
          className="grid grid-cols-1 gap-3 rounded-2xl border border-[#1A1917] bg-white p-5 shadow-[4px_4px_0px_#1A1917] sm:grid-cols-5"
        >
          <select
            value={studentId || studentsQuery.data?.[0]?.id || ''}
            onChange={(e) => setStudentId(e.target.value)}
            className="rounded-xl border border-[#D8D2C5] bg-[#FBF9F5] px-3 py-2 text-sm"
          >
            {(studentsQuery.data ?? []).map((s) => (
              <option key={s.id} value={s.id}>
                {s.fullName}
              </option>
            ))}
          </select>
          <input
            required
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Предмет"
            className="rounded-xl border border-[#D8D2C5] px-3 py-2 text-sm"
          />
          <input
            required
            value={topicTitle}
            onChange={(e) => setTopicTitle(e.target.value)}
            placeholder="Тема занятия..."
            className="rounded-xl border border-[#D8D2C5] px-3 py-2 text-sm"
          />
          <input
            type="datetime-local"
            value={dateTime}
            onChange={(e) => setDateTime(e.target.value)}
            className="rounded-xl border border-[#D8D2C5] px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="rounded-full bg-[#2554E8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1D44C4]"
          >
            Сохранить
          </button>
        </form>
      )}

      {lessonsQuery.loading && <LoadingState />}
      {lessonsQuery.error && <ErrorState message={lessonsQuery.error} onRetry={lessonsQuery.refetch} />}
      {!lessonsQuery.loading && !lessonsQuery.error && lessons.length === 0 && (
        <EmptyState title="Уроков нет" description="Измените фильтр или назначьте новое занятие." />
      )}
      {!lessonsQuery.loading && !lessonsQuery.error && lessons.length > 0 && (
        <div className="overflow-hidden rounded-2xl border border-[#E4DFD4] bg-white shadow-[0_2px_10px_rgba(26,25,23,0.04)]">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E4DFD4] bg-[#FBF9F5] text-[11px] uppercase tracking-wider text-[#6E6960]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Дата и время</th>
                  <th className="px-4 py-3 font-semibold">Ученик</th>
                  <th className="px-4 py-3 font-semibold">Тема</th>
                  <th className="px-4 py-3 font-semibold">Ставка</th>
                  <th className="px-4 py-3 font-semibold">Статус</th>
                  <th className="px-4 py-3 text-right font-semibold">Действия</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE4]">
                {lessons.map((lesson) => (
                  <tr key={lesson.id} className="hover:bg-[#FBF9F5]/70">
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-semibold text-[#2554E8] tabular-nums">
                      {formatDateTime(lesson.startTime)}
                    </td>
                    <td className="px-4 py-3">
                      <Link
                        to={`/tutor/students/${lesson.studentId}`}
                        className="font-semibold text-[#1A1917] hover:text-[#2554E8]"
                      >
                        {lesson.studentName}
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#1A1917]">{lesson.topicTitle}</p>
                      <p className="text-xs text-[#6E6960]">{lesson.subject}</p>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs tabular-nums">
                      {formatCurrency(lesson.price)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          lesson.status === 'COMPLETED'
                            ? 'bg-[#EBF9F4] text-[#12946B]'
                            : lesson.status === 'CANCELLED'
                              ? 'bg-[#EFECE4] text-[#8D877B]'
                              : 'bg-[#F4F7FF] text-[#2554E8]'
                        }`}
                      >
                        {lesson.status === 'COMPLETED'
                          ? `Проведён${lesson.score ? ` · ${lesson.score}%` : ''}`
                          : lesson.status === 'CANCELLED'
                            ? 'Отменён'
                            : 'Запланирован'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {lesson.status === 'SCHEDULED' && (
                        completingId === lesson.id ? (
                          <div className="inline-flex items-center gap-1.5">
                            <input
                              type="number"
                              min={0}
                              max={100}
                              value={scoreVal}
                              onChange={(e) => setScoreVal(Number(e.target.value))}
                              className="w-12 rounded-lg border border-[#D8D2C5] px-1.5 py-1 text-center font-mono text-xs tabular-nums"
                            />
                            <button
                              type="button"
                              onClick={() => handleStatusChange(lesson.id, 'COMPLETED')}
                              className="rounded-full bg-[#12946B] px-3 py-1 text-xs font-semibold text-white hover:bg-[#0E7A58]"
                            >
                              ОК
                            </button>
                            <button
                              type="button"
                              onClick={() => setCompletingId(null)}
                              className="text-xs text-[#8D877B] hover:text-[#1A1917]"
                            >
                              ×
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setCompletingId(lesson.id);
                                setScoreVal(88);
                              }}
                              title="Отметить проведённым"
                              className="rounded-full bg-[#EBF9F4] p-1.5 text-[#12946B] hover:bg-[#D4F3E8]"
                            >
                              <Check className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleStatusChange(lesson.id, 'CANCELLED')}
                              title="Отменить"
                              className="rounded-full bg-[#FFF5F2] p-1.5 text-[#F05A3E] hover:bg-[#FFE4DC]"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          </div>
                        )
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
