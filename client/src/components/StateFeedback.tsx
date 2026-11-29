import { AlertTriangle, RefreshCw } from 'lucide-react';
import type { ReactNode } from 'react';
import { EmptyGeoIllustration } from './GeoShapes';

export function LoadingState({ label = 'Загрузка данных...' }: { label?: string }) {
  return (
    <div
      className="rounded-2xl border border-[#E4DFD4] bg-white p-8 shadow-[0_2px_10px_rgba(26,25,23,0.04)]"
      role="status"
    >
      <div className="animate-pulse space-y-4">
        <div className="h-4 w-44 rounded-full bg-[#EFECE4]" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="h-20 rounded-xl bg-[#F6F3EC]" />
          <div className="h-20 rounded-xl bg-[#F6F3EC]" />
          <div className="h-20 rounded-xl bg-[#F6F3EC]" />
        </div>
        <div className="h-3 w-64 rounded-full bg-[#EFECE4]" />
      </div>
      <p className="mt-4 text-xs text-[#6E6960]">{label}</p>
    </div>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      className="flex flex-col items-center justify-center rounded-2xl border border-[#F05A3E]/30 bg-[#FFF5F2] p-8 text-center"
      role="alert"
    >
      <div className="mb-3 rounded-full bg-[#F05A3E]/15 p-2.5 text-[#D94326]">
        <AlertTriangle className="h-5 w-5" />
      </div>
      <h3 className="text-sm font-semibold text-[#1A1917]">Не удалось загрузить данные</h3>
      <p className="mt-1 max-w-md text-xs text-[#6E6960]">{message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#F05A3E] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#D94326]"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Повторить
        </button>
      )}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#D8D2C5] bg-white/80 p-8 text-center">
      <div className="mb-3">
        <EmptyGeoIllustration />
      </div>
      <h3 className="text-sm font-semibold text-[#1A1917]">{title}</h3>
      <p className="mt-1 max-w-md text-xs text-[#6E6960]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
