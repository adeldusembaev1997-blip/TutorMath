import { CalendarPlus, CheckCircle2, Send } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AuthPromptCard } from '../components/AuthPromptCard';
import { EmptyState, ErrorState, LoadingState } from '../components/StateFeedback';
import { useAsync } from '../hooks/useAsync';
import { useAuth } from '../hooks/useAuth';
import { useRenderCounter } from '../hooks/useRenderCounter';
import { api } from '../services/api';
import { formatDateTime, formatShortDate } from '../utils/format';

export function StudentCabinetPage() {
  useRenderCounter('StudentCabinetPage');
  const { user, loading: authLoading, demoLogin } = useAuth();
  const [selectedTopicId, setSelectedTopicId] = useState<string | undefined>(undefined);
  const [submittingHwId, setSubmittingHwId] = useState<string | null>(null);

  const { data, loading, isFetching, error, refetch } = useAsync(
    async () => (user && user.role === 'STUDENT' ? api.analytics.studentCabinet(selectedTopicId) : null),
    [user?.id, user?.role, selectedTopicId],
  );

  if (authLoading) return <LoadingState />;
  if (!user) return <AuthPromptCard preferredRole="STUDENT" title="Личный кабинет ученика" />;
  if (user.role !== 'STUDENT') {
    return (
      <div className="mx-auto max-w-md rounded-2xl border border-[#1A1917] bg-white p-8 text-center shadow-[4px_4px_0px_#1A1917]">
        <h2 className="font-display text-base font-semibold text-[#1A1917]">Вы вошли как репетитор</h2>
        <p className="mt-1.5 text-sm text-[#6E6960]">
          Переключитесь в демо-профиль ученика, чтобы посмотреть его расписание и домашние задания.
        </p>
        <div className="mt-5 flex flex-col gap-2">
          <button
            type="button"
            onClick={() => demoLogin('STUDENT')}
            className="rounded-full bg-[#2554E8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1D44C4]"
          >
            Переключиться на ученика
          </button>
          <Link
            to="/tutor/dashboard"
            className="rounded-full border border-[#D8D2C5] px-4 py-2 text-sm font-medium text-[#1A1917] hover:border-[#1A1917]"
          >
            К прогнозу репетитора
          </Link>
        </div>
      </div>
    );
  }
  if (loading) return <LoadingState label="Загружаем ваш кабинет..." />;
  if (error) return <ErrorState message={error} onRetry={refetch} />;
  if (!data) return null;

  const handleSubmitHomework = async (hwId: string) => {
    setSubmittingHwId(hwId);
    try {
      await api.analytics.submitHomework(hwId);
      refetch();
    } finally {
      setSubmittingHwId(null);
    }
  };

  const nextLesson = data.upcomingLessons[0];
  const activeHomeworks = data.homeworks.filter((h) => h.status === 'ASSIGNED');
  const otherHomeworks = data.homeworks.filter((h) => h.status !== 'ASSIGNED');
  const activeTopic = data.topics.find((t) => t.id === data.focusTopicId) ?? data.topics[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-5 rounded-3xl bg-[#1A1917] p-6 text-white shadow-[5px_5px_0px_#12946B] sm:flex-row sm:items-center sm:p-7">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#F5B700]">
            {data.student.fullName} · {data.student.grade}
          </p>
          <h1 className="mt-1 font-display text-lg font-bold sm:text-2xl">
            {nextLesson
              ? `Следующий урок: ${formatDateTime(nextLesson.startTime)}`
              : 'Нет запланированных уроков'}
          </h1>
          <p className="mt-1 text-xs text-[#D8D2C5]">
            {nextLesson ? `${nextLesson.topicTitle} · ` : ''}
            Преподаватель: {data.student.tutorName}
          </p>
        </div>

        <Link
          to={`/tutors/${data.student.tutorId}`}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-[#F5B700] px-5 py-2.5 text-sm font-semibold text-[#1A1917] transition hover:bg-[#E5AB00]"
        >
          <CalendarPlus className="h-4 w-4" />
          Записаться на урок
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-[#E4DFD4] bg-white p-6 shadow-[0_2px_10px_rgba(26,25,23,0.04)] lg:col-span-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-[#1A1917]">Домашние задания</h2>
            {activeHomeworks.length > 0 && (
              <span className="rounded-full bg-[#2554E8]/10 px-2.5 py-0.5 text-xs font-semibold text-[#2554E8]">
                К сдаче: {activeHomeworks.length}
              </span>
            )}
          </div>

          {data.homeworks.length === 0 ? (
            <EmptyState title="Домашних заданий нет" description="Новые задания появятся после занятия." />
          ) : (
            <div className="space-y-3">
              {[...activeHomeworks, ...otherHomeworks].map((hw) => (
                <div
                  key={hw.id}
                  className={`flex flex-col justify-between gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center ${
                    hw.status === 'ASSIGNED'
                      ? 'border-[#2554E8]/40 bg-[#F4F7FF]'
                      : 'border-[#E4DFD4] bg-white'
                  }`}
                >
                  <div>
                    <p className="text-sm font-semibold text-[#1A1917]">{hw.title}</p>
                    <p className="mt-0.5 text-xs text-[#5C5850]">{hw.description}</p>
                    <p className="mt-1 font-mono text-[11px] text-[#8D877B]">
                      Срок: {formatShortDate(hw.dueDate)}
                    </p>
                  </div>

                  {hw.status === 'ASSIGNED' ? (
                    <button
                      type="button"
                      disabled={submittingHwId === hw.id}
                      onClick={() => handleSubmitHomework(hw.id)}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#2554E8] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#1D44C4] disabled:opacity-50"
                    >
                      <Send className="h-3.5 w-3.5" />
                      {submittingHwId === hw.id ? 'Отправка...' : 'Сдать ДЗ'}
                    </button>
                  ) : hw.status === 'SUBMITTED' ? (
                    <span className="shrink-0 rounded-full bg-[#F5B700]/20 px-3 py-1 text-xs font-semibold text-[#1A1917]">
                      На проверке
                    </span>
                  ) : (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#EBF9F4] px-3 py-1 font-mono text-xs font-semibold text-[#12946B] tabular-nums">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {hw.grade}%
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-[#E4DFD4] bg-white p-6 shadow-[0_2px_10px_rgba(26,25,23,0.04)] lg:col-span-6">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-semibold text-[#1A1917]">
                Что повторить (Эббингауз)
              </h2>
              <p className="mt-0.5 text-xs text-[#6E6960]">Выберите тему, чтобы увидеть кривую памяти</p>
            </div>
            {isFetching && <span className="text-[11px] font-medium text-[#2554E8]">Обновление...</span>}
          </div>

          <div className="mb-4 flex flex-wrap gap-2">
            {data.topics.map((t) => {
              const isSelected = activeTopic?.id === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedTopicId(t.id)}
                  className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                    isSelected
                      ? 'border-[#1A1917] bg-[#1A1917] text-white'
                      : 'border-[#E4DFD4] bg-[#FBF9F5] text-[#1A1917] hover:border-[#1A1917]'
                  }`}
                >
                  <span className="max-w-[175px] truncate">{t.topicName}</span>
                  <span
                    className={`font-mono font-bold tabular-nums ${
                      isSelected
                        ? t.needsReview
                          ? 'text-[#F5B700]'
                          : 'text-[#4ADE80]'
                        : t.needsReview
                          ? 'text-[#F05A3E]'
                          : 'text-[#12946B]'
                    }`}
                  >
                    {t.retentionPercent}%
                  </span>
                </button>
              );
            })}
          </div>

          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.forgettingCurve}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EFECE4" vertical={false} />
                <XAxis dataKey="dayLabel" tick={{ fontSize: 11, fill: '#6E6960' }} axisLine={false} tickLine={false} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#6E6960' }} unit="%" axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{ borderRadius: '12px', border: '1px solid #E4DFD4', fontSize: '12px' }}
                  formatter={(val) => `${val ?? 0}%`}
                />
                <ReferenceLine
                  y={Math.round(data.student.retentionThreshold * 100)}
                  stroke="#F05A3E"
                  strokeDasharray="4 4"
                />
                <Area
                  type="monotone"
                  dataKey="retentionPct"
                  name="Уровень памяти"
                  stroke="#12946B"
                  fill="#12946B"
                  fillOpacity={0.14}
                  strokeWidth={2.5}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
