import React, { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { GraduationCap, Moon, Shield, ShieldCheck, Sun } from 'lucide-react';
import { InstructorConsole } from '@/components/InstructorConsole';
import { StudentPortal } from '@/components/StudentPortal';
import PixelBlast from '@/components/PixelBlast';
import { useTheme } from '@/lib/theme';
import { cn } from '@/lib/utils';
import type { ToastMessage } from '@/types';

type AppMode = 'student' | 'instructor';

export function App() {
  const { isDark, toggleTheme } = useTheme();
  const [mode, setMode] = useState<AppMode>(() =>
    window.location.hash === '#instructor' || window.location.pathname === '/instructor'
      ? 'instructor'
      : 'student'
  );
  const [inExam, setInExam] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const initialCode = new URLSearchParams(window.location.search).get('code') || '';

  const notify = useCallback((text: string, type: ToastMessage['type'] = 'info') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, text, type }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  const switchMode = (next: AppMode) => {
    setMode(next);
    window.location.hash = next;
  };

  useEffect(() => {
    const onHash = () => {
      if (window.location.hash === '#instructor') setMode('instructor');
      else if (window.location.hash === '#student') setMode('student');
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-surface text-fg transition-colors duration-200">
      {/* Full-page interactive PixelBlast background (student landing only) */}
      {mode === 'student' && !inExam && (
        <div className="pointer-events-none fixed inset-0 z-0">
          <PixelBlast
            variant="square"
            pixelSize={3}
            color={isDark ? '#E6C188' : '#7B591C'}
            accentColor={isDark ? '#75DAA8' : '#006D48'}
            patternScale={2}
            patternDensity={1}
            softness={0.6}
            glow={0.4}
            twinkle={0.25}
            drift={0.2}
            hoverEffect="reveal"
            enableRipples
            edgeFade={0.25}
            lightMode={!isDark}
          />
        </div>
      )}

      {/* Topbar */}
      {!inExam && (
        <header className="sticky top-0 z-40 flex items-center justify-between border-b border-hairline bg-surface-low px-5 py-3">
          <div
            className="flex cursor-pointer items-center gap-2.5"
            onClick={() => switchMode('student')}
          >
            <div className="grid h-9 w-9 place-items-center rounded-xl bg-primary text-primary-fg">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <span className="block font-display text-sm font-extrabold tracking-tight text-fg">
                ProctorPulse
              </span>
              <span className="block font-mono text-[10px] font-bold tracking-[0.14em] text-secondary">
                ANTI-CHEAT QUIZ
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <nav
              aria-label="Primary mode switcher"
              className="hidden rounded-xl border border-hairline bg-surface-card p-1 md:flex"
            >
              {(['student', 'instructor'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-current={mode === m ? 'page' : undefined}
                  onClick={() => switchMode(m)}
                  className={cn(
                    'rounded-lg px-3.5 py-1.5 text-xs font-semibold capitalize transition-colors',
                    mode === m
                      ? 'bg-primary text-primary-fg'
                      : 'text-muted hover:bg-surface-hover hover:text-fg'
                  )}
                >
                  {m}
                </button>
              ))}
            </nav>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
              title={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-hairline bg-surface-card px-3 text-xs font-semibold text-fg transition-colors hover:bg-surface-hover"
            >
              {isDark ? (
                <>
                  <Sun className="h-4 w-4 text-primary" />
                  <span className="hidden sm:inline">Light</span>
                </>
              ) : (
                <>
                  <Moon className="h-4 w-4 text-primary" />
                  <span className="hidden sm:inline">Dark</span>
                </>
              )}
            </button>
          </div>
        </header>
      )}

      {/* Toasts */}
      <div aria-live="polite" className="fixed right-4 top-16 z-[120] flex flex-col gap-2">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: -10, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8 }}
              className={cn(
                'rounded-xl border px-4 py-2.5 text-xs font-semibold',
                t.type === 'error'
                  ? 'border-error/50 bg-error-container text-error-text'
                  : t.type === 'success'
                  ? 'border-success/50 bg-success-container text-success-text'
                  : 'border-hairline bg-surface-card text-fg'
              )}
            >
              {t.text}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* Main Content */}
      <main className="relative z-10">
        {mode === 'student' ? (
          <StudentPortal
            initialCode={initialCode}
            onExamModeChange={setInExam}
            notify={notify}
          />
        ) : (
          <InstructorConsole notify={notify} isDark={isDark} />
        )}
      </main>

      {/* Mobile Bottom Navigation */}
      {!inExam && (
        <nav
          aria-label="Mobile bottom navigation"
          className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-2 border-t border-hairline bg-surface-low md:hidden"
        >
          <button
            type="button"
            onClick={() => switchMode('student')}
            className={cn(
              'flex min-h-[54px] items-center justify-center gap-2 text-xs font-bold transition-colors',
              mode === 'student' ? 'bg-surface-hover text-primary' : 'text-muted'
            )}
          >
            <GraduationCap className="h-4 w-4" /> Student
          </button>
          <button
            type="button"
            onClick={() => switchMode('instructor')}
            className={cn(
              'flex min-h-[54px] items-center justify-center gap-2 border-l border-hairline text-xs font-bold transition-colors',
              mode === 'instructor' ? 'bg-surface-hover text-secondary' : 'text-muted'
            )}
          >
            <Shield className="h-4 w-4" /> Instructor
          </button>
        </nav>
      )}
    </div>
  );
}

export default App;
