export type NavPage =
  | 'home'
  | 'tasks'
  | 'calendar'
  | 'diary'
  | 'finance'
  | 'stocks'
  | 'security'
  | 'settings';

export type TaskPriority = 'high' | 'medium' | 'low';
export type TaskStatus = 'todo' | 'in_progress' | 'done';
export type TaskCategory = 'Work' | 'Personal' | 'Study' | 'Health' | 'Finance' | 'Errands';

export interface TaskItem {
  id: string;
  title: string;
  notes?: string;
  dueDate: string; // YYYY-MM-DD
  startTime?: string; // HH:mm
  endTime?: string; // HH:mm
  priority: TaskPriority;
  status: TaskStatus;
  category: TaskCategory;
  estimatedHours?: number;
  loggedHours?: number;
  createdAt: string;
}

export type EventCategory = 'Work' | 'Personal' | 'Health' | 'Family' | 'Finance' | 'Travel' | 'Other';

export interface CalendarEvent {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  startTime?: string; // HH:mm
  endTime?: string; // HH:mm
  location?: string;
  category: EventCategory;
  important: boolean;
  notes?: string;
}

export type DiaryMood = 'great' | 'good' | 'okay' | 'low' | 'stressed';

export interface DiaryEntry {
  id: string;
  date: string; // YYYY-MM-DD (unique per day)
  title: string;
  mood: DiaryMood;
  energy: number; // 1 - 5
  content: string;
  highlights: string;
  gratitude: string;
  improvements: string; // What to improve tomorrow
  tags: string[];
  updatedAt: string;
}

export type TransactionType = 'expense' | 'income';

export type ExpenseCategory =
  | 'Food & Dining'
  | 'Groceries'
  | 'Transport'
  | 'Bills & Utilities'
  | 'Rent & Housing'
  | 'Shopping'
  | 'Health'
  | 'Entertainment'
  | 'Subscriptions'
  | 'Education'
  | 'Investments'
  | 'Family & Gifts'
  | 'Other';

export type IncomeCategory =
  | 'Salary'
  | 'Freelance'
  | 'Dividends'
  | 'Business'
  | 'Gift'
  | 'Refund'
  | 'Other Income';

export type PaymentMethod = 'Cash' | 'Card' | 'Bank Transfer' | 'LankaQR' | 'Wallet';

export interface Transaction {
  id: string;
  type: TransactionType;
  amount: number;
  category: ExpenseCategory | IncomeCategory | string;
  description: string;
  date: string; // YYYY-MM-DD
  paymentMethod: PaymentMethod;
  note?: string;
}

export interface CategoryBudget {
  category: ExpenseCategory;
  limit: number;
}

export type StockMarket = 'CSE' | 'US' | 'ETF' | 'Crypto' | 'Other';
export type StockStatus = 'Core Hold' | 'Accumulate' | 'Watchlist' | 'Review' | 'Trim';
export type StockRisk = 'Low' | 'Medium' | 'High';

export interface StockHolding {
  id: string;
  ticker: string;
  name: string;
  market: StockMarket;
  currency: 'LKR' | 'USD';
  sector: string;
  shares: number;
  avgBuyPrice: number;
  currentPrice: number;
  targetAllocationPct: number;
  dividendsReceived: number;
  status: StockStatus;
  risk: StockRisk;
  thesis: string;
  improvementNote: string; // Where I need to improve / action plan
  lastReviewed?: string; // YYYY-MM-DD
}

export interface StockJournalEntry {
  id: string;
  date: string; // YYYY-MM-DD
  ticker: string;
  action: 'Buy' | 'Sell' | 'Dividend' | 'Lesson' | 'Plan';
  shares?: number;
  price?: number;
  currency?: 'LKR' | 'USD';
  note: string;
  improvement: string;
}

export interface UserSettings {
  name: string;
  currency: 'LKR' | 'USD';
  usdToLkrRate: number;
  monthlyBudget: number;
  monthlySavingsGoal: number;
  dailyWorkHoursTarget: number;
  categoryBudgets: Record<string, number>;
  usingSampleData: boolean;
}

export interface AppData {
  tasks: TaskItem[];
  events: CalendarEvent[];
  diaryEntries: DiaryEntry[];
  transactions: Transaction[];
  stocks: StockHolding[];
  stockJournal: StockJournalEntry[];
  settings: UserSettings;
}

export interface SriLankanHoliday {
  date: string; // YYYY-MM-DD
  name: string;
  public: boolean;
  bank: boolean;
  mercantile: boolean;
  poya: boolean;
  note?: string;
}

export type SecurityAuditAction =
  | 'vault_created'
  | 'unlock_success'
  | 'unlock_recovery'
  | 'unlock_failed'
  | 'lock_manual'
  | 'lock_auto'
  | 'lock_tab_hide'
  | 'passphrase_changed'
  | 'recovery_rotated'
  | 'totp_enabled'
  | 'totp_disabled'
  | 'backup_exported'
  | 'backup_imported'
  | 'integrity_pass'
  | 'integrity_fail'
  | 'policy_updated'
  | 'legacy_migrated'
  | 'lockout_triggered';

export interface SecurityAuditEvent {
  id: string;
  timestamp: string; // ISO string
  action: SecurityAuditAction;
  severity: 'info' | 'warning' | 'critical';
  detail: string;
}

export interface SecurityConfig {
  autoLockMinutes: number; // 0 = never, otherwise 1, 2, 5, 15, 30
  lockOnTabHide: boolean;
  blurOnWindowBlur: boolean;
  defaultPrivacyMask: boolean;
  maxFailedAttemptsBeforeWipe: number; // 0 = disabled, otherwise 5..20
}

export interface VaultSecurityState {
  totpSecret: string | null;
  totpEnabled: boolean;
  config: SecurityConfig;
  auditLog: SecurityAuditEvent[];
  lastIntegrityCheck?: {
    timestamp: string;
    ok: boolean;
    ciphertextBytes: number;
  };
  lastUnlockAt?: string;
}

export interface VaultPayload {
  data: AppData;
  security: VaultSecurityState;
}
