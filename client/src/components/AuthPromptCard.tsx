import { ArrowRight } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { EmptyGeoIllustration } from './GeoShapes';

export function AuthPromptCard({
  preferredRole = 'TUTOR',
  title = 'Войдите для продолжения',
}: {
  preferredRole?: 'TUTOR' | 'STUDENT';
  title?: string;
}) {
  const { demoLogin } = useAuth();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleDemo = async (role: 'TUTOR' | 'STUDENT') => {
    setLoading(true);
    setError(null);
    try {
      await demoLogin(role);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка входа');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-md rounded-2xl border border-[#1A1917] bg-white p-8 text-center shadow-[4px_4px_0px_#1A1917]">
      <div className="mx-auto mb-3 flex justify-center">
        <EmptyGeoIllustration />
      </div>
      <h2 className="font-display text-lg font-semibold text-[#1A1917]">{title}</h2>
      <p className="mt-2 text-sm text-[#6E6960]">
        Откройте рабочий сценарий в 1 клик через демо-профиль или войдите по своим данным.
      </p>
      {error && <p className="mt-3 text-xs text-[#F05A3E]">{error}</p>}
      <div className="mt-6 flex flex-col gap-2.5">
        <button
          type="button"
          disabled={loading}
          onClick={() => handleDemo(preferredRole)}
          className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#2554E8] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1D44C4] disabled:opacity-60"
        >
          {preferredRole === 'TUTOR' ? 'Войти как репетитор (демо)' : 'Войти как ученик (демо)'}
          <ArrowRight className="h-4 w-4" />
        </button>
        <Link
          to="/auth"
          className="inline-flex w-full items-center justify-center rounded-full border border-[#D8D2C5] bg-[#FBF9F5] px-4 py-2.5 text-sm font-medium text-[#1A1917] transition hover:border-[#1A1917]"
        >
          Форма входа и регистрации
        </Link>
      </div>
    </div>
  );
}
