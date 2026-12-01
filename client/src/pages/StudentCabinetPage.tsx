import {
  CalendarPlus,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Send,
  ShoppingBag,
  X,
} from 'lucide-react';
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
import { formatCurrency, formatDateTime, formatShortDate } from '../utils/format';

export function StudentCabinetPage() {
  useRenderCounter('StudentCabinetPage');
  const { user, loading: authLoading, demoLogin } = useAuth();
  const [selectedTopicId, setSelectedTopicId] = useState<string | undefined>(undefined);
  const [submittingHwId, setSubmittingHwId] = useState<string | null>(null);
  const [hwDraftId, setHwDraftId] = useState<string | null>(null);
  const [hwNote, setHwNote] = useState('');

  // Payment cart selection state keyed by tutorId -> selected lesson IDs
  const [cartSelected, setCartSelected] = useState<Record<string, string[]>>({});
  const [cartComments, setCartComments] = useState<Record<string, string>>({});
  const [payingTutorId, setPayingTutorId] = useState<string | null>(null);
  const [copiedPhone, setCopiedPhone] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [actionErr, setActionErr] = useState<string | null>(null);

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
          Переключитесь в демо-профиль ученика, чтобы посмотреть его расписание, корзину оплат и ДЗ.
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
      await api.analytics.submitHomework(hwId, hwNote.trim() || undefined);
      setHwDraftId(null);
      setHwNote('');
      refetch();
    } finally {
      setSubmittingHwId(null);
    }
  };

  const getSelectedIds = (tutorId: string, availableIds: string[]): string[] => {
    if (cartSelected[tutorId] === undefined) {
      return availableIds;
    }
    return cartSelected[tutorId].filter((id) => availableIds.includes(id));
  };

  const toggleCartLesson = (tutorId: string, lessonId: string, availableIds: string[]) => {
    const current = getSelectedIds(tutorId, availableIds);
    const next = current.includes(lessonId)
      ? current.filter((id) => id !== lessonId)
      : [...current, lessonId];
    setCartSelected((prev) => ({ ...prev, [tutorId]: next }));
  };

  const handleSelectAllCart = (tutorId: string, availableIds: string[]) => {
    const current = getSelectedIds(tutorId, availableIds);
    setCartSelected((prev) => ({
      ...prev,
      [tutorId]: current.length === availableIds.length ? [] : availableIds,
    }));
  };

  const handleCopyPhone = async (phone: string) => {
    try {
      await navigator.clipboard.writeText(phone);
      setCopiedPhone(phone);
      setTimeout(() => setCopiedPhone(null), 2000);
    } catch {
      setCopiedPhone(phone);
    }
  };

  const handlePayBatch = async (tutorId: string, lessonIds: string[]) => {
    if (lessonIds.length === 0) return;
    setPayingTutorId(tutorId);
    setActionMsg(null);
    setActionErr(null);
    try {
      await api.finances.payCart({
        tutorId,
        lessonIds,
        comment: cartComments[tutorId]?.trim() || undefined,
      });
      setCartComments((prev) => ({ ...prev, [tutorId]: '' }));
      setCartSelected((prev) => ({ ...prev, [tutorId]: [] }));
      setActionMsg('Отметка об оплате отправлена преподавателю. После сверки уроки перейдут в статус «Оплачено».');
      refetch();
    } catch (err) {
      setActionErr(err instanceof Error ? err.message : 'Не удалось отправить оплату');
    } finally {
      setPayingTutorId(null);
    }
  };

  const handleCancelLesson = async (lessonId: string) => {
    setActionMsg(null);
    setActionErr(null);
    try {
      await api.lessons.update(lessonId, { status: 'CANCELLED' });
      setActionMsg('Запись отменена, окно в расписании освобождено.');
      refetch();
    } catch (err) {
      setActionErr(err instanceof Error ? err.message : 'Не удалось отменить занятие');
    }
  };

  const nextLesson = data.upcomingLessons[0];
  const activeHomeworks = data.homeworks.filter((h) => h.status === 'ASSIGNED');
  const otherHomeworks = data.homeworks.filter((h) => h.status !== 'ASSIGNED');
  const activeTopic = data.topics.find((t) => t.id === data.focusTopicId) ?? data.topics[0];
  const bookHref = data.student.tutorId ? `/tutors/${data.student.tutorId}` : '/tutors';

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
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
            {nextLesson
              ? `${nextLesson.topicTitle} · Преподаватель: ${nextLesson.tutorName}`
              : data.student.tutorName
                ? `Основной преподаватель: ${data.student.tutorName}`
                : 'Выберите репетитора в каталоге для подачи заявки'}
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <Link
            to={bookHref}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-[#F5B700] px-5 py-2.5 text-sm font-semibold text-[#1A1917] transition hover:bg-[#E5AB00]"
          >
            <CalendarPlus className="h-4 w-4" />
            Подать заявку на урок
          </Link>
          <Link
            to="/tutors"
            className="inline-flex shrink-0 items-center justify-center rounded-full border border-white/25 px-4 py-2.5 text-xs font-semibold text-white transition hover:border-white"
          >
            Все репетиторы
          </Link>
        </div>
      </div>

      {actionMsg && (
        <div className="rounded-2xl border border-[#12946B]/30 bg-[#EBF9F4] px-4 py-3 text-xs font-medium text-[#0E7252]">
          {actionMsg}
        </div>
      )}
      {actionErr && (
        <div className="rounded-2xl border border-[#F05A3E]/30 bg-[#FFF5F2] px-4 py-3 text-xs font-medium text-[#D94326]">
          {actionErr}
        </div>
      )}

      {/* Payment Cart + Requests & Schedule */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Корзина занятий к оплате */}
        <section className="rounded-2xl border border-[#1A1917] bg-white p-6 shadow-[4px_4px_0px_#1A1917] lg:col-span-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShoppingBag className="h-5 w-5 text-[#2554E8]" />
              <div>
                <h2 className="font-display text-base font-semibold text-[#1A1917]">Корзина занятий к оплате</h2>
                <p className="text-xs text-[#6E6960]">Выберите уроки, переведите по СБП и отметьте оплату пачкой</p>
              </div>
            </div>
            <div className="text-right font-mono text-xs">
              <p className="text-[#6E6960]">Оплачено всего: <strong className="text-[#12946B]">{formatCurrency(data.paymentSummary.totalPaid)}</strong></p>
            </div>
          </div>

          {data.paymentCart.length === 0 ? (
            <div className="rounded-2xl border border-[#12946B]/30 bg-[#EBF9F4]/60 p-4 text-xs font-medium text-[#0E7252]">
              Все проведённые занятия оплачены. Новые уроки попадут сюда после того, как репетитор отметит их проведёнными.
            </div>
          ) : (
            <div className="space-y-4">
              {data.paymentCart.map((group) => {
                const availableIds = group.unpaidLessons.map((l) => l.id);
                const selectedIds = getSelectedIds(group.tutorId, availableIds);
                const selectedTotal = group.unpaidLessons
                  .filter((l) => selectedIds.includes(l.id))
                  .reduce((s, l) => s + l.price, 0);

                return (
                  <div
                    key={group.tutorId}
                    className="space-y-3 rounded-2xl border border-[#E4DFD4] bg-[#FBF9F5] p-4"
                  >
                    <div className="flex flex-col justify-between gap-2 border-b border-[#E4DFD4] pb-3 sm:flex-row sm:items-center">
                      <div>
                        <p className="text-sm font-bold text-[#1A1917]">{group.tutorName}</p>
                        <p className="text-xs text-[#5C5850]">
                          Перевод по СБП ({group.paymentBank}):{' '}
                          <span className="font-mono font-bold text-[#1A1917]">{group.paymentPhone}</span>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopyPhone(group.paymentPhone)}
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#D8D2C5] bg-white px-3 py-1 text-xs font-semibold text-[#1A1917] hover:border-[#1A1917]"
                      >
                        {copiedPhone === group.paymentPhone ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-[#12946B]" />
                            Скопировано
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            Скопировать номер
                          </>
                        )}
                      </button>
                    </div>

                    {group.reportedAmount > 0 && (
                      <div className="rounded-xl bg-[#FEF9E7] px-3 py-2 text-xs font-medium text-[#8A5A00]">
                        На проверке у репетитора: <strong>{formatCurrency(group.reportedAmount)}</strong> ({group.reportedLessonsCount} зан.)
                      </div>
                    )}

                    {group.unpaidLessons.length > 0 && (
                      <>
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-[#5C5850]">
                            Неоплаченные уроки ({group.unpaidLessons.length}):
                          </span>
                          <button
                            type="button"
                            onClick={() => handleSelectAllCart(group.tutorId, availableIds)}
                            className="font-semibold text-[#2554E8] hover:underline"
                          >
                            {selectedIds.length === availableIds.length ? 'Снять все' : 'Выбрать все'}
                          </button>
                        </div>

                        <div className="max-h-52 space-y-1.5 overflow-y-auto pr-1">
                          {group.unpaidLessons.map((lesson) => {
                            const checked = selectedIds.includes(lesson.id);
                            return (
                              <label
                                key={lesson.id}
                                className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border px-3 py-2 text-xs transition ${
                                  checked
                                    ? 'border-[#2554E8]/50 bg-white'
                                    : 'border-[#E4DFD4] bg-white/60 opacity-75'
                                }`}
                              >
                                <div className="flex items-center gap-2.5">
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => toggleCartLesson(group.tutorId, lesson.id, availableIds)}
                                    className="h-4 w-4 accent-[#2554E8]"
                                  />
                                  <div>
                                    <p className="font-semibold text-[#1A1917]">{lesson.topicTitle}</p>
                                    <p className="text-[11px] text-[#6E6960]">
                                      {formatDateTime(lesson.startTime)} · {lesson.durationMin} мин
                                    </p>
                                  </div>
                                </div>
                                <span className="shrink-0 font-mono font-bold text-[#1A1917] tabular-nums">
                                  {formatCurrency(lesson.price)}
                                </span>
                              </label>
                            );
                          })}
                        </div>

                        <div className="space-y-2.5 border-t border-[#E4DFD4] pt-3">
                          <input
                            value={cartComments[group.tutorId] ?? ''}
                            onChange={(e) =>
                              setCartComments((prev) => ({ ...prev, [group.tutorId]: e.target.value }))
                            }
                            placeholder="Комментарий к переводу (напр. Т-Банк, имя отправителя)..."
                            className="w-full rounded-xl border border-[#D8D2C5] bg-white px-3 py-1.5 text-xs outline-none focus:border-[#2554E8]"
                          />
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs text-[#5C5850]">
                              Выбрано: <strong>{selectedIds.length}</strong> зан. на{' '}
                              <strong className="font-mono text-[#1A1917]">{formatCurrency(selectedTotal)}</strong>
                            </span>
                            <button
                              type="button"
                              disabled={selectedIds.length === 0 || payingTutorId === group.tutorId}
                              onClick={() => handlePayBatch(group.tutorId, selectedIds)}
                              className="inline-flex items-center gap-1.5 rounded-full bg-[#12946B] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#0E7A58] disabled:opacity-50"
                            >
                              <CreditCard className="h-3.5 w-3.5" />
                              {payingTutorId === group.tutorId
                                ? 'Отправляем...'
                                : `Отметить перевод ${formatCurrency(selectedTotal)}`}
                            </button>
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {data.paymentSummary.recentPayments.length > 0 && (
            <div className="mt-4 border-t border-[#EFECE4] pt-3">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#6E6960]">
                Последние переводы
              </p>
              <div className="space-y-1.5">
                {data.paymentSummary.recentPayments.slice(0, 4).map((p) => (
                  <div key={p.id} className="flex items-center justify-between text-xs">
                    <span className="text-[#5C5850]">
                      {formatShortDate(p.paidAt)} · {p.tutorName} ({p.lessonsCount} зан.)
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-semibold tabular-nums">{formatCurrency(p.amount)}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          p.status === 'PAID'
                            ? 'bg-[#EBF9F4] text-[#12946B]'
                            : p.status === 'REPORTED'
                              ? 'bg-[#FEF3C7] text-[#B45309]'
                              : p.status === 'REJECTED'
                                ? 'bg-[#FFF5F2] text-[#D94326]'
                                : 'bg-[#EFECE4] text-[#5C5850]'
                        }`}
                      >
                        {p.status === 'PAID'
                          ? 'Подтверждён'
                          : p.status === 'REPORTED'
                            ? 'На проверке'
                            : p.status === 'REJECTED'
                              ? 'Не подтверждён'
                              : 'Ожидает'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Мои заявки и расписание уроков */}
        <section className="space-y-5 rounded-2xl border border-[#E4DFD4] bg-white p-6 shadow-[0_2px_10px_rgba(26,25,23,0.04)] lg:col-span-6">
          <div>
            <h2 className="font-display text-base font-semibold text-[#1A1917]">Заявки и расписание</h2>
            <p className="text-xs text-[#6E6960]">Статус отправленных заявок и ближайшие занятия</p>
          </div>

          {data.requests.length > 0 && (
            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6E6960]">
                Мои заявки ({data.requests.length})
              </p>
              {data.requests.map((req) => (
                <div
                  key={req.id}
                  className="flex flex-col justify-between gap-2 rounded-2xl border border-[#E4DFD4] bg-[#FBF9F5] p-3.5 sm:flex-row sm:items-center"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-xs font-bold text-[#2554E8] tabular-nums">
                        {formatDateTime(req.startTime)}
                      </span>
                      {req.isOffSchedule && (
                        <span className="rounded-full bg-[#FEF3C7] px-2 py-0.5 text-[10px] font-semibold text-[#B45309]">
                          Вне графика
                        </span>
                      )}
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          req.status === 'REQUESTED'
                            ? 'bg-[#2554E8]/10 text-[#2554E8]'
                            : req.status === 'REJECTED'
                              ? 'bg-[#FFF5F2] text-[#D94326]'
                              : 'bg-[#EFECE4] text-[#6E6960]'
                        }`}
                      >
                        {req.status === 'REQUESTED'
                          ? 'Ожидает ответа'
                          : req.status === 'REJECTED'
                            ? 'Отклонена'
                            : 'Срок истёк'}
                      </span>
                    </div>
                    <p className="mt-1 text-xs font-semibold text-[#1A1917]">
                      {req.tutorName} · {req.topicTitle} ({req.durationMin} мин · {formatCurrency(req.price)})
                    </p>
                    {req.status === 'REQUESTED' && req.requestExpiresAt && (
                      <p className="mt-0.5 text-[11px] text-[#6E6960]">
                        Ответ преподавателя до: {formatDateTime(req.requestExpiresAt)}
                      </p>
                    )}
                    {req.tutorResponse && (
                      <p className="mt-0.5 text-[11px] text-[#5C5850]">Ответ: {req.tutorResponse}</p>
                    )}
                  </div>

                  {req.status === 'REQUESTED' && (
                    <button
                      type="button"
                      onClick={() => handleCancelLesson(req.id)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#D8D2C5] bg-white px-3 py-1 text-xs font-medium text-[#5C5850] hover:border-[#F05A3E] hover:text-[#D94326]"
                    >
                      <X className="h-3.5 w-3.5" />
                      Отозвать
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6E6960]">
              Предстоящие уроки ({data.upcomingLessons.length})
            </p>
            {data.upcomingLessons.length === 0 ? (
              <EmptyState title="Предстоящих уроков нет" description="Выберите удобное окно у преподавателя." />
            ) : (
              <div className="space-y-2">
                {data.upcomingLessons.map((lesson) => (
                  <div
                    key={lesson.id}
                    className="flex flex-col justify-between gap-2 rounded-2xl border border-[#E4DFD4] p-3.5 sm:flex-row sm:items-center"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-[#2554E8] tabular-nums">
                          {formatDateTime(lesson.startTime)}
                        </span>
                        <span className="text-xs font-semibold text-[#1A1917]">{lesson.tutorName}</span>
                        {lesson.isOffSchedule && (
                          <span className="rounded-full bg-[#FEF3C7] px-2 py-0.5 text-[10px] font-semibold text-[#B45309]">
                            Внеплановый
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-[#5C5850]">
                        {lesson.topicTitle} · {lesson.durationMin} мин · {formatCurrency(lesson.price)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCancelLesson(lesson.id)}
                      className="shrink-0 rounded-full border border-[#E4DFD4] px-3 py-1 text-[11px] font-medium text-[#6E6960] hover:border-[#F05A3E] hover:text-[#D94326]"
                    >
                      Отменить
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Домашние задания и Эббингауз */}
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
                  className={`space-y-2 rounded-2xl border p-4 ${
                    hw.status === 'ASSIGNED'
                      ? 'border-[#2554E8]/40 bg-[#F4F7FF]'
                      : 'border-[#E4DFD4] bg-white'
                  }`}
                >
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                    <div>
                      <p className="text-sm font-semibold text-[#1A1917]">{hw.title}</p>
                      <p className="mt-0.5 text-xs text-[#5C5850]">{hw.description}</p>
                      {hw.submissionNote && (
                        <p className="mt-1 text-xs text-[#2554E8]">Ваш ответ: {hw.submissionNote}</p>
                      )}
                      <p className="mt-1 font-mono text-[11px] text-[#8D877B]">
                        Срок: {formatShortDate(hw.dueDate)}
                      </p>
                    </div>

                    {hw.status === 'ASSIGNED' ? (
                      hwDraftId !== hw.id && (
                        <button
                          type="button"
                          onClick={() => {
                            setHwDraftId(hw.id);
                            setHwNote('');
                          }}
                          className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#2554E8] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#1D44C4]"
                        >
                          <Send className="h-3.5 w-3.5" />
                          Сдать ДЗ
                        </button>
                      )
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

                  {hw.status === 'ASSIGNED' && hwDraftId === hw.id && (
                    <div className="flex flex-col gap-2 pt-1 sm:flex-row">
                      <input
                        value={hwNote}
                        onChange={(e) => setHwNote(e.target.value)}
                        placeholder="Комментарий или ссылка на решение (необяз.)..."
                        className="flex-1 rounded-xl border border-[#D8D2C5] bg-white px-3 py-1.5 text-xs outline-none focus:border-[#2554E8]"
                      />
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          disabled={submittingHwId === hw.id}
                          onClick={() => handleSubmitHomework(hw.id)}
                          className="rounded-full bg-[#2554E8] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#1D44C4] disabled:opacity-50"
                        >
                          {submittingHwId === hw.id ? 'Отправка...' : 'Отправить'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setHwDraftId(null)}
                          className="rounded-full border border-[#D8D2C5] bg-white px-3 py-1.5 text-xs text-[#6E6960]"
                        >
                          Отмена
                        </button>
                      </div>
                    </div>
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
