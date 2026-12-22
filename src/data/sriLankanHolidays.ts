import { SriLankanHoliday } from '../types';

/**
 * Official Sri Lankan Public (P), Bank (B), Mercantile (M), and Full Moon Poya Days
 * for 2026 and 2027 (based on Government Gazette / Central Bank of Sri Lanka).
 * Note: Islamic religious holidays (Id-Ul-Fitr, Id-Ul-Alha, Milad-Un-Nabi) may vary by moon sighting.
 */
export const SRI_LANKAN_HOLIDAYS: SriLankanHoliday[] = [
  // --- 2026 ---
  { date: '2026-01-03', name: 'Duruthu Full Moon Poya Day', public: true, bank: true, mercantile: true, poya: true },
  { date: '2026-01-15', name: 'Tamil Thai Pongal Day', public: true, bank: true, mercantile: true, poya: false },
  { date: '2026-02-01', name: 'Navam Full Moon Poya Day', public: true, bank: true, mercantile: true, poya: true },
  { date: '2026-02-04', name: 'Independence (National) Day', public: true, bank: true, mercantile: true, poya: false },
  { date: '2026-02-15', name: 'Maha Sivarathri Day', public: true, bank: true, mercantile: false, poya: false },
  { date: '2026-03-02', name: 'Medin Full Moon Poya Day', public: true, bank: true, mercantile: true, poya: true },
  { date: '2026-03-21', name: 'Id-Ul-Fitr (Ramazan Festival Day)', public: true, bank: true, mercantile: false, poya: false, note: 'Subject to moon sighting' },
  { date: '2026-04-01', name: 'Bak Full Moon Poya Day', public: true, bank: true, mercantile: true, poya: true },
  { date: '2026-04-03', name: 'Good Friday', public: true, bank: true, mercantile: false, poya: false },
  { date: '2026-04-13', name: 'Day Prior to Sinhala & Tamil New Year', public: true, bank: true, mercantile: true, poya: false },
  { date: '2026-04-14', name: 'Sinhala & Tamil New Year Day', public: true, bank: true, mercantile: true, poya: false },
  { date: '2026-05-01', name: 'Vesak Full Moon Poya Day & May Day', public: true, bank: true, mercantile: true, poya: true },
  { date: '2026-05-02', name: 'Day Following Vesak Full Moon Poya', public: false, bank: true, mercantile: true, poya: false },
  { date: '2026-05-28', name: 'Id-Ul-Alha (Hadji Festival Day)', public: true, bank: true, mercantile: false, poya: false, note: 'Subject to moon sighting' },
  { date: '2026-05-30', name: 'Adhi Poson Full Moon Poya Day', public: true, bank: true, mercantile: true, poya: true, note: 'Extra Poya Day' },
  { date: '2026-06-29', name: 'Poson Full Moon Poya Day', public: true, bank: true, mercantile: true, poya: true },
  { date: '2026-07-29', name: 'Esala Full Moon Poya Day', public: true, bank: true, mercantile: true, poya: true },
  { date: '2026-08-26', name: 'Milad-Un-Nabi (Holy Prophet’s Birthday)', public: true, bank: true, mercantile: true, poya: false, note: 'Subject to moon sighting' },
  { date: '2026-08-27', name: 'Nikini Full Moon Poya Day', public: true, bank: true, mercantile: true, poya: true },
  { date: '2026-09-26', name: 'Binara Full Moon Poya Day', public: true, bank: true, mercantile: true, poya: true },
  { date: '2026-10-25', name: 'Vap Full Moon Poya Day', public: true, bank: true, mercantile: true, poya: true },
  { date: '2026-11-08', name: 'Deepavali Festival Day', public: true, bank: true, mercantile: true, poya: false },
  { date: '2026-11-24', name: 'Il Full Moon Poya Day', public: true, bank: true, mercantile: true, poya: true },
  { date: '2026-12-23', name: 'Unduvap Full Moon Poya Day', public: true, bank: true, mercantile: true, poya: true },
  { date: '2026-12-25', name: 'Christmas Day', public: true, bank: true, mercantile: true, poya: false },

  // --- 2027 ---
  { date: '2027-01-15', name: 'Tamil Thai Pongal Day', public: true, bank: true, mercantile: true, poya: false },
  { date: '2027-01-22', name: 'Duruthu Full Moon Poya Day', public: true, bank: true, mercantile: false, poya: true },
  { date: '2027-02-04', name: 'Independence Day', public: true, bank: true, mercantile: true, poya: false },
  { date: '2027-02-20', name: 'Navam Full Moon Poya Day', public: true, bank: true, mercantile: false, poya: true },
  { date: '2027-03-06', name: 'Maha Sivarathri Day', public: true, bank: true, mercantile: false, poya: false },
  { date: '2027-03-10', name: 'Id-Ul-Fitr (Ramazan Festival Day)', public: true, bank: true, mercantile: false, poya: false, note: 'Subject to moon sighting' },
  { date: '2027-03-22', name: 'Medin Full Moon Poya Day', public: true, bank: true, mercantile: false, poya: true },
  { date: '2027-03-26', name: 'Good Friday', public: true, bank: true, mercantile: false, poya: false },
  { date: '2027-04-13', name: 'Day Prior to Sinhala & Tamil New Year', public: true, bank: true, mercantile: true, poya: false },
  { date: '2027-04-14', name: 'Sinhala & Tamil New Year Day', public: true, bank: true, mercantile: true, poya: false },
  { date: '2027-04-20', name: 'Bak Full Moon Poya Day', public: true, bank: true, mercantile: false, poya: true },
  { date: '2027-05-01', name: 'May Day (International Workers’ Day)', public: true, bank: true, mercantile: true, poya: false },
  { date: '2027-05-17', name: 'Id-Ul-Alha (Hadji Festival Day)', public: true, bank: true, mercantile: false, poya: false, note: 'Subject to moon sighting' },
  { date: '2027-05-19', name: 'Vesak Full Moon Poya Day', public: true, bank: true, mercantile: false, poya: true },
  { date: '2027-05-20', name: 'Day Following Vesak Full Moon Poya', public: true, bank: true, mercantile: true, poya: false },
  { date: '2027-06-18', name: 'Poson Full Moon Poya Day', public: true, bank: true, mercantile: false, poya: true },
  { date: '2027-07-18', name: 'Esala Full Moon Poya Day', public: true, bank: true, mercantile: false, poya: true },
  { date: '2027-08-15', name: 'Milad-Un-Nabi (Holy Prophet’s Birthday)', public: true, bank: true, mercantile: true, poya: false, note: 'Subject to moon sighting' },
  { date: '2027-08-16', name: 'Nikini Full Moon Poya Day', public: true, bank: true, mercantile: false, poya: true },
  { date: '2027-09-15', name: 'Binara Full Moon Poya Day', public: true, bank: true, mercantile: false, poya: true },
  { date: '2027-10-15', name: 'Vap Full Moon Poya Day', public: true, bank: true, mercantile: false, poya: true },
  { date: '2027-10-28', name: 'Deepavali Festival Day', public: true, bank: true, mercantile: false, poya: false },
  { date: '2027-11-13', name: 'Il Full Moon Poya Day', public: true, bank: true, mercantile: false, poya: true },
  { date: '2027-12-13', name: 'Unduvap Full Moon Poya Day', public: true, bank: true, mercantile: false, poya: true },
  { date: '2027-12-25', name: 'Christmas Day', public: true, bank: true, mercantile: true, poya: false },
];

export const HOLIDAY_MAP: Record<string, SriLankanHoliday> = Object.fromEntries(
  SRI_LANKAN_HOLIDAYS.map((h) => [h.date, h])
);

export function getHolidayByDate(dateStr: string): SriLankanHoliday | undefined {
  return HOLIDAY_MAP[dateStr];
}

export function getUpcomingHolidays(fromDateStr: string, limit = 4): SriLankanHoliday[] {
  return SRI_LANKAN_HOLIDAYS.filter((h) => h.date >= fromDateStr).slice(0, limit);
}

export function getHolidaysForYear(year: number): SriLankanHoliday[] {
  const prefix = String(year);
  return SRI_LANKAN_HOLIDAYS.filter((h) => h.date.startsWith(prefix));
}
