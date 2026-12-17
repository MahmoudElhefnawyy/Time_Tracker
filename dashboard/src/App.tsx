import { useEffect, useState } from 'react';
import { Layout, type NavPage } from './components/Layout';
import { Skeleton } from './components/ui/Skeleton';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { ToastProvider } from './contexts/ToastContext';
import { supabase } from './lib/supabase';
import { DashboardPage } from './pages/DashboardPage';
import { LoginPage } from './pages/LoginPage';
import { ShiftsReportsPage } from './pages/ShiftsReportsPage';
import { TimeEntriesPage } from './pages/TimeEntriesPage';

function DashboardShell() {
  const { user, loading } = useAuth();
  const [page, setPage] = useState<NavPage>('dashboard');
  const [realtimeTick, setRealtimeTick] = useState(0);
  const [realtimeConnected, setRealtimeConnected] = useState(false);

  useEffect(() => {
    if (!user) return;

    const channel = supabase
      .channel('time-tracker-realtime-board')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'time_entries' },
        () => {
          setRealtimeTick((t) => t + 1);
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'breaks' },
        () => {
          setRealtimeTick((t) => t + 1);
        }
      )
      .subscribe((status) => {
        setRealtimeConnected(status === 'SUBSCRIBED');
      });

    return () => {
      supabase.removeChannel(channel);
      setRealtimeConnected(false);
    };
  }, [user]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-zinc-50 dark:bg-zinc-950 p-6">
        <div className="w-full max-w-sm space-y-3">
          <Skeleton className="h-8 w-40 mx-auto" />
          <Skeleton className="h-36 w-full" />
        </div>
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  return (
    <Layout
      activePage={page}
      onNavigate={setPage}
      realtimeConnected={realtimeConnected}
    >
      {page === 'dashboard' && (
        <DashboardPage
          realtimeTick={realtimeTick}
          realtimeConnected={realtimeConnected}
          onNavigateToEntries={() => setPage('entries')}
        />
      )}
      {page === 'entries' && <TimeEntriesPage realtimeTick={realtimeTick} />}
      {page === 'shifts-reports' && <ShiftsReportsPage />}
    </Layout>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <DashboardShell />
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
