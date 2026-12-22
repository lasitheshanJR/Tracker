import React, { useMemo, useState } from 'react';
import {
  Plus,
  Trash2,
  Search,
  ArrowDownCircle,
  ArrowUpCircle,
  Wallet,
  PiggyBank,
  AlertTriangle,
} from 'lucide-react';
import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  Tooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
} from 'recharts';
import { useApp } from '../context/AppContext';
import { CATEGORY_COLORS, EXPENSE_CATEGORIES } from '../data/constants';
import { formatCompactCurrency, formatCurrency, formatShortDate, getMonthKey } from '../utils/format';

export function FinancePage() {
  const { data, today, setQuickExpenseOpen, deleteTransaction } = useApp();
  const currency = data.settings.currency;

  const availableMonths = useMemo(() => {
    const set = new Set<string>([getMonthKey(today)]);
    data.transactions.forEach((tx) => set.add(getMonthKey(tx.date)));
    return Array.from(set).sort().reverse();
  }, [data.transactions, today]);

  const [selectedMonth, setSelectedMonth] = useState(getMonthKey(today));
  const [typeFilter, setTypeFilter] = useState<'all' | 'expense' | 'income'>('all');
  const [catFilter, setCatFilter] = useState<string>('All');
  const [search, setSearch] = useState('');

  const {
    monthTx,
    totalIncome,
    totalExpense,
    netCashflow,
    savingsRate,
    categoryBreakdown,
    dailySpendSeries,
    overBudgetCats,
  } = useMemo(() => {
    const list = data.transactions
      .filter((tx) => getMonthKey(tx.date) === selectedMonth)
      .sort((a, b) => b.date.localeCompare(a.date));

    let inc = 0;
    let exp = 0;
    const catMap: Record<string, number> = {};
    const dayMap: Record<string, number> = {};

    for (const tx of list) {
      if (tx.type === 'income') {
        inc += tx.amount;
      } else {
        exp += tx.amount;
        catMap[tx.category] = (catMap[tx.category] || 0) + tx.amount;
        const day = tx.date.slice(8, 10);
        dayMap[day] = (dayMap[day] || 0) + tx.amount;
      }
    }

    const cats = Object.entries(catMap)
      .map(([name, value]) => {
        const limit = data.settings.categoryBudgets[name] || 0;
        return {
          name,
          value,
          pct: exp > 0 ? (value / exp) * 100 : 0,
          limit,
          budgetPct: limit > 0 ? (value / limit) * 100 : 0,
          color: CATEGORY_COLORS[name] || '#64748b',
        };
      })
      .sort((a, b) => b.value - a.value);

    const days = Object.entries(dayMap)
      .map(([day, amount]) => ({ day: `Day ${Number(day)}`, sortKey: Number(day), amount }))
      .sort((a, b) => a.sortKey - b.sortKey);

    const over = cats.filter((c) => c.limit > 0 && c.value > c.limit);

    return {
      monthTx: list,
      totalIncome: inc,
      totalExpense: exp,
      netCashflow: inc - exp,
      savingsRate: inc > 0 ? ((inc - exp) / inc) * 100 : 0,
      categoryBreakdown: cats,
      dailySpendSeries: days,
      overBudgetCats: over,
    };
  }, [data.transactions, selectedMonth, data.settings.categoryBudgets]);

  const filteredLedger = useMemo(() => {
    const q = search.trim().toLowerCase();
    return monthTx.filter((tx) => {
      if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
      if (catFilter !== 'All' && tx.category !== catFilter) return false;
      if (!q) return true;
      return (
        tx.description.toLowerCase().includes(q) ||
        tx.category.toLowerCase().includes(q) ||
        tx.paymentMethod.toLowerCase().includes(q) ||
        (tx.note || '').toLowerCase().includes(q)
      );
    });
  }, [monthTx, typeFilter, catFilter, search]);

  const budgetUsedPct = data.settings.monthlyBudget > 0 ? (totalExpense / data.settings.monthlyBudget) * 100 : 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Financial Tracker</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Track income, expenses, budgets, and clearly see where you spend the most
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
          >
            {availableMonths.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
          <button
            onClick={() => setQuickExpenseOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Transaction
          </button>
        </div>
      </div>

      {/* Over-budget warning */}
      {overBudgetCats.length > 0 && (
        <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 flex items-start gap-2.5 text-xs text-rose-800">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <div>
            <strong>Budget alert:</strong> You exceeded your set limit in{' '}
            {overBudgetCats.map((c) => `${c.name} (${formatCurrency(c.value, currency)} / ${formatCurrency(c.limit, currency)})`).join(', ')}.
          </div>
        </div>
      )}

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="card p-5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-500">
            <span>Income</span>
            <ArrowUpCircle className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2 font-display text-2xl font-bold text-emerald-700">
            {formatCurrency(totalIncome, currency)}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {monthTx.filter((t) => t.type === 'income').length} inflow entries
          </div>
        </div>

        <div className="card p-5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-500">
            <span>Total Spent</span>
            <ArrowDownCircle className="w-4 h-4 text-rose-600" />
          </div>
          <div className="mt-2 font-display text-2xl font-bold text-rose-600">
            {formatCurrency(totalExpense, currency)}
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
            <span>Budget: {formatCompactCurrency(data.settings.monthlyBudget, currency)}</span>
            <span className={budgetUsedPct > 100 ? 'text-rose-600 font-bold' : 'font-semibold'}>
              {budgetUsedPct.toFixed(0)}%
            </span>
          </div>
          <div className="mt-1 h-1.5 rounded-full bg-slate-100 overflow-hidden">
            <div
              className={`h-full rounded-full ${
                budgetUsedPct > 100 ? 'bg-rose-500' : budgetUsedPct > 80 ? 'bg-amber-500' : 'bg-emerald-500'
              }`}
              style={{ width: `${Math.min(budgetUsedPct, 100)}%` }}
            />
          </div>
        </div>

        <div className="card p-5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-500">
            <span>Net Cashflow</span>
            <Wallet className="w-4 h-4 text-sky-600" />
          </div>
          <div className={`mt-2 font-display text-2xl font-bold ${netCashflow >= 0 ? 'text-slate-900' : 'text-rose-600'}`}>
            {netCashflow >= 0 ? '+' : ''}
            {formatCurrency(netCashflow, currency)}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Savings goal: {formatCompactCurrency(data.settings.monthlySavingsGoal, currency)}
          </div>
        </div>

        <div className="card p-5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-500">
            <span>Savings Rate</span>
            <PiggyBank className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="mt-2 font-display text-2xl font-bold text-indigo-700">
            {savingsRate.toFixed(1)}%
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Top spend: {categoryBreakdown[0]?.name || '—'}
          </div>
        </div>
      </div>

      {/* Charts Row: Where I Spent Most + Daily Spending Trend */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 card p-5 sm:p-6">
          <h2 className="font-display font-bold text-lg text-slate-900">Where I Spent Most</h2>
          <p className="text-xs text-slate-500 mb-4">Category ranking and budget utilization for {selectedMonth}</p>

          {categoryBreakdown.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-400">No expenses logged in {selectedMonth}.</div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
              <div className="md:col-span-5 h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryBreakdown}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={52}
                      outerRadius={84}
                      paddingAngle={2}
                    >
                      {categoryBreakdown.map((c) => (
                        <Cell key={c.name} fill={c.color} stroke="none" />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val: number) => formatCurrency(val, currency)}
                      contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0', fontSize: '12px' }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="md:col-span-7 space-y-3 max-h-64 overflow-y-auto pr-1">
                {categoryBreakdown.map((c) => (
                  <div key={c.name}>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="flex items-center gap-2 font-semibold text-slate-800 truncate">
                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: c.color }} />
                        {c.name}
                      </span>
                      <span className="text-slate-900 font-bold shrink-0 ml-2">
                        {formatCurrency(c.value, currency)}{' '}
                        <span className="text-slate-400 font-normal">({c.pct.toFixed(0)}%)</span>
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.min(c.limit > 0 ? c.budgetPct : c.pct, 100)}%`,
                          backgroundColor: c.limit > 0 && c.budgetPct > 100 ? '#e11d48' : c.color,
                        }}
                      />
                    </div>
                    {c.limit > 0 && (
                      <div className="flex justify-between text-[10px] mt-0.5 text-slate-400">
                        <span>Limit: {formatCompactCurrency(c.limit, currency)}</span>
                        <span className={c.budgetPct > 100 ? 'text-rose-600 font-semibold' : ''}>
                          {c.budgetPct.toFixed(0)}% used
                        </span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        <section className="lg:col-span-5 card p-5 sm:p-6">
          <h2 className="font-display font-bold text-lg text-slate-900">Daily Spending Trend</h2>
          <p className="text-xs text-slate-500 mb-4">Daily expense spikes during {selectedMonth}</p>

          {dailySpendSeries.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-400">No spending activity to plot.</div>
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dailySpendSeries} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="day" tick={{ fontSize: 10, fill: '#64748b' }} />
                  <YAxis
                    tick={{ fontSize: 10, fill: '#64748b' }}
                    tickFormatter={(v) => formatCompactCurrency(v, currency).replace('Rs. ', '')}
                  />
                  <Tooltip
                    formatter={(val: number) => formatCurrency(val, currency)}
                    contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0', fontSize: '12px' }}
                  />
                  <Bar dataKey="amount" fill="#f97316" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>

      {/* Transaction Ledger */}
      <section className="card p-5 sm:p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-4">
          <h2 className="font-display font-bold text-lg text-slate-900">
            Transactions Ledger ({filteredLedger.length})
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search description..."
                className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as 'all' | 'expense' | 'income')}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium"
            >
              <option value="all">All Types</option>
              <option value="expense">Expenses</option>
              <option value="income">Income</option>
            </select>
            <select
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium"
            >
              <option value="All">All Categories</option>
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filteredLedger.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-400">No transactions match your filters.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 pr-4">Date</th>
                  <th className="py-2.5 pr-4">Description</th>
                  <th className="py-2.5 pr-4">Category</th>
                  <th className="py-2.5 pr-4">Method</th>
                  <th className="py-2.5 pr-4 text-right">Amount</th>
                  <th className="py-2.5 w-10"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredLedger.map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-50/80">
                    <td className="py-3 pr-4 text-xs text-slate-500 whitespace-nowrap">{formatShortDate(tx.date)}</td>
                    <td className="py-3 pr-4">
                      <div className="font-medium text-slate-900">{tx.description}</div>
                      {tx.note && <div className="text-[11px] text-slate-400">{tx.note}</div>}
                    </td>
                    <td className="py-3 pr-4 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                        <span
                          className="w-2 h-2 rounded-full"
                          style={{ backgroundColor: CATEGORY_COLORS[tx.category] || '#64748b' }}
                        />
                        {tx.category}
                      </span>
                    </td>
                    <td className="py-3 pr-4 text-xs text-slate-500 whitespace-nowrap">{tx.paymentMethod}</td>
                    <td
                      className={`py-3 pr-4 text-right font-bold whitespace-nowrap ${
                        tx.type === 'income' ? 'text-emerald-600' : 'text-slate-900'
                      }`}
                    >
                      {tx.type === 'income' ? '+' : '-'}
                      {formatCurrency(tx.amount, currency)}
                    </td>
                    <td className="py-3 text-right">
                      <button
                        onClick={() => deleteTransaction(tx.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                        title="Delete transaction"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
