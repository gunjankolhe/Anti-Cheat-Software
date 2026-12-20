import { useCallback, useEffect, useRef, useState } from 'react';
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
  const toastRef = useRef<HTMLDivElement>(null);

  const initialCode = new URLSearchParams(window.location.search).get('code') || '';

  const notify = useCallback((text: string, type: ToastMessage['type'] = 'info') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, text, type }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  // Re-opening the popover puts messages above any dialog that is open.
  useEffect(() => {
    const el = toastRef.current;
    if (!el?.showPopover) return;
    if (el.matches(':popover-open')) el.hidePopover();
    if (toasts.length > 0) el.showPopover();
  }, [toasts]);

  useEffect(() => {
    const onHash = () => {
      if (window.location.hash === '#instructor') setMode('instructor');
      else if (window.location.hash === '#student') setMode('student');
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  return (
    <div className="flex min-h-dvh flex-col">
      {!inExam && (
        <header className="on-ink flex h-14 items-center justify-between bg-ink px-4 text-white sm:px-6">
          <a href="#student" className="flex items-center gap-2.5 font-display text-xl font-semibold">
            <svg viewBox="0 0 22 22" className="h-5 w-5" aria-hidden="true">
              <g fill="none" stroke="currentColor" strokeWidth="1.6">
                <circle cx="5" cy="5" r="3.7" />
                <circle cx="5" cy="17" r="3.7" />
                <circle cx="17" cy="17" r="3.7" />
              </g>
              <circle cx="17" cy="5" r="4.5" fill="currentColor" />
            </svg>
            ProctorPulse
          </a>
          <a
            href={mode === 'student' ? '#instructor' : '#student'}
            className="-mr-2 flex h-11 items-center px-2 text-sm text-ink-soft hover:text-white"
          >
            {mode === 'student' ? 'Instructor sign in' : 'Student page'}
          </a>
        </header>
      )}

      <div
        ref={toastRef}
        popover="manual"
        role="status"
        className="pointer-events-none inset-x-0 bottom-auto top-4 m-auto w-fit max-w-[calc(100vw-2rem)] bg-transparent p-0"
      >
        {toasts.map((t) => (
          <p
            key={t.id}
            className={cn(
              'mx-auto mb-2 w-fit rounded px-4 py-2.5 text-sm font-medium text-white shadow-lg',
              t.type === 'error' ? 'bg-bad' : 'bg-fg'
            )}
          >
            {t.text}
          </p>
        ))}
      </div>

      <main className="flex flex-1 flex-col">
        {mode === 'student' ? (
          <StudentPortal initialCode={initialCode} onExamModeChange={setInExam} notify={notify} />
        ) : (
          <InstructorConsole notify={notify} />
        )}
      </main>
    </div>
  );
}

export default App;
