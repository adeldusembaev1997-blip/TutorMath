import {
  CalendarPlus,
  Check,
  Clock,
  Settings2,
  X,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { AuthPromptCard } from '../components/AuthPromptCard';
import { EmptyState, ErrorState, LoadingState } from '../components/StateFeedback';
import { TutorScheduleSettingsPanel } from '../components/TutorScheduleSettingsPanel';
import { useAsync } from '../hooks/useAsync';
import { useAuth } from '../hooks/useAuth';
import { api } from '../services/api';
import {
  BILLING_STATUS_META,
  formatCurrency,
  formatDateTime,
  getFutureDateMsk,
  LESSON_STATUS_META,
} from '../utils/format';

export function TutorSchedulePage() {
  const { user, loading: authLoading } = useAuth();
  const [filter, setFilter] = useState<'ALL' | 'REQUESTED' | 'SCHEDULED' | 'COMPLETED'>('SCHEDULED');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  // Create lesson state
  const [studentId, setStudentId] = useState('');
  const [subject, setSubject] = useState('Математика (ЕГЭ)');
  const [topicTitle, setTopicTitle] = useState('');
  const [dateStr, setDateStr] = useState(() => getFutureDateMsk(2));
  const [hourVal, setHourVal] = useState(16);
  const [durationMin, setDurationMin] = useState(60);
  const [customPrice, setCustomPrice] = useState<string | null>(null);

  // Feedback & inline completion / request response
  const [formMsg, setFormMsg] = useState<string | null>(null);
  const [formErr, setFormErr] = useState<string | null>(null);
  const [completingId, setCompletingId] = useState<string | null>(null);
  const [scoreVal, setScoreVal] = useState(88);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const lessonsQuery = useAsync(async () => (user ? api.lessons.list() : []), [user?.id]);
  const studentsQuery = useAsync(
    async () => (user?.role === 'TUTOR' ? api.students.list() : []),
    [user?.id, user?.role],
  );
  const settingsQuery = useAsync(
    async () => (user?.role === 'TUTOR' ? api.tutors.meSettings() : null),
    [user?.id, user?.role],
  );
  const daySlotsQuery = useAsync(
    async () =>
      user?.role === 'TUTOR' && user.tutorProfileId && showCreateForm
        ? api.tutors.slots(user.tutorProfileId, dateStr)
        : null,
    [user?.tutorProfileId, dateStr, showCreateForm],
  );

  if (authLoading) return <LoadingState />;
  if (!user) return <AuthPromptCard preferredRole="TUTOR" title="Расписание доступно после входа" />;

  const hourlyRate = settingsQuery.data?.hourlyRate ?? 2000;
  const autoPrice = Math.round((hourlyRate * durationMin) / 60);
  const displayedPrice = customPrice ?? String(autoPrice);

  // Главный обработчик смены статуса урока (одобрить, отклонить, отменить или провести — после проведения урок улетает в корзину к оплате)
  const handleStatusChange = async (id: string, status: 'SCHEDULED' | 'COMPLETED' | 'CANCELLED' | 'REJECTED') => {
    setFormMsg(null);
    setFormErr(null);
    try {
      await api.lessons.update(id, {
        status,
        score: status === 'COMPLETED' ? scoreVal : undefined,
        tutorResponse: status === 'REJECTED' && rejectReason.trim() ? rejectReason.trim() : undefined,
      });
      setCompletingId(null);
      setRejectingId(null);
      setRejectReason('');
      setFormMsg(
        status === 'COMPLETED'
          ? 'Урок проведён и добавлен в корзину к оплате ученика'
          : status === 'SCHEDULED'
            ? 'Заявка одобрена — урок добавлен в расписание'
            : status === 'REJECTED'
              ? 'Заявка отклонена, слот освобождён'
              : 'Занятие отменено',
      );
      lessonsQuery.refetch();
      daySlotsQuery.refetch();
    } catch (err) {
      setFormErr(err instanceof Error ? err.message : 'Ошибка обновления статуса');
    }
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setFormMsg(null);
    setFormErr(null);
    const chosenStudent = studentId || studentsQuery.data?.[0]?.id;
    if (!chosenStudent) {
      setFormErr('Сначала добавьте хотя бы одного ученика');
      return;
    }
    const parsedPrice = displayedPrice.trim() === '' ? undefined : Math.max(0, Number(displayedPrice));
    const startIso = new Date(`${dateStr}T${String(hourVal).padStart(2, '0')}:00:00+03:00`).toISOString();

    try {
      await api.lessons.create({
        studentId: chosenStudent,
        subject,
        topicTitle,
        startTime: startIso,
        durationMin,
        price: parsedPrice !== undefined && !Number.isNaN(parsedPrice) ? parsedPrice : undefined,
      });
      setTopicTitle('');
      setCustomPrice(null);
      setShowCreateForm(false);
      setFormMsg('Занятие добавлено в расписание');
      lessonsQuery.refetch();
      daySlotsQuery.refetch();
    } catch (err) {
      setFormErr(err instanceof Error ? err.message : 'Ошибка создания урока');
    }
  };

  const allLessons = lessonsQuery.data ?? [];
  const requestedLessons = allLessons.filter((l) => l.status === 'REQUESTED');
  const lessons = allLessons.filter((l) => (filter === 'ALL' ? true : l.status === filter));

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#1A1917]">Расписание и график</h1>
          <p className="mt-0.5 text-xs text-[#6E6960]">
            Рабочие окна, входящие заявки учеников и ручное назначение уроков
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap gap-1 rounded-full border border-[#E4DFD4] bg-white p-1">
            {(['REQUESTED', 'SCHEDULED', 'COMPLETED', 'ALL'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                  filter === tab ? 'bg-[#1A1917] text-white' : 'text-[#5C5850] hover:text-[#1A1917]'
                }`}
              >
                {tab === 'REQUESTED'
                  ? 'Заявки'
                  : tab === 'SCHEDULED'
                    ? 'Предстоящие'
                    : tab === 'COMPLETED'
                      ? 'Проведённые'
                      : 'Все'}
                {tab === 'REQUESTED' && requestedLessons.length > 0 && (
                  <span className="rounded-full bg-[#F05A3E] px-1.5 py-0.2 text-[10px] font-bold text-white">
                    {requestedLessons.length}
                  </span>
                )}
              </button>
            ))}
          </div>

          {user.role === 'TUTOR' && (
            <>
              <button
                type="button"
                onClick={() => {
                  setShowSettings((v) => !v);
                  setShowCreateForm(false);
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#1A1917] bg-white px-4 py-2 text-xs font-semibold text-[#1A1917] transition hover:bg-[#FBF9F5]"
              >
                <Settings2 className="h-4 w-4" />
                {showSettings ? 'Закрыть график' : 'Мой график и телефон'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowCreateForm((v) => !v);
                  setCustomPrice(null);
                  setShowSettings(false);
                }}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#2554E8] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#1D44C4]"
              >
                <CalendarPlus className="h-4 w-4" />
                {showCreateForm ? 'Скрыть форму' : 'Назначить урок'}
              </button>
            </>
          )}
        </div>
      </div>

      {formMsg && (
        <p className="rounded-xl border border-[#12946B]/30 bg-[#EBF9F4] px-4 py-2.5 text-xs font-medium text-[#0E7252]">
          {formMsg}
        </p>
      )}
      {formErr && (
        <p className="rounded-xl border border-[#F05A3E]/30 bg-[#FFF5F2] px-4 py-2.5 text-xs font-medium text-[#D94326]">
          {formErr}
        </p>
      )}

      {user.role === 'TUTOR' && showSettings && settingsQuery.data && (
        <TutorScheduleSettingsPanel
          initialSettings={settingsQuery.data}
          onSaved={() => {
            setFormMsg('График, окна и реквизиты СБП сохранены');
            setFormErr(null);
            setShowSettings(false);
            settingsQuery.refetch();
            daySlotsQuery.refetch();
          }}
          onCancel={() => setShowSettings(false)}
          onError={(msg) => setFormErr(msg)}
        />
      )}

      {user.role === 'TUTOR' && requestedLessons.length > 0 && (
        <section className="space-y-3 rounded-2xl border border-[#F5B700] bg-[#FFFDF5] p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-bold text-[#1A1917]">
              Входящие заявки на подтверждение ({requestedLessons.length})
            </h2>
            <span className="text-xs text-[#8A5A00]">Неотвеченные заявки автоматически сгорают после срока</span>
          </div>
          <div className="space-y-2.5">
            {requestedLessons.map((req) => (
              <div
                key={req.id}
                className="flex flex-col justify-between gap-3 rounded-2xl border border-[#E4DFD4] bg-white p-4 sm:flex-row sm:items-center"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-[#2554E8] tabular-nums">
                      {formatDateTime(req.startTime)}
                    </span>
                    <span className="text-sm font-bold text-[#1A1917]">{req.studentName}</span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        req.isOffSchedule
                          ? 'bg-[#FEF3C7] text-[#B45309]'
                          : 'bg-[#2554E8]/10 text-[#2554E8]'
                      }`}
                    >
                      {req.isOffSchedule ? 'Вне графика (внеплановый)' : 'По графику'}
                    </span>
                  </div>
                  <p className="text-xs text-[#5C5850]">
                    {req.subject} · {req.topicTitle} · {req.durationMin} мин ·{' '}
                    <strong className="font-mono text-[#1A1917]">{formatCurrency(req.price)}</strong>
                  </p>
                  {req.studentComment && (
                    <p className="rounded-lg bg-[#FBF9F5] px-2.5 py-1 text-xs text-[#1A1917]">
                      Комментарий ученика: «{req.studentComment}»
                    </p>
                  )}
                  {req.requestExpiresAt && (
                    <p className="text-[11px] text-[#8A5A00]">
                      Ответить до: {formatDateTime(req.requestExpiresAt)}
                    </p>
                  )}
                </div>

                {rejectingId === req.id ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                      placeholder="Причина / другое время..."
                      className="rounded-xl border border-[#D8D2C5] px-3 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => handleStatusChange(req.id, 'REJECTED')}
                      className="rounded-full bg-[#F05A3E] px-3.5 py-1.5 text-xs font-semibold text-white"
                    >
                      Отклонить
                    </button>
                    <button
                      type="button"
                      onClick={() => setRejectingId(null)}
                      className="text-xs text-[#6E6960]"
                    >
                      Отмена
                    </button>
                  </div>
                ) : (
                  <div className="flex shrink-0 gap-2">
                    <button
                      type="button"
                      onClick={() => handleStatusChange(req.id, 'SCHEDULED')}
                      className="inline-flex items-center gap-1 rounded-full bg-[#12946B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0E7A58]"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Одобрить
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRejectingId(req.id);
                        setRejectReason('');
                      }}
                      className="inline-flex items-center gap-1 rounded-full border border-[#F05A3E]/50 bg-[#FFF5F2] px-4 py-2 text-xs font-semibold text-[#D94326] hover:bg-[#FFE4DC]"
                    >
                      <X className="h-3.5 w-3.5" />
                      Отклонить
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {user.role === 'TUTOR' && showCreateForm && (
        <form
          onSubmit={handleCreate}
          className="space-y-4 rounded-2xl border border-[#1A1917] bg-white p-5 shadow-[4px_4px_0px_#1A1917]"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#6E6960]">Ученик</label>
              <select
                value={studentId || studentsQuery.data?.[0]?.id || ''}
                onChange={(e) => setStudentId(e.target.value)}
                className="w-full rounded-xl border border-[#D8D2C5] bg-[#FBF9F5] px-3 py-2 text-sm"
              >
                {(studentsQuery.data ?? []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#6E6960]">Предмет</label>
              <input
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Предмет"
                className="w-full rounded-xl border border-[#D8D2C5] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#6E6960]">Тема урока</label>
              <input
                required
                value={topicTitle}
                onChange={(e) => setTopicTitle(e.target.value)}
                placeholder="Тема занятия..."
                className="w-full rounded-xl border border-[#D8D2C5] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#6E6960]">Дата и час</label>
              <div className="flex gap-2">
                <input
                  type="date"
                  value={dateStr}
                  onChange={(e) => setDateStr(e.target.value)}
                  className="min-w-0 flex-1 rounded-xl border border-[#D8D2C5] px-3 py-2 font-mono text-xs"
                />
                <input
                  type="number"
                  min={7}
                  max={22}
                  value={hourVal}
                  onChange={(e) => setHourVal(Number(e.target.value))}
                  aria-label="Час начала"
                  className="w-20 shrink-0 rounded-xl border border-[#D8D2C5] px-2 py-2 text-center font-mono text-xs"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#6E6960]">Длительность</label>
              <select
                value={durationMin}
                onChange={(e) => setDurationMin(Number(e.target.value))}
                className="w-full rounded-xl border border-[#D8D2C5] bg-white px-3 py-2 text-sm"
              >
                <option value={45}>45 мин</option>
                <option value={60}>60 мин</option>
                <option value={90}>90 мин</option>
                <option value={120}>120 мин</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#6E6960]">Цена (₽, 0 = пробный)</label>
              <input
                type="number"
                min={0}
                step={50}
                value={displayedPrice}
                onChange={(e) => setCustomPrice(e.target.value)}
                placeholder={String(autoPrice)}
                className="w-full rounded-xl border border-[#D8D2C5] px-3 py-2 font-mono text-sm"
              />
            </div>
          </div>

          {daySlotsQuery.data && (
            <div className="rounded-xl border border-[#E4DFD4] bg-[#FBF9F5] p-3">
              <p className="mb-2 text-[11px] font-semibold text-[#5C5850]">
                Свободные окна на {dateStr} (нажмите на час для подстановки):
              </p>
              <div className="flex flex-wrap gap-1.5">
                {daySlotsQuery.data.slots.length === 0 ? (
                  <span className="text-xs text-[#6E6960]">Выходной по графику</span>
                ) : (
                  daySlotsQuery.data.slots.map((s) => (
                    <button
                      key={s.hour}
                      type="button"
                      disabled={!s.isAvailable}
                      onClick={() => setHourVal(s.hour)}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-mono text-xs transition ${
                        !s.isAvailable
                          ? 'cursor-not-allowed border-[#EFECE4] bg-white text-[#A8A296] line-through'
                          : hourVal === s.hour
                            ? 'border-[#1A1917] bg-[#2554E8] font-bold text-white'
                            : s.isRecommended
                              ? 'border-[#12946B]/50 bg-[#EBF9F4] font-semibold text-[#0E7252]'
                              : 'border-[#D8D2C5] bg-white text-[#1A1917]'
                      }`}
                    >
                      <Clock className="h-3 w-3" />
                      {s.timeLabel}
                    </button>
                  ))
                )}
              </div>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              className="rounded-full bg-[#2554E8] px-6 py-2 text-sm font-semibold text-white hover:bg-[#1D44C4]"
            >
              Создать урок
            </button>
          </div>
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
                  <th className="px-4 py-3 font-semibold">Тема и длит.</th>
                  <th className="px-4 py-3 font-semibold">Цена / Оплата</th>
                  <th className="px-4 py-3 font-semibold">Статус</th>
                  <th className="px-4 py-3 text-right font-semibold">Действия</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE4]">
                {lessons.map((lesson) => {
                  const billing = BILLING_STATUS_META[lesson.billingStatus] ?? BILLING_STATUS_META.NOT_REQUIRED;
                  const statusMeta = LESSON_STATUS_META[lesson.status] ?? LESSON_STATUS_META.CANCELLED;
                  return (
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
                        <p className="text-xs text-[#6E6960]">
                          {lesson.subject} · {lesson.durationMin} мин
                          {lesson.isOffSchedule && ' · Вне графика'}
                        </p>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <p className="font-mono text-xs font-bold tabular-nums">{formatCurrency(lesson.price)}</p>
                        {lesson.status === 'COMPLETED' && (
                          <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${billing.cls}`}>
                            {billing.label}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusMeta.cls}`}>
                          {lesson.status === 'COMPLETED' && lesson.score
                            ? `${statusMeta.label} · ${lesson.score}%`
                            : statusMeta.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {lesson.status === 'SCHEDULED' && (
                          completingId === lesson.id ? (
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <input
                                type="number"
                                min={0}
                                max={100}
                                value={scoreVal}
                                onChange={(e) => setScoreVal(Number(e.target.value))}
                                title="Оценка усвоения (%)"
                                className="w-14 rounded-lg border border-[#D8D2C5] px-1.5 py-1 text-center font-mono text-xs tabular-nums"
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
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
