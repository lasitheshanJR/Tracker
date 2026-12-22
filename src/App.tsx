import React from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { Layout } from './components/Layout';
import { QuickExpenseModal } from './components/QuickExpenseModal';
import { HomePage } from './pages/HomePage';
import { TasksPage } from './pages/TasksPage';
import { CalendarPage } from './pages/CalendarPage';
import { DiaryPage } from './pages/DiaryPage';
import { FinancePage } from './pages/FinancePage';
import { StocksPage } from './pages/StocksPage';
import { SettingsPage } from './pages/SettingsPage';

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

export default function App() {
  return (
    <AppProvider>
      <AppRouter />
    </AppProvider>
  );
}
