import React, { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ShieldCheck } from 'lucide-react';
import { InstructorConsole } from '@/components/InstructorConsole';
import { StudentPortal } from '@/components/StudentPortal';
import { cn } from '@/lib/utils';
import type { ToastMessage } from '@/types';

type AppMode = 'student' | 'instructor';

export function App() {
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
    <div className="relative min-h-screen overflow-x-hidden bg-[#070b14] text-slate-100">
      {/* Ambient background orbs */}
      <div className="pointer-events-none fixed -left-24 -top-28 h-[420px] w-[420px] rounded-full bg-indigo-600/20 blur-[120px]" />
      <div className="pointer-events-none fixed -bottom-28 -right-24 h-[380px] w-[380px] rounded-full bg-cyan-500/20 blur-[120px]" />

      {/* Topbar */}
      {!inExam && (
        <header className="sticky top-0 z-40 flex items-center justify-between border-b border-white/[0.08] bg-[#070b14]/85 px-5 py-3 backdrop-blur-xl">
          <div
            className="flex cursor-pointer items-center gap-2.5"
            onClick={() => switchMode('student')}
          >
            <div className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-indigo-500 to-cyan-500 text-white shadow-lg shadow-indigo-500/30">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <span className="block text-sm font-extrabold tracking-tight text-white">
                ProctorPulse
              </span>
              <span className="block text-[10px] font-bold tracking-[0.14em] text-cyan-400">
                ANTI-CHEAT QUIZ
              </span>
            </div>
          </div>

          <nav className="flex rounded-xl border border-white/10 bg-white/[0.04] p-1">
            {(['student', 'instructor'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => switchMode(m)}
                className={cn(
                  'rounded-lg px-3.5 py-1.5 text-xs font-semibold capitalize transition',
                  mode === m
                    ? 'bg-indigo-500 text-white shadow-md shadow-indigo-500/30'
                    : 'text-slate-400 hover:text-slate-200'
                )}
              >
                {m}
              </button>
            ))}
          </nav>
        </header>
      )}

      {/* Toasts */}
      <div className="fixed right-4 top-16 z-[120] flex flex-col gap-2">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: -10, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8 }}
              className={cn(
                'rounded-xl border px-4 py-2.5 text-xs font-semibold shadow-xl backdrop-blur-md',
                t.type === 'error'
                  ? 'border-rose-500/60 bg-rose-950/90 text-rose-100'
                  : t.type === 'success'
                  ? 'border-emerald-500/60 bg-emerald-950/90 text-emerald-100'
                  : 'border-white/15 bg-slate-900/90 text-slate-100'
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
          <InstructorConsole notify={notify} />
        )}
      </main>
    </div>
  );
}

export default App;
