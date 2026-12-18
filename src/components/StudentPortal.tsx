import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  Clock,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  User,
  XCircle,
} from 'lucide-react';
import { Badge, Button, Card, Input } from '@/components/ui/primitives';
import {
  HeroFallback,
  LazyThreeWrapper,
  ResultBadgeFallback,
} from '@/components/three/ThreeGuard';
import { cn } from '@/lib/utils';
import type { Question, Quiz, AttemptInfo, StudentAttemptPayload } from '@/types';

const HeroScene = React.lazy(() => import('@/components/three/HeroScene'));
const ResultBadge3D = React.lazy(() => import('@/components/three/ResultBadge3D'));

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

  const submitExam = useCallback(
    async (auto = false) => {
      const tok = sessionTokenRef.current;
      if (!tok) return;
      if (!auto) {
        const unanswered = questionsRef.current.filter(
          (q) => q.selected_index === null || q.selected_index === undefined
        ).length;
        if (unanswered > 0) {
          // A native confirm() can blur the window; don't let that count as a strike.
          const wasGuarded = guardActiveRef.current;
          guardActiveRef.current = false;
          const ok = window.confirm(`You have ${unanswered} unanswered question(s). Submit anyway?`);
          if (!ok) {
            window.setTimeout(() => {
              guardActiveRef.current = wasGuarded;
            }, 400);
            return;
          }
        }
      }
      stopProctoring();
      try {
        const res = await fetch('/api/student/submit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Session-Token': tok },
          body: JSON.stringify({}),
        });
        const data = await res.json();
        if (!res.ok) {
          notify(data.error || 'Failed to submit exam', 'error');
          await refreshAttemptAndShowResults();
          return;
        }
        loadPayload(data as StudentAttemptPayload, false);
      } catch {
        notify('Failed to submit exam', 'error');
      }
    },
    [loadPayload, notify, refreshAttemptAndShowResults, stopProctoring]
  );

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
        submitExam(true);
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
          reason: `${eventType}: ${details}`,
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
      if (!guardActiveRef.current) return;
      const k = e.key.toLowerCase();
      const blocked =
        e.key === 'F12' ||
        e.key === 'PrintScreen' ||
        ((e.ctrlKey || e.metaKey) && ['c', 'v', 'x', 'u', 's', 'p', 'a'].includes(k)) ||
        ((e.ctrlKey || e.metaKey) && e.shiftKey && ['i', 'j', 'c'].includes(k));
      if (blocked) {
        e.preventDefault();
        reportViolation('BLOCKED_SHORTCUT', `Pressed restricted key (${e.key})`, 'high');
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey || violationModal.open) return;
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
  }, [reportViolation, selectOption, violationModal.open]);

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
  const answeredCount = questions.filter(
    (q) => q.selected_index !== null && q.selected_index !== undefined
  ).length;
  const mins = Math.floor(remainingSeconds / 60);
  const secs = remainingSeconds % 60;
  const timerStr = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  const letters = ['A', 'B', 'C', 'D', 'E', 'F'];

  return (
    <div
      className={cn(
        'mx-auto w-full px-4 pb-24 pt-6 transition-all duration-300 md:pb-16',
        screen === 'join'
          ? 'max-w-[1440px]'
          : screen === 'exam'
          ? 'max-w-6xl'
          : 'max-w-2xl'
      )}
    >
      <AnimatePresence mode="wait">
        {/* 1. SPLIT-SCREEN LANDING & JOIN SCREEN */}
        {screen === 'join' && (
          <motion.div
            key="join"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="grid grid-cols-1 items-center gap-8 lg:grid-cols-[1.1fr_480px] xl:gap-12"
          >
            {/* Left Hero Showcase */}
            <div className="space-y-5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="live">
                  <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                  Campus Ecosystem
                </Badge>
                <Badge variant="cyan">Zero-Install Proctoring</Badge>
              </div>
              <h1 className="fluid-h1 font-extrabold tracking-tight text-white">
                Fair, Live-Proctored Quizzes on{' '}
                <span className="bg-gradient-to-r from-indigo-400 to-cyan-300 bg-clip-text text-transparent">
                  Any Phone or Laptop
                </span>
              </h1>
              <p className="max-w-xl text-sm text-slate-300 sm:text-base">
                ProctorPulse locks sessions to a single device, monitors tab switching, fullscreen
                exits, split-screen resizing, and computes a real-time 0–100 Integrity Risk Score
                for instructors.
              </p>

              {/* Lazy-loaded 3D Hero Canvas (desktop rich, mobile simplified, CSS/SVG fallback) */}
              <div className="h-52 w-full sm:h-64 lg:h-72">
                <LazyThreeWrapper fallback={<HeroFallback />}>
                  <HeroScene />
                </LazyThreeWrapper>
              </div>
            </div>

            {/* Right Join Card */}
            <Card className="tilt-card">
              <h2 className="fluid-h2 font-extrabold tracking-tight text-white">Join Your Quiz</h2>
              <p className="mt-1 mb-5 text-sm text-slate-400">
                Enter the room code from your instructor. Your session will be locked to this
                device.
              </p>

              <form onSubmit={handleJoin} className="space-y-4">
                {/* Optional Profile Photo */}
                <div className="flex items-center gap-4 rounded-xl border border-dashed border-white/15 bg-white/[0.02] p-3">
                  <label
                    htmlFor="avatarInput"
                    className="grid h-14 w-14 shrink-0 cursor-pointer place-items-center overflow-hidden rounded-full border-2 border-indigo-500/50 bg-indigo-500/15 text-indigo-300"
                  >
                    {avatarData ? (
                      <img src={avatarData} alt="Avatar" className="h-full w-full object-cover" />
                    ) : (
                      <User className="h-6 w-6" />
                    )}
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <label
                      htmlFor="avatarInput"
                      className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.06] px-3 text-xs font-semibold text-slate-200 hover:bg-white/[0.11]"
                    >
                      <Camera className="h-3.5 w-3.5" />
                      Upload Photo (Optional)
                    </label>
                    {avatarData && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setAvatarData('')}
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Remove
                      </Button>
                    )}
                    <p className="w-full text-xs text-slate-400">
                      Shown on your instructor&apos;s live roster
                    </p>
                  </div>
                  <input
                    id="avatarInput"
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleAvatarChange}
                  />
                </div>

                <div>
                  <label htmlFor="joinCodeInput" className="mb-1.5 block text-xs font-semibold text-slate-300">
                    Room Code
                  </label>
                  <Input
                    id="joinCodeInput"
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    maxLength={10}
                    required
                    autoComplete="off"
                    className="min-h-[44px] text-center font-mono text-lg font-bold tracking-[0.2em] uppercase"
                  />
                </div>

                <div>
                  <label htmlFor="studentNameInput" className="mb-1.5 block text-xs font-semibold text-slate-300">
                    Full Name
                  </label>
                  <Input
                    id="studentNameInput"
                    value={studentName}
                    onChange={(e) => setStudentName(e.target.value.toUpperCase())}
                    required
                    className="min-h-[44px] uppercase"
                  />
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label htmlFor="studentDivInput" className="mb-1.5 block text-xs font-semibold text-slate-300">
                      Division
                    </label>
                    <Input
                      id="studentDivInput"
                      value={division}
                      onChange={(e) => setDivision(e.target.value.toUpperCase())}
                      maxLength={10}
                      required
                      className="min-h-[44px] uppercase"
                    />
                  </div>
                  <div>
                    <label htmlFor="studentBatchInput" className="mb-1.5 block text-xs font-semibold text-slate-300">
                      Batch
                    </label>
                    <Input
                      id="studentBatchInput"
                      value={batch}
                      onChange={(e) => setBatch(e.target.value.toUpperCase())}
                      maxLength={10}
                      required
                      className="min-h-[44px] uppercase"
                    />
                  </div>
                  <div>
                    <label htmlFor="studentRollInput" className="mb-1.5 block text-xs font-semibold text-slate-300">
                      Roll No.
                    </label>
                    <Input
                      id="studentRollInput"
                      value={rollNo}
                      onChange={(e) => setRollNo(e.target.value.toUpperCase())}
                      maxLength={20}
                      required
                      className="min-h-[44px] uppercase"
                    />
                  </div>
                </div>

                <Button type="submit" size="lg" className="min-h-[48px]" disabled={joining}>
                  {joining ? 'Verifying...' : 'Verify & Continue'}
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </form>
            </Card>
          </motion.div>
        )}

        {/* 2. PRE-FLIGHT BRIEFING */}
        {screen === 'briefing' && quiz && (
          <motion.div
            key="briefing"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
          >
            <Card>
              <Badge variant="draft" className="mb-3">
                <ShieldAlert className="h-3.5 w-3.5" /> Integrity Shield Ready
              </Badge>
              <h2 className="text-2xl font-extrabold text-white">{quiz.title}</h2>
              <p className="mt-1 mb-5 text-sm text-slate-400">
                {quiz.description || 'Answer all questions before the timer expires.'}
              </p>

              <div className="mb-5 grid grid-cols-3 gap-3">
                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-center">
                  <span className="block text-[11px] uppercase tracking-wider text-slate-400">
                    Questions
                  </span>
                  <span className="font-mono text-xl font-extrabold text-white">
                    {questions.length}
                  </span>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-center">
                  <span className="block text-[11px] uppercase tracking-wider text-slate-400">
                    Time Limit
                  </span>
                  <span className="font-mono text-xl font-extrabold text-cyan-400">
                    {quiz.time_limit_minutes}m
                  </span>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-center">
                  <span className="block text-[11px] uppercase tracking-wider text-slate-400">
                    Max Strikes
                  </span>
                  <span className="font-mono text-xl font-extrabold text-rose-400">
                    {quiz.max_violations}
                  </span>
                </div>
              </div>

              <div className="mb-6 rounded-xl border border-rose-500/30 bg-rose-500/[0.08] p-4">
                <h3 className="mb-2 text-sm font-bold text-rose-300">Strict Anti-Cheat Rules</h3>
                <ul className="list-disc space-y-1.5 pl-4 text-xs text-slate-300">
                  <li>
                    <strong>No Tab / App Switching:</strong> Leaving this screen triggers an instant
                    strike.
                  </li>
                  <li>
                    <strong>No Split-Screen / Resize:</strong> Keep your browser fullscreen.
                  </li>
                  <li>
                    <strong>No Copy / Paste / Screenshots:</strong> Text selection, context menus,
                    3-finger gestures, and DevTools shortcuts are blocked.
                  </li>
                  <li>
                    <strong>Single Device Lock:</strong> Joining from another device flags your
                    attempt.
                  </li>
                </ul>
              </div>

              <Button size="lg" onClick={beginExamSession}>
                Enter Fullscreen &amp; Start Exam
              </Button>
            </Card>
          </motion.div>
        )}

        {/* 3. ACTIVE EXAM */}
        {screen === 'exam' && quiz && attempt && currentQ && (
          <motion.div
            key="exam"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="no-select space-y-4"
          >
            {/* Dynamic Identity Watermark */}
            <div className="exam-watermark" aria-hidden="true">
              {Array.from({ length: 12 }).map((_, i) => (
                <span key={i}>
                  {attempt.student_name} • {attempt.student_id}
                </span>
              ))}
            </div>

            {/* HUD */}
            <Card className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div className="flex items-center gap-2">
                <Badge variant="live">
                  <ShieldCheck className="h-3.5 w-3.5" /> PROCTORED
                </Badge>
                <Badge
                  variant={
                    attempt.violation_count >= quiz.max_violations - 1 &&
                    attempt.violation_count > 0
                      ? 'danger'
                      : attempt.violation_count > 0
                      ? 'draft'
                      : 'info'
                  }
                >
                  Strikes: {attempt.violation_count}/{quiz.max_violations}
                </Badge>
              </div>
              <Badge
                variant={remainingSeconds <= 60 ? 'danger' : 'cyan'}
                className={cn('text-sm', remainingSeconds <= 60 && 'animate-pulse')}
              >
                <Clock className="h-3.5 w-3.5" />
                {timerStr}
              </Badge>
            </Card>

            {/* Progress Bar */}
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full bg-gradient-to-r from-indigo-500 to-cyan-400 transition-all duration-300"
                style={{ width: `${Math.round((answeredCount / questions.length) * 100)}%` }}
              />
            </div>

            {/* Responsive Exam Grid (Phone 1 col, Laptop 2 col) */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_280px]">
              <div className="space-y-4">
                <Card>
                  <div className="mb-3 flex items-center justify-between text-xs font-semibold text-slate-400">
                    <span>
                      Question {currentIndex + 1} of {questions.length}
                    </span>
                    <span className="font-mono text-cyan-400">{currentQ.points} pts</span>
                  </div>
                  <h2 className="mb-5 text-lg font-bold leading-snug text-white">
                    {currentQ.prompt}
                  </h2>

                  <div className="space-y-2.5">
                    {currentQ.options.map((opt, idx) => {
                      const selected = currentQ.selected_index === idx;
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => selectOption(currentQ.id, idx)}
                          className={cn(
                            'flex w-full items-center gap-3 rounded-xl border p-3.5 text-left text-sm transition-all',
                            selected
                              ? 'border-indigo-500 bg-indigo-500/20 text-white ring-2 ring-indigo-500/30'
                              : 'border-white/10 bg-white/[0.03] text-slate-200 hover:bg-white/[0.07]'
                          )}
                        >
                          <span
                            className={cn(
                              'grid h-7 w-7 shrink-0 place-items-center rounded-lg font-mono text-xs font-bold',
                              selected ? 'bg-indigo-500 text-white' : 'bg-white/10 text-slate-300'
                            )}
                          >
                            {letters[idx] || idx + 1}
                          </span>
                          <span>{opt}</span>
                        </button>
                      );
                    })}
                  </div>
                </Card>

                <div className="flex items-center justify-between gap-3">
                  <Button
                    variant="ghost"
                    disabled={currentIndex === 0}
                    onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                  >
                    <ArrowLeft className="h-4 w-4" /> Previous
                  </Button>
                  <div className="flex flex-wrap justify-center gap-1.5 lg:hidden">
                    {questions.map((item, idx) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setCurrentIndex(idx)}
                        className={cn(
                          'h-2.5 w-2.5 rounded-full transition',
                          idx === currentIndex
                            ? 'scale-125 bg-indigo-500'
                            : item.selected_index !== null && item.selected_index !== undefined
                            ? 'bg-cyan-400'
                            : 'bg-white/20'
                        )}
                      />
                    ))}
                  </div>
                  <Button
                    disabled={currentIndex === questions.length - 1}
                    onClick={() =>
                      setCurrentIndex((i) => Math.min(questions.length - 1, i + 1))
                    }
                  >
                    Next <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>

              {/* Laptop Question Palette */}
              <Card className="h-fit p-5">
                <div className="mb-3 flex items-center justify-between">
                  <h4 className="text-sm font-bold text-white">Question Palette</h4>
                  <span className="font-mono text-xs text-slate-400">
                    {answeredCount}/{questions.length}
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-2">
                  {questions.map((item, idx) => {
                    const isAns =
                      item.selected_index !== null && item.selected_index !== undefined;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setCurrentIndex(idx)}
                        className={cn(
                          'h-9 rounded-lg border font-mono text-xs font-bold transition',
                          idx === currentIndex
                            ? 'border-indigo-500 bg-indigo-500 text-white shadow-md shadow-indigo-500/30'
                            : isAns
                            ? 'border-cyan-500/40 bg-cyan-500/20 text-cyan-300'
                            : 'border-white/10 bg-white/[0.04] text-slate-400 hover:bg-white/[0.08]'
                        )}
                      >
                        {idx + 1}
                      </button>
                    );
                  })}
                </div>
                <p className="mt-3 hidden border-t border-white/10 pt-3 text-center text-[11px] text-slate-400 lg:block">
                  Keys: <code className="rounded bg-white/10 px-1">A-D</code> /{' '}
                  <code className="rounded bg-white/10 px-1">1-4</code> answer ·{' '}
                  <code className="rounded bg-white/10 px-1">←</code>/
                  <code className="rounded bg-white/10 px-1">→</code> move
                </p>
                <Button
                  variant="success"
                  size="lg"
                  className="mt-4"
                  onClick={() => submitExam(false)}
                >
                  Finish &amp; Submit Exam
                </Button>
              </Card>
            </div>
          </motion.div>
        )}

        {/* 4. RESULTS SCREEN */}
        {screen === 'result' && attempt && (
          <motion.div
            key="result"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
          >
            <Card className="tilt-card">
              <div className="mb-5 text-center">
                <LazyThreeWrapper
                  fallback={
                    <ResultBadgeFallback
                      pct={Math.round(((attempt.score ?? 0) / Math.max(1, attempt.max_score)) * 100)}
                    />
                  }
                >
                  <ResultBadge3D
                    pct={Math.round(((attempt.score ?? 0) / Math.max(1, attempt.max_score)) * 100)}
                    locked={attempt.status === 'locked'}
                  />
                </LazyThreeWrapper>
                {attempt.status === 'locked' ? (
                  <Badge variant="danger" className="mb-2">
                    <Lock className="h-3.5 w-3.5" /> Exam Locked
                  </Badge>
                ) : attempt.violation_count === 0 ? (
                  <Badge variant="live" className="mb-2">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Verified Clean Attempt
                  </Badge>
                ) : (
                  <Badge variant="draft" className="mb-2">
                    <AlertTriangle className="h-3.5 w-3.5" /> Flagged ({attempt.violation_count}{' '}
                    Strikes)
                  </Badge>
                )}
                <h2 className="text-2xl font-extrabold text-white">
                  {attempt.status === 'locked' ? 'Session Terminated' : 'Exam Submitted!'}
                </h2>
                <p className="mt-1 text-sm text-slate-400">
                  {attempt.student_name} ({attempt.student_id})
                </p>
              </div>

              <div className="mb-5 grid grid-cols-3 gap-3">
                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-center">
                  <span className="block text-[11px] uppercase text-slate-400">Score</span>
                  <span className="font-mono text-lg font-extrabold text-white">
                    {attempt.score ?? 0}/{attempt.max_score}
                  </span>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-center">
                  <span className="block text-[11px] uppercase text-slate-400">Accuracy</span>
                  <span className="font-mono text-lg font-extrabold text-cyan-400">
                    {Math.round(((attempt.score ?? 0) / Math.max(1, attempt.max_score)) * 100)}%
                  </span>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-center">
                  <span className="block text-[11px] uppercase text-slate-400">Violations</span>
                  <span className="font-mono text-lg font-extrabold text-rose-400">
                    {attempt.violation_count}
                  </span>
                </div>
              </div>

              {attempt.status === 'locked' && (
                <div className="mb-5 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-xs text-rose-200">
                  <strong>Exam Locked by Anti-Cheat System:</strong> You exceeded the maximum
                  allowed violations. Contact your instructor if needed.
                </div>
              )}

              <div className="mb-6 space-y-3">
                {questions.map((q, idx) => {
                  const yourAns =
                    q.selected_index !== null && q.selected_index !== undefined
                      ? q.options[q.selected_index]
                      : 'No answer';
                  const corrAns =
                    q.correct_index !== undefined ? q.options[q.correct_index] : '';
                  return (
                    <div
                      key={q.id}
                      className={cn(
                        'rounded-xl border border-white/10 bg-white/[0.02] p-3.5 border-l-4',
                        q.is_correct ? 'border-l-emerald-500' : 'border-l-rose-500'
                      )}
                    >
                      <div className="mb-1.5 flex items-start justify-between gap-2 text-sm font-bold text-white">
                        <span>
                          Q{idx + 1}. {q.prompt}
                        </span>
                        {q.is_correct ? (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                        ) : (
                          <XCircle className="h-4 w-4 shrink-0 text-rose-400" />
                        )}
                      </div>
                      <p
                        className={cn(
                          'text-xs',
                          q.is_correct ? 'text-emerald-300' : 'text-rose-300'
                        )}
                      >
                        Your answer: {yourAns}
                      </p>
                      {!q.is_correct && corrAns && (
                        <p className="text-xs text-emerald-300">Correct answer: {corrAns}</p>
                      )}
                      {q.explanation && (
                        <p className="mt-1 text-xs text-slate-400">{q.explanation}</p>
                      )}
                    </div>
                  );
                })}
              </div>

              <Button variant="ghost" size="lg" onClick={resetToJoin}>
                Back to Home
              </Button>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>

      {/* VIOLATION OVERLAY */}
      <div aria-live="assertive" role="alert">
      <AnimatePresence>
        {violationModal.open && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 grid place-items-center bg-red-950/90 p-5 backdrop-blur-md"
          >
            <motion.div
              initial={{ scale: 0.92 }}
              animate={{ scale: 1 }}
              className="w-full max-w-md rounded-2xl border-2 border-rose-500 bg-[#180909] p-7 text-center shadow-2xl"
            >
              <AlertTriangle className="mx-auto mb-2 h-12 w-12 text-rose-400" />
              <h2 className="text-xl font-extrabold text-white">ANTI-CHEAT VIOLATION DETECTED</h2>
              <p className="mt-2 text-sm text-rose-200">{violationModal.reason}</p>
              <div className="my-4 inline-block rounded-full border border-rose-500 bg-rose-500/20 px-4 py-1 font-mono text-sm font-bold text-rose-200">
                Strike {violationModal.count} of {violationModal.max}
              </div>
              <p className="mb-5 text-xs text-rose-300">
                This incident has been logged to your instructor&apos;s live dashboard. Further
                violations will lock your exam.
              </p>
              <Button
                variant="danger"
                size="lg"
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
                Return to Exam &amp; Re-lock Screen
              </Button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      </div>
    </div>
  );
};
