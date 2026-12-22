import { AppData } from '../types';
import { createSampleData, DEFAULT_SETTINGS } from '../data/sampleData';

const STORAGE_KEY = 'lankalife_tracker_data_v1';

export function loadAppData(): AppData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createSampleData();
    const parsed = JSON.parse(raw) as Partial<AppData>;
    return {
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
      events: Array.isArray(parsed.events) ? parsed.events : [],
      diaryEntries: Array.isArray(parsed.diaryEntries) ? parsed.diaryEntries : [],
      transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
      stocks: Array.isArray(parsed.stocks) ? parsed.stocks : [],
      stockJournal: Array.isArray(parsed.stockJournal) ? parsed.stockJournal : [],
      settings: {
        ...DEFAULT_SETTINGS,
        ...(parsed.settings || {}),
        categoryBudgets: {
          ...DEFAULT_SETTINGS.categoryBudgets,
          ...(parsed.settings?.categoryBudgets || {}),
        },
      },
    };
  } catch {
    return createSampleData();
  }
}

export function saveAppData(data: AppData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (err) {
    console.error('Failed to persist data to localStorage', err);
  }
}

export function exportAppData(data: AppData): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `lankalife-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
