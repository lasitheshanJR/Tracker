import React, { useMemo, useState } from 'react';
import {
  Plus,
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  Lightbulb,
  Trash2,
  Edit3,
  BookMarked,
  X,
  PieChart as PieIcon,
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
import { STOCK_COLORS, STOCK_SECTORS } from '../data/constants';
import { StockHolding, StockMarket, StockRisk, StockStatus } from '../types';
import { formatCompactCurrency, formatCurrency, formatShortDate } from '../utils/format';

const EMPTY_STOCK = {
  ticker: '',
  name: '',
  market: 'CSE' as StockMarket,
  currency: 'LKR' as 'LKR' | 'USD',
  sector: 'Banking & Finance',
  shares: '',
  avgBuyPrice: '',
  currentPrice: '',
  targetAllocationPct: '10',
  dividendsReceived: '0',
  status: 'Core Hold' as StockStatus,
  risk: 'Medium' as StockRisk,
  thesis: '',
  improvementNote: '',
};

export function StocksPage() {
  const { data, today, addStock, updateStock, deleteStock, addStockJournal, deleteStockJournal } = useApp();
  const displayCurrency = data.settings.currency;
  const usdRate = data.settings.usdToLkrRate || 300;

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<StockHolding | null>(null);
  const [form, setForm] = useState(EMPTY_STOCK);

  const [journalForm, setJournalForm] = useState({
    ticker: '',
    action: 'Lesson' as 'Buy' | 'Sell' | 'Dividend' | 'Lesson' | 'Plan',
    note: '',
    improvement: '',
  });

  const toDisplay = (value: number, from: 'LKR' | 'USD') => {
    if (from === displayCurrency) return value;
    return displayCurrency === 'LKR' ? value * usdRate : value / usdRate;
  };

  // Portfolio Analytics + Automated "Where I Need to Improve" Insights
  const {
    holdingsEnriched,
    totalInvested,
    totalCurrent,
    totalDividends,
    totalPnl,
    totalPnlPct,
    sectorData,
    allocationData,
    insights,
  } = useMemo(() => {
    const active = data.stocks.filter((s) => s.status !== 'Watchlist' && s.shares > 0);
    let invSum = 0;
    let curSum = 0;
    let divSum = 0;

    const intermediate = data.stocks.map((s) => {
      const isWatch = s.status === 'Watchlist' || s.shares <= 0;
      const invNative = s.shares * s.avgBuyPrice;
      const curNative = s.shares * s.currentPrice;
      const invDisp = isWatch ? 0 : toDisplay(invNative, s.currency);
      const curDisp = isWatch ? 0 : toDisplay(curNative, s.currency);
      const divDisp = toDisplay(s.dividendsReceived || 0, s.currency);
      const pnlDisp = curDisp - invDisp;
      const pnlPct = invDisp > 0 ? (pnlDisp / invDisp) * 100 : 0;

      if (!isWatch) {
        invSum += invDisp;
        curSum += curDisp;
        divSum += divDisp;
      }

      return { ...s, isWatch, invNative, curNative, invDisp, curDisp, divDisp, pnlDisp, pnlPct };
    });

    const enriched = intermediate.map((h) => ({
      ...h,
      actualWeight: curSum > 0 && !h.isWatch ? (h.curDisp / curSum) * 100 : 0,
      drift: curSum > 0 && !h.isWatch ? (h.curDisp / curSum) * 100 - h.targetAllocationPct : 0,
    }));

    const secMap: Record<string, number> = {};
    enriched.filter((h) => !h.isWatch).forEach((h) => {
      secMap[h.sector] = (secMap[h.sector] || 0) + h.curDisp;
    });

    const secData = Object.entries(secMap)
      .map(([name, value], i) => ({
        name,
        value,
        pct: curSum > 0 ? (value / curSum) * 100 : 0,
        color: STOCK_COLORS[i % STOCK_COLORS.length],
      }))
      .sort((a, b) => b.value - a.value);

    const allocData = enriched
      .filter((h) => !h.isWatch)
      .map((h) => ({
        ticker: h.ticker.replace('.N0000', ''),
        invested: Math.round(h.invDisp),
        current: Math.round(h.curDisp),
        actual: Number(h.actualWeight.toFixed(1)),
        target: h.targetAllocationPct,
      }))
      .sort((a, b) => b.current - a.current);

    // Build actionable "Where I Need to Improve" insights
    const autoInsights: { type: 'warn' | 'tip' | 'good'; title: string; detail: string }[] = [];

    if (secData[0] && secData[0].pct >= 35) {
      autoInsights.push({
        type: 'warn',
        title: `High concentration in ${secData[0].name} (${secData[0].pct.toFixed(1)}%)`,
        detail: 'Consider channeling new investments into underweight sectors to reduce single-sector drawdown risk.',
      });
    }

    const losers = enriched.filter((h) => !h.isWatch && h.pnlPct < -2).sort((a, b) => a.pnlPct - b.pnlPct);
    losers.forEach((l) => {
      autoInsights.push({
        type: 'warn',
        title: `${l.ticker} is down ${l.pnlPct.toFixed(1)}% vs average cost`,
        detail: l.improvementNote || 'Revisit your thesis and earnings trend before averaging down or trimming.',
      });
    });

    const overweight = enriched.filter((h) => !h.isWatch && h.drift > 5);
    if (overweight.length > 0) {
      autoInsights.push({
        type: 'tip',
        title: `Overweight vs target: ${overweight.map((o) => `${o.ticker.replace('.N0000', '')} (+${o.drift.toFixed(1)}%)`).join(', ')}`,
        detail: 'Pause topping up overweight holdings and redirect fresh savings toward underweight targets.',
      });
    }

    const underweight = enriched.filter((h) => !h.isWatch && h.drift < -4);
    if (underweight.length > 0) {
      autoInsights.push({
        type: 'tip',
        title: `Room to accumulate: ${underweight.map((u) => `${u.ticker.replace('.N0000', '')} (${u.drift.toFixed(1)}%)`).join(', ')}`,
        detail: 'These positions sit below your target portfolio allocation — prioritize them on healthy dips.',
      });
    }

    const usdShare =
      curSum > 0
        ? (enriched.filter((h) => !h.isWatch && h.currency === 'USD').reduce((s, h) => s + h.curDisp, 0) / curSum) * 100
        : 0;
    if (active.length > 0 && usdShare < 20) {
      autoInsights.push({
        type: 'tip',
        title: `Low global / USD hedge (${usdShare.toFixed(1)}%)`,
        detail: 'Adding broad global USD ETFs over time helps balance local currency (LKR) exposure.',
      });
    }

    if (divSum > 0) {
      autoInsights.push({
        type: 'good',
        title: `${formatCurrency(divSum, displayCurrency)} in recorded dividends`,
        detail: 'Reinvest payouts straight into underweight high-conviction positions to boost compounding.',
      });
    }

    if (active.length === 0) {
      autoInsights.push({
        type: 'tip',
        title: 'Start tracking your investments',
        detail: 'Add your first CSE or global holding to unlock allocation charts and improvement insights.',
      });
    }

    return {
      holdingsEnriched: enriched,
      totalInvested: invSum,
      totalCurrent: curSum,
      totalDividends: divSum,
      totalPnl: curSum - invSum,
      totalPnlPct: invSum > 0 ? ((curSum - invSum) / invSum) * 100 : 0,
      sectorData: secData,
      allocationData: allocData,
      insights: autoInsights,
    };
  }, [data.stocks, displayCurrency, usdRate]);

  const openNew = () => {
    setEditing(null);
    setForm({ ...EMPTY_STOCK });
    setModalOpen(true);
  };

  const openEdit = (s: StockHolding) => {
    setEditing(s);
    setForm({
      ticker: s.ticker,
      name: s.name,
      market: s.market,
      currency: s.currency,
      sector: s.sector,
      shares: String(s.shares),
      avgBuyPrice: String(s.avgBuyPrice),
      currentPrice: String(s.currentPrice),
      targetAllocationPct: String(s.targetAllocationPct),
      dividendsReceived: String(s.dividendsReceived || 0),
      status: s.status,
      risk: s.risk,
      thesis: s.thesis,
      improvementNote: s.improvementNote,
    });
    setModalOpen(true);
  };

  const handleSaveStock = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.ticker.trim()) return;
    const payload = {
      ticker: form.ticker.trim().toUpperCase(),
      name: form.name.trim() || form.ticker.trim().toUpperCase(),
      market: form.market,
      currency: form.currency,
      sector: form.sector,
      shares: Number(form.shares) || 0,
      avgBuyPrice: Number(form.avgBuyPrice) || 0,
      currentPrice: Number(form.currentPrice) || Number(form.avgBuyPrice) || 0,
      targetAllocationPct: Number(form.targetAllocationPct) || 0,
      dividendsReceived: Number(form.dividendsReceived) || 0,
      status: form.status,
      risk: form.risk,
      thesis: form.thesis.trim(),
      improvementNote: form.improvementNote.trim(),
      lastReviewed: today,
    };
    if (editing) {
      updateStock(editing.id, payload);
    } else {
      addStock(payload);
    }
    setModalOpen(false);
  };

  const handleAddJournal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!journalForm.note.trim()) return;
    addStockJournal({
      date: today,
      ticker: journalForm.ticker.trim().toUpperCase() || 'PORTFOLIO',
      action: journalForm.action,
      note: journalForm.note.trim(),
      improvement: journalForm.improvement.trim(),
    });
    setJournalForm({ ticker: '', action: 'Lesson', note: '', improvement: '' });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Stock & Investment Tracker</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Track where you invest (CSE & Global), monitor P&L, and pinpoint where to improve
          </p>
        </div>
        <button
          onClick={openNew}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add Stock / ETF
        </button>
      </div>

      {/* Portfolio KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="card p-5">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Total Invested</span>
          <div className="mt-2 font-display text-2xl font-bold text-slate-900">
            {formatCurrency(totalInvested, displayCurrency)}
          </div>
          <div className="text-xs text-slate-400 mt-1">
            USD→LKR rate: {usdRate}
          </div>
        </div>

        <div className="card p-5">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Current Value</span>
          <div className="mt-2 font-display text-2xl font-bold text-slate-900">
            {formatCurrency(totalCurrent, displayCurrency)}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {holdingsEnriched.filter((h) => !h.isWatch).length} active holdings
          </div>
        </div>

        <div className="card p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Unrealized P&L</span>
            {totalPnl >= 0 ? (
              <TrendingUp className="w-4 h-4 text-emerald-600" />
            ) : (
              <TrendingDown className="w-4 h-4 text-rose-600" />
            )}
          </div>
          <div className={`mt-2 font-display text-2xl font-bold ${totalPnl >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
            {totalPnl >= 0 ? '+' : ''}
            {formatCurrency(totalPnl, displayCurrency)}
          </div>
          <div className={`text-xs font-semibold mt-1 ${totalPnl >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
            {totalPnl >= 0 ? '+' : ''}
            {totalPnlPct.toFixed(2)}% overall return
          </div>
        </div>

        <div className="card p-5">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Dividends Received</span>
          <div className="mt-2 font-display text-2xl font-bold text-teal-700">
            {formatCurrency(totalDividends, displayCurrency)}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Passive income recorded
          </div>
        </div>
      </div>

      {/* Where I Need to Improve (Actionable Analysis) */}
      <section className="card p-5 sm:p-6">
        <div className="flex items-center gap-2 mb-4">
          <Lightbulb className="w-5 h-5 text-amber-500" />
          <div>
            <h2 className="font-display font-bold text-lg text-slate-900">Where I Need To Improve</h2>
            <p className="text-xs text-slate-500">Automated diagnostics across sector concentration, target drift, losses & currency hedge</p>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {insights.map((ins, i) => (
            <div
              key={i}
              className={`p-3.5 rounded-xl border ${
                ins.type === 'warn'
                  ? 'bg-amber-50/70 border-amber-200'
                  : ins.type === 'good'
                  ? 'bg-emerald-50/70 border-emerald-200'
                  : 'bg-sky-50/70 border-sky-200'
              }`}
            >
              <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                {ins.type === 'warn' ? (
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                ) : ins.type === 'good' ? (
                  <TrendingUp className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <Lightbulb className="w-4 h-4 text-sky-600 shrink-0" />
                )}
                <span>{ins.title}</span>
              </div>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">{ins.detail}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Where I Invest Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 card p-5 sm:p-6">
          <div className="flex items-center gap-2 mb-3">
            <PieIcon className="w-4 h-4 text-emerald-600" />
            <h2 className="font-display font-bold text-base text-slate-900">Where I Invest (By Sector)</h2>
          </div>
          {sectorData.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-400">No active holdings yet.</div>
          ) : (
            <>
              <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={sectorData} dataKey="value" nameKey="name" innerRadius={48} outerRadius={80} paddingAngle={2}>
                      {sectorData.map((s) => (
                        <Cell key={s.name} fill={s.color} stroke="none" />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val: number) => formatCurrency(val, displayCurrency)}
                      contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0', fontSize: '12px' }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-2 mt-2">
                {sectorData.map((s) => (
                  <div key={s.name} className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2 text-slate-700 font-medium truncate">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: s.color }} />
                      {s.name}
                    </span>
                    <span className="font-bold text-slate-900 shrink-0 ml-2">
                      {s.pct.toFixed(1)}% ({formatCompactCurrency(s.value, displayCurrency)})
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>

        <section className="lg:col-span-7 card p-5 sm:p-6">
          <h2 className="font-display font-bold text-base text-slate-900">Invested vs Current Value</h2>
          <p className="text-xs text-slate-500 mb-4">Compare cost basis against live valuation for each holding</p>
          {allocationData.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-400">Add holdings to compare returns.</div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={allocationData} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="ticker" tick={{ fontSize: 11, fill: '#475569' }} />
                  <YAxis
                    tick={{ fontSize: 10, fill: '#64748b' }}
                    tickFormatter={(v) => formatCompactCurrency(v, displayCurrency).replace('Rs. ', '')}
                  />
                  <Tooltip
                    formatter={(val: number) => formatCurrency(val, displayCurrency)}
                    contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0', fontSize: '12px' }}
                  />
                  <Bar dataKey="invested" name="Invested" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="current" name="Current Value" fill="#059669" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>

      {/* Holdings Table */}
      <section className="card p-5 sm:p-6">
        <h2 className="font-display font-bold text-lg text-slate-900 mb-4">
          Holdings & Watchlist ({holdingsEnriched.length})
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                <th className="py-2.5 pr-4">Stock</th>
                <th className="py-2.5 pr-3">Status</th>
                <th className="py-2.5 pr-3 text-right">Shares</th>
                <th className="py-2.5 pr-3 text-right">Avg / Live</th>
                <th className="py-2.5 pr-3 text-right">Value ({displayCurrency})</th>
                <th className="py-2.5 pr-3 text-right">P&L</th>
                <th className="py-2.5 pr-3 text-right">Weight / Target</th>
                <th className="py-2.5 pr-3">Improvement Note</th>
                <th className="py-2.5 w-16"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {holdingsEnriched.map((h) => (
                <tr key={h.id} className="hover:bg-slate-50/70 align-top">
                  <td className="py-3 pr-4">
                    <div className="font-bold text-slate-900">{h.ticker}</div>
                    <div className="text-[11px] text-slate-500">{h.name}</div>
                    <div className="text-[10px] text-slate-400 mt-0.5">
                      {h.market} • {h.sector}
                    </div>
                  </td>
                  <td className="py-3 pr-3 whitespace-nowrap">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        h.status === 'Core Hold'
                          ? 'bg-emerald-50 text-emerald-700'
                          : h.status === 'Accumulate'
                          ? 'bg-sky-50 text-sky-700'
                          : h.status === 'Review' || h.status === 'Trim'
                          ? 'bg-amber-50 text-amber-800'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {h.status}
                    </span>
                  </td>
                  <td className="py-3 pr-3 text-right font-medium text-slate-800 whitespace-nowrap">{h.shares}</td>
                  <td className="py-3 pr-3 text-right whitespace-nowrap">
                    <div className="text-slate-500">{formatCurrency(h.avgBuyPrice, h.currency)}</div>
                    <div className="font-bold text-slate-900">{formatCurrency(h.currentPrice, h.currency)}</div>
                  </td>
                  <td className="py-3 pr-3 text-right font-bold text-slate-900 whitespace-nowrap">
                    {h.isWatch ? '—' : formatCompactCurrency(h.curDisp, displayCurrency)}
                  </td>
                  <td className="py-3 pr-3 text-right whitespace-nowrap">
                    {h.isWatch ? (
                      '—'
                    ) : (
                      <span className={h.pnlDisp >= 0 ? 'text-emerald-600 font-bold' : 'text-rose-600 font-bold'}>
                        {h.pnlDisp >= 0 ? '+' : ''}
                        {h.pnlPct.toFixed(1)}%
                      </span>
                    )}
                  </td>
                  <td className="py-3 pr-3 text-right whitespace-nowrap">
                    {h.isWatch ? (
                      <span className="text-slate-400">Target {h.targetAllocationPct}%</span>
                    ) : (
                      <div>
                        <span className="font-bold text-slate-800">{h.actualWeight.toFixed(1)}%</span>
                        <span className="text-slate-400"> / {h.targetAllocationPct}%</span>
                        {Math.abs(h.drift) >= 4 && (
                          <div className={`text-[10px] font-semibold ${h.drift > 0 ? 'text-amber-700' : 'text-sky-700'}`}>
                            {h.drift > 0 ? '+' : ''}
                            {h.drift.toFixed(1)}% drift
                          </div>
                        )}
                      </div>
                    )}
                  </td>
                  <td className="py-3 pr-3 max-w-[200px] text-[11px] text-slate-600 leading-snug">
                    {h.improvementNote || h.thesis || '—'}
                  </td>
                  <td className="py-3 text-right whitespace-nowrap">
                    <button
                      onClick={() => openEdit(h)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => deleteStock(h.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Investment & Improvement Journal */}
      <section className="card p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2">
          <BookMarked className="w-4 h-4 text-indigo-600" />
          <h2 className="font-display font-bold text-lg text-slate-900">Investment Journal & Lessons Learned</h2>
        </div>

        <form onSubmit={handleAddJournal} className="grid grid-cols-1 md:grid-cols-12 gap-2.5 p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
          <input
            type="text"
            value={journalForm.ticker}
            onChange={(e) => setJournalForm({ ...journalForm, ticker: e.target.value })}
            placeholder="Ticker (e.g. JKH)"
            className="md:col-span-2 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs"
          />
          <select
            value={journalForm.action}
            onChange={(e) => setJournalForm({ ...journalForm, action: e.target.value as typeof journalForm.action })}
            className="md:col-span-2 px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium"
          >
            <option value="Lesson">Lesson</option>
            <option value="Buy">Buy</option>
            <option value="Sell">Sell</option>
            <option value="Dividend">Dividend</option>
            <option value="Plan">Plan</option>
          </select>
          <input
            type="text"
            value={journalForm.note}
            onChange={(e) => setJournalForm({ ...journalForm, note: e.target.value })}
            placeholder="What happened / decision note..."
            className="md:col-span-4 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs"
            required
          />
          <input
            type="text"
            value={journalForm.improvement}
            onChange={(e) => setJournalForm({ ...journalForm, improvement: e.target.value })}
            placeholder="What to improve next time..."
            className="md:col-span-3 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs"
          />
          <button
            type="submit"
            className="md:col-span-1 px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
          >
            Log
          </button>
        </form>

        <div className="space-y-2">
          {data.stockJournal.map((j) => (
            <div key={j.id} className="p-3 rounded-xl border border-slate-200/80 flex items-start justify-between gap-3">
              <div className="text-xs space-y-0.5">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-slate-900">{j.ticker}</span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700">
                    {j.action}
                  </span>
                  <span className="text-slate-400">{formatShortDate(j.date)}</span>
                </div>
                <p className="text-slate-700">{j.note}</p>
                {j.improvement && (
                  <p className="text-amber-800 bg-amber-50/70 inline-block px-2 py-0.5 rounded mt-1">
                    <strong>Improve:</strong> {j.improvement}
                  </p>
                )}
              </div>
              <button
                onClick={() => deleteStockJournal(j.id)}
                className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Add / Edit Holding Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-xs">
          <div className="w-full max-w-xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden max-h-[92vh] flex flex-col">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="font-display font-bold text-slate-900">
                {editing ? `Edit ${editing.ticker}` : 'Add Stock / ETF Holding'}
              </h3>
              <button onClick={() => setModalOpen(false)} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveStock} className="p-5 space-y-4 overflow-y-auto">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Ticker</label>
                  <input
                    required
                    value={form.ticker}
                    onChange={(e) => setForm({ ...form, ticker: e.target.value })}
                    placeholder="e.g. JKH.N0000"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm uppercase"
                  />
                </div>
                <div className="col-span-1 sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Company / Fund Name</label>
                  <input
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="e.g. John Keells Holdings"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Market</label>
                  <select
                    value={form.market}
                    onChange={(e) => setForm({ ...form, market: e.target.value as StockMarket })}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                  >
                    <option value="CSE">CSE</option>
                    <option value="US">US</option>
                    <option value="ETF">ETF</option>
                    <option value="Crypto">Crypto</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Currency</label>
                  <select
                    value={form.currency}
                    onChange={(e) => setForm({ ...form, currency: e.target.value as 'LKR' | 'USD' })}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                  >
                    <option value="LKR">LKR (Rs.)</option>
                    <option value="USD">USD ($)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Status</label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value as StockStatus })}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                  >
                    <option value="Core Hold">Core Hold</option>
                    <option value="Accumulate">Accumulate</option>
                    <option value="Review">Review</option>
                    <option value="Trim">Trim</option>
                    <option value="Watchlist">Watchlist</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Sector</label>
                  <select
                    value={form.sector}
                    onChange={(e) => setForm({ ...form, sector: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                  >
                    {STOCK_SECTORS.map((sec) => (
                      <option key={sec} value={sec}>
                        {sec}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Risk Level</label>
                  <select
                    value={form.risk}
                    onChange={(e) => setForm({ ...form, risk: e.target.value as StockRisk })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                  >
                    <option value="Low">Low</option>
                    <option value="Medium">Medium</option>
                    <option value="High">High</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Shares</label>
                  <input
                    type="number"
                    step="any"
                    value={form.shares}
                    onChange={(e) => setForm({ ...form, shares: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Avg Buy Price</label>
                  <input
                    type="number"
                    step="any"
                    value={form.avgBuyPrice}
                    onChange={(e) => setForm({ ...form, avgBuyPrice: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Current Price</label>
                  <input
                    type="number"
                    step="any"
                    value={form.currentPrice}
                    onChange={(e) => setForm({ ...form, currentPrice: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Target Weight (%)</label>
                  <input
                    type="number"
                    step="0.5"
                    value={form.targetAllocationPct}
                    onChange={(e) => setForm({ ...form, targetAllocationPct: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Dividends Received</label>
                  <input
                    type="number"
                    step="any"
                    value={form.dividendsReceived}
                    onChange={(e) => setForm({ ...form, dividendsReceived: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Investment Thesis (Why I invest)</label>
                <textarea
                  rows={2}
                  value={form.thesis}
                  onChange={(e) => setForm({ ...form, thesis: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-amber-700 mb-1">Where I Need To Improve / Action Plan</label>
                <textarea
                  rows={2}
                  value={form.improvementNote}
                  onChange={(e) => setForm({ ...form, improvementNote: e.target.value })}
                  placeholder="e.g. Wait for earnings recovery before buying more..."
                  className="w-full px-3 py-2 rounded-xl border border-amber-300 bg-amber-50/30 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold cursor-pointer"
                >
                  {editing ? 'Update Holding' : 'Save Holding'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
