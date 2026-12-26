import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Camera,
  CameraOff,
  CheckCircle2,
  Clock,
  Eye,
  Lock,
  Mic,
  MicOff,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  User,
  Video,
} from 'lucide-react';
import {
  requestCameraStream,
  startCameraProctor,
  stopCameraStream,
  type CameraProctorHandle,
  type CameraStatus,
  type ProctorWarning,
} from '@/lib/cameraProctor';
import {
  requestMicrophoneStream,
  SPEECH_LANG_LABELS,
  startAudioProctor,
  stopAudioStream,
  type AudioProctorHandle,
  type AudioStatus,
  type AudioWarning,
  type SpeechLang,
} from '@/lib/audioProctor';
import { Badge, Button, Card, Input } from '@/components/ui/primitives';
import { ReportCardView } from '@/components/ReportCard';
import { cn } from '@/lib/utils';
import type { Question, Quiz, AttemptInfo, ReportCardData, StudentAttemptPayload } from '@/types';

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
  const [avatarError, setAvatarError] = useState(false);
  const [joining, setJoining] = useState(false);

  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [attempt, setAttempt] = useState<AttemptInfo | null>(null);
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [resultsReleased, setResultsReleased] = useState(false);
  const [reportCard, setReportCard] = useState<ReportCardData | null>(null);
  const [checkingRelease, setCheckingRelease] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [questionRemaining, setQuestionRemaining] = useState(0);
  const [camStatus, setCamStatus] = useState<CameraStatus>('idle');
  const [camMessage, setCamMessage] = useState('');
  const [camReady, setCamReady] = useState(false);
  const [camError, setCamError] = useState('');
  const [camCollapsed, setCamCollapsed] = useState(false);
  const [micStatus, setMicStatus] = useState<AudioStatus>('idle');
  const [micMessage, setMicMessage] = useState('');
  const [micReady, setMicReady] = useState(false);
  const [speechLang, setSpeechLang] = useState<SpeechLang>('en-IN');
  const [camWarning, setCamWarning] = useState<ProctorWarning | null>(null);
  const [audioWarning, setAudioWarning] = useState<AudioWarning | null>(null);
  const lipMovingRef = useRef(false);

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
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const cameraHandleRef = useRef<CameraProctorHandle | null>(null);
  const audioStreamRef = useRef<MediaStream | null>(null);
  const audioHandleRef = useRef<AudioProctorHandle | null>(null);
  const [briefingVideoEl, setBriefingVideoEl] = useState<HTMLVideoElement | null>(null);
  const [examVideoEl, setExamVideoEl] = useState<HTMLVideoElement | null>(null);
  const quizRef = useRef<Quiz | null>(null);

  sessionTokenRef.current = sessionToken;
  currentIndexRef.current = currentIndex;
  questionsRef.current = questions;
  quizRef.current = quiz;

  useEffect(() => {
    questionOpenedAtRef.current = Date.now();
    const pq = Number(quizRef.current?.per_question_seconds || 0);
    if (screen === 'exam' && pq > 0) {
      setQuestionRemaining(pq);
    }
  }, [currentIndex, screen]);

  useEffect(() => {
    onExamModeChange(screen !== 'join');
  }, [screen, onExamModeChange]);

  const stopProctoring = useCallback(() => {
    guardActiveRef.current = false;
    cameraHandleRef.current?.stop();
    cameraHandleRef.current = null;
    stopCameraStream(cameraStreamRef.current);
    cameraStreamRef.current = null;
    audioHandleRef.current?.stop();
    audioHandleRef.current = null;
    stopAudioStream(audioStreamRef.current);
    audioStreamRef.current = null;
    setCamReady(false);
    setCamStatus('idle');
    setCamMessage('');
    setMicReady(false);
    setMicStatus('idle');
    setMicMessage('');
    setCamWarning(null);
    setAudioWarning(null);
    lipMovingRef.current = false;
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

  useEffect(() => {
    return () => {
      cameraHandleRef.current?.stop();
      stopCameraStream(cameraStreamRef.current);
      audioHandleRef.current?.stop();
      stopAudioStream(audioStreamRef.current);
    };
  }, []);

  const loadPayload = useCallback(
    (data: StudentAttemptPayload, showBriefingFirst: boolean) => {
      setSessionToken(data.session_token);
      setAttempt(data.attempt);
      setQuiz(data.quiz);
      setQuestions(data.questions);
      setResultsReleased(Boolean(data.results_released));
      setReportCard(data.report_card ?? null);
      setCurrentIndex(
        Math.min(data.attempt.current_question_index || 0, Math.max(0, data.questions.length - 1))
      );
      setRemainingSeconds(data.attempt.remaining_seconds);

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
        if (
          unanswered > 0 &&
          !window.confirm(`You have ${unanswered} unanswered question(s). Submit anyway?`)
        ) {
          return;
        }
      }
      stopProctoring();
      try {
        const res = await fetch('/api/student/submit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Session-Token': tok },
          body: JSON.stringify({}),
        });
        const data: StudentAttemptPayload = await res.json();
        loadPayload(data, false);
      } catch {
        notify('Failed to submit exam', 'error');
      }
    },
    [loadPayload, notify, stopProctoring]
  );

  // Countdown Timer when in exam
  useEffect(() => {
    if (screen !== 'exam') return;
    const id = window.setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          submitExam(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [screen, submitExam]);

  // Optional per-question countdown timer (auto-advance or auto-submit)
  useEffect(() => {
    const pq = Number(quiz?.per_question_seconds || 0);
    if (screen !== 'exam' || pq <= 0) return;
    const id = window.setInterval(() => {
      setQuestionRemaining((prev) => {
        if (prev <= 1) {
          if (currentIndexRef.current < questionsRef.current.length - 1) {
            setCurrentIndex((i) => Math.min(questionsRef.current.length - 1, i + 1));
            return pq;
          }
          window.clearInterval(id);
          submitExam(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [screen, quiz?.per_question_seconds, submitExam]);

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
    async (eventType: string, details: string, severity = 'high', snapshotData = '') => {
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
          body: JSON.stringify({
            event_type: eventType,
            details,
            severity,
            snapshot_data: snapshotData,
          }),
        });
        const data = await res.json();
        setAttempt((prev) => (prev ? { ...prev, violation_count: data.violation_count } : prev));
        if (data.locked) {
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
      setQuestions((prev) =>
        prev.map((q) => (q.id === questionId ? { ...q, selected_index: selectedIndex } : q))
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
          const err = await res.json();
          if (err.status === 'submitted' || err.status === 'locked') {
            await refreshAttemptAndShowResults();
          }
        }
      } catch {
        notify('Connection hiccup — retrying save...', 'error');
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

      if (e.key === 'ArrowLeft' && currentIndexRef.current > 0 && !quizRef.current?.disable_backtracking) {
        setCurrentIndex((i) => Math.max(0, i - 1));
      } else if (e.key === 'ArrowRight' && currentIndexRef.current < questionsRef.current.length - 1) {
        setCurrentIndex((i) => Math.min(questionsRef.current.length - 1, i + 1));
      } else if (['1', '2', '3', '4'].includes(k)) {
        const idx = parseInt(k, 10) - 1;
        if (idx < q.options.length) selectOption(q.id, idx);
      } else if (['a', 'b', 'c', 'd'].includes(k)) {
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
        setAvatarError(false);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!avatarData) {
      setAvatarError(true);
      notify('Please upload a profile photo to continue.', 'error');
      return;
    }
    setAvatarError(false);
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

  const enableCameraPreview = async () => {
    setCamError('');
    try {
      stopCameraStream(cameraStreamRef.current);
      stopAudioStream(audioStreamRef.current);
      const [stream, aStream] = await Promise.all([
        requestCameraStream(),
        requestMicrophoneStream(),
      ]);
      cameraStreamRef.current = stream;
      setCamReady(true);
      if (aStream) {
        audioStreamRef.current = aStream;
        setMicReady(true);
      } else {
        setMicReady(false);
        setMicStatus('unavailable');
      }
      if (briefingVideoEl) {
        briefingVideoEl.srcObject = stream;
        await briefingVideoEl.play().catch(() => {});
      }
    } catch (err) {
      setCamReady(false);
      setCamError(
        err instanceof Error
          ? err.message
          : 'Camera permission denied. Allow camera access in your browser settings to start this exam.'
      );
    }
  };

  useEffect(() => {
    if (screen !== 'briefing' || !camReady || !briefingVideoEl || !cameraStreamRef.current) return;
    briefingVideoEl.srcObject = cameraStreamRef.current;
    briefingVideoEl.play().catch(() => {});
  }, [screen, camReady, briefingVideoEl]);

  useEffect(() => {
    if (screen !== 'exam' || !quiz?.camera_proctoring || !examVideoEl) return;
    const stream = cameraStreamRef.current;
    if (!stream) {
      setCamStatus('alert');
      setCamMessage('Camera unavailable');
      return;
    }

    examVideoEl.srcObject = stream;
    examVideoEl.play().catch(() => {});

    let cancelled = false;
    startCameraProctor(examVideoEl, stream, {
      onStatus: (status, msg) => {
        if (cancelled) return;
        setCamStatus(status);
        setCamMessage(msg);
      },
      onWarning: (warning) => {
        if (cancelled) return;
        setCamWarning(warning);
      },
      onLipState: (moving) => {
        lipMovingRef.current = moving;
      },
      onViolation: (payload) => {
        if (cancelled) return;
        reportViolation(payload.eventType, payload.details, payload.severity, payload.snapshotData);
      },
    }).then((handle) => {
      if (cancelled) {
        handle.stop();
      } else {
        cameraHandleRef.current = handle;
      }
    });

    return () => {
      cancelled = true;
      cameraHandleRef.current?.stop();
      cameraHandleRef.current = null;
    };
  }, [screen, quiz?.camera_proctoring, examVideoEl, reportViolation]);

  useEffect(() => {
    if (screen !== 'exam' || !quiz?.camera_proctoring || !audioStreamRef.current) return;
    const handle = startAudioProctor(audioStreamRef.current, speechLang, {
      onStatus: (status, msg) => {
        setMicStatus(status);
        setMicMessage(msg);
      },
      onWarning: (warning) => {
        setAudioWarning(warning);
      },
      isLipMoving: () => lipMovingRef.current,
      onViolation: (payload) => {
        reportViolation(payload.eventType, payload.details, payload.severity);
      },
    });
    audioHandleRef.current = handle;
    return () => {
      handle.stop();
      audioHandleRef.current = null;
    };
  }, [screen, quiz?.camera_proctoring, speechLang, reportViolation]);

  const beginExamSession = async () => {
    if (quiz?.camera_proctoring && !camReady) {
      setCamError('Please enable your camera before starting this proctored exam.');
      return;
    }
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
    setResultsReleased(false);
    setReportCard(null);
    setScreen('join');
  };

  const checkIfResultsReleased = async () => {
    const tok = sessionTokenRef.current;
    if (!tok) return;
    setCheckingRelease(true);
    try {
      const res = await fetch('/api/student/attempt', {
        headers: { 'X-Session-Token': tok },
      });
      if (res.ok) {
        const data: StudentAttemptPayload = await res.json();
        loadPayload(data, false);
        if (data.results_released) {
          notify('Results are out! Your report card is ready.', 'success');
        } else {
          notify('Still waiting for your instructor to end the test.', 'info');
        }
      }
    } catch {
      notify('Could not check status right now.', 'error');
    } finally {
      setCheckingRelease(false);
    }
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
          : screen === 'result' && resultsReleased
          ? 'max-w-4xl'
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
                  <span className="h-2 w-2 rounded-full bg-success animate-pulse" />
                  Campus Ecosystem
                </Badge>
                <Badge variant="cyan">Zero-Install Proctoring</Badge>
              </div>
              <h1 className="fluid-h1 font-display font-extrabold tracking-tight text-fg">
                Fair, Live-Proctored Quizzes on{' '}
                <span className="text-primary">
                  Any Phone or Laptop
                </span>
              </h1>
              <p className="max-w-xl text-sm text-muted sm:text-base">
                ProctorPlus locks sessions to a single device, monitors tab switching, fullscreen
                exits, split-screen resizing, and computes a real-time 0–100 Integrity Risk Score
                for instructors.
              </p>

              {/* Compact Quick Exam Readiness Checklist (no 3D element) */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="flex items-start gap-3 rounded-xl border border-hairline bg-surface-card/80 p-4 backdrop-blur-sm">
                  <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-hairline bg-surface-low text-primary">
                    <Lock className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-fg">Single-Device Lock</div>
                    <p className="mt-0.5 text-xs text-muted">
                      Each attempt binds to this browser to prevent shared logins.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3 rounded-xl border border-hairline bg-surface-card/80 p-4 backdrop-blur-sm">
                  <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-hairline bg-surface-low text-primary">
                    <Eye className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-fg">Warn-Before-Strike</div>
                    <p className="mt-0.5 text-xs text-muted">
                      Clear countdown warnings appear before any AI strike is logged.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3 rounded-xl border border-hairline bg-surface-card/80 p-4 backdrop-blur-sm">
                  <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-hairline bg-surface-low text-primary">
                    <Mic className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-fg">EN · HI · MR Ready</div>
                    <p className="mt-0.5 text-xs text-muted">
                      Supports voice checks in English, Hindi, and Marathi when enabled.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3 rounded-xl border border-hairline bg-surface-card/80 p-4 backdrop-blur-sm">
                  <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-hairline bg-surface-low text-primary">
                    <CheckCircle2 className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-fg">Instant Feedback</div>
                    <p className="mt-0.5 text-xs text-muted">
                      See your score, accuracy, and explanations right after submitting.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Join Card */}
            <Card className="tilt-card">
              <h2 className="fluid-h2 font-display font-extrabold tracking-tight text-fg">Join Your Quiz</h2>
              <p className="mt-1 mb-5 text-sm text-muted">
                Enter the room code from your instructor. Your session will be locked to this
                device.
              </p>

              <form onSubmit={handleJoin} className="space-y-4">
                {/* Required Profile Photo */}
                <div
                  className={cn(
                    'flex items-center gap-4 rounded-xl border border-dashed p-3 transition-colors',
                    avatarError && !avatarData
                      ? 'border-danger bg-danger-container/20'
                      : 'border-hairline bg-surface-low'
                  )}
                >
                  <label
                    htmlFor="avatarInput"
                    className={cn(
                      'grid h-14 w-14 shrink-0 cursor-pointer place-items-center overflow-hidden rounded-full border-2 bg-surface-hover',
                      avatarError && !avatarData
                        ? 'border-danger text-danger'
                        : 'border-primary/50 text-primary'
                    )}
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
                      className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-hairline bg-surface-card px-3 text-xs font-semibold text-fg hover:bg-surface-hover"
                    >
                      <Camera className="h-3.5 w-3.5" />
                      {avatarData ? 'Change Photo' : 'Upload Photo (Required)'}
                      {!avatarData && <span className="text-danger">*</span>}
                    </label>
                    {avatarData && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setAvatarData('');
                          setAvatarError(true);
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Remove
                      </Button>
                    )}
                    <p
                      className={cn(
                        'w-full text-xs',
                        avatarError && !avatarData ? 'font-medium text-danger' : 'text-muted'
                      )}
                    >
                      {avatarError && !avatarData
                        ? 'Profile photo is required before you can continue.'
                        : "Required · Shown on your instructor's live roster"}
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
                  <label htmlFor="joinCodeInput" className="mb-1.5 block text-xs font-semibold text-fg">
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
                  <label htmlFor="studentNameInput" className="mb-1.5 block text-xs font-semibold text-fg">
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
                    <label htmlFor="studentDivInput" className="mb-1.5 block text-xs font-semibold text-fg">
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
                    <label htmlFor="studentBatchInput" className="mb-1.5 block text-xs font-semibold text-fg">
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
                    <label htmlFor="studentRollInput" className="mb-1.5 block text-xs font-semibold text-fg">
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
              <h2 className="font-display text-2xl font-extrabold text-fg">{quiz.title}</h2>
              <p className="mt-1 mb-5 text-sm text-muted">
                {quiz.description || 'Answer all questions before the timer expires.'}
              </p>

              <div className="mb-5 grid grid-cols-3 gap-3">
                <div className="rounded-xl border border-hairline bg-surface-low p-3 text-center">
                  <span className="block text-[11px] uppercase tracking-wider text-muted">
                    Questions
                  </span>
                  <span className="font-mono text-xl font-extrabold text-fg">
                    {questions.length}
                  </span>
                </div>
                <div className="rounded-xl border border-hairline bg-surface-low p-3 text-center">
                  <span className="block text-[11px] uppercase tracking-wider text-muted">
                    Time Limit
                  </span>
                  <span className="font-mono text-xl font-extrabold text-secondary">
                    {quiz.time_limit_minutes}m
                  </span>
                </div>
                <div className="rounded-xl border border-hairline bg-surface-low p-3 text-center">
                  <span className="block text-[11px] uppercase tracking-wider text-muted">
                    Max Strikes
                  </span>
                  <span className="font-mono text-xl font-extrabold text-error">
                    {quiz.max_violations}
                  </span>
                </div>
              </div>

              <div className="mb-6 rounded-xl border border-error/40 bg-error-container p-4">
                <h3 className="mb-2 font-display text-sm font-bold text-error-text">Strict Anti-Cheat Rules</h3>
                <ul className="list-disc space-y-1.5 pl-4 text-xs text-error-text">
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
                  {Number(quiz.per_question_seconds || 0) > 0 && (
                    <li>
                      <strong>Per-Question Timer:</strong> You have{' '}
                      {quiz.per_question_seconds}s per question (auto-advances when time runs out).
                    </li>
                  )}
                  {Boolean(quiz.disable_backtracking) && (
                    <li>
                      <strong>Forward-Only Mode:</strong> You cannot go back to previous questions.
                    </li>
                  )}
                  {Boolean(quiz.camera_proctoring) && (
                    <li>
                      <strong>AI Camera, Eye &amp; Voice Proctoring:</strong> Checks for missing
                      face, multiple people, head turn, eye gaze off-screen, phone/book in frame,
                      and talking (Marathi / Hindi / English). Runs locally on your device; only
                      flagged moments send a snapshot.
                    </li>
                  )}
                </ul>
              </div>

              {Boolean(quiz.camera_proctoring) && (
                <div className="mb-6 rounded-xl border border-hairline bg-surface-low p-4">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-sm font-bold text-fg">
                      <Video className="h-4 w-4 text-primary" />
                      Camera &amp; Voice Verification
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {camReady ? (
                        <Badge variant="live">Camera Ready</Badge>
                      ) : (
                        <Badge variant="draft">Cam Needed</Badge>
                      )}
                      {micReady ? (
                        <Badge variant="live">
                          <Mic className="h-3 w-3" /> Mic Ready
                        </Badge>
                      ) : camReady ? (
                        <Badge variant="ended">
                          <MicOff className="h-3 w-3" /> No Mic
                        </Badge>
                      ) : null}
                    </div>
                  </div>
                  <div className="relative mx-auto mb-3 aspect-video max-w-[260px] overflow-hidden rounded-xl border border-hairline bg-surface-card">
                    <video
                      ref={setBriefingVideoEl}
                      autoPlay
                      muted
                      playsInline
                      className={cn('h-full w-full -scale-x-100 object-cover', !camReady && 'hidden')}
                    />
                    {!camReady && (
                      <div className="grid h-full w-full place-items-center text-muted">
                        <CameraOff className="h-8 w-8 opacity-60" />
                      </div>
                    )}
                  </div>
                  <div className="mb-3 flex flex-wrap items-center justify-center gap-1.5">
                    <span className="text-[11px] font-semibold text-muted mr-1">Voice transcript:</span>
                    {(['en-IN', 'hi-IN', 'mr-IN'] as SpeechLang[]).map((code) => (
                      <button
                        key={code}
                        type="button"
                        onClick={() => setSpeechLang(code)}
                        className={cn(
                          'rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors',
                          speechLang === code
                            ? 'border-primary bg-primary text-primary-fg'
                            : 'border-hairline bg-surface-card text-muted hover:text-fg'
                        )}
                      >
                        {SPEECH_LANG_LABELS[code]}
                      </button>
                    ))}
                  </div>
                  {camError && (
                    <p className="mb-3 text-center text-xs font-semibold text-error">{camError}</p>
                  )}
                  <Button
                    type="button"
                    variant={camReady ? 'ghost' : 'primary'}
                    className="w-full"
                    onClick={enableCameraPreview}
                  >
                    <Camera className="h-4 w-4" />
                    {camReady ? 'Recheck Camera & Mic' : 'Enable Camera, Mic & Preview'}
                  </Button>
                </div>
              )}

              <Button
                size="lg"
                disabled={Boolean(quiz.camera_proctoring) && !camReady}
                onClick={beginExamSession}
              >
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
              <div className="flex flex-wrap items-center gap-2">
                {Number(quiz.per_question_seconds || 0) > 0 && (
                  <Badge
                    variant={questionRemaining <= 10 ? 'danger' : 'draft'}
                    className={cn('text-xs', questionRemaining <= 10 && 'animate-pulse')}
                  >
                    Q Timer: {questionRemaining}s
                  </Badge>
                )}
                <Badge
                  variant={remainingSeconds <= 60 ? 'danger' : 'cyan'}
                  className={cn('text-sm', remainingSeconds <= 60 && 'animate-pulse')}
                >
                  <Clock className="h-3.5 w-3.5" />
                  {timerStr}
                </Badge>
              </div>
            </Card>

            {/* Progress Bar */}
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-hover">
              <div
                className="h-full bg-primary transition-all duration-300"
                style={{ width: `${Math.round((answeredCount / questions.length) * 100)}%` }}
              />
            </div>

            {/* Live Pre-Strike Warning Banner */}
            {(camWarning || audioWarning) && (
              <div
                role="alert"
                aria-live="assertive"
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warning/60 bg-warning-container px-4 py-2.5 text-xs font-bold text-warning-text"
              >
                <span className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  {camWarning?.message || audioWarning?.message}
                </span>
                <span className="rounded-md border border-warning/50 bg-surface-card px-2 py-0.5 font-mono text-[11px] text-warning">
                  Strike in {camWarning ? camWarning.secondsLeft : audioWarning?.secondsLeft}s
                </span>
              </div>
            )}

            {/* Responsive Exam Grid (Phone 1 col, Laptop 2 col) */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_280px]">
              <div className="space-y-4">
                <Card>
                  <div className="mb-3 flex items-center justify-between text-xs font-semibold text-muted">
                    <span>
                      Question {currentIndex + 1} of {questions.length}
                    </span>
                    <span className="font-mono text-secondary">{currentQ.points} pts</span>
                  </div>
                  <h2 className="mb-5 font-display text-lg font-bold leading-snug text-fg">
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
                            'flex w-full items-center gap-3 rounded-xl border p-3.5 text-left text-sm transition-colors',
                            selected
                              ? 'border-primary bg-surface-hover text-fg ring-1 ring-primary'
                              : 'border-hairline bg-surface-low text-fg hover:bg-surface-hover'
                          )}
                        >
                          <span
                            className={cn(
                              'grid h-7 w-7 shrink-0 place-items-center rounded-lg font-mono text-xs font-bold',
                              selected ? 'bg-primary text-primary-fg' : 'bg-surface-card text-muted'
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
                  {!quiz.disable_backtracking ? (
                    <Button
                      variant="ghost"
                      disabled={currentIndex === 0}
                      onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                    >
                      <ArrowLeft className="h-4 w-4" /> Previous
                    </Button>
                  ) : (
                    <Badge variant="ended">Forward-Only</Badge>
                  )}
                  <div className="flex flex-wrap justify-center gap-1.5 lg:hidden">
                    {questions.map((item, idx) => {
                      const blocked = Boolean(quiz.disable_backtracking) && idx < currentIndex;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          disabled={blocked}
                          onClick={() => !blocked && setCurrentIndex(idx)}
                          className={cn(
                            'h-2.5 w-2.5 rounded-full transition',
                            idx === currentIndex
                              ? 'scale-125 bg-primary'
                              : item.selected_index !== null && item.selected_index !== undefined
                              ? 'bg-secondary'
                              : 'bg-hairline',
                            blocked && 'opacity-40 cursor-not-allowed'
                          )}
                        />
                      );
                    })}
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
                  <h4 className="font-display text-sm font-bold text-fg">Question Palette</h4>
                  <span className="font-mono text-xs text-muted">
                    {answeredCount}/{questions.length}
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-2">
                  {questions.map((item, idx) => {
                    const isAns =
                      item.selected_index !== null && item.selected_index !== undefined;
                    const blocked = Boolean(quiz.disable_backtracking) && idx < currentIndex;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        disabled={blocked}
                        onClick={() => !blocked && setCurrentIndex(idx)}
                        className={cn(
                          'h-9 rounded-lg border font-mono text-xs font-bold transition-colors',
                          idx === currentIndex
                            ? 'border-primary bg-primary text-primary-fg'
                            : isAns
                            ? 'border-success/40 bg-success-container text-success-text'
                            : 'border-hairline bg-surface-low text-muted hover:bg-surface-hover',
                          blocked && 'opacity-40 cursor-not-allowed'
                        )}
                      >
                        {idx + 1}
                      </button>
                    );
                  })}
                </div>
                <p className="mt-3 hidden border-t border-hairline pt-3 text-center text-[11px] text-muted lg:block">
                  Keys: <code className="rounded bg-surface-low px-1 font-mono">A-D</code> /{' '}
                  <code className="rounded bg-surface-low px-1 font-mono">1-4</code> answer ·{' '}
                  <code className="rounded bg-surface-low px-1 font-mono">←</code>/
                  <code className="rounded bg-surface-low px-1 font-mono">→</code> move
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
            {Boolean(quiz.camera_proctoring) && (
              <div
                className={cn(
                  'fixed bottom-4 right-4 z-40 overflow-hidden rounded-xl border-2 bg-surface-card transition-all',
                  camStatus === 'alert'
                    ? 'border-error'
                    : camStatus === 'warning'
                    ? 'border-warning'
                    : camStatus === 'ok'
                    ? 'border-success'
                    : 'border-hairline',
                  camCollapsed ? 'w-36' : 'w-40 sm:w-44'
                )}
              >
                <button
                  type="button"
                  onClick={() => setCamCollapsed((c) => !c)}
                  className="flex w-full items-center justify-between bg-surface-low px-2.5 py-1 text-[10px] font-mono font-bold text-fg"
                >
                  <span className="flex items-center gap-1 truncate">
                    <span
                      className={cn(
                        'h-2 w-2 shrink-0 rounded-full',
                        camStatus === 'alert'
                          ? 'bg-error animate-pulse'
                          : camStatus === 'warning'
                          ? 'bg-warning animate-pulse'
                          : camStatus === 'ok'
                          ? 'bg-success'
                          : 'bg-muted'
                      )}
                    />
                    <span className="truncate">{camMessage || 'AI CAM'}</span>
                  </span>
                  <span className="ml-1 opacity-70">{camCollapsed ? '+' : '–'}</span>
                </button>
                <video
                  ref={setExamVideoEl}
                  autoPlay
                  muted
                  playsInline
                  className={cn(
                    'aspect-video w-full -scale-x-100 object-cover',
                    camCollapsed && 'hidden'
                  )}
                />
                {!camCollapsed && (
                  <div className="flex items-center justify-between border-t border-hairline bg-surface-low px-2.5 py-1 text-[10px] font-mono text-muted">
                    <span className="flex items-center gap-1 truncate">
                      {micStatus === 'ok' || micStatus === 'speaking' || micStatus === 'alert' ? (
                        <Mic
                          className={cn(
                            'h-3 w-3 shrink-0',
                            micStatus === 'alert'
                              ? 'text-error'
                              : micStatus === 'speaking'
                              ? 'text-warning'
                              : 'text-success'
                          )}
                        />
                      ) : (
                        <MicOff className="h-3 w-3 shrink-0 text-muted" />
                      )}
                      <span className="truncate">{micMessage || (micReady ? 'Mic OK' : 'Mic Off')}</span>
                    </span>
                    <span className="ml-1 shrink-0 uppercase">{speechLang.split('-')[0]}</span>
                  </div>
                )}
              </div>
            )}
          </motion.div>
        )}

        {/* 4. RESULTS / REPORT CARD SCREEN */}
        {screen === 'result' && attempt && quiz && (
          <motion.div
            key="result"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
          >
            {resultsReleased && reportCard ? (
              <Card className="p-6 sm:p-7">
                <ReportCardView
                  attempt={attempt}
                  quiz={quiz}
                  questions={questions}
                  report={reportCard}
                />
                <div className="mt-6 border-t border-hairline pt-4">
                  <Button variant="ghost" size="lg" onClick={resetToJoin}>
                    Back to Student Portal
                  </Button>
                </div>
              </Card>
            ) : (
              <Card className="p-7 text-center sm:p-8">
                <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl border border-hairline bg-surface-low text-primary">
                  {attempt.status === 'locked' ? (
                    <Lock className="h-7 w-7 text-error" />
                  ) : (
                    <CheckCircle2 className="h-7 w-7 text-success" />
                  )}
                </div>

                {attempt.status === 'locked' ? (
                  <Badge variant="danger" className="mb-3">
                    <Lock className="h-3.5 w-3.5" /> Exam Locked
                  </Badge>
                ) : (
                  <Badge variant="live" className="mb-3">
                    <Clock className="h-3.5 w-3.5" /> Results Pending Release
                  </Badge>
                )}

                <h2 className="font-display text-2xl font-extrabold text-fg">
                  {attempt.status === 'locked' ? 'Session Terminated' : 'Submission Recorded!'}
                </h2>
                <p className="mx-auto mt-2 max-w-md text-sm text-muted">
                  {attempt.status === 'locked'
                    ? 'Your attempt was locked due to anti-cheat violations. Your report card and answers will be unlocked once your instructor ends the test.'
                    : 'Your responses have been saved securely. Answers, speed & accuracy analysis, and your downloadable PDF report card will unlock as soon as your instructor ends the test.'}
                </p>

                <div className="mx-auto my-6 max-w-md rounded-xl border border-hairline bg-surface-low p-4 text-left text-xs space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-muted">Student</span>
                    <strong className="text-fg">{attempt.student_name}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted">Room Code</span>
                    <strong className="font-mono text-primary">{quiz.join_code}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted">ID</span>
                    <strong className="font-mono text-fg">{attempt.student_id}</strong>
                  </div>
                  <p className="border-t border-hairline pt-2 text-[11px] text-muted">
                    You can close this page and log back in later with the <strong>same room code and credentials</strong> to view and download your PDF report card.
                  </p>
                </div>

                <div className="flex flex-col gap-2.5 sm:flex-row sm:justify-center">
                  <Button
                    onClick={checkIfResultsReleased}
                    disabled={checkingRelease}
                    className="sm:w-auto sm:min-w-[220px]"
                  >
                    <Clock className="h-4 w-4" />
                    {checkingRelease ? 'Checking...' : 'Check If Results Released'}
                  </Button>
                  <Button variant="ghost" onClick={resetToJoin} className="sm:w-auto">
                    Back to Login
                  </Button>
                </div>
              </Card>
            )}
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
            className="fixed inset-0 z-50 grid place-items-center bg-black/75 p-5 backdrop-blur-sm"
          >
            <motion.div
              initial={{ scale: 0.94 }}
              animate={{ scale: 1 }}
              className="w-full max-w-md rounded-2xl border border-error bg-surface-card p-7 text-center"
            >
              <AlertTriangle className="mx-auto mb-2 h-12 w-12 text-error" />
              <h2 className="font-display text-xl font-extrabold text-fg">ANTI-CHEAT VIOLATION DETECTED</h2>
              <p className="mt-2 text-sm text-muted">{violationModal.reason}</p>
              <div className="my-4 inline-block rounded-full border border-error/50 bg-error-container px-4 py-1 font-mono text-sm font-bold text-error-text">
                Strike {violationModal.count} of {violationModal.max}
              </div>
              <p className="mb-5 text-xs text-muted">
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
