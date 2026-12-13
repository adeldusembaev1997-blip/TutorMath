export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('ru-RU', {
    style: 'currency',
    currency: 'RUB',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat('ru-RU', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));
}

export function formatShortDate(iso: string): string {
  return new Intl.DateTimeFormat('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(iso));
}

export function getFutureDateMsk(daysOffset = 0): string {
  const shifted = Date.now() + 3 * 3600 * 1000 + daysOffset * 24 * 3600 * 1000;
  return new Date(shifted).toISOString().slice(0, 10);
}

export function pluralizeLessons(count: number): string {
  const abs = Math.abs(count);
  const mod100 = abs % 100;
  if (mod100 >= 11 && mod100 <= 19) return `${count} занятий`;
  const mod10 = abs % 10;
  if (mod10 === 1) return `${count} занятие`;
  if (mod10 >= 2 && mod10 <= 4) return `${count} занятия`;
  return `${count} занятий`;
}

export const LESSON_STATUS_META: Record<string, { label: string; cls: string }> = {
  REQUESTED: { label: 'Заявка', cls: 'bg-[#FEF3C7] text-[#B45309]' },
  SCHEDULED: { label: 'Запланирован', cls: 'bg-[#F4F7FF] text-[#2554E8]' },
  COMPLETED: { label: 'Проведён', cls: 'bg-[#EBF9F4] text-[#12946B]' },
  REJECTED: { label: 'Отклонена', cls: 'bg-[#FFF5F2] text-[#D94326]' },
  EXPIRED: { label: 'Срок истёк', cls: 'bg-[#EFECE4] text-[#6E6960]' },
  CANCELLED: { label: 'Отменён', cls: 'bg-[#EFECE4] text-[#8D877B]' },
};

export const BILLING_STATUS_META: Record<string, { label: string; cls: string }> = {
  PAID: { label: 'Оплачен', cls: 'bg-[#EBF9F4] text-[#12946B]' },
  PAYMENT_REPORTED: { label: 'На проверке', cls: 'bg-[#FEF3C7] text-[#B45309]' },
  UNPAID: { label: 'В корзине', cls: 'bg-[#FFF5F2] text-[#D94326]' },
  NOT_REQUIRED: { label: '—', cls: 'text-[#8D877B]' },
};
