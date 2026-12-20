import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnswerSheet, isAnswered } from '@/components/AnswerSheet';
import { Bubble, Button, ConfirmModal, Field, Input, Modal } from '@/components/ui/primitives';
import { cn, eventLabel, LETTERS, plural } from '@/lib/utils';
import type { Question, Quiz, AttemptInfo, StudentAttemptPayload } from '@/types';

type StudentScreen = 'join' | 'briefing' | 'exam' | 'result';

interface Props {
  initialCode?: string;
  onExamModeChange: (inExam: boolean) => void;
  notify: (msg: string, type?: 'info' | 'success' | 'error') => void;
}

function getDeviceFingerprint(): string {
  let fp = localStorage.getItem('pp_device_fp');
  if (!fp) {
    const raw = [
      navigator.userAgent,
      navigator.language,
      `${screen.width}x${screen.height}`,
      Intl.DateTimeFormat().resolvedOptions().timeZone,
      Math.random().toString(36).slice(2, 10),
    ].join('|');
    let hash = 0;
    for (let i = 0; i < raw.length; i++) {
      hash = (hash << 5) - hash + raw.charCodeAt(i);
      hash |= 0;
    }
    fp = `DEV-${Math.abs(hash).toString(16).toUpperCase()}-${Date.now().toString(36).slice(-4)}`;
    localStorage.setItem('pp_device_fp', fp);
  }
  return fp;
}

export const StudentPortal: React.FC<Props> = ({
  initialCode = '',
  onExamModeChange,
  notify,
}) => {
  const [screen, setScreen] = useState<StudentScreen>('join');
  const [joinCode, setJoinCode] = useState(initialCode.toUpperCase());
  const [studentName, setStudentName] = useState('');
  const [division, setDivision] = useState('');
  const [batch, setBatch] = useState('');
  const [rollNo, setRollNo] = useState('');
  const [avatarData, setAvatarData] = useState('');
  const [joining, setJoining] = useState(false);

  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [attempt, setAttempt] = useState<AttemptInfo | null>(null);
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [remainingSeconds, setRemainingSeconds] = useState(0);

  const [violationModal, setViolationModal] = useState<{
    open: boolean;
    reason: string;
    count: number;
    max: number;
  }>({ open: false, reason: '', count: 0, max: 3 });

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);

  const guardActiveRef = useRef(false);
  const lastViolationAtRef = useRef(0);
  const baselineSizeRef = useRef({ w: 0, h: 0 });
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);
  const sessionTokenRef = useRef<string | null>(null);
  const currentIndexRef = useRef(0);
  const questionsRef = useRef<Question[]>([]);
  const questionOpenedAtRef = useRef<number>(Date.now());
  const deadlineRef = useRef(0);

  sessionTokenRef.current = sessionToken;
  currentIndexRef.current = currentIndex;
  questionsRef.current = questions;

  useEffect(() => {
    questionOpenedAtRef.current = Date.now();
  }, [currentIndex, screen]);

  useEffect(() => {
    onExamModeChange(screen === 'exam');
  }, [screen, onExamModeChange]);

  const stopProctoring = useCallback(() => {
    guardActiveRef.current = false;
    try {
      wakeLockRef.current?.release();
      wakeLockRef.current = null;
    } catch {
      // ignore
    }
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen();
      }
    } catch {
      // ignore
    }
  }, []);

  const loadPayload = useCallback(
    (data: StudentAttemptPayload, showBriefingFirst: boolean) => {
      setSessionToken(data.session_token);
      setAttempt(data.attempt);
      setQuiz(data.quiz);
      setQuestions(data.questions);
      setCurrentIndex(
        Math.min(data.attempt.current_question_index || 0, Math.max(0, data.questions.length - 1))
      );
      setRemainingSeconds(data.attempt.remaining_seconds);
      deadlineRef.current = Date.now() + data.attempt.remaining_seconds * 1000;

      if (data.attempt.status === 'submitted' || data.attempt.status === 'locked') {
        stopProctoring();
        setViolationModal((v) => ({ ...v, open: false }));
        setConfirmOpen(false);
        setSheetOpen(false);
        setScreen('result');
        return;
      }

      if (showBriefingFirst) {
        setScreen('briefing');
      } else {
        setScreen('exam');
      }
    },
    [stopProctoring]
  );

  const refreshAttemptAndShowResults = useCallback(async () => {
    const tok = sessionTokenRef.current;
    if (!tok) return;
    stopProctoring();
    try {
      const res = await fetch('/api/student/attempt', {
        headers: { 'X-Session-Token': tok },
      });
      if (res.ok) {
        const data: StudentAttemptPayload = await res.json();
        loadPayload(data, false);
      }
    } catch {
      // ignore
    }
  }, [loadPayload, stopProctoring]);

  // loadPayload stops proctoring once the server confirms; a failed submit stays proctored.
  const submitExam = useCallback(async () => {
    const tok = sessionTokenRef.current;
    if (!tok) return;
    try {
      const res = await fetch('/api/student/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Session-Token': tok },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || 'Could not submit. Try again.', 'error');
        return;
      }
      loadPayload(data as StudentAttemptPayload, false);
    } catch {
      notify('Could not submit. Check your connection and try again.', 'error');
    }
  }, [loadPayload, notify]);

  // Countdown Timer when in exam. Derived from a fixed deadline so throttled background
  // timers can't drift, and the auto-submit side effect stays out of the state updater.
  useEffect(() => {
    if (screen !== 'exam') return;
    let fired = false;
    const id = window.setInterval(() => {
      const left = Math.max(0, Math.round((deadlineRef.current - Date.now()) / 1000));
      setRemainingSeconds(left);
      if (left <= 0 && !fired) {
        fired = true;
        window.clearInterval(id);
        submitExam();
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [screen, submitExam]);

  // 5s Heartbeat when in exam
  useEffect(() => {
    if (screen !== 'exam') return;
    const id = window.setInterval(async () => {
      const tok = sessionTokenRef.current;
      if (!tok) return;
      try {
        const res = await fetch('/api/student/heartbeat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Session-Token': tok },
          body: JSON.stringify({ current_question_index: currentIndexRef.current }),
        });
        if (!res.ok) return;
        const data = await res.json();
        if (data.status === 'submitted' || data.status === 'locked') {
          await refreshAttemptAndShowResults();
        }
      } catch {
        // ignore
      }
    }, 5000);
    return () => window.clearInterval(id);
  }, [screen, refreshAttemptAndShowResults]);

  const reportViolation = useCallback(
    async (eventType: string, details: string, severity = 'high') => {
      const tok = sessionTokenRef.current;
      if (!guardActiveRef.current || !tok) return;
      const now = Date.now();
      if (now - lastViolationAtRef.current < 1500) return;
      lastViolationAtRef.current = now;

      try {
        navigator.vibrate?.([200, 100, 200]);
      } catch {
        // ignore
      }

      try {
        const res = await fetch('/api/student/violation', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Session-Token': tok },
          body: JSON.stringify({ event_type: eventType, details, severity }),
        });
        if (!res.ok) return;
        const data = await res.json();
        setAttempt((prev) => (prev ? { ...prev, violation_count: data.violation_count } : prev));
        if (data.locked || (data.status && data.status !== 'in_progress')) {
          await refreshAttemptAndShowResults();
          return;
        }
        setViolationModal({
          open: true,
          reason: eventLabel(eventType),
          count: data.violation_count,
          max: data.max_violations,
        });
      } catch {
        // ignore
      }
    },
    [refreshAttemptAndShowResults]
  );

  const selectOption = useCallback(
    async (questionId: number, selectedIndex: number) => {
      const previous =
        questionsRef.current.find((q) => q.id === questionId)?.selected_index ?? null;
      setQuestions((prev) =>
        prev.map((q) => (q.id === questionId ? { ...q, selected_index: selectedIndex } : q))
      );
      // Undo the optimistic pick if the server never stored it, so the UI never shows
      // an answer that wasn't saved.
      const revert = () =>
        setQuestions((prev) =>
          prev.map((q) =>
            q.id === questionId && q.selected_index === selectedIndex
              ? { ...q, selected_index: previous }
              : q
          )
        );
      const tok = sessionTokenRef.current;
      if (!tok) return;
      const responseSeconds = Math.max(
        1,
        Math.round((Date.now() - questionOpenedAtRef.current) / 1000)
      );
      try {
        const res = await fetch('/api/student/answer', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Session-Token': tok },
          body: JSON.stringify({
            question_id: questionId,
            selected_index: selectedIndex,
            current_question_index: currentIndexRef.current,
            response_seconds: responseSeconds,
          }),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          if (err.status === 'submitted' || err.status === 'locked') {
            await refreshAttemptAndShowResults();
            return;
          }
          revert();
          notify(err.error || 'Answer not saved — please select it again', 'error');
        }
      } catch {
        revert();
        notify('Answer not saved — check your connection and select it again', 'error');
      }
    },
    [notify, refreshAttemptAndShowResults]
  );

  // Global Anti-Cheat + Laptop Keyboard Listeners
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden && guardActiveRef.current) {
        reportViolation('TAB_OR_APP_SWITCH', 'Browser tab hidden or switched to another app', 'critical');
      }
    };
    const onBlur = () => {
      if (guardActiveRef.current) {
        reportViolation(
          'WINDOW_FOCUS_LOST',
          'Exam window lost focus (notification shade, split app, or Alt-Tab)',
          'high'
        );
      }
    };
    const onFullscreen = () => {
      if (!document.fullscreenElement && guardActiveRef.current) {
        reportViolation('FULLSCREEN_EXIT', 'Exited fullscreen exam mode', 'high');
      }
    };
    const onResize = () => {
      const base = baselineSizeRef.current;
      if (!guardActiveRef.current || !base.w) return;
      // A phone rotating swaps width/height (give or take browser bars). That's not
      // split-screen: re-baseline instead of striking. A laptop split only shrinks width,
      // so it doesn't match this.
      const near = (a: number, b: number) => a / b > 0.75 && a / b < 1.33;
      if (near(window.innerWidth, base.h) && near(window.innerHeight, base.w)) {
        baselineSizeRef.current = { w: window.innerWidth, h: window.innerHeight };
        return;
      }
      if (window.innerWidth / base.w < 0.72 || window.innerHeight / base.h < 0.62) {
        reportViolation(
          'SPLIT_SCREEN_RESIZE',
          `Viewport shrunk (${window.innerWidth}x${window.innerHeight})`,
          'high'
        );
      }
    };
    const onClipboard = (e: ClipboardEvent) => {
      if (guardActiveRef.current) {
        e.preventDefault();
        reportViolation('CLIPBOARD_BLOCKED', `Attempted ${e.type.toUpperCase()} action`, 'medium');
      }
    };
    const onContextMenu = (e: MouseEvent) => {
      if (guardActiveRef.current) e.preventDefault();
    };
    const onTouchStart = (e: TouchEvent) => {
      if (guardActiveRef.current && e.touches && e.touches.length >= 3) {
        e.preventDefault();
        reportViolation('SCREENSHOT_GESTURE', 'Multi-finger screenshot gesture detected', 'critical');
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (screen !== 'exam') return;
      const k = e.key.toLowerCase();
      const blocked =
        e.key === 'F12' ||
        e.key === 'PrintScreen' ||
        ((e.ctrlKey || e.metaKey) && ['c', 'v', 'x', 'u', 's', 'p', 'a'].includes(k)) ||
        ((e.ctrlKey || e.metaKey) && e.shiftKey && ['i', 'j', 'c'].includes(k));
      if (blocked && guardActiveRef.current) {
        e.preventDefault();
        reportViolation('BLOCKED_SHORTCUT', `Pressed restricted key (${e.key})`, 'high');
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey || violationModal.open || confirmOpen || sheetOpen)
        return;
      const q = questionsRef.current[currentIndexRef.current];
      if (!q) return;

      if (e.key === 'ArrowLeft' && currentIndexRef.current > 0) {
        setCurrentIndex((i) => Math.max(0, i - 1));
      } else if (e.key === 'ArrowRight' && currentIndexRef.current < questionsRef.current.length - 1) {
        setCurrentIndex((i) => Math.min(questionsRef.current.length - 1, i + 1));
      } else if (['1', '2', '3', '4', '5', '6'].includes(k)) {
        const idx = parseInt(k, 10) - 1;
        if (idx < q.options.length) selectOption(q.id, idx);
      } else if (['a', 'b', 'c', 'd', 'e', 'f'].includes(k)) {
        const idx = k.charCodeAt(0) - 97;
        if (idx < q.options.length) selectOption(q.id, idx);
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', onBlur);
    document.addEventListener('fullscreenchange', onFullscreen);
    window.addEventListener('resize', onResize);
    document.addEventListener('copy', onClipboard);
    document.addEventListener('cut', onClipboard);
    document.addEventListener('paste', onClipboard);
    document.addEventListener('contextmenu', onContextMenu);
    document.addEventListener('touchstart', onTouchStart, { passive: false });
    document.addEventListener('keydown', onKeyDown);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('fullscreenchange', onFullscreen);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('copy', onClipboard);
      document.removeEventListener('cut', onClipboard);
      document.removeEventListener('paste', onClipboard);
      document.removeEventListener('contextmenu', onContextMenu);
      document.removeEventListener('touchstart', onTouchStart);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [screen, reportViolation, selectOption, violationModal.open, confirmOpen, sheetOpen]);

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 128;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        setAvatarData(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setJoining(true);
    try {
      const res = await fetch('/api/student/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          join_code: joinCode.trim().toUpperCase(),
          student_name: studentName.trim().toUpperCase(),
          division: division.trim().toUpperCase(),
          batch: batch.trim().toUpperCase(),
          roll_no: rollNo.trim().toUpperCase(),
          avatar_data: avatarData,
          device_fingerprint: getDeviceFingerprint(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || 'Could not join quiz', 'error');
        return;
      }
      loadPayload(data, true);
    } catch {
      notify('Network error connecting to quiz server', 'error');
    } finally {
      setJoining(false);
    }
  };

  const beginExamSession = async () => {
    setScreen('exam');
    try {
      const el = document.documentElement;
      if (el.requestFullscreen) await el.requestFullscreen();
    } catch {
      // ignore
    }
    try {
      if ('wakeLock' in navigator) {
        wakeLockRef.current = await navigator.wakeLock.request('screen');
      }
    } catch {
      // ignore
    }
    baselineSizeRef.current = { w: window.innerWidth, h: window.innerHeight };
    window.setTimeout(() => {
      guardActiveRef.current = true;
    }, 900);
  };

  const resetToJoin = () => {
    stopProctoring();
    setSessionToken(null);
    setAttempt(null);
    setQuiz(null);
    setQuestions([]);
    setScreen('join');
  };

  const currentQ = questions[currentIndex];
  const isLast = currentIndex === questions.length - 1;
  const unanswered = questions.flatMap((q, i) => (isAnswered(q) ? [] : [i + 1]));
  const answeredCount = questions.length - unanswered.length;
  const timerStr = [Math.floor(remainingSeconds / 60), remainingSeconds % 60]
    .map((n) => String(n).padStart(2, '0'))
    .join(':');
  const jumpTo = (index: number) => {
    setCurrentIndex(index);
    setSheetOpen(false);
  };

  return (
    <>
      {screen === 'join' && (
        <div className="grid flex-1 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
          <section className="px-4 py-8 sm:px-10 lg:order-2 lg:px-16 lg:pt-24">
            <form onSubmit={handleJoin} className="mx-auto w-full max-w-md space-y-5 lg:mx-0">
              <h1 className="text-3xl">Join your quiz</h1>

              <Field label="Room code">
                <span className="code-boxes block">
                  <input
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.replace(/\s/g, '').toUpperCase())}
                    maxLength={6}
                    required
                    autoFocus={!initialCode}
                    autoComplete="off"
                    autoCapitalize="characters"
                    spellCheck={false}
                    className="font-mono text-2xl font-semibold uppercase"
                  />
                </span>
              </Field>

              <Field label="Full name">
                <Input
                  value={studentName}
                  onChange={(e) => setStudentName(e.target.value.toUpperCase())}
                  required
                  maxLength={120}
                  autoComplete="name"
                />
              </Field>

              <div className="grid grid-cols-3 gap-3">
                <Field label="Division">
                  <Input
                    value={division}
                    onChange={(e) => setDivision(e.target.value.toUpperCase())}
                    maxLength={10}
                    required
                  />
                </Field>
                <Field label="Batch">
                  <Input
                    value={batch}
                    onChange={(e) => setBatch(e.target.value.toUpperCase())}
                    maxLength={10}
                    required
                  />
                </Field>
                <Field label="Roll no.">
                  <Input
                    value={rollNo}
                    onChange={(e) => setRollNo(e.target.value.toUpperCase())}
                    maxLength={20}
                    required
                  />
                </Field>
              </div>

              <div className="flex min-h-11 items-center gap-3 text-sm">
                {avatarData && (
                  <img src={avatarData} alt="Your photo" className="h-11 w-11 rounded object-cover" />
                )}
                <label className="flex min-h-11 cursor-pointer items-center underline decoration-muted/50 underline-offset-4 hover:decoration-fg has-[:focus-visible]:outline has-[:focus-visible]:outline-2">
                  {avatarData ? 'Change photo' : 'Add a photo (optional)'}
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={handleAvatarChange}
                  />
                </label>
                {avatarData && (
                  <Button variant="quiet" size="sm" onClick={() => setAvatarData('')}>
                    Remove
                  </Button>
                )}
              </div>

              <Button type="submit" size="lg" className="w-full" disabled={joining}>
                {joining ? 'Checking…' : 'Continue'}
              </Button>
            </form>
          </section>

          <section className="bg-ink px-4 py-8 text-white sm:px-10 lg:px-16 lg:pt-24">
            <div className="max-w-sm">
              <h2 className="text-2xl lg:text-3xl">Before you start</h2>
              <ul className="mt-5 space-y-4 text-ink-soft">
                <li>Your clock starts as soon as you join, so have your roll number ready.</li>
                <li>
                  Stay on the exam page in full screen. Switching tabs, splitting the screen, copying
                  or taking a screenshot counts as a strike.
                </li>
                <li>Use one device. Joining again from a second one is reported.</li>
                <li>Too many strikes locks the exam until your instructor unlocks it.</li>
              </ul>
            </div>
          </section>
        </div>
      )}

      {screen === 'briefing' && quiz && attempt && (
        <section className="mx-auto w-full max-w-xl px-4 py-8 sm:py-14">
          <h1 className="text-3xl">{quiz.title}</h1>
          {quiz.description && <p className="mt-2 text-muted">{quiz.description}</p>}

          <dl className="mt-6 border-t border-line">
            {[
              ['Candidate', attempt.student_name],
              ['Roll no.', attempt.roll_no || attempt.student_id],
              ['Division and batch', [attempt.division, attempt.batch].filter(Boolean).join(', ')],
              ['Questions', questions.length],
              ['Time', `${plural(quiz.time_limit_minutes, 'minute')}, already running`],
              ['Exam locks at', plural(quiz.max_violations, 'strike')],
            ].map(
              ([term, value]) =>
                value && (
                  <div key={term} className="flex justify-between gap-6 border-b border-line py-3">
                    <dt className="text-muted">{term}</dt>
                    <dd className="min-w-0 break-words text-right font-medium">{value}</dd>
                  </div>
                )
            )}
          </dl>

          <p className="mt-6 text-muted">
            The exam opens in full screen. Leaving it, switching tabs or apps, resizing the window,
            copying and screenshots each count as a strike, and your instructor sees them live.
          </p>
          <Button size="lg" className="mt-6 w-full sm:w-auto" onClick={beginExamSession}>
            Start exam in full screen
          </Button>
        </section>
      )}

      {screen === 'exam' && quiz && attempt && currentQ && (
        <div className="no-select flex min-h-dvh flex-col bg-surface">
          <div className="exam-watermark" aria-hidden="true">
            {Array.from({ length: 12 }).map((_, i) => (
              <span key={i}>
                {attempt.student_name} {attempt.student_id}
              </span>
            ))}
          </div>

          <header className="on-ink sticky top-0 z-40 flex h-14 items-center gap-4 bg-ink px-4 text-white sm:gap-6 sm:px-6">
            <p className="min-w-0 flex-1 truncate font-medium max-sm:hidden">{quiz.title}</p>
            <p className={cn('text-sm max-sm:flex-1', attempt.violation_count > 0 ? '' : 'text-ink-soft')}>
              {attempt.violation_count} of {quiz.max_violations} strikes
            </p>
            <p
              role="timer"
              aria-label="Time left"
              className={cn(
                'rounded px-2 font-mono text-2xl font-semibold tabular-nums',
                remainingSeconds <= 60 && 'bg-white text-bad'
              )}
            >
              {timerStr}
            </p>
            <Button variant="onInk" className="max-lg:hidden" onClick={() => setConfirmOpen(true)}>
              Submit exam
            </Button>
          </header>

          <div className="mx-auto grid w-full max-w-6xl flex-1 gap-10 px-4 pb-28 pt-6 sm:px-6 lg:grid-cols-[minmax(0,1fr)_auto] lg:pb-10 lg:pt-10">
            <section className="max-w-[70ch]">
              <p className="text-sm text-muted">
                Question {currentIndex + 1} of {questions.length}, {plural(currentQ.points, 'mark')}
              </p>
              <h1 className="mt-2 whitespace-pre-wrap break-words font-sans text-xl font-medium leading-relaxed">
                {currentQ.prompt}
              </h1>

              <div className="mt-6 space-y-2.5">
                {currentQ.options.map((opt, idx) => {
                  const selected = currentQ.selected_index === idx;
                  return (
                    <button
                      key={idx}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => selectOption(currentQ.id, idx)}
                      className={cn(
                        'flex min-h-14 w-full items-center gap-4 rounded border px-4 py-3 text-left transition-colors',
                        selected ? 'border-ink bg-ink/[0.05]' : 'border-line hover:border-muted'
                      )}
                    >
                      <Bubble letter={LETTERS[idx]} filled={selected} />
                      <span className="min-w-0 break-words">{opt}</span>
                    </button>
                  );
                })}
              </div>

              <div className="mt-8 flex items-center gap-3 max-lg:hidden">
                <Button
                  variant="outline"
                  disabled={currentIndex === 0}
                  onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                >
                  Previous
                </Button>
                <Button
                  disabled={isLast}
                  onClick={() => setCurrentIndex((i) => Math.min(questions.length - 1, i + 1))}
                >
                  Next
                </Button>
                <p className="ml-auto text-sm text-muted">
                  Keys: A to {LETTERS[currentQ.options.length - 1]} to mark, left and right arrows to
                  move
                </p>
              </div>
            </section>

            <aside className="min-w-60 max-lg:hidden">
              <div className="sticky top-24">
                <div className="mb-2 flex items-baseline justify-between">
                  <h2 className="text-lg">Answer sheet</h2>
                  <span className="text-sm text-muted">
                    {answeredCount} of {questions.length} marked
                  </span>
                </div>
                <AnswerSheet
                  questions={questions}
                  currentIndex={currentIndex}
                  onJump={setCurrentIndex}
                  className="max-h-[calc(100dvh-11rem)]"
                />
              </div>
            </aside>
          </div>

          <nav
            aria-label="Questions"
            className="fixed inset-x-0 bottom-0 z-40 flex gap-2 border-t border-line bg-surface px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 lg:hidden"
          >
            <Button
              variant="outline"
              size="lg"
              className="px-4"
              disabled={currentIndex === 0}
              onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
            >
              Previous
            </Button>
            <Button
              variant="quiet"
              size="lg"
              className="flex-1 bg-sheet px-2 text-sheet-ink hover:bg-sheet-line/60"
              onClick={() => setSheetOpen(true)}
            >
              Sheet {answeredCount}/{questions.length}
            </Button>
            {isLast ? (
              <Button size="lg" className="px-5" onClick={() => setConfirmOpen(true)}>
                Finish
              </Button>
            ) : (
              <Button
                size="lg"
                className="px-7"
                onClick={() => setCurrentIndex((i) => Math.min(questions.length - 1, i + 1))}
              >
                Next
              </Button>
            )}
          </nav>
        </div>
      )}

      {screen === 'result' && attempt && (
        <section className="mx-auto w-full max-w-2xl px-4 py-8 sm:py-14">
          <h1 className="text-2xl">
            {attempt.status === 'locked' ? 'Your exam is locked' : 'Exam submitted'}
          </h1>
          <p className="mt-1 text-muted">
            {attempt.student_name}, {attempt.student_id}
          </p>

          {attempt.score !== null && (
            <>
          <p className="mt-6 font-display text-6xl font-semibold tabular-nums">
            {attempt.score ?? 0}
            <span className="text-3xl text-muted"> / {attempt.max_score}</span>
          </p>
          <p className="mt-2">
            {questions.filter((q) => q.is_correct).length} of {questions.length} correct,{' '}
            {attempt.violation_count === 0
              ? 'no strikes'
              : plural(attempt.violation_count, 'strike')}
          </p>
            </>
          )}

          {attempt.status === 'locked' && (
            <p className="mt-5 rounded bg-bad/10 p-4 text-bad">
              You reached the strike limit or your instructor locked the exam. If they unlock it, join
              again from this device to continue.
            </p>
          )}

          {attempt.score !== null && (
            <>
          <h2 className="mt-10 text-xl">Your answers</h2>
          <ol className="mt-3 border-t border-line">
            {questions.map((q, idx) => (
              <li key={q.id} className="flex gap-4 border-b border-line py-5">
                <span className="w-6 shrink-0 text-right font-mono font-medium text-muted">
                  {idx + 1}
                </span>
                <div className="min-w-0 space-y-1.5">
                  <p className="whitespace-pre-wrap break-words font-medium">{q.prompt}</p>
                  {isAnswered(q) ? (
                    <p className={cn('break-words', q.is_correct ? 'text-good' : 'text-bad')}>
                      {q.is_correct ? 'Correct' : 'Wrong'}: {q.options[q.selected_index!]}
                    </p>
                  ) : (
                    <p className="text-muted">Not answered</p>
                  )}
                  {!q.is_correct && q.correct_index !== undefined && (
                    <p className="break-words">Answer: {q.options[q.correct_index]}</p>
                  )}
                  {q.explanation && (
                    <p className="break-words text-sm text-muted">{q.explanation}</p>
                  )}
                </div>
              </li>
            ))}
          </ol>
            </>
          )}

          <Button variant="outline" className="mt-8" onClick={resetToJoin}>
            {attempt.status === 'locked' ? 'Join again' : 'Join another quiz'}
          </Button>
        </section>
      )}

      <Modal open={sheetOpen} onClose={() => setSheetOpen(false)} title="Answer sheet">
        <AnswerSheet
          questions={questions}
          currentIndex={currentIndex}
          onJump={jumpTo}
          className="max-h-[55dvh]"
        />
        <Button
          size="lg"
          className="mt-4 w-full"
          onClick={() => {
            setSheetOpen(false);
            setConfirmOpen(true);
          }}
        >
          Submit exam
        </Button>
      </Modal>

      <ConfirmModal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={submitExam}
        title="Submit your exam?"
        action="Submit exam"
        body={
          unanswered.length > 0
            ? `${unanswered.length} of ${questions.length} not answered: question ${unanswered
                .slice(0, 10)
                .join(', ')}${unanswered.length > 10 ? ' and more' : ''}. You can't change answers after this.`
            : "Every question is answered. You can't change answers after this."
        }
      />

      <Modal
        open={violationModal.open}
        onClose={() => setViolationModal((v) => ({ ...v, open: false }))}
        title={`Strike ${violationModal.count} of ${violationModal.max}`}
        dismissable={false}
      >
        <div role="alert">
          <p className="text-lg font-medium text-bad">{violationModal.reason}</p>
          <p className="mt-2 text-muted">
            Your instructor can see this.{' '}
            {violationModal.max - violationModal.count === 1
              ? 'One more strike locks your exam.'
              : `${violationModal.max - violationModal.count} more strikes lock your exam.`}
          </p>
        </div>
        <Button
          size="lg"
          className="mt-6 w-full"
          onClick={async () => {
            setViolationModal((v) => ({ ...v, open: false }));
            try {
              if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
                await document.documentElement.requestFullscreen();
              }
            } catch {
              // ignore
            }
          }}
        >
          Return to exam
        </Button>
      </Modal>
    </>
  );
};
