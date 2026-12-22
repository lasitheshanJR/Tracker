import { ExpenseCategory, IncomeCategory, DiaryMood, PaymentMethod, TaskCategory, EventCategory } from '../types';

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Food & Dining',
  'Groceries',
  'Transport',
  'Bills & Utilities',
  'Rent & Housing',
  'Shopping',
  'Health',
  'Entertainment',
  'Subscriptions',
  'Education',
  'Investments',
  'Family & Gifts',
  'Other',
];

export const INCOME_CATEGORIES: IncomeCategory[] = [
  'Salary',
  'Freelance',
  'Dividends',
  'Business',
  'Gift',
  'Refund',
  'Other Income',
];

export const PAYMENT_METHODS: PaymentMethod[] = ['Cash', 'Card', 'Bank Transfer', 'LankaQR', 'Wallet'];

export const TASK_CATEGORIES: TaskCategory[] = ['Work', 'Personal', 'Study', 'Health', 'Finance', 'Errands'];

export const EVENT_CATEGORIES: EventCategory[] = ['Work', 'Personal', 'Health', 'Family', 'Finance', 'Travel', 'Other'];

export const STOCK_SECTORS = [
  'Diversified Holdings',
  'Banking & Finance',
  'Telecommunications',
  'Consumer & Retail',
  'Energy & Utilities',
  'Manufacturing',
  'Healthcare',
  'Technology',
  'Index / ETF',
  'Real Estate',
  'Other',
];

export const CATEGORY_COLORS: Record<string, string> = {
  'Food & Dining': '#f97316',
  Groceries: '#10b981',
  Transport: '#3b82f6',
  'Bills & Utilities': '#eab308',
  'Rent & Housing': '#6366f1',
  Shopping: '#ec4899',
  Health: '#14b8a6',
  Entertainment: '#a855f7',
  Subscriptions: '#8b5cf6',
  Education: '#0ea5e9',
  Investments: '#059669',
  'Family & Gifts': '#f43f5e',
  Other: '#64748b',
  Salary: '#10b981',
  Freelance: '#0ea5e9',
  Dividends: '#14b8a6',
  Business: '#6366f1',
  Gift: '#f43f5e',
  Refund: '#8b5cf6',
  'Other Income': '#64748b',
};

export const STOCK_COLORS = [
  '#059669',
  '#2563eb',
  '#7c3aed',
  '#d97706',
  '#0891b2',
  '#dc2626',
  '#db2777',
  '#4f46e5',
  '#65a30d',
  '#475569',
];

export const MOOD_META: Record<DiaryMood, { label: string; emoji: string; color: string; bg: string }> = {
  great: { label: 'Great', emoji: '😄', color: 'text-emerald-700', bg: 'bg-emerald-50 border-emerald-200' },
  good: { label: 'Good', emoji: '🙂', color: 'text-sky-700', bg: 'bg-sky-50 border-sky-200' },
  okay: { label: 'Okay', emoji: '😐', color: 'text-amber-700', bg: 'bg-amber-50 border-amber-200' },
  low: { label: 'Low', emoji: '😔', color: 'text-indigo-700', bg: 'bg-indigo-50 border-indigo-200' },
  stressed: { label: 'Stressed', emoji: '😣', color: 'text-rose-700', bg: 'bg-rose-50 border-rose-200' },
};

export const PRIORITY_META = {
  high: { label: 'High', badge: 'bg-rose-50 text-rose-700 border-rose-200', dot: 'bg-rose-500' },
  medium: { label: 'Medium', badge: 'bg-amber-50 text-amber-700 border-amber-200', dot: 'bg-amber-500' },
  low: { label: 'Low', badge: 'bg-slate-100 text-slate-600 border-slate-200', dot: 'bg-slate-400' },
} as const;
