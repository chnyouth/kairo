import { Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { AuthGate } from './components/auth/AuthGate';
import { AppShell } from './components/layout/AppShell';
import { BentoDashboard } from './components/layout/BentoDashboard';
import { CommandPalette } from './components/layout/CommandPalette';
import { AiView } from './components/views/AiView';
import { CalendarView } from './components/views/CalendarView';
import { LauncherView } from './components/views/LauncherView';
import { NotesView } from './components/views/NotesView';
import { SettingsView } from './components/views/SettingsView';
import { TasksView } from './components/views/TasksView';
import { type ClientPlatform, detectClientPlatform } from './lib/platform';
import { useAuthStore } from './stores/authStore';
import { useWorkbenchStore } from './stores/workbenchStore';

export function App() {
  const { user, checking, bootstrapAuth } = useAuthStore();
  const activeView = useWorkbenchStore((s) => s.activeView);
  const loadAll = useWorkbenchStore((s) => s.loadAll);

  const [platform, setPlatform] = useState<ClientPlatform>({
    os: 'darwin',
    isMac: true,
    isWindows: false,
    modKey: '⌘',
    appVersion: '0.1.0',
    nativeGlass: { supported: false, engine: 'none' },
  });

  useEffect(() => {
    void detectClientPlatform().then((info) => {
      setPlatform(info);
      useWorkbenchStore.getState().setNativeGlassSupported(info.nativeGlass.supported);
    });
    void bootstrapAuth();
  }, [bootstrapAuth]);

  useEffect(() => {
    if (user) {
      void loadAll();
    }
  }, [user, loadAll]);

  return (
    <>
      {checking ? (
        <div className="flex h-screen w-screen flex-col items-center justify-center gap-3 bg-[var(--bg-canvas)] text-xs text-[var(--text-secondary)]">
          <Loader2 className="h-5 w-5 animate-spin text-[var(--accent)]" />
          <span>正在连接 Kairo 工作台...</span>
        </div>
      ) : !user ? (
        <AuthGate platform={platform} />
      ) : (
        <>
          <AppShell platform={platform}>
            {activeView === 'dashboard' && <BentoDashboard platform={platform} />}
            {activeView === 'tasks' && <TasksView />}
            {activeView === 'notes' && <NotesView />}
            {activeView === 'calendar' && <CalendarView />}
            {activeView === 'launcher' && <LauncherView platform={platform} />}
            {activeView === 'ai' && <AiView />}
            {activeView === 'settings' && <SettingsView platform={platform} />}
          </AppShell>
          <CommandPalette platform={platform} />
        </>
      )}
    </>
  );
}
export default App;
