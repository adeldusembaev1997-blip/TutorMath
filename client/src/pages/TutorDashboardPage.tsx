import { SlidersHorizontal } from 'lucide-react';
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
import { formatCurrency } from '../utils/format';

export function TutorDashboardPage() {
  useRenderCounter('TutorDashboardPage');
  const { user, loading: authLoading, demoLogin } = useAuth();

  const [alpha, setAlpha] = useState(0.4);
  const [rateMultiplier, setRateMultiplier] = useState(1.0);
  const [extraLessons, setExtraLessons] = useState(0);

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

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 rounded-3xl bg-[#1A1917] p-6 text-white shadow-[5px_5px_0px_#F05A3E] sm:flex-row sm:items-center sm:p-7">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#F5B700]">
            Финансовая аналитика
          </p>
          <h1 className="mt-1 font-display text-xl font-bold sm:text-2xl">
            Прогноз дохода (МНК + EMA)
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-6">
          <div>
            <p className="text-[11px] uppercase tracking-wider text-[#D8D2C5]">Выручка</p>
            <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums">
              {formatCurrency(kpis.totalRevenue)}
            </p>
          </div>
          <div>
            <p className="text-[11px] uppercase tracking-wider text-[#D8D2C5]">Уроков</p>
            <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums">{kpis.completedLessons}</p>
          </div>
          <div>
            <p className="text-[11px] uppercase tracking-wider text-[#D8D2C5]">Учеников</p>
            <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums">{kpis.activeStudents}</p>
          </div>
          <div className="border-l border-white/15 pl-6">
            <p className="text-[11px] uppercase tracking-wider text-[#D8D2C5]">Прогноз 4 нед.</p>
            <p className="mt-0.5 font-mono text-xl font-bold text-[#F5B700] tabular-nums">
              {formatCurrency(forecast.projected4WeeksTotal)}
            </p>
          </div>
        </div>
      </div>

      <section className="rounded-2xl border border-[#E4DFD4] bg-white p-6 shadow-[0_2px_10px_rgba(26,25,23,0.04)]">
        <div className="mb-5 flex flex-col justify-between gap-2 border-b border-[#EFECE4] pb-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-display text-base font-semibold text-[#1A1917]">
              Динамика и прогноз по неделям
            </h2>
            <p className="mt-0.5 text-xs text-[#6E6960]">
              Линейный тренд (МНК) и экспоненциальное сглаживание (EMA, α = {alpha.toFixed(2)})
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
