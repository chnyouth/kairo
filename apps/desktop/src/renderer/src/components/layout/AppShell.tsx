import { type ReactNode, useEffect } from 'react';
import type { ClientPlatform } from '../../lib/platform';
import { useMediaStore } from '../../stores/mediaStore';
import { usePomodoroStore } from '../../stores/pomodoroStore';
import { AiDrawer } from './AiDrawer';
import { BackgroundLayer } from './BackgroundLayer';
import { DynamicIsland } from './DynamicIsland';
import { FloatingDock } from './FloatingDock';
import { FloatingMusicPlayer } from './FloatingMusicPlayer';
import { WidgetGallery } from './WidgetGallery';

interface AppShellProps {
  platform: ClientPlatform;
  children: ReactNode;
}

export function AppShell({ platform, children }: AppShellProps) {
  const running = usePomodoroStore((s) => s.running);
  const tick = usePomodoroStore((s) => s.tick);

  const systemTakeoverEnabled = useMediaStore((s) => s.systemTakeoverEnabled);
  const systemStreamActive = useMediaStore((s) => s.systemMedia?.streamActive ?? false);
  const mediaMode = useMediaStore((s) => s.sourceMode);
  const mediaPlaying = useMediaStore((s) => s.playing);
  const applySystemSnapshot = useMediaStore((s) => s.applySystemSnapshot);
  const pollSystemMedia = useMediaStore((s) => s.pollSystemMedia);
  const tickSystemProgress = useMediaStore((s) => s.tickSystemProgress);

  // Global Pomodoro ticker so switching views never interrupts countdown
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => {
      tick();
    }, 1000);
    return () => clearInterval(timer);
  }, [running, tick]);

  // Real-time stream subscription + initial hydration + fallback polling when stream unavailable
  useEffect(() => {
    if (!systemTakeoverEnabled) return;
    void pollSystemMedia();

    const unsubscribe = window.workbench?.onSystemMediaUpdate?.((snapshot) => {
      applySystemSnapshot(snapshot, true);
    });

    const timer = !systemStreamActive
      ? setInterval(() => {
          if (!document.hidden) {
            void pollSystemMedia();
          }
        }, 2500)
      : null;

    const onVisibility = () => {
      if (!document.hidden) void pollSystemMedia();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      unsubscribe?.();
      if (timer) clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [applySystemSnapshot, pollSystemMedia, systemStreamActive, systemTakeoverEnabled]);

  // Smooth 1s progress interpolation for system media between polls
  useEffect(() => {
    if (mediaMode !== 'system' || !mediaPlaying) return;
    const timer = setInterval(() => {
      tickSystemProgress();
    }, 1000);
    return () => clearInterval(timer);
  }, [mediaMode, mediaPlaying, tickSystemProgress]);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-transparent text-[var(--text-primary)]">
      <BackgroundLayer />

      {/* Transparent top window drag strip (macOS traffic lights + Windows titleBarOverlay safe) */}
      <div className="app-drag pointer-events-auto fixed left-0 right-0 top-0 z-20 h-12" />

      <DynamicIsland platform={platform} />

      {/* Full-bleed scrollable stage passing behind DynamicIsland & FloatingDock */}
      <main className="relative z-10 h-full w-full overflow-hidden pt-14 pb-24">
        {children}
      </main>

      <FloatingDock />
      <FloatingMusicPlayer />
      <WidgetGallery />
      <AiDrawer />
    </div>
  );
}
