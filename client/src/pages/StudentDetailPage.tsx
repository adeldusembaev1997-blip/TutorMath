import { ArrowLeft, Plus, RotateCcw } from 'lucide-react';
import { useState, type FormEvent } from 'react';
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
import { BILLING_STATUS_META, formatCurrency, formatDateTime, formatShortDate, LESSON_STATUS_META } from '../utils/format';

export function StudentDetailPage() {
  const { id = '' } = useParams();
  const { user, loading: authLoading } = useAuth();

  const [tab, setTab] = useState<'memory' | 'work' | 'lessons'>('memory');
  // Порог R_min (по умолчанию 70%): ниже него тема считается «пора повторить»
  const [threshold, setThreshold] = useState<number>(0.7);
  const debouncedThreshold = useDebouncedValue(threshold, 160);
  const [selectedTopicId, setSelectedTopicId] = useState<string | undefined>(undefined);

  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [hwTitle, setHwTitle] = useState('');
  const [hwDesc, setHwDesc] = useState('');
  const [hwDueDays, setHwDueDays] = useState(3);
  const [hwBusy, setHwBusy] = useState(false);
  const [gradingId, setGradingId] = useState<string | null>(null);
  const [gradeVal, setGradeVal] = useState(90);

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

  // Кнопка «Отметить повторение» — обновляет стабильность памяти S по теме на сервере
  const handleReviewTopic = async (topicId: string) => {
    setReviewingId(topicId);
    try {
      await api.students.reviewTopic(id, topicId, 92);
      refetch();
    } finally {
      setReviewingId(null);
    }
  };

  const handleCreateHomework = async (e: FormEvent) => {
    e.preventDefault();
    setHwBusy(true);
    try {
      await api.students.createHomework(id, {
        title: hwTitle,
        description: hwDesc,
        dueDays: hwDueDays,
      });
      setHwTitle('');
      setHwDesc('');
      refetch();
    } finally {
      setHwBusy(false);
    }
  };

  const handleGradeHomework = async (hwId: string) => {
    setHwBusy(true);
    try {
      await api.analytics.gradeHomework(hwId, gradeVal);
      setGradingId(null);
      refetch();
    } finally {
      setHwBusy(false);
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
          Память и темы ({data.topics.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('work')}
          className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
            tab === 'work' ? 'bg-[#1A1917] text-white' : 'text-[#5C5850] hover:text-[#1A1917]'
          }`}
        >
          Домашние задания ({data.homeworks.length})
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
              Темы (кликните для просмотра)
            </h2>
            {data.topics.length === 0 ? (
              <EmptyState title="Темы ещё не добавлены" description="Темы появятся после первых проведённых занятий." />
            ) : (
              <div className="space-y-2.5">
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
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-semibold text-[#1A1917]">{topic.topicName}</p>
                          <span
                            className={`rounded-full px-2.5 py-0.5 font-mono text-[11px] font-bold tabular-nums ${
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
      ) : tab === 'work' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleCreateHomework}
            className="space-y-3 rounded-2xl border border-[#1A1917] bg-white p-6 shadow-[4px_4px_0px_#1A1917] lg:col-span-5"
          >
            <h2 className="font-display text-base font-semibold text-[#1A1917]">Выдать домашнее задание</h2>
            <input
              required
              value={hwTitle}
              onChange={(e) => setHwTitle(e.target.value)}
              placeholder="Название задания..."
              className="w-full rounded-xl border border-[#D8D2C5] px-3.5 py-2 text-sm outline-none focus:border-[#2554E8]"
            />
            <textarea
              required
              rows={2}
              value={hwDesc}
              onChange={(e) => setHwDesc(e.target.value)}
              placeholder="Условия и номера задач..."
              className="w-full rounded-xl border border-[#D8D2C5] px-3.5 py-2 text-sm outline-none focus:border-[#2554E8]"
            />
            <div className="flex items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-xs text-[#6E6960]">
                <span>Срок (дн.):</span>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={hwDueDays}
                  onChange={(e) => setHwDueDays(Number(e.target.value))}
                  className="w-16 rounded-xl border border-[#D8D2C5] px-2 py-1.5 text-center font-mono text-sm tabular-nums"
                />
              </label>
              <button
                type="submit"
                disabled={hwBusy}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#2554E8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D44C4] disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" />
                Отправить
              </button>
            </div>
          </form>

          <div className="rounded-2xl border border-[#E4DFD4] bg-white p-6 shadow-[0_2px_10px_rgba(26,25,23,0.04)] lg:col-span-7">
            <h2 className="mb-3 font-display text-base font-semibold text-[#1A1917]">Задания ученика</h2>
            {data.homeworks.length === 0 ? (
              <EmptyState title="Заданий нет" description="Выдайте первое задание слева." />
            ) : (
              <div className="space-y-2.5">
                {data.homeworks.map((hw) => (
                  <div
                    key={hw.id}
                    className="flex flex-col justify-between gap-2 rounded-2xl border border-[#E4DFD4] p-4 sm:flex-row sm:items-center"
                  >
                    <div>
                      <p className="text-sm font-semibold text-[#1A1917]">{hw.title}</p>
                      <p className="text-xs text-[#5C5850]">{hw.description}</p>
                      {hw.submissionNote && (
                        <p className="mt-0.5 text-xs text-[#2554E8]">Ответ ученика: {hw.submissionNote}</p>
                      )}
                      <p className="mt-0.5 font-mono text-[11px] text-[#8D877B]">
                        Срок: {formatShortDate(hw.dueDate)}
                      </p>
                    </div>
                    {hw.status === 'SUBMITTED' ? (
                      gradingId === hw.id ? (
                        <div className="flex shrink-0 items-center gap-1.5">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={gradeVal}
                            onChange={(e) => setGradeVal(Number(e.target.value))}
                            className="w-14 rounded-lg border border-[#D8D2C5] px-2 py-1 text-center font-mono text-xs tabular-nums"
                          />
                          <button
                            type="button"
                            disabled={hwBusy}
                            onClick={() => handleGradeHomework(hw.id)}
                            className="rounded-full bg-[#12946B] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0E7A58]"
                          >
                            ОК
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setGradingId(hw.id);
                            setGradeVal(90);
                          }}
                          className="shrink-0 rounded-full bg-[#F5B700] px-3.5 py-1.5 text-xs font-semibold text-[#1A1917] hover:bg-[#E5AB00]"
                        >
                          Проверить
                        </button>
                      )
                    ) : hw.status === 'GRADED' ? (
                      <span className="shrink-0 rounded-full bg-[#EBF9F4] px-3 py-1 font-mono text-xs font-semibold text-[#12946B] tabular-nums">
                        {hw.grade}%
                      </span>
                    ) : (
                      <span className="shrink-0 rounded-full bg-[#FBF9F5] px-3 py-1 text-xs text-[#6E6960]">
                        Выдано
                      </span>
                    )}
                  </div>
                ))}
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
