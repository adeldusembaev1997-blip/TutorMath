import { AlertTriangle, Check, CheckCircle2, CreditCard, SlidersHorizontal, X } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AuthPromptCard } from '../components/AuthPromptCard';
import { ErrorState, LoadingState } from '../components/StateFeedback';
import { useAsync } from '../hooks/useAsync';
import { useAuth } from '../hooks/useAuth';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { useRenderCounter } from '../hooks/useRenderCounter';
import { api } from '../services/api';
import { formatCurrency, formatDateTime } from '../utils/format';

export function TutorDashboardPage() {
  useRenderCounter('TutorDashboardPage');
  const { user, loading: authLoading, demoLogin } = useAuth();

  const [alpha, setAlpha] = useState(0.4);
  const [rateMultiplier, setRateMultiplier] = useState(1.0);
  const [extraLessons, setExtraLessons] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [hwGrades, setHwGrades] = useState<Record<string, number>>({});
  const [dashMsg, setDashMsg] = useState<string | null>(null);

  const debouncedAlpha = useDebouncedValue(alpha, 160);
  const debouncedMultiplier = useDebouncedValue(rateMultiplier, 160);
  const debouncedExtra = useDebouncedValue(extraLessons, 160);

  const { data, loading, isFetching, error, refetch } = useAsync(async () => {
    if (!user || user.role !== 'TUTOR') return null;
    return api.analytics.dashboard({
      alpha: debouncedAlpha,
      rateMultiplier: debouncedMultiplier,
      extraLessons: debouncedExtra,
    });
  }, [user?.id, user?.role, debouncedAlpha, debouncedMultiplier, debouncedExtra]);

  if (authLoading) return <LoadingState label="Проверяем авторизацию..." />;
  if (!user) return <AuthPromptCard preferredRole="TUTOR" title="Прогноз дохода репетитора" />;
  if (user.role !== 'TUTOR') {
    return (
      <div className="mx-auto max-w-md rounded-2xl border border-[#1A1917] bg-white p-8 text-center shadow-[4px_4px_0px_#1A1917]">
        <h2 className="font-display text-base font-semibold text-[#1A1917]">Вы вошли как ученик</h2>
        <p className="mt-1.5 text-sm text-[#6E6960]">
          Аналитика дохода доступна репетитору. Переключитесь в демо-режим репетитора.
        </p>
        <div className="mt-5 flex flex-col gap-2">
          <button
            type="button"
            onClick={() => demoLogin('TUTOR')}
            className="rounded-full bg-[#2554E8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1D44C4]"
          >
            Переключиться на репетитора
          </button>
          <Link
            to="/student/cabinet"
            className="rounded-full border border-[#D8D2C5] px-4 py-2 text-sm font-medium text-[#1A1917] hover:border-[#1A1917]"
          >
            В кабинет ученика
          </Link>
        </div>
      </div>
    );
  }
  if (loading) return <LoadingState label="Строим прогноз выручки (МНК + EMA)..." />;
  if (error) return <ErrorState message={error} onRetry={refetch} />;
  if (!data) return null;

  const { kpis, forecast } = data;

  const handleRequestDecision = async (lessonId: string, status: 'SCHEDULED' | 'REJECTED') => {
    setBusyId(lessonId);
    setDashMsg(null);
    try {
      await api.lessons.update(lessonId, { status });
      setDashMsg(status === 'SCHEDULED' ? 'Заявка одобрена — урок в расписании' : 'Заявка отклонена');
      refetch();
    } finally {
      setBusyId(null);
    }
  };

  const handlePaymentAction = async (paymentId: string, approve: boolean) => {
    setBusyId(paymentId);
    setDashMsg(null);
    try {
      if (approve) {
        await api.finances.confirmPayment(paymentId);
        setDashMsg('Оплата подтверждена и учтена в доходе');
      } else {
        await api.finances.rejectPayment(paymentId);
        setDashMsg('Отметка отклонена — уроки вернулись в корзину ученика');
      }
      refetch();
    } finally {
      setBusyId(null);
    }
  };

  const handleManualPay = async (studentId: string, lessonIds: string[]) => {
    setBusyId(studentId);
    setDashMsg(null);
    try {
      await api.finances.manualPay({ studentId, lessonIds });
      setDashMsg('Оплата отмечена вручную');
      refetch();
    } finally {
      setBusyId(null);
    }
  };

  const handleGradeHw = async (hwId: string) => {
    const grade = hwGrades[hwId] ?? 90;
    setBusyId(hwId);
    setDashMsg(null);
    try {
      await api.analytics.gradeHomework(hwId, grade);
      setDashMsg('ДЗ оценено, кривая памяти Эббингауза обновлена');
      refetch();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Hero Analytics Bar */}
      <div className="flex flex-col justify-between gap-4 rounded-3xl bg-[#1A1917] p-6 text-white shadow-[5px_5px_0px_#F05A3E] sm:flex-row sm:items-center sm:p-7">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#F5B700]">
            Центр управления репетитора
          </p>
          <h1 className="mt-1 font-display text-xl font-bold sm:text-2xl">
            Прогноз дохода и операционные задачи
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-5">
          <div>
            <p className="text-[11px] uppercase tracking-wider text-[#D8D2C5]">Подтверждено оплат</p>
            <p className="mt-0.5 font-mono text-lg font-semibold text-[#4ADE80] tabular-nums">
              {formatCurrency(kpis.confirmedPaidTotal)}
            </p>
          </div>
          <div>
            <p className="text-[11px] uppercase tracking-wider text-[#D8D2C5]">В корзинах / сверка</p>
            <p className="mt-0.5 font-mono text-lg font-semibold text-[#F5B700] tabular-nums">
              {formatCurrency(kpis.pendingPaymentsTotal)}
            </p>
          </div>
          <div>
            <p className="text-[11px] uppercase tracking-wider text-[#D8D2C5]">Уроков / Учеников</p>
            <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums">
              {kpis.completedLessons} / {kpis.activeStudents}
            </p>
          </div>
          <div className="border-l border-white/15 pl-5">
            <p className="text-[11px] uppercase tracking-wider text-[#D8D2C5]">Прогноз 4 нед.</p>
            <p className="mt-0.5 font-mono text-xl font-bold text-[#F5B700] tabular-nums">
              {formatCurrency(forecast.projected4WeeksTotal)}
            </p>
          </div>
        </div>
      </div>

      {dashMsg && (
        <p className="rounded-2xl border border-[#12946B]/30 bg-[#EBF9F4] px-4 py-2.5 text-xs font-medium text-[#0E7252]">
          {dashMsg}
        </p>
      )}

      {/* Операционные задачи: Заявки + Переводы на проверку */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Входящие заявки на уроки */}
        <section className="rounded-2xl border border-[#E4DFD4] bg-white p-5 shadow-[0_2px_10px_rgba(26,25,23,0.04)] lg:col-span-6">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-[#1A1917]">
              Входящие заявки ({data.pendingRequests.length})
            </h2>
            <Link to="/tutor/schedule" className="text-xs font-semibold text-[#2554E8] hover:underline">
              Все расписание →
            </Link>
          </div>
          {data.pendingRequests.length === 0 ? (
            <p className="rounded-xl bg-[#FBF9F5] p-4 text-xs text-[#6E6960]">Новых заявок от учеников пока нет.</p>
          ) : (
            <div className="space-y-2.5">
              {data.pendingRequests.map((req) => (
                <div
                  key={req.id}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-[#E4DFD4] bg-[#FBF9F5] p-3.5 sm:flex-row sm:items-center"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-xs font-bold text-[#2554E8] tabular-nums">
                        {formatDateTime(req.startTime)}
                      </span>
                      <span className="text-xs font-bold text-[#1A1917]">{req.studentName}</span>
                      {req.isOffSchedule && (
                        <span className="rounded-full bg-[#FEF3C7] px-2 py-0.5 text-[10px] font-semibold text-[#B45309]">
                          Вне графика
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-[#5C5850]">
                      {req.topicTitle} · {req.durationMin} мин · {formatCurrency(req.price)}
                    </p>
                    {req.studentComment && (
                      <p className="mt-0.5 text-[11px] italic text-[#5C5850]">«{req.studentComment}»</p>
                    )}
                    {req.requestExpiresAt && (
                      <p className="mt-0.5 text-[10px] text-[#8A5A00]">
                        До {formatDateTime(req.requestExpiresAt)}
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 gap-1.5">
                    <button
                      type="button"
                      disabled={busyId === req.id}
                      onClick={() => handleRequestDecision(req.id, 'SCHEDULED')}
                      className="inline-flex items-center gap-1 rounded-full bg-[#12946B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0E7A58] disabled:opacity-50"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Одобрить
                    </button>
                    <button
                      type="button"
                      disabled={busyId === req.id}
                      onClick={() => handleRequestDecision(req.id, 'REJECTED')}
                      className="inline-flex items-center gap-1 rounded-full border border-[#F05A3E]/40 bg-white px-3 py-1.5 text-xs font-semibold text-[#D94326] hover:bg-[#FFF5F2] disabled:opacity-50"
                    >
                      <X className="h-3.5 w-3.5" />
                      Откл.
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Сверка переводов СБП + Корзины долгов */}
        <section className="space-y-4 rounded-2xl border border-[#E4DFD4] bg-white p-5 shadow-[0_2px_10px_rgba(26,25,23,0.04)] lg:col-span-6">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-[#1A1917]">
              Переводы и корзины учеников
            </h2>
            <span className="font-mono text-xs text-[#6E6960]">
              На сверке: {formatCurrency(kpis.reportedPaymentsTotal)}
            </span>
          </div>

          {data.reportedPayments.length > 0 && (
            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#B45309]">
                Отмечены учениками — проверьте СМС от банка
              </p>
              {data.reportedPayments.map((p) => (
                <div
                  key={p.id}
                  className="flex flex-col justify-between gap-2 rounded-2xl border border-[#F5B700] bg-[#FFFDF5] p-3.5 sm:flex-row sm:items-center"
                >
                  <div>
                    <p className="text-xs font-bold text-[#1A1917]">
                      {p.studentName} · <span className="font-mono text-[#12946B]">{formatCurrency(p.amount)}</span> ({p.lessonsCount} ур.)
                    </p>
                    {p.comment && <p className="mt-0.5 text-[11px] text-[#5C5850]">«{p.comment}»</p>}
                  </div>
                  <div className="flex shrink-0 gap-1.5">
                    <button
                      type="button"
                      disabled={busyId === p.id}
                      onClick={() => handlePaymentAction(p.id, true)}
                      className="inline-flex items-center gap-1 rounded-full bg-[#12946B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0E7A58]"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Пришли
                    </button>
                    <button
                      type="button"
                      disabled={busyId === p.id}
                      onClick={() => handlePaymentAction(p.id, false)}
                      className="rounded-full border border-[#F05A3E]/40 bg-white px-3 py-1.5 text-xs font-semibold text-[#D94326]"
                    >
                      Нет
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {data.unpaidByStudent.length > 0 ? (
            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6E6960]">
                Неоплаченные уроки в корзинах учеников
              </p>
              {data.unpaidByStudent.map((u) => (
                <div
                  key={u.studentId}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E4DFD4] bg-[#FBF9F5] px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <Link to={`/tutor/students/${u.studentId}`} className="font-bold text-[#1A1917] hover:text-[#2554E8]">
                      {u.studentName}
                    </Link>
                    <span className="ml-2 text-[#6E6960]">{u.lessonsCount} ур.</span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono font-bold text-[#D94326] tabular-nums">
                      {formatCurrency(u.totalAmount)}
                    </span>
                    <button
                      type="button"
                      disabled={busyId === u.studentId}
                      onClick={() => handleManualPay(u.studentId, u.lessons.map((l) => l.id))}
                      className="inline-flex items-center gap-1 rounded-full border border-[#1A1917] bg-white px-3 py-1 text-[11px] font-semibold text-[#1A1917] hover:bg-[#1A1917] hover:text-white"
                    >
                      <CreditCard className="h-3 w-3" />
                      Зачесть оплату
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            data.reportedPayments.length === 0 && (
              <p className="rounded-xl bg-[#EBF9F4]/70 p-4 text-xs font-medium text-[#0E7252]">
                Все проведённые занятия учеников оплачены.
              </p>
            )
          )}
        </section>
      </div>

      {/* ДЗ на проверку и Алерты Эббингауза */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-2xl border border-[#E4DFD4] bg-white p-5 shadow-[0_2px_10px_rgba(26,25,23,0.04)] lg:col-span-6">
          <h2 className="mb-3 font-display text-base font-semibold text-[#1A1917]">
            ДЗ на проверке ({data.pendingHomeworks.length})
          </h2>
          {data.pendingHomeworks.length === 0 ? (
            <p className="rounded-xl bg-[#FBF9F5] p-4 text-xs text-[#6E6960]">Сданных ДЗ на проверке нет.</p>
          ) : (
            <div className="space-y-2.5">
              {data.pendingHomeworks.map((hw) => (
                <div
                  key={hw.id}
                  className="flex flex-col justify-between gap-2 rounded-2xl border border-[#E4DFD4] p-3.5 sm:flex-row sm:items-center"
                >
                  <div>
                    <p className="text-xs font-bold text-[#1A1917]">
                      {hw.studentName} · {hw.title}
                    </p>
                    {hw.submissionNote && (
                      <p className="mt-0.5 text-[11px] text-[#2554E8]">Ответ: {hw.submissionNote}</p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={hwGrades[hw.id] ?? 90}
                      onChange={(e) => setHwGrades((prev) => ({ ...prev, [hw.id]: Number(e.target.value) }))}
                      className="w-14 rounded-lg border border-[#D8D2C5] px-2 py-1 text-center font-mono text-xs"
                    />
                    <button
                      type="button"
                      disabled={busyId === hw.id}
                      onClick={() => handleGradeHw(hw.id)}
                      className="rounded-full bg-[#12946B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0E7A58]"
                    >
                      Оценить
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-[#E4DFD4] bg-white p-5 shadow-[0_2px_10px_rgba(26,25,23,0.04)] lg:col-span-6">
          <h2 className="mb-3 font-display text-base font-semibold text-[#1A1917]">
            Темы к повторению (Эббингауз)
          </h2>
          {data.alertTopics.length === 0 ? (
            <p className="rounded-xl bg-[#EBF9F4]/70 p-4 text-xs text-[#0E7252]">У всех учеников память выше порога.</p>
          ) : (
            <div className="space-y-2">
              {data.alertTopics.map((a, idx) => (
                <Link
                  key={`${a.studentId}-${idx}`}
                  to={`/tutor/students/${a.studentId}`}
                  className="flex items-center justify-between rounded-xl border border-[#F05A3E]/30 bg-[#FFF5F2]/60 px-3.5 py-2.5 text-xs transition hover:border-[#1A1917]"
                >
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#F05A3E]" />
                    <span className="font-bold text-[#1A1917]">{a.studentName}</span>
                    <span className="text-[#5C5850]">· {a.topicName}</span>
                  </div>
                  <span className="font-mono font-bold text-[#D94326] tabular-nums">{a.retentionPercent}%</span>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Прогноз МНК + EMA */}
      <section className="rounded-2xl border border-[#E4DFD4] bg-white p-6 shadow-[0_2px_10px_rgba(26,25,23,0.04)]">
        <div className="mb-5 flex flex-col justify-between gap-2 border-b border-[#EFECE4] pb-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-display text-base font-semibold text-[#1A1917]">
              Динамика и прогноз по неделям (МНК + EMA)
            </h2>
            <p className="mt-0.5 text-xs text-[#6E6960]">
              Линейный тренд и экспоненциальное сглаживание (α = {alpha.toFixed(2)})
            </p>
          </div>
          <div className="flex items-center gap-2.5 text-xs">
            {isFetching && (
              <span className="rounded-full bg-[#2554E8]/10 px-2.5 py-1 text-[11px] font-semibold text-[#2554E8]">
                Пересчёт...
              </span>
            )}
            <span className="rounded-full border border-[#E4DFD4] bg-[#FBF9F5] px-3 py-1 font-mono font-semibold text-[#1A1917] tabular-nums">
              R² = {forecast.regression.rSquared}
            </span>
            <span className="rounded-full bg-[#EBF9F4] px-3 py-1 font-mono font-semibold text-[#12946B] tabular-nums">
              {forecast.regression.slope >= 0 ? '+' : ''}
              {formatCurrency(forecast.regression.slope)} / нед.
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="h-72 w-full lg:col-span-8">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={forecast.points}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EFECE4" vertical={false} />
                <XAxis dataKey="weekLabel" tick={{ fontSize: 11, fill: '#6E6960' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#6E6960' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{ borderRadius: '12px', border: '1px solid #E4DFD4', fontSize: '12px' }}
                  formatter={(value) =>
                    value !== undefined && value !== null ? formatCurrency(Number(value)) : '—'
                  }
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar
                  dataKey="actualRevenue"
                  name="Факт выручки"
                  fill="#DFDAD0"
                  radius={[6, 6, 0, 0]}
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="olsTrend"
                  name="Линейный тренд (МНК)"
                  stroke="#2554E8"
                  strokeWidth={2.5}
                  dot={false}
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="emaValue"
                  name="Прогноз (EMA)"
                  stroke="#F05A3E"
                  strokeWidth={2.5}
                  dot={{ r: 3.5, fill: '#F05A3E' }}
                  isAnimationActive={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          <div className="flex flex-col justify-between rounded-2xl border border-[#1A1917] bg-[#FBF9F5] p-5 lg:col-span-4">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <SlidersHorizontal className="h-4 w-4 text-[#2554E8]" />
                  <h3 className="font-display text-xs font-semibold text-[#1A1917]">Симулятор «Что-если»</h3>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setAlpha(0.4);
                    setRateMultiplier(1.0);
                    setExtraLessons(0);
                  }}
                  className="text-[11px] font-semibold text-[#2554E8] hover:underline"
                >
                  Сбросить
                </button>
              </div>

              <div className="space-y-4 text-xs">
                <div>
                  <div className="mb-1.5 flex justify-between font-medium text-[#5C5850]">
                    <span>Сглаживание α (EMA)</span>
                    <span className="font-mono font-bold text-[#1A1917] tabular-nums">{alpha.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min={0.1}
                    max={0.9}
                    step={0.05}
                    value={alpha}
                    onChange={(e) => setAlpha(Number(e.target.value))}
                    className="w-full"
                  />
                </div>

                <div>
                  <div className="mb-1.5 flex justify-between font-medium text-[#5C5850]">
                    <span>Изменение ставки</span>
                    <span className="font-mono font-bold text-[#1A1917] tabular-nums">
                      {rateMultiplier >= 1 ? '+' : ''}
                      {Math.round((rateMultiplier - 1) * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.8}
                    max={1.5}
                    step={0.05}
                    value={rateMultiplier}
                    onChange={(e) => setRateMultiplier(Number(e.target.value))}
                    className="w-full"
                  />
                </div>

                <div>
                  <div className="mb-1.5 flex justify-between font-medium text-[#5C5850]">
                    <span>Доп. уроков в неделю</span>
                    <span className="font-mono font-bold text-[#1A1917] tabular-nums">+{extraLessons} ур.</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={8}
                    step={1}
                    value={extraLessons}
                    onChange={(e) => setExtraLessons(Number(e.target.value))}
                    className="w-full"
                  />
                </div>
              </div>
            </div>

            <div className="mt-5 border-t border-[#E4DFD4] pt-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6E6960]">
                Прогноз на 4 недели
              </p>
              <p className="mt-1 font-mono text-2xl font-bold text-[#12946B] tabular-nums">
                {formatCurrency(forecast.projected4WeeksTotal)}
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
