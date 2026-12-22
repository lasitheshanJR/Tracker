import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import {
  AppData,
  CalendarEvent,
  DiaryEntry,
  NavPage,
  StockHolding,
  StockJournalEntry,
  TaskItem,
  TaskStatus,
  Transaction,
  UserSettings,
} from '../types';
import { createEmptyData, createSampleData } from '../data/sampleData';
import { createId, toLocalDateStr } from '../utils/format';

interface AppContextValue {
  data: AppData;
  today: string;
  activePage: NavPage;
  setActivePage: (page: NavPage) => void;
  selectedDate: string;
  setSelectedDate: (date: string) => void;
  openDiaryForDate: (date: string) => void;
  openCalendarForDate: (date: string) => void;
  quickExpenseOpen: boolean;
  setQuickExpenseOpen: (open: boolean) => void;

  // Tasks
  addTask: (task: Omit<TaskItem, 'id' | 'createdAt'>) => void;
  updateTask: (id: string, patch: Partial<TaskItem>) => void;
  toggleTaskDone: (id: string) => void;
  deleteTask: (id: string) => void;

  // Events
  addEvent: (event: Omit<CalendarEvent, 'id'>) => void;
  updateEvent: (id: string, patch: Partial<CalendarEvent>) => void;
  deleteEvent: (id: string) => void;

  // Diary
  upsertDiaryEntry: (entry: Omit<DiaryEntry, 'id' | 'updatedAt'> & { id?: string }) => void;
  deleteDiaryEntry: (id: string) => void;

  // Finance
  addTransaction: (tx: Omit<Transaction, 'id'>) => void;
  updateTransaction: (id: string, patch: Partial<Transaction>) => void;
  deleteTransaction: (id: string) => void;

  // Stocks
  addStock: (stock: Omit<StockHolding, 'id'>) => void;
  updateStock: (id: string, patch: Partial<StockHolding>) => void;
  deleteStock: (id: string) => void;
  addStockJournal: (entry: Omit<StockJournalEntry, 'id'>) => void;
  deleteStockJournal: (id: string) => void;

  // Settings & Data Management
  updateSettings: (patch: Partial<UserSettings>) => void;
  replaceAllData: (next: AppData) => void;
  clearAllData: () => void;
  resetSampleData: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({
  initialData,
  onDataChange,
  children,
}: {
  initialData: AppData;
  onDataChange: (next: AppData) => void;
  children: React.ReactNode;
}) {
  const [data, setData] = useState<AppData>(initialData);
  const [activePage, setActivePage] = useState<NavPage>('home');
  const [today] = useState<string>(() => toLocalDateStr());
  const [selectedDate, setSelectedDate] = useState<string>(() => toLocalDateStr());
  const [quickExpenseOpen, setQuickExpenseOpen] = useState(false);
  const isFirstRender = useRef(true);

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    onDataChange(data);
  }, [data, onDataChange]);

  const openDiaryForDate = useCallback((date: string) => {
    setSelectedDate(date);
    setActivePage('diary');
  }, []);

  const openCalendarForDate = useCallback((date: string) => {
    setSelectedDate(date);
    setActivePage('calendar');
  }, []);

  // Tasks
  const addTask = useCallback((task: Omit<TaskItem, 'id' | 'createdAt'>) => {
    const newTask: TaskItem = {
      ...task,
      id: createId('task'),
      createdAt: toLocalDateStr(),
    };
    setData((prev) => ({ ...prev, tasks: [newTask, ...prev.tasks] }));
  }, []);

  const updateTask = useCallback((id: string, patch: Partial<TaskItem>) => {
    setData((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)),
    }));
  }, []);

  const toggleTaskDone = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => {
        if (t.id !== id) return t;
        const nextStatus: TaskStatus = t.status === 'done' ? 'todo' : 'done';
        return {
          ...t,
          status: nextStatus,
          loggedHours:
            nextStatus === 'done' && !t.loggedHours && t.estimatedHours ? t.estimatedHours : t.loggedHours,
        };
      }),
    }));
  }, []);

  const deleteTask = useCallback((id: string) => {
    setData((prev) => ({ ...prev, tasks: prev.tasks.filter((t) => t.id !== id) }));
  }, []);

  // Events
  const addEvent = useCallback((event: Omit<CalendarEvent, 'id'>) => {
    const newEvent: CalendarEvent = { ...event, id: createId('evt') };
    setData((prev) => ({ ...prev, events: [...prev.events, newEvent] }));
  }, []);

  const updateEvent = useCallback((id: string, patch: Partial<CalendarEvent>) => {
    setData((prev) => ({
      ...prev,
      events: prev.events.map((e) => (e.id === id ? { ...e, ...patch } : e)),
    }));
  }, []);

  const deleteEvent = useCallback((id: string) => {
    setData((prev) => ({ ...prev, events: prev.events.filter((e) => e.id !== id) }));
  }, []);

  // Diary
  const upsertDiaryEntry = useCallback(
    (entry: Omit<DiaryEntry, 'id' | 'updatedAt'> & { id?: string }) => {
      const updatedAt = toLocalDateStr();
      setData((prev) => {
        const existingIndex = prev.diaryEntries.findIndex(
          (d) => d.date === entry.date || (entry.id && d.id === entry.id)
        );
        if (existingIndex >= 0) {
          const next = [...prev.diaryEntries];
          next[existingIndex] = {
            ...next[existingIndex],
            ...entry,
            updatedAt,
          };
          return { ...prev, diaryEntries: next };
        }
        const created: DiaryEntry = {
          ...entry,
          id: createId('diary'),
          updatedAt,
        };
        return { ...prev, diaryEntries: [created, ...prev.diaryEntries] };
      });
    },
    []
  );

  const deleteDiaryEntry = useCallback((id: string) => {
    setData((prev) => ({ ...prev, diaryEntries: prev.diaryEntries.filter((d) => d.id !== id) }));
  }, []);

  // Finance
  const addTransaction = useCallback((tx: Omit<Transaction, 'id'>) => {
    const created: Transaction = { ...tx, id: createId('tx') };
    setData((prev) => ({ ...prev, transactions: [created, ...prev.transactions] }));
  }, []);

  const updateTransaction = useCallback((id: string, patch: Partial<Transaction>) => {
    setData((prev) => ({
      ...prev,
      transactions: prev.transactions.map((t) => (t.id === id ? { ...t, ...patch } : t)),
    }));
  }, []);

  const deleteTransaction = useCallback((id: string) => {
    setData((prev) => ({ ...prev, transactions: prev.transactions.filter((t) => t.id !== id) }));
  }, []);

  // Stocks
  const addStock = useCallback((stock: Omit<StockHolding, 'id'>) => {
    const created: StockHolding = { ...stock, id: createId('stk') };
    setData((prev) => ({ ...prev, stocks: [...prev.stocks, created] }));
  }, []);

  const updateStock = useCallback((id: string, patch: Partial<StockHolding>) => {
    setData((prev) => ({
      ...prev,
      stocks: prev.stocks.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    }));
  }, []);

  const deleteStock = useCallback((id: string) => {
    setData((prev) => ({ ...prev, stocks: prev.stocks.filter((s) => s.id !== id) }));
  }, []);

  const addStockJournal = useCallback((entry: Omit<StockJournalEntry, 'id'>) => {
    const created: StockJournalEntry = { ...entry, id: createId('sj') };
    setData((prev) => ({ ...prev, stockJournal: [created, ...prev.stockJournal] }));
  }, []);

  const deleteStockJournal = useCallback((id: string) => {
    setData((prev) => ({ ...prev, stockJournal: prev.stockJournal.filter((j) => j.id !== id) }));
  }, []);

  // Settings
  const updateSettings = useCallback((patch: Partial<UserSettings>) => {
    setData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        ...patch,
        categoryBudgets: patch.categoryBudgets
          ? { ...prev.settings.categoryBudgets, ...patch.categoryBudgets }
          : prev.settings.categoryBudgets,
      },
    }));
  }, []);

  const replaceAllData = useCallback((next: AppData) => {
    setData(next);
  }, []);

  const clearAllData = useCallback(() => {
    setData((prev) => createEmptyData(prev.settings));
  }, []);

  const resetSampleData = useCallback(() => {
    setData(createSampleData());
  }, []);

  return (
    <AppContext.Provider
      value={{
        data,
        today,
        activePage,
        setActivePage,
        selectedDate,
        setSelectedDate,
        openDiaryForDate,
        openCalendarForDate,
        quickExpenseOpen,
        setQuickExpenseOpen,
        addTask,
        updateTask,
        toggleTaskDone,
        deleteTask,
        addEvent,
        updateEvent,
        deleteEvent,
        upsertDiaryEntry,
        deleteDiaryEntry,
        addTransaction,
        updateTransaction,
        deleteTransaction,
        addStock,
        updateStock,
        deleteStock,
        addStockJournal,
        deleteStockJournal,
        updateSettings,
        replaceAllData,
        clearAllData,
        resetSampleData,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
