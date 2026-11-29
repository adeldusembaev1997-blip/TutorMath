import { Link } from 'react-router-dom';
import { EmptyGeoIllustration } from '../components/GeoShapes';
import { useRenderCounter } from '../hooks/useRenderCounter';

export function NotFoundPage() {
  useRenderCounter('NotFoundPage');
  return (
    <div className="flex flex-col items-center justify-center rounded-3xl border border-[#1A1917] bg-white py-20 text-center shadow-[5px_5px_0px_#1A1917]">
      <EmptyGeoIllustration />
      <span className="mt-4 font-display text-4xl font-bold text-[#1A1917]">404</span>
      <h1 className="mt-2 font-display text-lg font-semibold text-[#1A1917]">Страница не найдена</h1>
      <p className="mt-1 text-sm text-[#6E6960]">Запрошенный маршрут не существует или был перемещён.</p>
      <Link
        to="/"
        className="mt-6 rounded-full bg-[#2554E8] px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1D44C4]"
      >
        Вернуться на главную
      </Link>
    </div>
  );
}
