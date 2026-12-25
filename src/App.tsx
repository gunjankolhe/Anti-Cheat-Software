import React, { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { GraduationCap, Moon, Shield, Sun } from 'lucide-react';
import { HomeLanding, type HomeTab } from '@/components/HomeLanding';
import { InstructorConsole } from '@/components/InstructorConsole';
import { StudentPortal } from '@/components/StudentPortal';
import { useTheme } from '@/lib/theme';
import { cn } from '@/lib/utils';
import type { ToastMessage } from '@/types';

type AppMode = 'home' | 'student' | 'instructor';

function resolveInitialMode(): AppMode {
  const hash = window.location.hash;
  const path = window.location.pathname;
  const hasCode = new URLSearchParams(window.location.search).has('code');
  if (hash === '#instructor' || path === '/instructor') return 'instructor';
  if (hash === '#student' || path === '/student' || hasCode) return 'student';
  return 'home';
}

export function App() {
  const { isDark, toggleTheme } = useTheme();
  const [mode, setMode] = useState<AppMode>(resolveInitialMode);
  const [homeTab, setHomeTab] = useState<HomeTab>('overview');
  const [inExam, setInExam] = useState(false);
  const [staffAuthed, setStaffAuthed] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const initialCode = new URLSearchParams(window.location.search).get('code') || '';

  const notify = useCallback((text: string, type: ToastMessage['type'] = 'info') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, text, type }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  const switchMode = (next: AppMode, tab?: HomeTab) => {
    setMode(next);
    if (tab) setHomeTab(tab);
    window.location.hash = next === 'home' ? '' : next;
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  useEffect(() => {
    const onHash = () => {
      if (window.location.hash === '#instructor') setMode('instructor');
      else if (window.location.hash === '#student') setMode('student');
      else if (window.location.hash === '' || window.location.hash === '#home') setMode('home');
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  return (
    <div className="warm-bg-glow relative min-h-screen overflow-x-hidden bg-surface text-fg transition-colors duration-200">
      {/* Populated Sticky Topbar (hidden once student or staff logs in) */}
      {!inExam && !(mode === 'instructor' && staffAuthed) && (
        <header className="sticky top-0 z-40 border-b border-hairline bg-surface-low/85 backdrop-blur-md">
          <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-4 px-5 lg:px-8">
            <button
              type="button"
              onClick={() => switchMode('home')}
              className="flex shrink-0 items-center gap-2.5 text-left"
            >
              <img
                src="/proctorplus.jpg"
                alt="ProctorPlus logo"
                className="h-9 w-9 rounded-xl border border-hairline object-cover"
              />
              <div>
                <span className="block font-display text-sm font-extrabold tracking-tight text-fg">
                  Proctor<span className="text-primary">Plus</span>
                </span>
                <span className="block font-mono text-[10px] font-bold tracking-[0.14em] text-muted">
                  ANTI-CHEAT QUIZ
                </span>
              </div>
            </button>

            {/* Center Sliding-Pill Navigation Tabs (zero scrolling) */}
            <nav
              aria-label="Primary navigation"
              className="hidden items-center gap-1 rounded-xl border border-hairline bg-surface-card/75 p-1 md:flex"
            >
              {(
                [
                  ['overview', 'Overview'],
                  ['how-it-works', 'How It Works'],
                  ['security', 'Security'],
                  ['about', 'About'],
                ] as const
              ).map(([tab, label]) => {
                const active = mode === 'home' && homeTab === tab;
                return (
                  <button
                    key={tab}
                    type="button"
                    aria-current={active ? 'page' : undefined}
                    onClick={() => switchMode('home', tab)}
                    className={cn(
                      'relative rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors',
                      active ? 'text-primary-fg' : 'text-muted hover:text-fg'
                    )}
                  >
                    {active && (
                      <motion.span
                        layoutId="home-nav-pill"
                        transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                        className="absolute inset-0 rounded-lg bg-primary"
                      />
                    )}
                    <span className="relative z-10">{label}</span>
                  </button>
                );
              })}
            </nav>

            {/* Right Actions */}
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => switchMode('student')}
                className={cn(
                  'hidden h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors lg:inline-flex',
                  mode === 'student'
                    ? 'border-primary bg-primary text-primary-fg'
                    : 'border-hairline bg-surface-card text-fg hover:bg-surface-hover'
                )}
              >
                <GraduationCap className="h-3.5 w-3.5" />
                Student
              </button>
              <button
                type="button"
                onClick={() => switchMode('instructor')}
                className={cn(
                  'hidden h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors lg:inline-flex',
                  mode === 'instructor'
                    ? 'border-primary bg-primary text-primary-fg'
                    : 'border-hairline bg-surface-card text-fg hover:bg-surface-hover'
                )}
              >
                <Shield className="h-3.5 w-3.5" />
                Staff Login
              </button>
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
          </div>
        </header>
      )}

      {/* Toasts */}
      <div aria-live="polite" className="fixed right-4 top-20 z-[120] flex flex-col gap-2">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: -10, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.16 }}
              className={cn(
                'rounded-xl border px-4 py-2.5 text-xs font-semibold backdrop-blur-md',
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

      {/* Smooth 60fps GPU-composited Page Transitions */}
      <main
        className={cn(
          'relative z-10',
          !inExam && !(mode === 'instructor' && staffAuthed)
            ? 'min-h-[calc(100vh-4rem)]'
            : 'min-h-screen'
        )}
      >
        <AnimatePresence mode="wait">
          <motion.div
            key={mode}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            style={{ willChange: 'transform, opacity' }}
          >
            {mode === 'home' ? (
              <HomeLanding
                activeTab={homeTab}
                onTabChange={setHomeTab}
                onSelectRole={(r) => switchMode(r)}
              />
            ) : mode === 'student' ? (
              <StudentPortal
                initialCode={initialCode}
                onExamModeChange={setInExam}
                notify={notify}
              />
            ) : (
              <InstructorConsole
                notify={notify}
                isDark={isDark}
                onToggleTheme={toggleTheme}
                onAuthChange={setStaffAuthed}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </main>
    </div>
  );
}

export default App;
