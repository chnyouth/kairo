import type { FocusMode } from '@bentodesk/shared';
import { create } from 'zustand';
import { notifyNative } from '../lib/platform';
import { useWorkbenchStore } from './workbenchStore';

export const POMODORO_MINUTES: Record<FocusMode, number> = {
  focus: 25,
  short_break: 5,
  long_break: 15,
};

export const POMODORO_LABELS: Record<FocusMode, string> = {
  focus: '专注',
  short_break: '短休',
  long_break: '长休',
};

interface PomodoroState {
  mode: FocusMode;
  secondsLeft: number;
  running: boolean;
  selectedTaskId: string;
  startedAt: string | null;

  switchMode: (nextMode: FocusMode) => void;
  setSelectedTaskId: (taskId: string) => void;
  toggleRun: () => void;
  reset: () => void;
  tick: () => void;
}

export const usePomodoroStore = create<PomodoroState>((set, get) => ({
  mode: 'focus',
  secondsLeft: POMODORO_MINUTES.focus * 60,
  running: false,
  selectedTaskId: '',
  startedAt: null,

  switchMode: (nextMode) =>
    set({
      running: false,
      startedAt: null,
      mode: nextMode,
      secondsLeft: POMODORO_MINUTES[nextMode] * 60,
    }),

  setSelectedTaskId: (taskId) => set({ selectedTaskId: taskId }),

  toggleRun: () => {
    const state = get();
    if (!state.running) {
      set({
        running: true,
        secondsLeft: state.secondsLeft === 0 ? POMODORO_MINUTES[state.mode] * 60 : state.secondsLeft,
        startedAt: state.startedAt ?? new Date().toISOString(),
      });
    } else {
      set({ running: false });
    }
  },

  reset: () => {
    const mode = get().mode;
    set({
      running: false,
      startedAt: null,
      secondsLeft: POMODORO_MINUTES[mode] * 60,
    });
  },

  tick: () => {
    const state = get();
    if (!state.running) return;
    if (state.secondsLeft <= 1) {
      const endedAt = new Date().toISOString();
      const startedAt =
        state.startedAt ??
        new Date(Date.now() - POMODORO_MINUTES[state.mode] * 60000).toISOString();

      set({
        running: false,
        secondsLeft: 0,
        startedAt: null,
      });

      void useWorkbenchStore.getState().recordFocusSession({
        taskId: state.selectedTaskId || null,
        mode: state.mode,
        durationMinutes: POMODORO_MINUTES[state.mode],
        startedAt,
        endedAt,
      });

      void notifyNative(
        'BentoDesk 专注计时完成',
        `${POMODORO_LABELS[state.mode]} (${POMODORO_MINUTES[state.mode]} 分钟) 已结束`,
      );
      return;
    }

    set({ secondsLeft: state.secondsLeft - 1 });
  },
}));
