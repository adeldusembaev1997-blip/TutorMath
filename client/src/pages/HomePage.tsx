import { ArrowRight, CalendarCheck2, CheckCircle2, Clock, Sparkles, Star, Users } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAsync } from '../hooks/useAsync';
import { useAuth } from '../hooks/useAuth';
import { useRenderCounter } from '../hooks/useRenderCounter';
import { api } from '../services/api';
import { formatCurrency } from '../utils/format';

const benefits = [
  {
    icon: Clock,
    accent: 'text-[#2554E8] bg-[#2554E8]/10',
    title: 'Запись за пару кликов',
    description: 'Видно только актуальные свободные часы преподавателя — без долгих переписок в мессенджерах.',
  },
  {
    icon: CheckCircle2,
    accent: 'text-[#12946B] bg-[#12946B]/10',
    title: 'Порядок в домашних заданиях',
    description: 'Задания, сроки сдачи и оценки с комментариями всегда под рукой в личном кабинете.',
  },
  {
    icon: Sparkles,
    accent: 'text-[#F05A3E] bg-[#F05A3E]/10',
    title: 'Повторение вовремя',
    description: 'Платформа мягко напоминает о темах, которые ученик давно не повторял перед экзаменом.',
  },
  {
    icon: CalendarCheck2,
    accent: 'text-[#D97706] bg-[#F5B700]/20',
    title: 'Спокойный график и доход',
    description: 'Репетитор видит расписание на неделю, успеваемость каждого ученика и прогноз загрузки.',
  },
];

export function HomePage() {
  useRenderCounter('HomePage');
  const { user, demoLogin } = useAuth();
  const navigate = useNavigate();
  const [busyRole, setBusyRole] = useState<'TUTOR' | 'STUDENT' | null>(null);

  const tutorsQuery = useAsync(() => api.tutors.list(), []);

  const openDemo = async (role: 'TUTOR' | 'STUDENT') => {
    setBusyRole(role);
    try {
      await demoLogin(role);
      navigate(role === 'TUTOR' ? '/tutor/dashboard' : '/student/cabinet');
    } finally {
      setBusyRole(null);
    }
  };

  return (
    <div className="space-y-14 py-2">
      {/* Живой первый экран про людей и результат */}
      <section className="grid grid-cols-1 items-center gap-8 rounded-3xl border border-[#1A1917] bg-white p-7 shadow-[6px_6px_0px_#1A1917] sm:p-10 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-7">
          <p className="inline-flex items-center gap-2 rounded-full bg-[#FBF9F5] px-3.5 py-1 text-xs font-semibold text-[#2554E8] ring-1 ring-[#E4DFD4]">
            Индивидуальная подготовка к ЕГЭ, ОГЭ и олимпиадам
          </p>

          <h1 className="font-display text-3xl font-bold leading-[1.15] text-[#1A1917] sm:text-4xl">
            Занятия с сильным репетитором — в одном спокойном месте
          </h1>

          <p className="max-w-xl text-sm leading-relaxed text-[#5C5850] sm:text-base">
            Выбирайте преподавателя, бронируйте удобное время урока, сдавайте домашние задания и
            отслеживайте прогресс по каждой теме — без хаоса в чатах и таблицах.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              to="/tutors"
              className="inline-flex items-center gap-2 rounded-full bg-[#2554E8] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#1D44C4]"
            >
              Найти репетитора
              <ArrowRight className="h-4 w-4" />
            </Link>

            {user ? (
              <Link
                to={user.role === 'TUTOR' ? '/tutor/dashboard' : '/student/cabinet'}
                className="rounded-full border border-[#1A1917] bg-[#F5B700] px-5 py-3 text-sm font-semibold text-[#1A1917] transition hover:bg-[#E5AB00]"
              >
                Перейти в кабинет
              </Link>
            ) : (
              <Link
                to="/auth"
                className="rounded-full border border-[#D8D2C5] bg-[#FBF9F5] px-5 py-3 text-sm font-semibold text-[#1A1917] transition hover:border-[#1A1917]"
              >
                Войти в личный кабинет
              </Link>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2 text-xs text-[#6E6960]">
            <span>Попробовать сразу без регистрации:</span>
            <button
              type="button"
              disabled={busyRole !== null}
              onClick={() => openDemo('STUDENT')}
              className="font-semibold text-[#12946B] underline decoration-[#12946B]/40 underline-offset-4 hover:text-[#0E7252]"
            >
              {busyRole === 'STUDENT' ? 'Открываем...' : 'как ученик'}
            </button>
            <span>·</span>
            <button
              type="button"
              disabled={busyRole !== null}
              onClick={() => openDemo('TUTOR')}
              className="font-semibold text-[#2554E8] underline decoration-[#2554E8]/40 underline-offset-4 hover:text-[#1D44C4]"
            >
              {busyRole === 'TUTOR' ? 'Открываем...' : 'как репетитор'}
            </button>
          </div>
        </div>

        {/* Живая карточка-превью реального учебного процесса вместо абстрактных фигур */}
        <div className="space-y-3 rounded-2xl border border-[#E4DFD4] bg-[#FBF9F5] p-5 lg:col-span-5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-[#1A1917]">Как проходит обучение</span>
            <span className="inline-flex items-center gap-1 rounded-full bg-[#EBF9F4] px-2.5 py-0.5 font-medium text-[#12946B]">
              <Users className="h-3 w-3" />
              Онлайн 1-на-1
            </span>
          </div>

          <div className="rounded-xl border border-[#E4DFD4] bg-white p-4">
            <div className="flex items-center justify-between text-xs">
              <span className="font-mono font-semibold text-[#2554E8]">Сегодня · 16:00</span>
              <span className="rounded-full bg-[#F5B700]/20 px-2 py-0.5 text-[11px] font-semibold text-[#1A1917]">
                Запланирован
              </span>
            </div>
            <p className="mt-1.5 text-sm font-semibold text-[#1A1917]">
              Повторение: Логарифмические неравенства
            </p>
            <p className="mt-0.5 text-xs text-[#6E6960]">Преподаватель: Александр Смирнов</p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-[#E4DFD4] bg-white p-3.5">
              <p className="text-[11px] text-[#6E6960]">Домашняя работа</p>
              <p className="mt-1 text-sm font-semibold text-[#1A1917]">Вариант №14</p>
              <span className="mt-1.5 inline-block rounded-full bg-[#EBF9F4] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#12946B]">
                Оценка: 86%
              </span>
            </div>
            <div className="rounded-xl border border-[#E4DFD4] bg-white p-3.5">
              <p className="text-[11px] text-[#6E6960]">Память по теме</p>
              <p className="mt-1 text-sm font-semibold text-[#1A1917]">Производная</p>
              <span className="mt-1.5 inline-block rounded-full bg-[#F4F7FF] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#2554E8]">
                Усвоено 88%
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Наши преимущества (плюсы для людей) */}
      <section className="space-y-5">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#1A1917]">Почему с нами удобно</h2>
          <p className="mt-1 text-sm text-[#6E6960]">
            Сделано так, чтобы и ученик, и преподаватель тратили время на учёбу, а не на рутину
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {benefits.map(({ icon: Icon, accent, title, description }) => (
            <div
              key={title}
              className="rounded-2xl border border-[#E4DFD4] bg-white p-5 shadow-[0_2px_10px_rgba(26,25,23,0.03)]"
            >
              <span className={`inline-flex h-10 w-10 items-center justify-center rounded-xl ${accent}`}>
                <Icon className="h-5 w-5" />
              </span>
              <h3 className="mt-3.5 text-base font-semibold text-[#1A1917]">{title}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#5C5850]">{description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Реальные преподаватели платформы */}
      {tutorsQuery.data && tutorsQuery.data.length > 0 && (
        <section className="space-y-5">
          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
            <div>
              <h2 className="font-display text-2xl font-bold text-[#1A1917]">Наши преподаватели</h2>
              <p className="mt-1 text-sm text-[#6E6960]">
                Выберите специалиста и посмотрите свободные часы для первого занятия
              </p>
            </div>
            <Link
              to="/tutors"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#2554E8] hover:underline"
            >
              Все репетиторы
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {tutorsQuery.data.slice(0, 2).map((tutor) => (
              <div
                key={tutor.id}
                className="flex flex-col justify-between rounded-2xl border border-[#E4DFD4] bg-white p-6 shadow-[0_2px_10px_rgba(26,25,23,0.04)]"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-display text-base font-bold text-[#1A1917]">{tutor.fullName}</h3>
                      <p className="mt-0.5 text-xs text-[#6E6960]">
                        Опыт {tutor.experienceYears} лет · {tutor.workStartHour}:00–{tutor.workEndHour}:00
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#F5B700]/20 px-2.5 py-1 font-mono text-xs font-bold text-[#1A1917]">
                      <Star className="h-3.5 w-3.5 fill-[#F5B700] text-[#F5B700]" />
                      {tutor.rating}
                    </span>
                  </div>
                  <p className="mt-3 text-sm leading-relaxed text-[#5C5850]">{tutor.bio}</p>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-[#EFECE4] pt-4">
                  <span className="font-mono text-base font-bold text-[#1A1917] tabular-nums">
                    {formatCurrency(tutor.hourlyRate)}{' '}
                    <span className="font-sans text-xs font-normal text-[#6E6960]">/ урок</span>
                  </span>
                  <Link
                    to={`/tutors/${tutor.id}`}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#1A1917] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#2554E8]"
                  >
                    Выбрать время
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
