import { ArrowRight, CheckCircle2, Clock, Star } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { EmptyState, ErrorState, LoadingState } from '../components/StateFeedback';
import { useAsync } from '../hooks/useAsync';
import { useAuth } from '../hooks/useAuth';
import { useRenderCounter } from '../hooks/useRenderCounter';
import { api } from '../services/api';
import { formatCurrency } from '../utils/format';

export function TutorProfilePage() {
  useRenderCounter('TutorProfilePage');
  const { id = '' } = useParams();
  const { user } = useAuth();

  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [selectedHour, setSelectedHour] = useState<number | null>(null);
  const [subject, setSubject] = useState('');
  const [studentName, setStudentName] = useState('');
  const [bookingMsg, setBookingMsg] = useState<string | null>(null);
  const [bookingErr, setBookingErr] = useState<string | null>(null);
  const [bookingLoading, setBookingLoading] = useState(false);

  const tutorQuery = useAsync(() => api.tutors.get(id), [id]);
  const slotsQuery = useAsync(() => api.tutors.slots(id, selectedDate), [id, selectedDate]);

  const handleBook = async (e: FormEvent) => {
    e.preventDefault();
    if (selectedHour === null) return;
    setBookingLoading(true);
    setBookingMsg(null);
    setBookingErr(null);
    try {
      await api.tutors.book(id, {
        date: selectedDate,
        hour: selectedHour,
        subject: subject || tutorQuery.data?.subjects[0] || 'Математика',
        studentName: studentName || user?.fullName || 'Новый ученик',
        studentProfileId: user?.studentProfileId ?? undefined,
      });
      setBookingMsg(`Занятие забронировано на ${selectedDate} в ${String(selectedHour).padStart(2, '0')}:00`);
      setSelectedHour(null);
      slotsQuery.refetch();
    } catch (err) {
      setBookingErr(err instanceof Error ? err.message : 'Ошибка бронирования');
    } finally {
      setBookingLoading(false);
    }
  };

  if (tutorQuery.loading) return <LoadingState label="Загружаем профиль преподавателя..." />;
  if (tutorQuery.error) return <ErrorState message={tutorQuery.error} onRetry={tutorQuery.refetch} />;
  if (!tutorQuery.data) return <EmptyState title="Репетитор не найден" description="Проверьте ссылку." />;

  const tutor = tutorQuery.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 rounded-3xl bg-[#1A1917] p-6 text-white shadow-[5px_5px_0px_#2554E8] sm:flex-row sm:items-center sm:p-8">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="font-display text-xl font-bold sm:text-2xl">{tutor.fullName}</h1>
            <span className="inline-flex items-center gap-1 rounded-full bg-[#F5B700] px-2.5 py-0.5 font-mono text-xs font-bold text-[#1A1917]">
              <Star className="h-3.5 w-3.5 fill-[#1A1917]" />
              {tutor.rating}
            </span>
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
          <p className="text-xs text-[#D8D2C5]">60 минут</p>
        </div>
      </div>

      <div className="space-y-5 rounded-2xl border border-[#E4DFD4] bg-white p-6 shadow-[0_2px_10px_rgba(26,25,23,0.04)]">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-display text-base font-semibold text-[#1A1917]">
              Свободное время для записи
            </h2>
            <p className="mt-0.5 text-xs text-[#6E6960]">Выберите дату и удобный час</p>
          </div>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => {
              setSelectedDate(e.target.value);
              setSelectedHour(null);
            }}
            className="rounded-full border border-[#D8D2C5] bg-[#FBF9F5] px-4 py-1.5 font-mono text-sm outline-none focus:border-[#2554E8]"
          />
        </div>

        {slotsQuery.loading && <LoadingState label="Загружаем расписание..." />}
        {slotsQuery.error && <ErrorState message={slotsQuery.error} onRetry={slotsQuery.refetch} />}
        {!slotsQuery.loading && !slotsQuery.error && slotsQuery.data && (
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 md:grid-cols-5">
            {slotsQuery.data.slots.map((slot) => {
              const isSelected = selectedHour === slot.hour;
              return (
                <button
                  key={slot.hour}
                  type="button"
                  disabled={!slot.isAvailable}
                  onClick={() => setSelectedHour(slot.hour)}
                  className={`flex items-center justify-between rounded-xl border px-3.5 py-3 text-left transition ${
                    !slot.isAvailable
                      ? 'cursor-not-allowed border-[#EFECE4] bg-[#FBF9F5] text-[#A8A296]'
                      : isSelected
                        ? 'border-[#1A1917] bg-[#2554E8] text-white shadow-[3px_3px_0px_#1A1917]'
                        : 'border-[#E4DFD4] bg-white hover:border-[#1A1917]'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5 font-mono text-sm font-bold tabular-nums">
                    <Clock className="h-3.5 w-3.5" />
                    {slot.timeLabel}
                  </span>
                  <span className={`text-[11px] font-medium ${isSelected ? 'text-white/85' : 'text-[#6E6960]'}`}>
                    {slot.isAvailable ? 'Свободно' : 'Занято'}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {selectedHour !== null && (
          <form onSubmit={handleBook} className="space-y-3 rounded-2xl border border-[#1A1917] bg-[#FBF9F5] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold text-[#1A1917]">
                Запись на {selectedDate} в {String(selectedHour).padStart(2, '0')}:00
              </p>
              {user && (
                <span className="text-xs text-[#6E6960]">
                  Ученик: <strong className="text-[#1A1917]">{user.fullName}</strong>
                </span>
              )}
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <select
                value={subject || tutor.subjects[0]}
                onChange={(e) => setSubject(e.target.value)}
                className="rounded-xl border border-[#D8D2C5] bg-white px-3.5 py-2 text-sm outline-none focus:border-[#2554E8]"
              >
                {tutor.subjects.map((sub) => (
                  <option key={sub} value={sub}>
                    {sub}
                  </option>
                ))}
              </select>
              {!user && (
                <input
                  value={studentName}
                  onChange={(e) => setStudentName(e.target.value)}
                  placeholder="Ваше имя"
                  className="rounded-xl border border-[#D8D2C5] bg-white px-3.5 py-2 text-sm outline-none focus:border-[#2554E8]"
                />
              )}
            </div>
            <button
              type="submit"
              disabled={bookingLoading}
              className="inline-flex items-center gap-2 rounded-full bg-[#2554E8] px-5 py-2 text-xs font-semibold text-white transition hover:bg-[#1D44C4] disabled:opacity-60"
            >
              {bookingLoading ? 'Записываем...' : 'Подтвердить запись'}
            </button>
          </form>
        )}

        {bookingMsg && (
          <div className="flex flex-col justify-between gap-3 rounded-2xl border border-[#12946B]/30 bg-[#EBF9F4] p-3.5 text-xs font-medium text-[#0E7252] sm:flex-row sm:items-center">
            <span className="inline-flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {bookingMsg}
            </span>
            {user?.role === 'STUDENT' && (
              <Link to="/student/cabinet" className="inline-flex items-center gap-1 font-semibold underline">
                Открыть в моём кабинете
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
