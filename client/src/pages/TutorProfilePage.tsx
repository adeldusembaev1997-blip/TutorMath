import { AlertCircle, ArrowRight, CalendarCheck, CheckCircle2, Clock, Heart, Sparkles } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { EmptyState, ErrorState, LoadingState } from '../components/StateFeedback';
import { useAsync } from '../hooks/useAsync';
import { useAuth } from '../hooks/useAuth';
import { api } from '../services/api';
import { formatCurrency, formatDateTime, getFutureDateMsk } from '../utils/format';

export function TutorProfilePage() {
  const { id = '' } = useParams();
  const { user, demoLogin } = useAuth();

  const [selectedDate, setSelectedDate] = useState(() => getFutureDateMsk(0));
  const [selectedHour, setSelectedHour] = useState<number | null>(null);
  const [selectedOffSchedule, setSelectedOffSchedule] = useState(false);
  const [showOffSchedule, setShowOffSchedule] = useState(false);
  const [durationMin, setDurationMin] = useState(60);
  const [subject, setSubject] = useState('');
  const [studentComment, setStudentComment] = useState('');
  const [isFavorite, setIsFavorite] = useState(false);
  const [bookingMsg, setBookingMsg] = useState<string | null>(null);
  const [expiresAtMsg, setExpiresAtMsg] = useState<string | null>(null);
  const [bookingErr, setBookingErr] = useState<string | null>(null);
  const [bookingLoading, setBookingLoading] = useState(false);

  const tutorQuery = useAsync(() => api.tutors.get(id), [id]);
  const slotsQuery = useAsync(() => api.tutors.slots(id, selectedDate), [id, selectedDate]);

  useEffect(() => {
    if (user?.role !== 'STUDENT' || !id) return;
    let active = true;
    api.tutors.favoriteIds().then((res) => {
      if (active) setIsFavorite(Array.isArray(res) && res.includes(id));
    }).catch(() => {});
    return () => {
      active = false;
    };
  }, [user?.role, id]);

  const toggleFavorite = async () => {
    if (user?.role !== 'STUDENT' || !id) return;
    const next = !isFavorite;
    setIsFavorite(next);
    try {
      if (next) {
        await api.tutors.addFavorite(id);
      } else {
        await api.tutors.removeFavorite(id);
      }
    } catch {
      setIsFavorite(!next);
    }
  };

  const handleSelectHour = (hour: number, isOff: boolean) => {
    setSelectedHour(hour);
    setSelectedOffSchedule(isOff);
    setBookingMsg(null);
    setBookingErr(null);
  };

  const slotData = slotsQuery.data;

  // Проверка на фронтенде: не наложится ли урок (например 90/120 мин) на уже занятый следующий час
  let durationBlockedError: string | null = null;
  let durationTurnsOffSchedule = false;
  if (selectedHour !== null && slotData) {
    const neededHours = Math.ceil(durationMin / 60);
    const openHourSet = new Set(slotData.slots.filter((s) => s.isAvailable).map((s) => s.hour));
    const bookedSet = new Set(slotData.bookedHours);
    for (let offset = 0; offset < neededHours; offset++) {
      const h = selectedHour + offset;
      if (bookedSet.has(h)) {
        durationBlockedError = `При длительности ${durationMin} мин занятие наложится на уже занятый час (${String(h).padStart(2, '0')}:00).`;
        break;
      }
      if (!selectedOffSchedule && !openHourSet.has(h)) {
        durationTurnsOffSchedule = true;
      }
    }
    if (!durationBlockedError && durationTurnsOffSchedule && !slotData.allowOffScheduleRequests) {
      durationBlockedError = `Длительность ${durationMin} мин выходит за рамки рабочего графика преподавателя.`;
    }
  }

  const effectiveOffSchedule = selectedOffSchedule || durationTurnsOffSchedule;

  // Отправка заявки на запись (POST /api/tutors/:id/book)
  const handleBook = async (e: FormEvent) => {
    e.preventDefault();
    if (selectedHour === null || !user || user.role !== 'STUDENT' || durationBlockedError) return;
    setBookingLoading(true);
    setBookingMsg(null);
    setExpiresAtMsg(null);
    setBookingErr(null);
    try {
      const created = await api.tutors.book(id, {
        date: selectedDate,
        hour: selectedHour,
        durationMin,
        subject: subject || tutorQuery.data?.subjects[0] || 'Математика',
        studentComment: studentComment.trim() || undefined,
      });
      setBookingMsg(
        effectiveOffSchedule
          ? `Внеплановая заявка на ${selectedDate} в ${String(selectedHour).padStart(2, '0')}:00 отправлена репетитору`
          : `Заявка на ${selectedDate} в ${String(selectedHour).padStart(2, '0')}:00 отправлена репетитору`,
      );
      if (created.requestExpiresAt) {
        setExpiresAtMsg(formatDateTime(created.requestExpiresAt));
      }
      setSelectedHour(null);
      setStudentComment('');
      slotsQuery.refetch();
    } catch (err) {
      setBookingErr(err instanceof Error ? err.message : 'Ошибка отправки заявки');
    } finally {
      setBookingLoading(false);
    }
  };

  if (tutorQuery.loading) return <LoadingState label="Загружаем профиль преподавателя..." />;
  if (tutorQuery.error) return <ErrorState message={tutorQuery.error} onRetry={tutorQuery.refetch} />;
  if (!tutorQuery.data) return <EmptyState title="Репетитор не найден" description="Проверьте ссылку." />;

  const tutor = tutorQuery.data;
  const estimatedPrice = Math.round((tutor.hourlyRate * durationMin) / 60);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 rounded-3xl bg-[#1A1917] p-6 text-white shadow-[5px_5px_0px_#2554E8] sm:flex-row sm:items-center sm:p-8">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-xl font-bold sm:text-2xl">{tutor.fullName}</h1>
            <span className="inline-flex items-center rounded-full bg-white/15 px-3 py-0.5 text-xs font-semibold text-[#F5B700]">
              {tutor.experienceYears > 0 ? `Стаж ${tutor.experienceYears} л.` : 'Начинающий преподаватель'}
            </span>
            {user?.role === 'STUDENT' && (
              <button
                type="button"
                onClick={toggleFavorite}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition ${
                  isFavorite
                    ? 'border-[#F05A3E]/60 bg-[#F05A3E]/20 text-[#FFB4A4]'
                    : 'border-white/20 bg-white/10 text-white hover:bg-white/20'
                }`}
              >
                <Heart className={`h-3.5 w-3.5 ${isFavorite ? 'fill-current' : ''}`} />
                {isFavorite ? 'В избранном' : 'В избранное'}
              </button>
            )}
          </div>
          <p className="mt-2 max-w-2xl text-sm text-[#D8D2C5]">{tutor.bio}</p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {tutor.subjects.map((sub) => (
              <span
                key={sub}
                className="rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-medium text-white"
              >
                {sub}
              </span>
            ))}
          </div>
        </div>

        <div className="shrink-0 rounded-2xl border border-white/15 bg-white/10 px-5 py-3.5 sm:text-right">
          <p className="text-[11px] uppercase tracking-wider text-[#D8D2C5]">Стоимость урока</p>
          <p className="mt-0.5 font-mono text-2xl font-bold text-[#F5B700] tabular-nums">
            {formatCurrency(tutor.hourlyRate)}
          </p>
          <p className="text-xs text-[#D8D2C5]">за 60 мин · {tutor.paymentBank}</p>
        </div>
      </div>

      <div className="space-y-5 rounded-2xl border border-[#E4DFD4] bg-white p-6 shadow-[0_2px_10px_rgba(26,25,23,0.04)]">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-display text-base font-semibold text-[#1A1917]">
              Подача заявки на урок
            </h2>
            <p className="mt-0.5 text-xs text-[#6E6960]">
              {slotData
                ? slotData.isWorkingDay
                  ? `Рабочее время в этот день: ${String(slotData.windowStart).padStart(2, '0')}:00–${String(slotData.windowEnd).padStart(2, '0')}:00. Заявку подтверждает преподаватель.`
                  : 'В этот день по основному графику выходной, но можно предложить внеплановое время.'
                : 'Выберите дату и удобное окно'}
            </p>
          </div>
          <input
            type="date"
            value={selectedDate}
            min={getFutureDateMsk(0)}
            onChange={(e) => {
              setSelectedDate(e.target.value);
              setSelectedHour(null);
            }}
            className="rounded-full border border-[#D8D2C5] bg-[#FBF9F5] px-4 py-1.5 font-mono text-sm outline-none focus:border-[#2554E8]"
          />
        </div>

        {slotsQuery.loading && <LoadingState label="Загружаем свободные окна..." />}
        {slotsQuery.error && <ErrorState message={slotsQuery.error} onRetry={slotsQuery.refetch} />}
        {!slotsQuery.loading && !slotsQuery.error && slotData && (
          <div className="space-y-4">
            {slotData.slots.length === 0 ? (
              <div className="rounded-2xl border border-[#E4DFD4] bg-[#FBF9F5] p-4 text-xs text-[#6E6960]">
                На выбранную дату открытых окон в графике нет (выходной или все слоты заблокированы).
              </div>
            ) : (
              // Сетка слотов дня: зелёные с искрой — это слоты с лучшим скорингом («Оптимально»)
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 md:grid-cols-5">
                {slotData.slots.map((slot) => {
                  const isSelected = selectedHour === slot.hour && !selectedOffSchedule;
                  const isPendingSlot = slotData.requestedHours.includes(slot.hour);
                  return (
                    <button
                      key={slot.hour}
                      type="button"
                      disabled={!slot.isAvailable}
                      onClick={() => handleSelectHour(slot.hour, false)}
                      className={`flex flex-col justify-between rounded-xl border px-3.5 py-2.5 text-left transition ${
                        !slot.isAvailable
                          ? 'cursor-not-allowed border-[#EFECE4] bg-[#FBF9F5] text-[#A8A296]'
                          : isSelected
                            ? 'border-[#1A1917] bg-[#2554E8] text-white shadow-[3px_3px_0px_#1A1917]'
                            : slot.isRecommended
                              ? 'border-[#12946B]/50 bg-[#EBF9F4]/40 hover:border-[#1A1917]'
                              : 'border-[#E4DFD4] bg-white hover:border-[#1A1917]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="inline-flex items-center gap-1.5 font-mono text-sm font-bold tabular-nums">
                          <Clock className="h-3.5 w-3.5" />
                          {slot.timeLabel}
                        </span>
                        {slot.isAvailable && slot.isRecommended && (
                          <Sparkles
                            className={`h-3.5 w-3.5 ${isSelected ? 'text-[#F5B700]' : 'text-[#12946B]'}`}
                          />
                        )}
                      </div>
                      <span
                        className={`mt-1 text-[11px] font-medium ${
                          isSelected
                            ? 'text-white/90'
                            : !slot.isAvailable
                              ? 'text-[#A8A296]'
                              : slot.isRecommended
                                ? 'text-[#0E7252]'
                                : 'text-[#6E6960]'
                        }`}
                      >
                        {!slot.isAvailable
                          ? isPendingSlot
                            ? 'Есть заявка'
                            : 'Занято'
                          : slot.isRecommended
                            ? 'Оптимально'
                            : 'Свободно'}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Кнопка и блок для внеплановой заявки вне основного графика репетитора */}
            {slotData.allowOffScheduleRequests && (
              <div className="border-t border-[#EFECE4] pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setShowOffSchedule((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#F5B700] bg-[#FEF9E7] px-4 py-1.5 text-xs font-semibold text-[#1A1917] transition hover:bg-[#FDEFB2]"
                  >
                    <CalendarCheck className="h-3.5 w-3.5 text-[#D97706]" />
                    {showOffSchedule ? 'Скрыть внеплановые часы' : 'Нужно другое время? Предложить вне графика'}
                  </button>
                  <span className="text-[11px] text-[#6E6960]">
                    Репетитор может одобрить, если освободится, или отклонить
                  </span>
                </div>

                {showOffSchedule && (
                  <div className="mt-3 space-y-3 rounded-2xl border border-[#F5B700]/60 bg-[#FFFDF5] p-4">
                    <p className="flex items-start gap-2 text-xs text-[#8A5A00]">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706]" />
                      Это время вне основного графика преподавателя. Заявка отправится как внеплановая.
                    </p>
                    {slotData.offScheduleHours.length === 0 ? (
                      <p className="text-xs text-[#6E6960]">Все свободные часы на этот день уже в основном графике.</p>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {slotData.offScheduleHours.map((h) => {
                          const isSelected = selectedHour === h && selectedOffSchedule;
                          return (
                            <button
                              key={h}
                              type="button"
                              onClick={() => handleSelectHour(h, true)}
                              className={`rounded-xl border px-3 py-2 font-mono text-xs font-bold tabular-nums transition ${
                                isSelected
                                  ? 'border-[#1A1917] bg-[#F5B700] text-[#1A1917] shadow-[2px_2px_0px_#1A1917]'
                                  : 'border-[#E4DFD4] bg-white text-[#1A1917] hover:border-[#1A1917]'
                              }`}
                            >
                              {String(h).padStart(2, '0')}:00
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {selectedHour !== null && (
          <form onSubmit={handleBook} className="space-y-4 rounded-2xl border border-[#1A1917] bg-[#FBF9F5] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-semibold text-[#1A1917]">
                  Заявка на {selectedDate} в {String(selectedHour).padStart(2, '0')}:00
                </p>
                {effectiveOffSchedule && (
                  <span className="rounded-full bg-[#FEF3C7] px-2.5 py-0.5 text-[11px] font-semibold text-[#B45309]">
                    Вне графика
                  </span>
                )}
              </div>
              <span className="font-mono text-sm font-bold text-[#2554E8] tabular-nums">
                {formatCurrency(estimatedPrice)}
              </span>
            </div>

            {!user || user.role !== 'STUDENT' ? (
              <div className="flex flex-col justify-between gap-3 rounded-xl border border-[#D8D2C5] bg-white p-4 sm:flex-row sm:items-center">
                <p className="text-xs text-[#5C5850]">
                  {user?.role === 'TUTOR'
                    ? 'Вы вошли как репетитор. Чтобы подать заявку от лица ученика, переключитесь на профиль ученика.'
                    : 'Чтобы отправить заявку преподавателю и отслеживать её статус, войдите как ученик.'}
                </p>
                <div className="flex shrink-0 gap-2">
                  <button
                    type="button"
                    onClick={() => demoLogin('STUDENT')}
                    className="rounded-full bg-[#12946B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0E7A58]"
                  >
                    Демо-ученик
                  </button>
                  <Link
                    to="/auth"
                    className="rounded-full border border-[#1A1917] px-4 py-2 text-xs font-semibold text-[#1A1917]"
                  >
                    Войти / Регистрация
                  </Link>
                </div>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-[#6E6960]">Предмет</label>
                    <select
                      value={subject || tutor.subjects[0]}
                      onChange={(e) => setSubject(e.target.value)}
                      className="w-full rounded-xl border border-[#D8D2C5] bg-white px-3.5 py-2 text-sm outline-none focus:border-[#2554E8]"
                    >
                      {tutor.subjects.map((sub) => (
                        <option key={sub} value={sub}>
                          {sub}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-[#6E6960]">Длительность</label>
                    <select
                      value={durationMin}
                      onChange={(e) => setDurationMin(Number(e.target.value))}
                      className="w-full rounded-xl border border-[#D8D2C5] bg-white px-3.5 py-2 text-sm outline-none focus:border-[#2554E8]"
                    >
                      <option value={45}>45 минут</option>
                      <option value={60}>60 минут</option>
                      <option value={90}>90 минут</option>
                      <option value={120}>120 минут</option>
                    </select>
                  </div>
                </div>

                {durationBlockedError && (
                  <p className="rounded-xl border border-[#F05A3E]/40 bg-[#FFF5F2] px-3 py-2 text-xs text-[#D94326]">
                    {durationBlockedError}
                  </p>
                )}
                {!durationBlockedError && durationTurnsOffSchedule && (
                  <p className="rounded-xl border border-[#F5B700]/60 bg-[#FFFDF5] px-3 py-2 text-xs text-[#8A5A00]">
                    Хвост выбранной длительности выходит за границы рабочего графика — заявка пойдёт как внеплановая.
                  </p>
                )}

                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[#6E6960]">
                    Комментарий преподавателю {effectiveOffSchedule ? '(укажите, почему удобно именно это время)' : '(необязательно)'}
                  </label>
                  <input
                    value={studentComment}
                    onChange={(e) => setStudentComment(e.target.value)}
                    placeholder="Пожелания по уроку или времени..."
                    className="w-full rounded-xl border border-[#D8D2C5] bg-white px-3.5 py-2 text-sm outline-none focus:border-[#2554E8]"
                  />
                </div>

                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <p className="text-[11px] text-[#6E6960]">
                    Срок одобрения: до {tutor.requestLeadHours} ч до начала урока (или в течение 24 ч).
                  </p>
                  <button
                    type="submit"
                    disabled={bookingLoading || Boolean(durationBlockedError)}
                    className="inline-flex items-center justify-center gap-2 rounded-full bg-[#2554E8] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-[#1D44C4] disabled:opacity-60"
                  >
                    {bookingLoading ? 'Отправляем заявку...' : 'Отправить заявку'}
                  </button>
                </div>
              </>
            )}
          </form>
        )}

        {bookingMsg && (
          <div className="flex flex-col justify-between gap-3 rounded-2xl border border-[#12946B]/30 bg-[#EBF9F4] p-3.5 text-xs font-medium text-[#0E7252] sm:flex-row sm:items-center">
            <div>
              <p className="inline-flex items-center gap-2 font-semibold">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                {bookingMsg}
              </p>
              {expiresAtMsg && (
                <p className="mt-0.5 pl-6 text-[11px] text-[#0E7252]/90">
                  Репетитор должен подтвердить заявку до {expiresAtMsg}.
                </p>
              )}
            </div>
            {user?.role === 'STUDENT' && (
              <Link to="/student/cabinet" className="inline-flex shrink-0 items-center gap-1 font-semibold underline">
                Статус в кабинете
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            )}
          </div>
        )}
        {bookingErr && <p className="rounded-xl bg-[#FFF5F2] p-3 text-xs text-[#D94326]">{bookingErr}</p>}
      </div>
    </div>
  );
}
