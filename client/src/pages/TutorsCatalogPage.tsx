import { ArrowRight, Heart } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { EmptyState, ErrorState, LoadingState } from '../components/StateFeedback';
import { useAsync } from '../hooks/useAsync';
import { useAuth } from '../hooks/useAuth';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { api } from '../services/api';
import { formatCurrency } from '../utils/format';

export function TutorsCatalogPage() {
  const { user } = useAuth();
  const [query, setQuery] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('');
  const [favIds, setFavIds] = useState<string[]>([]);

  const debouncedQuery = useDebouncedValue(query, 180);

  const { data, loading, isFetching, error, refetch } = useAsync(
    () => api.tutors.list({ q: debouncedQuery, subject: subjectFilter }),
    [debouncedQuery, subjectFilter],
  );

  useEffect(() => {
    if (user?.role !== 'STUDENT') return;
    let active = true;
    api.tutors.favoriteIds().then((res) => {
      if (active) setFavIds(Array.isArray(res) ? res : []);
    }).catch(() => {});
    return () => {
      active = false;
    };
  }, [user?.role]);

  const visibleFavIds = user?.role === 'STUDENT' ? favIds : [];

  const toggleFavorite = async (tutorId: string) => {
    if (user?.role !== 'STUDENT') return;
    const isFav = favIds.includes(tutorId);
    setFavIds((prev) => (isFav ? prev.filter((id) => id !== tutorId) : [...prev, tutorId]));
    try {
      if (isFav) {
        await api.tutors.removeFavorite(tutorId);
      } else {
        await api.tutors.addFavorite(tutorId);
      }
    } catch {
      setFavIds((prev) => (isFav ? [...prev, tutorId] : prev.filter((id) => id !== tutorId)));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#E4DFD4] bg-white p-6 shadow-[0_2px_10px_rgba(26,25,23,0.04)] sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-xl font-bold text-[#1A1917] sm:text-2xl">
            Каталог репетиторов
          </h1>
          <p className="mt-1 text-xs text-[#6E6960]">Выберите преподавателя для записи на урок</p>
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Поиск по имени..."
            className="rounded-full border border-[#D8D2C5] bg-[#FBF9F5] px-4 py-2 text-sm outline-none focus:border-[#2554E8] focus:bg-white"
          />
          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            className="rounded-full border border-[#D8D2C5] bg-[#FBF9F5] px-4 py-2 text-sm outline-none focus:border-[#2554E8]"
          >
            <option value="">Все предметы</option>
            <option value="Математика">Математика</option>
            <option value="Информатика">Информатика</option>
            <option value="Физика">Физика</option>
            <option value="Алгебра">Алгебра</option>
          </select>
        </div>
      </div>

      {loading && <LoadingState label="Загружаем список преподавателей..." />}
      {error && <ErrorState message={error} onRetry={refetch} />}
      {!loading && !error && (data?.length ?? 0) === 0 && (
        <EmptyState
          title="Репетиторы не найдены"
          description="Попробуйте изменить поиск или выбрать другой предмет."
          action={
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setSubjectFilter('');
              }}
              className="rounded-full bg-[#2554E8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D44C4]"
            >
              Сбросить
            </button>
          }
        />
      )}

      {!loading && !error && data && data.length > 0 && (
        <div
          className={`grid grid-cols-1 gap-5 md:grid-cols-2 transition-opacity ${isFetching ? 'opacity-75' : 'opacity-100'}`}
        >
          {data.map((tutor) => (
            <div
              key={tutor.id}
              className="flex flex-col justify-between rounded-2xl border border-[#E4DFD4] bg-white p-6 shadow-[0_2px_10px_rgba(26,25,23,0.04)] transition hover:border-[#1A1917]"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="font-display text-base font-bold text-[#1A1917]">{tutor.fullName}</h2>
                    <p className="mt-0.5 text-xs text-[#6E6960]">
                      {tutor.experienceYears > 0 ? `Стаж ${tutor.experienceYears} л.` : 'Начинающий преподаватель'} · {tutor.workStartHour}:00–{tutor.workEndHour}:00
                    </p>
                  </div>
                  {user?.role === 'STUDENT' && (
                    <button
                      type="button"
                      onClick={() => toggleFavorite(tutor.id)}
                      title={visibleFavIds.includes(tutor.id) ? 'Убрать из избранного' : 'В избранное'}
                      className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition ${
                        visibleFavIds.includes(tutor.id)
                          ? 'border-[#F05A3E]/40 bg-[#FFF5F2] text-[#D94326]'
                          : 'border-[#E4DFD4] bg-[#FBF9F5] text-[#8D877B] hover:border-[#D94326] hover:text-[#D94326]'
                      }`}
                    >
                      <Heart className={`h-4 w-4 ${visibleFavIds.includes(tutor.id) ? 'fill-current' : ''}`} />
                    </button>
                  )}
                </div>
                <p className="mt-3 text-sm leading-relaxed text-[#5C5850]">{tutor.bio}</p>
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {tutor.subjects.map((sub) => (
                    <span
                      key={sub}
                      className="rounded-full border border-[#E4DFD4] bg-[#FBF9F5] px-3 py-1 text-xs font-medium text-[#1A1917]"
                    >
                      {sub}
                    </span>
                  ))}
                </div>
              </div>

              <div className="mt-5 flex items-center justify-between border-t border-[#EFECE4] pt-4">
                <span className="font-mono text-lg font-bold text-[#1A1917] tabular-nums">
                  {formatCurrency(tutor.hourlyRate)}{' '}
                  <span className="font-sans text-xs font-normal text-[#6E6960]">/ 60 мин</span>
                </span>
                <Link
                  to={`/tutors/${tutor.id}`}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#2554E8] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#1D44C4]"
                >
                  Выбрать время
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
