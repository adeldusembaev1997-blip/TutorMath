import {
  CalendarPlus,
  Check,
  Copy,
  CreditCard,
  Heart,
  Pencil,
  ShoppingBag,
  X,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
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
import { RoleMismatchCard } from '../components/RoleMismatchCard';
import { EmptyState, ErrorState, LoadingState } from '../components/StateFeedback';
import { useAsync } from '../hooks/useAsync';
import { useAuth } from '../hooks/useAuth';
import { api } from '../services/api';
import { formatCurrency, formatDateTime, formatShortDate, pluralizeLessons } from '../utils/format';

export function StudentCabinetPage() {
  const { user, loading: authLoading } = useAuth();
  const [selectedTopicId, setSelectedTopicId] = useState<string | undefined>(undefined);

  const [editingProfile, setEditingProfile] = useState(false);
  const [profileGrade, setProfileGrade] = useState('');
  const [profileGoal, setProfileGoal] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);

  // Состояние галочек (чекбоксов) в корзине: запоминаем выбранные lesson.id отдельно для каждого репетитора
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
      <RoleMismatchCard
        expectedRole="STUDENT"
        title="Вы вошли как репетитор"
        description="Переключитесь в демо-профиль ученика, чтобы посмотреть его расписание, корзину оплат и темы."
        switchLabel="Переключиться на ученика"
        altTo="/tutor/dashboard"
        altLabel="К прогнозу репетитора"
      />
    );
  }
  if (loading) return <LoadingState label="Загружаем ваш кабинет..." />;
  if (error) return <ErrorState message={error} onRetry={refetch} />;
  if (!data) return null;

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setProfileSaving(true);
    setActionMsg(null);
    setActionErr(null);
    try {
      await api.students.updateMe({
        grade: profileGrade.trim() || undefined,
        goal: profileGoal.trim() || undefined,
      });
      setEditingProfile(false);
      setActionMsg('Данные профиля обновлены');
      refetch();
    } catch (err) {
      setActionErr(err instanceof Error ? err.message : 'Не удалось сохранить профиль');
    } finally {
      setProfileSaving(false);
    }
  };

  const handleRemoveFavorite = async (tutorId: string) => {
    try {
      await api.tutors.removeFavorite(tutorId);
      refetch();
    } catch (err) {
      setActionErr(err instanceof Error ? err.message : 'Не удалось обновить избранное');
    }
  };

  // Если ученик ещё ничего не трогал — по умолчанию отмечены все неоплаченные уроки
  const getSelectedIds = (tutorId: string, availableIds: string[]): string[] => {
    if (cartSelected[tutorId] === undefined) {
      return availableIds;
    }
    return cartSelected[tutorId].filter((id) => availableIds.includes(id));
  };

  // Включить или снять галочку у одного урока в корзине
  const toggleCartLesson = (tutorId: string, lessonId: string, availableIds: string[]) => {
    const current = getSelectedIds(tutorId, availableIds);
    const next = current.includes(lessonId)
      ? current.filter((id) => id !== lessonId)
      : [...current, lessonId];
    setCartSelected((prev) => ({ ...prev, [tutorId]: next }));
  };

  // Кнопка «Выбрать все / Снять все»
  const handleSelectAllCart = (tutorId: string, availableIds: string[]) => {
    const current = getSelectedIds(tutorId, availableIds);
    setCartSelected((prev) => ({
      ...prev,
      [tutorId]: current.length === availableIds.length ? [] : availableIds,
    }));
  };

  // Кнопка копирования телефона/карты в буфер обмена
  const handleCopyPhone = async (phone: string) => {
    try {
      await navigator.clipboard.writeText(phone);
      setCopiedPhone(phone);
      setTimeout(() => setCopiedPhone(null), 2000);
    } catch {
      setCopiedPhone(phone);
    }
  };

  // Отправка заявки «Перевод отправлен» на бэкенд (POST /api/finances/cart/pay)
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
  const activeTopic = data.topics.find((t) => t.id === data.focusTopicId) ?? data.topics[0];
  const bookHref = data.student.tutorId ? `/tutors/${data.student.tutorId}` : '/tutors';
  const favoriteTutors = data.favoriteTutors ?? [];

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <div className="flex flex-col justify-between gap-5 rounded-3xl bg-[#1A1917] p-6 text-white shadow-[5px_5px_0px_#12946B] sm:flex-row sm:items-center sm:p-7">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#F5B700]">
              {data.student.fullName} · {data.student.grade}
            </p>
            <button
              type="button"
              onClick={() => {
                setProfileGrade(data.student.grade);
                setProfileGoal(data.student.goal);
                setEditingProfile((v) => !v);
              }}
              className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 text-[11px] font-medium text-[#D8D2C5] transition hover:border-white/40 hover:text-white"
            >
              <Pencil className="h-3 w-3" />
              О себе
            </button>
          </div>
          {data.student.goal && (
            <p className="mt-1 text-xs text-[#A8A296]">Цель: {data.student.goal}</p>
          )}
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

      {editingProfile && (
        <form
          onSubmit={handleSaveProfile}
          className="grid grid-cols-1 gap-3 rounded-2xl border border-[#1A1917] bg-white p-5 shadow-[4px_4px_0px_#1A1917] sm:grid-cols-12 sm:items-end"
        >
          <div className="sm:col-span-4">
            <label className="mb-1 block text-xs font-medium text-[#5C5850]">Класс или курс</label>
            <input
              value={profileGrade}
              onChange={(e) => setProfileGrade(e.target.value)}
              placeholder="Например: 11 класс"
              className="w-full rounded-xl border border-[#D8D2C5] px-3.5 py-2 text-sm outline-none focus:border-[#2554E8]"
            />
          </div>
          <div className="sm:col-span-6">
            <label className="mb-1 block text-xs font-medium text-[#5C5850]">Цель обучения</label>
            <input
              value={profileGoal}
              onChange={(e) => setProfileGoal(e.target.value)}
              placeholder="Например: ЕГЭ 85+ баллов по математике"
              className="w-full rounded-xl border border-[#D8D2C5] px-3.5 py-2 text-sm outline-none focus:border-[#2554E8]"
            />
          </div>
          <div className="flex gap-2 sm:col-span-2 sm:justify-end">
            <button
              type="submit"
              disabled={profileSaving}
              className="rounded-full bg-[#2554E8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D44C4] disabled:opacity-50"
            >
              {profileSaving ? '...' : 'Сохранить'}
            </button>
            <button
              type="button"
              onClick={() => setEditingProfile(false)}
              className="rounded-full border border-[#D8D2C5] px-3 py-2 text-xs text-[#6E6960]"
            >
              Отмена
            </button>
          </div>
        </form>
      )}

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
                <p className="text-xs text-[#6E6960]">Выберите уроки, переведите по реквизитам и подтвердите отправку</p>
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
                          Реквизиты для перевода ({group.paymentBank}):{' '}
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
                            Скопировать реквизиты
                          </>
                        )}
                      </button>
                    </div>

                    {group.reportedAmount > 0 && (
                      <div className="rounded-xl bg-[#FEF9E7] px-3 py-2 text-xs font-medium text-[#8A5A00]">
                        На проверке у репетитора: <strong>{formatCurrency(group.reportedAmount)}</strong> (
                        {pluralizeLessons(group.reportedLessonsCount)})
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

                        {/* Список уроков с чекбоксами — тут можно выбрать какие именно уроки оплатить */}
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
                                  {/* Вот сам чекбокс (галочка) конкретного урока в корзине */}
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
                              Выбрано: <strong>{pluralizeLessons(selectedIds.length)}</strong> на{' '}
                              <strong className="font-mono text-[#1A1917]">{formatCurrency(selectedTotal)}</strong>
                            </span>
                            {/* Главная зелёная кнопка оплаты выбранных уроков */}
                            <button
                              type="button"
                              disabled={selectedIds.length === 0 || payingTutorId === group.tutorId}
                              onClick={() => handlePayBatch(group.tutorId, selectedIds)}
                              className="inline-flex items-center gap-1.5 rounded-full bg-[#12946B] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#0E7A58] disabled:opacity-50"
                            >
                              <CreditCard className="h-3.5 w-3.5" />
                              {payingTutorId === group.tutorId
                                ? 'Отправляем...'
                                : `Перевод отправлен (${formatCurrency(selectedTotal)})`}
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
                      {formatShortDate(p.paidAt)} · {p.tutorName} ({pluralizeLessons(p.lessonsCount)})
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

      {/* Избранные репетиторы и Эббингауз */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-[#E4DFD4] bg-white p-6 shadow-[0_2px_10px_rgba(26,25,23,0.04)] lg:col-span-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-[#1A1917]">Избранные репетиторы</h2>
            <Link to="/tutors" className="text-xs font-semibold text-[#2554E8] hover:underline">
              В каталог
            </Link>
          </div>

          {favoriteTutors.length === 0 ? (
            <EmptyState
              title="Пока нет избранных репетиторов"
              description="Нажмите на сердечко в каталоге или профиле преподавателя, чтобы быстро возвращаться к нему."
              action={
                <Link
                  to="/tutors"
                  className="inline-flex items-center rounded-full bg-[#2554E8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D44C4]"
                >
                  Выбрать репетитора
                </Link>
              }
            />
          ) : (
            <div className="space-y-3">
              {favoriteTutors.map((t) => (
                <div
                  key={t.id}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-[#E4DFD4] bg-[#FBF9F5] p-4 sm:flex-row sm:items-center"
                >
                  <div>
                    <p className="text-sm font-bold text-[#1A1917]">{t.fullName}</p>
                    <p className="mt-0.5 text-xs text-[#6E6960]">
                      {t.subjects.join(', ')} · {formatCurrency(t.hourlyRate)} / 60 мин
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Link
                      to={`/tutors/${t.id}`}
                      className="rounded-full bg-[#2554E8] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#1D44C4]"
                    >
                      Записаться
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleRemoveFavorite(t.id)}
                      title="Убрать из избранного"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#F05A3E]/40 bg-[#FFF5F2] text-[#D94326] transition hover:bg-[#FFE4DC]"
                    >
                      <Heart className="h-4 w-4 fill-current" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-[#E4DFD4] bg-white p-6 shadow-[0_2px_10px_rgba(26,25,23,0.04)] lg:col-span-6">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-[#1A1917]">
                Память по предметам (Эббингауз)
              </h2>
              <p className="mt-0.5 text-xs text-[#6E6960]">Выберите предмет, чтобы увидеть кривую памяти</p>
            </div>
            {isFetching && <span className="text-[11px] font-medium text-[#2554E8]">Обновление...</span>}
          </div>

          <div className="mb-3 flex max-h-36 flex-wrap gap-2 overflow-y-auto pr-1">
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
