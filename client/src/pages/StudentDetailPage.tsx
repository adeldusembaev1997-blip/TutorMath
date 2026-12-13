import { ArrowLeft, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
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
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { api } from '../services/api';
import { BILLING_STATUS_META, formatCurrency, formatDateTime, LESSON_STATUS_META } from '../utils/format';

export function StudentDetailPage() {
  const { id = '' } = useParams();
  const { user, loading: authLoading } = useAuth();

  const [tab, setTab] = useState<'memory' | 'lessons'>('memory');
  // Порог R_min (по умолчанию 70%): ниже него тема считается «пора повторить»
  const [threshold, setThreshold] = useState<number>(0.7);
  const debouncedThreshold = useDebouncedValue(threshold, 160);
  const [selectedTopicId, setSelectedTopicId] = useState<string | undefined>(undefined);

  const [reviewingId, setReviewingId] = useState<string | null>(null);

  const { data, loading, isFetching, error, refetch } = useAsync(
    async () => (user ? api.students.get(id, debouncedThreshold, selectedTopicId) : null),
    [user?.id, id, debouncedThreshold, selectedTopicId],
  );

  if (authLoading) return <LoadingState />;
  if (!user) return <AuthPromptCard preferredRole="TUTOR" title="Карточка ученика доступна после входа" />;
  if (loading) return <LoadingState label="Рассчитываем кривую забывания Эббингауза..." />;
  if (error) return <ErrorState message={error} onRetry={refetch} />;
  if (!data) return <EmptyState title="Ученик не найден" description="Проверьте ссылку." />;

  const activeTopic = data.topics.find((t) => t.id === data.focusTopicId) ?? data.topics[0];

  // Кнопка «Отметить повторение» — обновляет стабильность памяти S по предмету на сервере
  const handleReviewTopic = async (topicId: string) => {
    setReviewingId(topicId);
    try {
      await api.students.reviewTopic(id, topicId, 92);
      refetch();
    } finally {
      setReviewingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#E4DFD4] bg-white p-6 shadow-[0_2px_10px_rgba(26,25,23,0.04)] sm:flex-row sm:items-center">
        <div>
          <Link
            to="/tutor/students"
            className="inline-flex items-center gap-1 text-xs font-medium text-[#6E6960] hover:text-[#2554E8]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            К списку учеников
          </Link>
          <h1 className="mt-1.5 font-display text-2xl font-bold text-[#1A1917]">{data.fullName}</h1>
          <p className="mt-0.5 text-sm text-[#6E6960]">
            {data.grade} · {data.goal}
          </p>
        </div>

        {/* Ползунок порога забывания R_min (красная пунктирная линия на графике Эббингауза) */}
        <div className="w-full max-w-xs rounded-2xl border border-[#E4DFD4] bg-[#FBF9F5] p-3.5 text-xs">
          <div className="mb-1.5 flex justify-between font-medium text-[#5C5850]">
            <span>Порог повторения R_min</span>
            <span className="font-mono font-bold text-[#2554E8] tabular-nums">{Math.round(threshold * 100)}%</span>
          </div>
          <input
            type="range"
            min={0.4}
            max={0.9}
            step={0.05}
            value={threshold}
            onChange={(e) => setThreshold(Number(e.target.value))}
            className="w-full"
          />
        </div>
      </div>

      <div className="inline-flex flex-wrap rounded-full border border-[#E4DFD4] bg-white p-1">
        <button
          type="button"
          onClick={() => setTab('memory')}
          className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
            tab === 'memory' ? 'bg-[#1A1917] text-white' : 'text-[#5C5850] hover:text-[#1A1917]'
          }`}
        >
          Память по предметам ({data.topics.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('lessons')}
          className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
            tab === 'lessons' ? 'bg-[#1A1917] text-white' : 'text-[#5C5850] hover:text-[#1A1917]'
          }`}
        >
          Уроки и оплаты ({data.lessons.length})
        </button>
      </div>

      {tab === 'memory' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="rounded-2xl border border-[#E4DFD4] bg-white p-6 shadow-[0_2px_10px_rgba(26,25,23,0.04)] lg:col-span-6">
            <div className="mb-1 flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-[#1A1917]">
                Кривая: {activeTopic?.topicName ?? 'Нет тем'}
              </h2>
              {isFetching && <span className="text-[11px] font-medium text-[#2554E8]">Пересчёт...</span>}
            </div>
            <p className="mb-4 text-xs text-[#6E6960]">R(t) = e^(-t/S) · Прогноз спада на 21 день</p>
            <div className="h-64 w-full">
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
                    y={Math.round(threshold * 100)}
                    stroke="#F05A3E"
                    strokeDasharray="4 4"
                    label={{ value: `R_min ${Math.round(threshold * 100)}%`, fontSize: 11, fill: '#F05A3E' }}
                  />
                  <Area
                    type="monotone"
                    dataKey="retentionPct"
                    name="Сохранность знаний"
                    stroke="#2554E8"
                    fill="#2554E8"
                    fillOpacity={0.14}
                    strokeWidth={2.5}
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-2xl border border-[#E4DFD4] bg-white p-6 shadow-[0_2px_10px_rgba(26,25,23,0.04)] lg:col-span-6">
            <h2 className="mb-3 font-display text-sm font-semibold text-[#1A1917]">
              Предметы (кликните для просмотра)
            </h2>
            {data.topics.length === 0 ? (
              <EmptyState title="Предметы ещё не добавлены" description="Предметы появятся после первых проведённых занятий." />
            ) : (
              <div className="max-h-[340px] space-y-2.5 overflow-y-auto pr-1">
                {data.topics.map((topic) => {
                  const isSelected = activeTopic?.id === topic.id;
                  return (
                    <div
                      key={topic.id}
                      onClick={() => setSelectedTopicId(topic.id)}
                      className={`flex cursor-pointer flex-col justify-between gap-3 rounded-2xl border p-3.5 transition sm:flex-row sm:items-center ${
                        isSelected
                          ? 'border-[#1A1917] bg-[#FBF9F5]'
                          : topic.needsReview
                            ? 'border-[#F05A3E]/40 bg-[#FFF5F2]/60'
                            : 'border-[#E4DFD4] bg-white hover:border-[#1A1917]'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="min-w-0 truncate text-sm font-semibold text-[#1A1917]" title={topic.topicName}>
                            {topic.topicName}
                          </p>
                          <span
                            className={`shrink-0 rounded-full px-2.5 py-0.5 font-mono text-[11px] font-bold tabular-nums ${
                              topic.needsReview
                                ? 'bg-[#F05A3E]/15 text-[#D94326]'
                                : 'bg-[#EBF9F4] text-[#12946B]'
                            }`}
                          >
                            {topic.retentionPercent}%
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-[#6E6960]">
                          {topic.daysSinceReview} дн. назад · Стабильность S = {topic.stabilityDays} дн.
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={reviewingId === topic.id}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleReviewTopic(topic.id);
                        }}
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#1A1917] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#32302C] disabled:opacity-60"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        {reviewingId === topic.id ? '...' : 'Повторили'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-[#E4DFD4] bg-white p-6 shadow-[0_2px_10px_rgba(26,25,23,0.04)]">
          <h2 className="mb-3 font-display text-base font-semibold text-[#1A1917]">История уроков и оплат</h2>
          {data.lessons.length === 0 ? (
            <EmptyState title="Уроков пока нет" description="Назначьте занятие на вкладке Расписание." />
          ) : (
            <div className="space-y-2">
              {data.lessons.map((l) => (
                <div
                  key={l.id}
                  className="flex flex-col justify-between gap-2 rounded-xl border border-[#E4DFD4] bg-[#FBF9F5] px-4 py-3 text-xs sm:flex-row sm:items-center"
                >
                  <div>
                    <span className="font-mono font-bold text-[#2554E8]">{formatDateTime(l.startTime)}</span>
                    <span className="ml-2 font-semibold text-[#1A1917]">{l.topicTitle}</span>
                    <span className="ml-2 text-[#6E6960]">
                      ({l.subject} · {l.durationMin} мин)
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono font-bold tabular-nums">{formatCurrency(l.price)}</span>
                    <span className="rounded-full border border-[#E4DFD4] bg-white px-2.5 py-0.5 text-[11px] font-semibold">
                      {l.status === 'COMPLETED'
                        ? `Проведён · ${(BILLING_STATUS_META[l.billingStatus] ?? BILLING_STATUS_META.NOT_REQUIRED).label}`
                        : (LESSON_STATUS_META[l.status]?.label ?? l.status)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
