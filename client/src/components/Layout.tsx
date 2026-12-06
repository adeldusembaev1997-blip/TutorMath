import {
  ArrowLeftRight,
  BookOpen,
  Calendar,
  Compass,
  LayoutGrid,
  LogIn,
  LogOut,
  Users,
} from 'lucide-react';
import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { BackgroundGeoLayer, GeoLogoMark } from './GeoShapes';

// Вкладки в верхней шапке меняются в зависимости от роли (гость / репетитор / ученик)
const guestLinks = [
  { to: '/tutors', label: 'Репетиторы', icon: Compass },
  { to: '/', label: 'Главная', icon: LayoutGrid },
];

const CURRENT_YEAR = new Date().getFullYear();

const tutorLinks = [
  { to: '/tutor/dashboard', label: 'Прогноз', icon: LayoutGrid },
  { to: '/tutor/schedule', label: 'Расписание', icon: Calendar },
  { to: '/tutor/students', label: 'Ученики', icon: Users },
];

const studentLinks = [
  { to: '/student/cabinet', label: 'Мой кабинет', icon: BookOpen },
  { to: '/tutors', label: 'Запись на урок', icon: Compass },
];

export function Layout() {
  const { user, demoLogin, logout } = useAuth();
  const navigate = useNavigate();
  const [switching, setSwitching] = useState(false);

  const links = !user ? guestLinks : user.role === 'TUTOR' ? tutorLinks : studentLinks;

  // Кнопка быстрого переключения «Ученик <-> Репетитор» в шапке для удобного показа
  const handleSwitchRole = async () => {
    if (!user) return;
    const nextRole = user.role === 'TUTOR' ? 'STUDENT' : 'TUTOR';
    setSwitching(true);
    try {
      await demoLogin(nextRole);
      navigate(nextRole === 'TUTOR' ? '/tutor/dashboard' : '/student/cabinet');
    } finally {
      setSwitching(false);
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col text-[#1A1917]">
      <BackgroundGeoLayer />

      <header className="sticky top-0 z-30 border-b border-[#E4DFD4] bg-[#FBF9F5]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-6">
            <Link to="/" className="flex items-center gap-2.5">
              <GeoLogoMark />
              <span className="font-display text-sm font-bold tracking-tight text-[#1A1917]">
                Tutor<span className="text-[#2554E8]">Math</span>
              </span>
            </Link>

            <nav className="hidden items-center gap-1 md:flex">
              {links.map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={to === '/'}
                  className={({ isActive }) =>
                    `inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-medium transition ${
                      isActive
                        ? 'bg-[#1A1917] text-white'
                        : 'text-[#5C5850] hover:bg-[#EFECE4] hover:text-[#1A1917]'
                    }`
                  }
                >
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </NavLink>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-2.5">
            {user ? (
              <>
                <button
                  type="button"
                  disabled={switching}
                  onClick={handleSwitchRole}
                  className="hidden items-center gap-1.5 rounded-full border border-[#D8D2C5] bg-white px-3 py-1.5 text-xs font-medium text-[#1A1917] transition hover:border-[#2554E8] hover:text-[#2554E8] sm:inline-flex"
                >
                  <ArrowLeftRight className="h-3.5 w-3.5 text-[#F05A3E]" />
                  {user.role === 'TUTOR' ? 'Режим ученика' : 'Режим репетитора'}
                </button>

                <div className="hidden text-right sm:block">
                  <p className="text-xs font-semibold text-[#1A1917]">{user.fullName}</p>
                  <p
                    className={`text-[11px] font-semibold ${
                      user.role === 'TUTOR' ? 'text-[#2554E8]' : 'text-[#12946B]'
                    }`}
                  >
                    {user.role === 'TUTOR' ? 'Репетитор' : 'Ученик'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={logout}
                  title="Выйти"
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#D8D2C5] bg-white px-3 py-1.5 text-xs font-medium text-[#5C5850] transition hover:border-[#1A1917] hover:text-[#1A1917]"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Выйти</span>
                </button>
              </>
            ) : (
              <Link
                to="/auth"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#2554E8] px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-[#1D44C4]"
              >
                <LogIn className="h-3.5 w-3.5" />
                Войти
              </Link>
            )}
          </div>
        </div>

        <nav className="flex gap-1 overflow-x-auto border-t border-[#E4DFD4] px-4 py-2 md:hidden">
          {links.map(({ to, label }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `shrink-0 rounded-full px-3 py-1 text-xs font-medium ${
                  isActive ? 'bg-[#1A1917] text-white' : 'text-[#5C5850]'
                }`
              }
            >
              {label}
            </NavLink>
          ))}
        </nav>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-9">
        <Outlet />
      </main>

      <footer className="mt-12 border-t border-[#E4DFD4] bg-white/80 backdrop-blur-xs">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-8 px-4 py-10 sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
          <div className="space-y-2.5 lg:col-span-2">
            <Link to="/" className="inline-flex items-center gap-2.5">
              <GeoLogoMark />
              <span className="font-display text-sm font-bold text-[#1A1917]">
                Tutor<span className="text-[#2554E8]">Math</span>
              </span>
            </Link>
            <p className="max-w-sm text-xs leading-relaxed text-[#6E6960]">
              Онлайн-пространство для индивидуальных занятий: удобная запись на уроки, проверка
              домашних заданий и понятный план подготовки к экзаменам.
            </p>
          </div>

          <div className="space-y-2 text-xs">
            <p className="font-semibold uppercase tracking-wider text-[#1A1917]">Ученикам</p>
            <ul className="space-y-1.5 text-[#5C5850]">
              <li>
                <Link to="/tutors" className="hover:text-[#2554E8]">
                  Каталог репетиторов
                </Link>
              </li>
              <li>
                <Link to="/student/cabinet" className="hover:text-[#2554E8]">
                  Личный кабинет
                </Link>
              </li>
              <li>
                <Link to="/auth" className="hover:text-[#2554E8]">
                  Вход и регистрация
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-2 text-xs">
            <p className="font-semibold uppercase tracking-wider text-[#1A1917]">Преподавателям</p>
            <ul className="space-y-1.5 text-[#5C5850]">
              <li>
                <Link to="/tutor/schedule" className="hover:text-[#2554E8]">
                  Расписание занятий
                </Link>
              </li>
              <li>
                <Link to="/tutor/students" className="hover:text-[#2554E8]">
                  База учеников
                </Link>
              </li>
              <li>
                <Link to="/tutor/dashboard" className="hover:text-[#2554E8]">
                  Аналитика и прогноз
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="border-t border-[#EFECE4]">
          <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 py-4 text-[11px] text-[#8D877B] sm:flex-row sm:px-6">
            <span>© {CURRENT_YEAR} TutorMath. Все права защищены.</span>
            <span>Поддержка: hello@tutormath.ru</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
