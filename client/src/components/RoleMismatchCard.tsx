import { Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';

export function RoleMismatchCard({
  expectedRole,
  title,
  description,
  switchLabel,
  altTo,
  altLabel,
}: {
  expectedRole: 'TUTOR' | 'STUDENT';
  title: string;
  description: string;
  switchLabel: string;
  altTo: string;
  altLabel: string;
}) {
  const { demoLogin } = useAuth();

  return (
    <div className="mx-auto max-w-md rounded-2xl border border-[#1A1917] bg-white p-8 text-center shadow-[4px_4px_0px_#1A1917]">
      <h2 className="font-display text-base font-semibold text-[#1A1917]">{title}</h2>
      <p className="mt-1.5 text-sm text-[#6E6960]">{description}</p>
      <div className="mt-5 flex flex-col gap-2">
        <button
          type="button"
          onClick={() => demoLogin(expectedRole)}
          className="rounded-full bg-[#2554E8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1D44C4]"
        >
          {switchLabel}
        </button>
        <Link
          to={altTo}
          className="rounded-full border border-[#D8D2C5] px-4 py-2 text-sm font-medium text-[#1A1917] hover:border-[#1A1917]"
        >
          {altLabel}
        </Link>
      </div>
    </div>
  );
}
