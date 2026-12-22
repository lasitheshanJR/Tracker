import React, { useState } from 'react';
import {
  Home,
  CheckSquare,
  Calendar as CalendarIcon,
  BookOpen,
  Wallet,
  TrendingUp,
  ShieldCheck,
  Settings,
  Plus,
  Moon,
  Menu,
  X,
  Sparkles,
  Lock,
  Eye,
  EyeOff,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useSecurity } from '../context/SecurityContext';
import { NavPage } from '../types';
import { getHolidayByDate, getUpcomingHolidays } from '../data/sriLankanHolidays';
import { formatLongDate, formatShortDate, relativeDayLabel } from '../utils/format';

const NAV_ITEMS: { id: NavPage; label: string; shortLabel: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'home', label: 'Home Overview', shortLabel: 'Home', icon: Home },
  { id: 'tasks', label: 'Tasks & Work', shortLabel: 'Work', icon: CheckSquare },
  { id: 'calendar', label: 'Sri Lankan Calendar', shortLabel: 'Calendar', icon: CalendarIcon },
  { id: 'diary', label: 'Daily Diary', shortLabel: 'Diary', icon: BookOpen },
  { id: 'finance', label: 'Financial Tracker', shortLabel: 'Finance', icon: Wallet },
  { id: 'stocks', label: 'Stock Tracker', shortLabel: 'Stocks', icon: TrendingUp },
  { id: 'security', label: 'Cyber Security', shortLabel: 'Security', icon: ShieldCheck },
  { id: 'settings', label: 'Settings & Backup', shortLabel: 'Settings', icon: Settings },
];

export function Layout({ children }: { children: React.ReactNode }) {
  const { activePage, setActivePage, today, data, setQuickExpenseOpen, openCalendarForDate } = useApp();
  const { lockVault, privacyMasked, togglePrivacyMask, isSaving, securityState } = useSecurity();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const todayHoliday = getHolidayByDate(today);
  const nextHoliday = getUpcomingHolidays(today, 2).find((h) => h.date !== today);
  const todayTasksPending = data.tasks.filter((t) => t.dueDate === today && t.status !== 'done').length;

  const handleNav = (id: NavPage) => {
    setActivePage(id);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen flex bg-[#f4f6f9] text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-slate-950 text-slate-200 border-r border-slate-800 z-30 no-print">
        {/* Brand */}
        <div className="px-5 py-5 flex items-center gap-3 border-b border-slate-800/80">
          <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-emerald-400 to-teal-600 flex items-center justify-center shadow-lg shadow-emerald-950/50">
            <Sparkles className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="font-display font-bold text-white text-base tracking-tight leading-none">LankaLife</div>
            <div className="text-[11px] text-slate-400 mt-1">Daily • Finance • Stocks</div>
          </div>
        </div>

        {/* Navigation */}
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                onClick={() => handleNav(item.id)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all cursor-pointer ${
                  active
                    ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/70'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className={`w-4 h-4 ${active ? 'text-emerald-400' : 'text-slate-400'}`} />
                  {item.label}
                </span>
                {item.id === 'tasks' && todayTasksPending > 0 && (
                  <span className="px-1.5 py-0.5 text-[11px] font-semibold rounded-full bg-amber-500/20 text-amber-300">
                    {todayTasksPending}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Next Sri Lankan Holiday Pill in Sidebar */}
        {(todayHoliday || nextHoliday) && (
          <div className="p-3 m-3 rounded-xl bg-slate-900 border border-slate-800">
            <button
              onClick={() => openCalendarForDate((todayHoliday || nextHoliday)!.date)}
              className="w-full text-left cursor-pointer group"
            >
              <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-amber-400">
                <Moon className="w-3 h-3" />
                {todayHoliday ? 'Today • SL Holiday' : `Next Holiday • ${relativeDayLabel(nextHoliday!.date, today)}`}
              </div>
              <div className="text-xs font-medium text-white mt-1 leading-snug group-hover:text-emerald-300 transition-colors">
                {(todayHoliday || nextHoliday)!.name}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                {formatShortDate((todayHoliday || nextHoliday)!.date)}
                {(todayHoliday || nextHoliday)!.poya ? ' • Poya Day' : ''}
              </div>
            </button>
          </div>
        )}

        {/* Quick Expense & Lock Buttons */}
        <div className="p-3 pt-0 space-y-2">
          <button
            onClick={() => setQuickExpenseOpen(true)}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm transition-colors cursor-pointer shadow-sm"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            Log Expense / Income
          </button>
          <button
            onClick={() => lockVault('manual')}
            className="w-full flex items-center justify-center gap-2 py-2 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-slate-200 font-semibold text-xs transition-colors cursor-pointer"
            title="Shortcut: Ctrl+Shift+L"
          >
            <Lock className="w-3.5 h-3.5 text-emerald-400" />
            Lock Encrypted Vault
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative w-72 max-w-[85vw] bg-slate-950 text-slate-200 flex flex-col h-full shadow-2xl">
            <div className="px-5 py-4 flex items-center justify-between border-b border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-emerald-400 to-teal-600 flex items-center justify-center">
                  <Sparkles className="w-4 h-4 text-white" />
                </div>
                <span className="font-display font-bold text-white text-base">LankaLife</span>
              </div>
              <button onClick={() => setMobileMenuOpen(false)} className="p-1.5 text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activePage === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => handleNav(item.id)}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium ${
                      active ? 'bg-emerald-500/15 text-emerald-300' : 'text-slate-400 hover:text-white hover:bg-slate-800/70'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {item.label}
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-800">
              <button
                onClick={() => {
                  setMobileMenuOpen(false);
                  setQuickExpenseOpen(true);
                }}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-semibold text-sm"
              >
                <Plus className="w-4 h-4" />
                Log Transaction
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 bg-white/85 backdrop-blur-md border-b border-slate-200/80 no-print">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 hover:bg-slate-100"
                aria-label="Open menu"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-slate-900 truncate">
                  {NAV_ITEMS.find((n) => n.id === activePage)?.label}
                </div>
                <div className="text-xs text-slate-500 truncate">{formatLongDate(today)}</div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {todayHoliday && (
                <button
                  onClick={() => openCalendarForDate(today)}
                  className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100 cursor-pointer"
                >
                  <Moon className="w-3.5 h-3.5 text-amber-600" />
                  {todayHoliday.name}
                </button>
              )}
              {!todayHoliday && nextHoliday && (
                <button
                  onClick={() => openCalendarForDate(nextHoliday.date)}
                  className="hidden xl:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-amber-50/80 text-amber-800 border border-amber-200/80 hover:bg-amber-100 cursor-pointer"
                >
                  <Moon className="w-3.5 h-3.5 text-amber-600" />
                  <span>
                    {relativeDayLabel(nextHoliday.date, today)}: {nextHoliday.name.replace('Full Moon ', '')}
                  </span>
                </button>
              )}
              <span
                className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-[11px] font-mono font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200"
                title={securityState?.totpEnabled ? 'AES-256-GCM Encrypted + 2FA' : 'AES-256-GCM Encrypted'}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${isSaving ? 'bg-amber-500 animate-ping' : 'bg-emerald-500'}`} />
                {isSaving ? 'Encrypting' : 'AES-256'}
              </span>
              <button
                onClick={togglePrivacyMask}
                className={`p-2 rounded-xl border text-xs transition-colors cursor-pointer ${
                  privacyMasked
                    ? 'bg-emerald-600 border-emerald-600 text-white'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
                title={privacyMasked ? 'Show sensitive content' : 'Privacy mask (blur sensitive content)'}
                aria-label="Toggle privacy masking"
              >
                {privacyMasked ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
              <button
                onClick={() => lockVault('manual')}
                className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
                title="Lock Vault (Ctrl+Shift+L)"
              >
                <Lock className="w-3.5 h-3.5 text-emerald-600" />
                <span className="hidden sm:inline">Lock</span>
              </button>
              <button
                onClick={() => setQuickExpenseOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Quick Add</span>
                <span className="sm:hidden">Add</span>
              </button>
            </div>
          </div>
        </header>

        {/* Page Body */}
        <main
          className={`flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-10 ${
            privacyMasked && activePage !== 'security' && activePage !== 'settings' ? 'privacy-masked' : ''
          }`}
        >
          {children}
        </main>

        {/* Mobile Bottom Navigation */}
        <nav className="lg:hidden fixed bottom-0 inset-x-0 z-20 bg-white/95 backdrop-blur-md border-t border-slate-200 px-1 py-1.5 flex items-center justify-around no-print">
          {NAV_ITEMS.slice(0, 6).map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                onClick={() => handleNav(item.id)}
                className={`flex flex-col items-center gap-0.5 px-2 py-1 rounded-xl text-[10px] font-medium transition-colors ${
                  active ? 'text-emerald-600' : 'text-slate-500'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span>{item.shortLabel}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
