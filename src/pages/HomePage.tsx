import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Wallet,
  TrendingUp,
  TrendingDown,
  Calendar as CalendarIcon,
  Clock,
  BookOpen,
  ArrowRight,
  Plus,
  Moon,
  AlertTriangle,
  Star,
  Flame,
  PieChart as PieIcon,
} from 'lucide-react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts';
import { useApp } from '../context/AppContext';
import { CATEGORY_COLORS, MOOD_META, PRIORITY_META } from '../data/constants';
import { getUpcomingHolidays } from '../data/sriLankanHolidays';
import {
  addDays,
  formatCompactCurrency,
  formatCurrency,
  formatShortDate,
  formatTime12,
  getGreeting,
  getMonthKey,
  relativeDayLabel,
} from '../utils/format';

export function HomePage() {
  const {
    data,
    today,
    setActivePage,
    toggleTaskDone,
    addTask,
    openDiaryForDate,
    openCalendarForDate,
    setQuickExpenseOpen,
  } = useApp();

  const [quickTaskTitle, setQuickTaskTitle] = useState('');
  const currency = data.settings.currency;
  const usdRate = data.settings.usdToLkrRate || 300;
  const currentMonth = getMonthKey(today);

  // Finance metrics
  const {
    spentToday,
    spentMonth,
    incomeMonth,
    topCategories,
    biggestCategory,
    budgetPct,
  } = useMemo(() => {
    let sToday = 0;
    let sMonth = 0;
    let iMonth = 0;
    const catTotals: Record<string, number> = {};

    for (const tx of data.transactions) {
      if (tx.type === 'expense') {
        if (tx.date === today) sToday += tx.amount;
        if (getMonthKey(tx.date) === currentMonth) {
          sMonth += tx.amount;
          catTotals[tx.category] = (catTotals[tx.category] || 0) + tx.amount;
        }
      } else if (getMonthKey(tx.date) === currentMonth) {
        iMonth += tx.amount;
      }
    }

    const sortedCats = Object.entries(catTotals)
      .map(([name, value]) => ({
        name,
        value,
        pct: sMonth > 0 ? (value / sMonth) * 100 : 0,
        color: CATEGORY_COLORS[name] || '#64748b',
      }))
      .sort((a, b) => b.value - a.value);

    const bPct = data.settings.monthlyBudget > 0 ? (sMonth / data.settings.monthlyBudget) * 100 : 0;

    return {
      spentToday: sToday,
      spentMonth: sMonth,
      incomeMonth: iMonth,
      topCategories: sortedCats,
      biggestCategory: sortedCats[0] || null,
      budgetPct: bPct,
    };
  }, [data.transactions, today, currentMonth, data.settings.monthlyBudget]);

  // Tasks for today & overdue
  const todayTasks = useMemo(() => {
    return data.tasks
      .filter((t) => t.dueDate === today)
      .sort((a, b) => {
        if (a.status === 'done' && b.status !== 'done') return 1;
        if (a.status !== 'done' && b.status === 'done') return -1;
        const timeA = a.startTime || '99:99';
        const timeB = b.startTime || '99:99';
        return timeA.localeCompare(timeB);
      });
  }, [data.tasks, today]);

  const overdueTasks = useMemo(
    () => data.tasks.filter((t) => t.dueDate < today && t.status !== 'done'),
    [data.tasks, today]
  );

  const completedToday = todayTasks.filter((t) => t.status === 'done').length;
  const loggedHoursToday = todayTasks.reduce((sum, t) => sum + (t.loggedHours || 0), 0);

  // Upcoming events (today through next 10 days)
  const upcomingEvents = useMemo(() => {
    const horizon = addDays(today, 10);
    return data.events
      .filter((e) => e.date >= today && e.date <= horizon)
      .sort((a, b) => {
        if (a.date !== b.date) return a.date.localeCompare(b.date);
        return (a.startTime || '99:99').localeCompare(b.startTime || '99:99');
      })
      .slice(0, 6);
  }, [data.events, today]);

  const upcomingHolidays = useMemo(() => getUpcomingHolidays(today, 3), [today]);

  // Today's diary
  const todayDiary = useMemo(() => data.diaryEntries.find((d) => d.date === today), [data.diaryEntries, today]);

  // Stock portfolio summary
  const stockSummary = useMemo(() => {
    const toDisplayCurrency = (val: number, stkCurr: 'LKR' | 'USD') => {
      if (currency === stkCurr) return val;
      return currency === 'LKR' ? val * usdRate : val / usdRate;
    };

    let invested = 0;
    let current = 0;
    let worstHolding: { ticker: string; pct: number; note: string } | null = null;

    for (const s of data.stocks) {
      if (s.status === 'Watchlist' || s.shares <= 0) continue;
      const inv = toDisplayCurrency(s.shares * s.avgBuyPrice, s.currency);
      const cur = toDisplayCurrency(s.shares * s.currentPrice, s.currency);
      invested += inv;
      current += cur;
      const pnlPct = inv > 0 ? ((cur - inv) / inv) * 100 : 0;
      if (!worstHolding || pnlPct < worstHolding.pct) {
        worstHolding = { ticker: s.ticker, pct: pnlPct, note: s.improvementNote };
      }
    }

    const pnl = current - invested;
    const pnlPct = invested > 0 ? (pnl / invested) * 100 : 0;
    return { invested, current, pnl, pnlPct, worstHolding };
  }, [data.stocks, currency, usdRate]);

  const handleQuickAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTaskTitle.trim()) return;
    addTask({
      title: quickTaskTitle.trim(),
      dueDate: today,
      priority: 'medium',
      status: 'todo',
      category: 'Work',
    });
    setQuickTaskTitle('');
  };

  const remainingBudget = data.settings.monthlyBudget - spentMonth;
  const taskCompletionPct = todayTasks.length > 0 ? Math.round((completedToday / todayTasks.length) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* Greeting Hero Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950 text-white p-6 sm:p-7 shadow-sm">
        <div className="absolute -right-12 -top-12 w-56 h-56 rounded-full bg-emerald-500/15 blur-3xl pointer-events-none" />
        <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-medium text-emerald-300 mb-1.5">
              <Flame className="w-3.5 h-3.5" />
              {data.diaryEntries.length} diary entries • {completedToday}/{todayTasks.length} tasks done today
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
              {getGreeting()}, {data.settings.name}
            </h1>
            <p className="text-slate-300 text-sm mt-1 max-w-xl">
              {biggestCategory
                ? `This month you've spent most on ${biggestCategory.name} (${formatCurrency(biggestCategory.value, currency)}). `
                : 'Start logging expenses to see where you spend most. '}
              {overdueTasks.length > 0
                ? `You have ${overdueTasks.length} overdue task${overdueTasks.length > 1 ? 's' : ''} needing attention.`
                : 'All earlier tasks are clear!'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5 shrink-0">
            <button
              onClick={() => openDiaryForDate(today)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-sm font-semibold transition-colors cursor-pointer backdrop-blur-xs"
            >
              <BookOpen className="w-4 h-4" />
              {todayDiary ? 'Update Diary' : 'Write Diary'}
            </button>
            <button
              onClick={() => setQuickExpenseOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-sm font-semibold transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              Log Spend
            </button>
          </div>
        </div>
      </div>

      {/* Top 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Spent Today & Month */}
        <button
          onClick={() => setActivePage('finance')}
          className="card card-hover p-5 text-left cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Spent This Month</span>
            <span className="h-8 w-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center">
              <Wallet className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-2 font-display text-2xl font-bold text-slate-900">
            {formatCurrency(spentMonth, currency)}
          </div>
          <div className="mt-1 flex items-center justify-between text-xs text-slate-500">
            <span>Today: <strong className="text-slate-800">{formatCurrency(spentToday, currency)}</strong></span>
            <span className={remainingBudget < 0 ? 'text-rose-600 font-semibold' : 'text-emerald-600 font-semibold'}>
              {budgetPct.toFixed(0)}% of budget
            </span>
          </div>
          <div className="mt-3 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${
                budgetPct > 100 ? 'bg-rose-500' : budgetPct > 80 ? 'bg-amber-500' : 'bg-emerald-500'
              }`}
              style={{ width: `${Math.min(budgetPct, 100)}%` }}
            />
          </div>
        </button>

        {/* Top Spending Category */}
        <button
          onClick={() => setActivePage('finance')}
          className="card card-hover p-5 text-left cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Spent Most On</span>
            <span className="h-8 w-8 rounded-lg bg-orange-50 text-orange-600 flex items-center justify-center">
              <PieIcon className="w-4 h-4" />
            </span>
          </div>
          {biggestCategory ? (
            <>
              <div className="mt-2 font-display text-xl font-bold text-slate-900 truncate">
                {biggestCategory.name}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                <strong className="text-slate-800">{formatCurrency(biggestCategory.value, currency)}</strong> •{' '}
                {biggestCategory.pct.toFixed(1)}% of monthly spend
              </div>
              <div className="mt-3 flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                Net Cashflow: {formatCompactCurrency(incomeMonth - spentMonth, currency)}
              </div>
            </>
          ) : (
            <div className="mt-3 text-sm text-slate-400">No expenses logged this month yet.</div>
          )}
        </button>

        {/* Today's Tasks & Work */}
        <button
          onClick={() => setActivePage('tasks')}
          className="card card-hover p-5 text-left cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Today’s Tasks</span>
            <span className="h-8 w-8 rounded-lg bg-sky-50 text-sky-600 flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-2 font-display text-2xl font-bold text-slate-900">
            {completedToday} / {todayTasks.length}
            <span className="text-sm font-medium text-slate-400 ml-1.5">done</span>
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Work logged: <strong className="text-slate-800">{loggedHoursToday.toFixed(1)}h</strong> / {data.settings.dailyWorkHoursTarget}h goal
          </div>
          <div className="mt-3 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
            <div className="h-full bg-sky-500 rounded-full transition-all" style={{ width: `${taskCompletionPct}%` }} />
          </div>
        </button>

        {/* Stock Portfolio Snapshot */}
        <button
          onClick={() => setActivePage('stocks')}
          className="card card-hover p-5 text-left cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Stock Portfolio</span>
            <span
              className={`h-8 w-8 rounded-lg flex items-center justify-center ${
                stockSummary.pnl >= 0 ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-600'
              }`}
            >
              {stockSummary.pnl >= 0 ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
            </span>
          </div>
          <div className="mt-2 font-display text-2xl font-bold text-slate-900">
            {formatCompactCurrency(stockSummary.current, currency)}
          </div>
          <div className="mt-1 text-xs flex items-center gap-1.5">
            <span className={stockSummary.pnl >= 0 ? 'text-emerald-600 font-semibold' : 'text-rose-600 font-semibold'}>
              {stockSummary.pnl >= 0 ? '+' : ''}
              {formatCompactCurrency(stockSummary.pnl, currency)} ({stockSummary.pnlPct.toFixed(1)}%)
            </span>
          </div>
          {stockSummary.worstHolding && stockSummary.worstHolding.pct < 0 ? (
            <div className="mt-3 text-[11px] text-amber-700 font-medium truncate">
              Review: {stockSummary.worstHolding.ticker} ({stockSummary.worstHolding.pct.toFixed(1)}%)
            </div>
          ) : (
            <div className="mt-3 text-[11px] text-slate-500">
              {data.stocks.filter((s) => s.status !== 'Watchlist').length} active holdings
            </div>
          )}
        </button>
      </div>

      {/* Main 2-Column Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: What I need to do today + Where I spent most */}
        <div className="lg:col-span-7 space-y-6">
          {/* Today's Tasks Card */}
          <section className="card p-5 sm:p-6">
            <div className="flex items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="font-display font-bold text-slate-900 text-lg">What I Need To Do Today</h2>
                <p className="text-xs text-slate-500 mt-0.5">Check off tasks or schedule a quick new item</p>
              </div>
              <button
                onClick={() => setActivePage('tasks')}
                className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1 cursor-pointer"
              >
                Full Work Tracker <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <form onSubmit={handleQuickAddTask} className="flex gap-2 mb-4">
              <input
                type="text"
                value={quickTaskTitle}
                onChange={(e) => setQuickTaskTitle(e.target.value)}
                placeholder="Add a task for today..."
                className="flex-1 px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold cursor-pointer shrink-0"
              >
                Add
              </button>
            </form>

            {overdueTasks.length > 0 && (
              <div className="mb-3 p-3 rounded-xl bg-rose-50 border border-rose-200/80 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs text-rose-800 font-medium">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>
                    {overdueTasks.length} overdue task{overdueTasks.length > 1 ? 's' : ''} from earlier days
                  </span>
                </div>
                <button
                  onClick={() => setActivePage('tasks')}
                  className="text-xs font-semibold text-rose-700 hover:underline cursor-pointer shrink-0"
                >
                  Review
                </button>
              </div>
            )}

            <div className="space-y-2">
              {todayTasks.length === 0 ? (
                <div className="py-8 text-center text-sm text-slate-400">
                  No tasks scheduled for today yet. Add one above!
                </div>
              ) : (
                todayTasks.map((task) => {
                  const done = task.status === 'done';
                  const pMeta = PRIORITY_META[task.priority];
                  return (
                    <div
                      key={task.id}
                      className={`flex items-start gap-3 p-3 rounded-xl border transition-colors ${
                        done ? 'bg-slate-50/70 border-slate-100' : 'bg-white border-slate-200/80 hover:border-slate-300'
                      }`}
                    >
                      <button
                        onClick={() => toggleTaskDone(task.id)}
                        className="mt-0.5 text-slate-400 hover:text-emerald-600 cursor-pointer shrink-0"
                        aria-label="Toggle task complete"
                      >
                        {done ? (
                          <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                        ) : (
                          <Circle className="w-5 h-5" />
                        )}
                      </button>
                      <div className="flex-1 min-w-0">
                        <div className={`text-sm font-medium ${done ? 'line-through text-slate-400' : 'text-slate-900'}`}>
                          {task.title}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                          {task.startTime && (
                            <span className="inline-flex items-center gap-1 font-medium text-slate-600">
                              <Clock className="w-3 h-3" />
                              {formatTime12(task.startTime)}
                              {task.endTime ? ` – ${formatTime12(task.endTime)}` : ''}
                            </span>
                          )}
                          <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 font-medium">
                            {task.category}
                          </span>
                          <span className={`px-2 py-0.5 rounded-full border font-medium ${pMeta.badge}`}>
                            {pMeta.label}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>

          {/* Where I Spent Most Card */}
          <section className="card p-5 sm:p-6">
            <div className="flex items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="font-display font-bold text-slate-900 text-lg">Where I Spent Most</h2>
                <p className="text-xs text-slate-500 mt-0.5">This month’s top spending categories</p>
              </div>
              <button
                onClick={() => setActivePage('finance')}
                className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1 cursor-pointer"
              >
                Full Finances <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {topCategories.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-400">
                No spending recorded this month yet.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-center">
                <div className="sm:col-span-5 h-48">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={topCategories.slice(0, 6)}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={48}
                        outerRadius={76}
                        paddingAngle={2}
                      >
                        {topCategories.slice(0, 6).map((cat) => (
                          <Cell key={cat.name} fill={cat.color} stroke="none" />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(val: number) => formatCurrency(val, currency)}
                        contentStyle={{
                          borderRadius: '12px',
                          border: '1px solid #e2e8f0',
                          fontSize: '12px',
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="sm:col-span-7 space-y-3">
                  {topCategories.slice(0, 5).map((cat) => (
                    <div key={cat.name}>
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="flex items-center gap-2 font-medium text-slate-700 truncate">
                          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: cat.color }} />
                          {cat.name}
                        </span>
                        <span className="font-semibold text-slate-900 shrink-0 ml-2">
                          {formatCurrency(cat.value, currency)}{' '}
                          <span className="text-slate-400 font-normal">({cat.pct.toFixed(0)}%)</span>
                        </span>
                      </div>
                      <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${Math.min(cat.pct, 100)}%`, backgroundColor: cat.color }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        </div>

        {/* Right Column: Important Events & Schedule, Sri Lankan Holidays, Diary Snapshot */}
        <div className="lg:col-span-5 space-y-6">
          {/* Important Events & Schedule */}
          <section className="card p-5 sm:p-6">
            <div className="flex items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="font-display font-bold text-slate-900 text-lg">Important Events & Schedule</h2>
                <p className="text-xs text-slate-500 mt-0.5">Today & upcoming 10 days</p>
              </div>
              <button
                onClick={() => setActivePage('calendar')}
                className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1 cursor-pointer"
              >
                Calendar <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {upcomingEvents.length === 0 ? (
              <div className="py-6 text-center text-sm text-slate-400">
                No upcoming events. Add one from the Calendar page.
              </div>
            ) : (
              <div className="space-y-2.5">
                {upcomingEvents.map((ev) => (
                  <button
                    key={ev.id}
                    onClick={() => openCalendarForDate(ev.date)}
                    className={`w-full text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                      ev.important
                        ? 'bg-amber-50/50 border-amber-200 hover:border-amber-300'
                        : 'bg-slate-50/60 border-slate-200/80 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2 min-w-0">
                        {ev.important ? (
                          <Star className="w-4 h-4 text-amber-500 fill-amber-400 shrink-0 mt-0.5" />
                        ) : (
                          <CalendarIcon className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                        )}
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900 truncate">{ev.title}</div>
                          <div className="text-xs text-slate-500 mt-0.5">
                            <span className="font-medium text-slate-700">{relativeDayLabel(ev.date, today)}</span>
                            {ev.startTime ? ` • ${formatTime12(ev.startTime)}` : ''}
                            {ev.location ? ` • ${ev.location}` : ''}
                          </div>
                        </div>
                      </div>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-600 shrink-0">
                        {ev.category}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* Upcoming Sri Lankan Holidays */}
          <section className="card p-5 sm:p-6">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Moon className="w-4 h-4 text-amber-500" />
                <h2 className="font-display font-bold text-slate-900 text-base">Upcoming Sri Lankan Holidays</h2>
              </div>
              <button
                onClick={() => setActivePage('calendar')}
                className="text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
              >
                All
              </button>
            </div>
            <div className="space-y-2">
              {upcomingHolidays.map((h) => (
                <button
                  key={h.date}
                  onClick={() => openCalendarForDate(h.date)}
                  className="w-full flex items-center justify-between gap-3 p-2.5 rounded-xl bg-amber-50/40 hover:bg-amber-50 border border-amber-100 text-left cursor-pointer transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 truncate">{h.name}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {formatShortDate(h.date)} • {relativeDayLabel(h.date, today)}
                    </div>
                  </div>
                  <div className="flex gap-1 shrink-0">
                    {h.poya && (
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-200/80 text-amber-900">
                        POYA
                      </span>
                    )}
                    {h.mercantile && (
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">
                        M
                      </span>
                    )}
                  </div>
                </button>
              ))}
            </div>
          </section>

          {/* Daily Diary Snapshot */}
          <section className="card p-5 sm:p-6">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-indigo-600" />
                <h2 className="font-display font-bold text-slate-900 text-base">Today’s Diary Update</h2>
              </div>
              <button
                onClick={() => openDiaryForDate(today)}
                className="text-xs font-semibold text-indigo-600 hover:underline cursor-pointer"
              >
                {todayDiary ? 'Edit' : 'Write'}
              </button>
            </div>
            {todayDiary ? (
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <span className={`px-2 py-0.5 text-xs font-semibold rounded-full border ${MOOD_META[todayDiary.mood].bg} ${MOOD_META[todayDiary.mood].color}`}>
                    {MOOD_META[todayDiary.mood].emoji} {MOOD_META[todayDiary.mood].label}
                  </span>
                  <span className="text-xs text-slate-500">Energy {todayDiary.energy}/5</span>
                </div>
                <div className="text-sm font-semibold text-slate-900">{todayDiary.title || 'Untitled Entry'}</div>
                <p className="text-xs text-slate-600 mt-1 line-clamp-3 leading-relaxed">{todayDiary.content}</p>
              </div>
            ) : (
              <div className="p-4 rounded-xl bg-indigo-50/50 border border-dashed border-indigo-200 text-center">
                <p className="text-xs text-slate-600 mb-3">
                  You haven’t written today’s diary reflection yet. Take 2 minutes to log wins & improvements.
                </p>
                <button
                  onClick={() => openDiaryForDate(today)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold cursor-pointer"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  Start Today’s Entry
                </button>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
