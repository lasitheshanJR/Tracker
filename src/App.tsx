import React from 'react';
import { ShieldCheck, Lock } from 'lucide-react';
import { SecurityProvider, useSecurity } from './context/SecurityContext';
import { AppProvider, useApp } from './context/AppContext';
import { Layout } from './components/Layout';
import { QuickExpenseModal } from './components/QuickExpenseModal';
import { HomePage } from './pages/HomePage';
import { TasksPage } from './pages/TasksPage';
import { CalendarPage } from './pages/CalendarPage';
import { DiaryPage } from './pages/DiaryPage';
import { FinancePage } from './pages/FinancePage';
import { StocksPage } from './pages/StocksPage';
import { SecurityPage } from './pages/SecurityPage';
import { SettingsPage } from './pages/SettingsPage';
import { AuthGate } from './pages/AuthGate';

function AppRouter() {
  const { activePage } = useApp();

  const renderPage = () => {
    switch (activePage) {
      case 'home':
        return <HomePage />;
      case 'tasks':
        return <TasksPage />;
      case 'calendar':
        return <CalendarPage />;
      case 'diary':
        return <DiaryPage />;
      case 'finance':
        return <FinancePage />;
      case 'stocks':
        return <StocksPage />;
      case 'security':
        return <SecurityPage />;
      case 'settings':
        return <SettingsPage />;
      default:
        return <HomePage />;
    }
  };

  return (
    <Layout>
      {renderPage()}
      <QuickExpenseModal />
    </Layout>
  );
}

function SecurityBoundary() {
  const {
    status,
    decryptedData,
    persistData,
    onboardingRecoveryKey,
    shieldActive,
    dismissShield,
    lockVault,
  } = useSecurity();

  if (status === 'loading') {
    return (
      <div className="min-h-screen bg-[#05080f] text-slate-300 flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="h-12 w-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
            <ShieldCheck className="w-6 h-6 text-emerald-400 animate-pulse" />
          </div>
          <div className="text-xs font-mono tracking-wider text-slate-400">
            INITIALIZING ZERO-KNOWLEDGE VAULT...
          </div>
        </div>
      </div>
    );
  }

  // Strictly block mounting of AppProvider & all private pages until authenticated & onboarding completed
  if (status !== 'unlocked' || !decryptedData || onboardingRecoveryKey) {
    return <AuthGate />;
  }

  return (
    <>
      <div className={shieldActive ? 'blur-2xl pointer-events-none select-none transition-all duration-150' : ''}>
        <AppProvider initialData={decryptedData} onDataChange={persistData}>
          <AppRouter />
        </AppProvider>
      </div>

      {/* Frosted Privacy Shield when tab/window loses focus */}
      {shieldActive && (
        <div
          onClick={dismissShield}
          className="fixed inset-0 z-[100] bg-slate-950/80 backdrop-blur-2xl flex items-center justify-center p-6 cursor-pointer"
        >
          <div className="text-center max-w-sm space-y-4">
            <div className="inline-flex h-16 w-16 rounded-2xl bg-emerald-500/15 border border-emerald-500/35 items-center justify-center">
              <ShieldCheck className="w-8 h-8 text-emerald-400" />
            </div>
            <div>
              <h2 className="font-display text-xl font-bold text-white">Privacy Shield Active</h2>
              <p className="text-xs text-slate-400 mt-1">
                Screen concealed while window was unfocused to protect your private data.
              </p>
            </div>
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={dismissShield}
                className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold cursor-pointer"
              >
                Click to Resume
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  lockVault('manual');
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                Lock Vault
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export default function App() {
  return (
    <SecurityProvider>
      <SecurityBoundary />
    </SecurityProvider>
  );
}
