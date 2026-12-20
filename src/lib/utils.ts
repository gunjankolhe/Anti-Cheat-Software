import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

const EVENT_LABELS: Record<string, string> = {
  MULTI_DEVICE_LOGIN: 'Tried to join from a second device',
  TAB_OR_APP_SWITCH: 'Switched tab or app',
  SCREENSHOT_GESTURE: 'Screenshot gesture',
  FULLSCREEN_EXIT: 'Left full screen',
  SPLIT_SCREEN_RESIZE: 'Shrank the exam window',
  WINDOW_FOCUS_LOST: 'Exam window lost focus',
  BLOCKED_SHORTCUT: 'Pressed a blocked key',
  CLIPBOARD_BLOCKED: 'Tried to copy or paste',
};

export const eventLabel = (type: string) => EVENT_LABELS[type] ?? type;

export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
