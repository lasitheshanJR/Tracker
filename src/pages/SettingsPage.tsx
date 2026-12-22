import React, { useRef, useState } from 'react';
import { Download, Upload, Trash2, RotateCcw, Check, ShieldCheck, AlertTriangle } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { EXPENSE_CATEGORIES } from '../data/constants';
import { exportAppData } from '../utils/storage';
import { AppData } from '../types';

export function SettingsPage() {
  const { data, updateSettings, replaceAllData, clearAllData, resetSampleData, setActivePage } = useApp();
  const fileRef = useRef<HTMLInputElement>(null);
  const [savedMsg, setSavedMsg] = useState('');

  const flash = (msg: string) => {
    setSavedMsg(msg);
    setTimeout(() => setSavedMsg(''), 2500);
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as AppData;
        if (parsed && Array.isArray(parsed.tasks) && Array.isArray(parsed.transactions)) {
          replaceAllData(parsed);
          flash('Backup imported successfully!');
        } else {
          alert('Invalid backup file format.');
        }
      } catch {
        alert('Could not parse JSON backup.');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">Settings & Backup</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          All your tasks, diary, finances, and stocks are stored in your encrypted AES-256-GCM local vault.
        </p>
      </div>

      {/* Security Center shortcut */}
      <div className="p-4 rounded-2xl bg-slate-950 text-white border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-xl bg-emerald-500/15 text-emerald-400">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <div className="font-display font-bold text-sm">Recommended: Encrypted .llvault Backups & 2FA</div>
            <div className="text-xs text-slate-400 mt-0.5">
              Manage master passphrase rotation, TOTP 2FA, auto-lock timers, integrity checks, and password-protected backups.
            </div>
          </div>
        </div>
        <button
          onClick={() => setActivePage('security')}
          className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold shrink-0 cursor-pointer"
        >
          Open Cyber Security
        </button>
      </div>

      {savedMsg && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
          <Check className="w-4 h-4" /> {savedMsg}
        </div>
      )}

      {/* Profile & Preferences */}
      <section className="card p-5 sm:p-6 space-y-4">
        <h2 className="font-display font-bold text-lg text-slate-900">General Preferences</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Your Name</label>
            <input
              type="text"
              value={data.settings.name}
              onChange={(e) => updateSettings({ name: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Display Currency</label>
            <select
              value={data.settings.currency}
              onChange={(e) => updateSettings({ currency: e.target.value as 'LKR' | 'USD' })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
            >
              <option value="LKR">Sri Lankan Rupee (Rs.)</option>
              <option value="USD">US Dollar ($)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">USD → LKR Rate</label>
            <input
              type="number"
              value={data.settings.usdToLkrRate}
              onChange={(e) => updateSettings({ usdToLkrRate: Number(e.target.value) || 300 })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Monthly Spending Budget</label>
            <input
              type="number"
              value={data.settings.monthlyBudget}
              onChange={(e) => updateSettings({ monthlyBudget: Number(e.target.value) || 0 })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Monthly Savings Goal</label>
            <input
              type="number"
              value={data.settings.monthlySavingsGoal}
              onChange={(e) => updateSettings({ monthlySavingsGoal: Number(e.target.value) || 0 })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Daily Work Target (hrs)</label>
            <input
              type="number"
              step="0.5"
              value={data.settings.dailyWorkHoursTarget}
              onChange={(e) => updateSettings({ dailyWorkHoursTarget: Number(e.target.value) || 8 })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
        </div>
      </section>

      {/* Category Budgets */}
      <section className="card p-5 sm:p-6 space-y-4">
        <h2 className="font-display font-bold text-lg text-slate-900">Category Budget Limits ({data.settings.currency})</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {EXPENSE_CATEGORIES.map((cat) => (
            <div key={cat} className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200/70">
              <span className="text-xs font-medium text-slate-700 truncate">{cat}</span>
              <input
                type="number"
                value={data.settings.categoryBudgets[cat] ?? 0}
                onChange={(e) =>
                  updateSettings({
                    categoryBudgets: {
                      ...data.settings.categoryBudgets,
                      [cat]: Number(e.target.value) || 0,
                    },
                  })
                }
                className="w-24 px-2 py-1 rounded-lg border border-slate-200 bg-white text-xs text-right font-semibold"
              />
            </div>
          ))}
        </div>
      </section>

      {/* Backup & Data Controls */}
      <section className="card p-5 sm:p-6 space-y-4">
        <h2 className="font-display font-bold text-lg text-slate-900">Backup & Data Management</h2>
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <span>
            Plaintext JSON exports are <strong>unencrypted</strong>. Prefer encrypted <code className="font-mono">.llvault</code> backups inside the <strong>Cyber Security</strong> page.
          </span>
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            onClick={() => {
              if (!confirm('Export an UNENCRYPTED plaintext JSON file? Anyone who opens this file can read all your diary, finance, and stock data.')) {
                return;
              }
              exportAppData(data);
              flash('Unencrypted JSON backup downloaded.');
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Export Unencrypted JSON
          </button>

          <button
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            Import Backup
          </button>
          <input ref={fileRef} type="file" accept="application/json" onChange={handleImport} className="hidden" />

          <button
            onClick={() => {
              if (confirm('Reload sample data? This replaces your current entries.')) {
                resetSampleData();
                flash('Sample data restored.');
              }
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-semibold cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            Reload Sample Data
          </button>

          <button
            onClick={() => {
              if (confirm('Clear ALL tasks, events, diary entries, transactions, and stocks so you can start completely fresh?')) {
                clearAllData();
                flash('All entries cleared.');
              }
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
            Clear All Data (Start Fresh)
          </button>
        </div>
      </section>
    </div>
  );
}
