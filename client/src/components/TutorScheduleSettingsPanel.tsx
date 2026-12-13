import { Plus, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { api, type BlockedSlot, type TutorSettings, type WeekdayKey, type WeeklySchedule } from '../services/api';
import { getFutureDateMsk } from '../utils/format';

const WEEKDAYS: { key: WeekdayKey; label: string }[] = [
  { key: '1', label: 'Пн' },
  { key: '2', label: 'Вт' },
  { key: '3', label: 'Ср' },
  { key: '4', label: 'Чт' },
  { key: '5', label: 'Пт' },
  { key: '6', label: 'Сб' },
  { key: '0', label: 'Вс' },
];

export function TutorScheduleSettingsPanel({
  initialSettings,
  onSaved,
  onCancel,
  onError,
}: {
  initialSettings: TutorSettings;
  onSaved: () => void;
  onCancel: () => void;
  onError: (msg: string) => void;
}) {
  const [weeklySchedule, setWeeklySchedule] = useState<WeeklySchedule>(() => initialSettings.weeklySchedule);
  const [blockedSlots, setBlockedSlots] = useState<BlockedSlot[]>(() => initialSettings.blockedSlots);
  const [bio, setBio] = useState(initialSettings.bio);
  const [experienceYears, setExperienceYears] = useState(initialSettings.experienceYears);
  const [subjectsText, setSubjectsText] = useState(() => initialSettings.subjects.join(', '));
  const [hourlyRate, setHourlyRate] = useState(initialSettings.hourlyRate);
  const [paymentPhone, setPaymentPhone] = useState(initialSettings.paymentPhone);
  const [paymentBank, setPaymentBank] = useState(initialSettings.paymentBank);
  const [allowOffSchedule, setAllowOffSchedule] = useState(initialSettings.allowOffScheduleRequests);
  const [requestLeadHours, setRequestLeadHours] = useState(initialSettings.requestLeadHours);
  const [saving, setSaving] = useState(false);

  const [blockDate, setBlockDate] = useState(() => getFutureDateMsk(3));
  const [blockAllDay, setBlockAllDay] = useState(false);
  const [blockStart, setBlockStart] = useState(14);
  const [blockEnd, setBlockEnd] = useState(16);
  const [blockReason, setBlockReason] = useState('');

  const handleAddBlock = () => {
    const newBlock: BlockedSlot = {
      id: `blk_${Date.now()}`,
      date: blockDate,
      allDay: blockAllDay,
      startHour: blockStart,
      endHour: Math.max(blockStart + 1, blockEnd),
      reason: blockReason.trim() || undefined,
    };
    setBlockedSlots((prev) => [...prev, newBlock]);
    setBlockReason('');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const subjects = subjectsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (subjects.length === 0) {
      onError('Укажите хотя бы один предмет (через запятую).');
      return;
    }
    if (bio.trim().length < 5) {
      onError('Описание «О себе» должно быть не короче 5 символов.');
      return;
    }
    setSaving(true);
    try {
      await api.tutors.updateSettings({
        bio: bio.trim(),
        experienceYears: Math.max(0, Math.min(60, Number(experienceYears) || 0)),
        subjects,
        hourlyRate,
        paymentPhone,
        paymentBank,
        allowOffScheduleRequests: allowOffSchedule,
        requestLeadHours,
        weeklySchedule,
        blockedSlots,
      });
      onSaved();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Ошибка сохранения настроек');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-5 rounded-2xl border border-[#1A1917] bg-white p-6 shadow-[4px_4px_0px_#1A1917]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFECE4] pb-3">
        <div>
          <h2 className="font-display text-base font-semibold text-[#1A1917]">
            Настройка рабочего графика и приёма оплат
          </h2>
          <p className="text-xs text-[#6E6960]">
            Эти окна увидят ученики при записи; реквизиты отобразятся в их корзине к оплате
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 border-b border-[#EFECE4] pb-4 sm:grid-cols-12">
        <div className="sm:col-span-5">
          <label className="mb-1 block text-xs font-medium text-[#5C5850]">
            Предметы (через запятую)
          </label>
          <input
            required
            value={subjectsText}
            onChange={(e) => setSubjectsText(e.target.value)}
            placeholder="Математика (ЕГЭ), Информатика, Алгебра"
            className="w-full rounded-xl border border-[#D8D2C5] px-3 py-2 text-sm outline-none focus:border-[#2554E8]"
          />
        </div>
        <div className="sm:col-span-2">
          <label className="mb-1 block text-xs font-medium text-[#5C5850]">
            Стаж (лет)
          </label>
          <input
            type="number"
            min={0}
            max={60}
            value={experienceYears}
            onChange={(e) => setExperienceYears(Number(e.target.value))}
            className="w-full rounded-xl border border-[#D8D2C5] px-3 py-2 font-mono text-sm outline-none focus:border-[#2554E8]"
          />
        </div>
        <div className="sm:col-span-5">
          <label className="mb-1 block text-xs font-medium text-[#5C5850]">
            О себе (отображается в каталоге)
          </label>
          <textarea
            required
            minLength={5}
            maxLength={600}
            rows={2}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="Кратко об опыте и формате занятий..."
            className="w-full rounded-xl border border-[#D8D2C5] px-3 py-2 text-sm outline-none focus:border-[#2554E8]"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-2 lg:col-span-6">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#6E6960]">Рабочая неделя</p>
          <div className="space-y-2">
            {WEEKDAYS.map((wd) => {
              const day = weeklySchedule[wd.key];
              return (
                <div
                  key={wd.key}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E4DFD4] bg-[#FBF9F5] px-3 py-2 text-xs"
                >
                  <label className="flex cursor-pointer items-center gap-2 font-semibold text-[#1A1917]">
                    <input
                      type="checkbox"
                      checked={day.enabled}
                      onChange={(e) =>
                        setWeeklySchedule({
                          ...weeklySchedule,
                          [wd.key]: { ...day, enabled: e.target.checked },
                        })
                      }
                      className="h-4 w-4 accent-[#2554E8]"
                    />
                    <span className="w-6">{wd.label}</span>
                  </label>
                  {day.enabled ? (
                    <div className="flex items-center gap-2">
                      <span className="text-[#6E6960]">с</span>
                      <input
                        type="number"
                        min={7}
                        max={21}
                        value={day.start}
                        onChange={(e) =>
                          setWeeklySchedule({
                            ...weeklySchedule,
                            [wd.key]: { ...day, start: Number(e.target.value) },
                          })
                        }
                        className="w-14 rounded-lg border border-[#D8D2C5] bg-white px-2 py-1 text-center font-mono"
                      />
                      <span className="text-[#6E6960]">до</span>
                      <input
                        type="number"
                        min={8}
                        max={23}
                        value={day.end}
                        onChange={(e) =>
                          setWeeklySchedule({
                            ...weeklySchedule,
                            [wd.key]: { ...day, end: Number(e.target.value) },
                          })
                        }
                        className="w-14 rounded-lg border border-[#D8D2C5] bg-white px-2 py-1 text-center font-mono"
                      />
                    </div>
                  ) : (
                    <span className="text-[#8D877B]">Выходной (возможны внеплановые заявки)</span>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="space-y-4 lg:col-span-6">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#5C5850]">Базовая ставка (₽ / 60 мин)</label>
              <input
                type="number"
                min={0}
                step={100}
                value={hourlyRate}
                onChange={(e) => setHourlyRate(Number(e.target.value))}
                className="w-full rounded-xl border border-[#D8D2C5] px-3 py-2 font-mono text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#5C5850]">
                Дедлайн ответа (за ч до урока)
              </label>
              <input
                type="number"
                min={1}
                max={24}
                value={requestLeadHours}
                onChange={(e) => setRequestLeadHours(Number(e.target.value))}
                className="w-full rounded-xl border border-[#D8D2C5] px-3 py-2 font-mono text-sm"
              />
            </div>
            {/* Поле для номера телефона (СБП) или номера карты — эти данные потом увидит ученик в корзине */}
            <div>
              <label className="mb-1 block text-xs font-medium text-[#5C5850]">
                Телефон (СБП) или номер карты
              </label>
              <input
                value={paymentPhone}
                onChange={(e) => setPaymentPhone(e.target.value)}
                placeholder="+7 999 123-45-67 или 2200 7007 1234 5678"
                className="w-full rounded-xl border border-[#D8D2C5] px-3 py-2 font-mono text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#5C5850]">Банк / получатель</label>
              <input
                value={paymentBank}
                onChange={(e) => setPaymentBank(e.target.value)}
                placeholder="Т-Банк (СБП)"
                className="w-full rounded-xl border border-[#D8D2C5] px-3 py-2 text-sm"
              />
            </div>
          </div>

          {/* Галочка: разрешить ли ученикам просить уроки вне рабочего графика */}
          <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-[#E4DFD4] bg-[#FBF9F5] p-3 text-xs font-medium text-[#1A1917]">
            <input
              type="checkbox"
              checked={allowOffSchedule}
              onChange={(e) => setAllowOffSchedule(e.target.checked)}
              className="h-4 w-4 accent-[#2554E8]"
            />
            Разрешить ученикам подавать внеплановые заявки вне моего графика (вы можете одобрить или отклонить)
          </label>

          <div className="space-y-2 rounded-xl border border-[#E4DFD4] p-3.5">
            <p className="text-xs font-semibold text-[#1A1917]">Закрыть конкретное время / выходной</p>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <input
                type="date"
                value={blockDate}
                onChange={(e) => setBlockDate(e.target.value)}
                className="rounded-lg border border-[#D8D2C5] px-2.5 py-1.5 font-mono"
              />
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={blockAllDay}
                  onChange={(e) => setBlockAllDay(e.target.checked)}
                />
                Весь день
              </label>
              {!blockAllDay && (
                <>
                  <input
                    type="number"
                    min={7}
                    max={22}
                    value={blockStart}
                    onChange={(e) => setBlockStart(Number(e.target.value))}
                    className="w-12 rounded-lg border border-[#D8D2C5] px-1.5 py-1 text-center font-mono"
                  />
                  <span>—</span>
                  <input
                    type="number"
                    min={8}
                    max={23}
                    value={blockEnd}
                    onChange={(e) => setBlockEnd(Number(e.target.value))}
                    className="w-12 rounded-lg border border-[#D8D2C5] px-1.5 py-1 text-center font-mono"
                  />
                </>
              )}
              <input
                value={blockReason}
                onChange={(e) => setBlockReason(e.target.value)}
                placeholder="Причина..."
                className="min-w-[120px] flex-1 rounded-lg border border-[#D8D2C5] px-2.5 py-1.5"
              />
              <button
                type="button"
                onClick={handleAddBlock}
                className="inline-flex items-center gap-1 rounded-full bg-[#1A1917] px-3 py-1.5 font-semibold text-white"
              >
                <Plus className="h-3.5 w-3.5" />
                Закрыть
              </button>
            </div>
            {blockedSlots.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {blockedSlots.map((b) => (
                  <span
                    key={b.id}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#E4DFD4] bg-[#FBF9F5] px-3 py-1 text-[11px]"
                  >
                    <span className="font-mono font-semibold">{b.date}</span>
                    <span>{b.allDay ? 'весь день' : `${b.startHour}:00–${b.endHour}:00`}</span>
                    {b.reason && <span className="text-[#6E6960]">({b.reason})</span>}
                    <button
                      type="button"
                      onClick={() => setBlockedSlots((prev) => prev.filter((x) => x.id !== b.id))}
                      className="text-[#F05A3E] hover:text-[#D94326]"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="flex justify-end gap-2 border-t border-[#EFECE4] pt-4">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-full border border-[#D8D2C5] px-4 py-2 text-xs font-semibold text-[#5C5850]"
        >
          Отмена
        </button>
        <button
          type="submit"
          disabled={saving}
          className="rounded-full bg-[#2554E8] px-5 py-2 text-xs font-semibold text-white hover:bg-[#1D44C4] disabled:opacity-60"
        >
          {saving ? 'Сохраняем...' : 'Сохранить настройки'}
        </button>
      </div>
    </form>
  );
}
