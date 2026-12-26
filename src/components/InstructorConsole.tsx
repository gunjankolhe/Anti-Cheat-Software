import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Activity,
  AlertOctagon,
  BarChart3,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  KeyRound,
  Lock,
  Moon,
  Play,
  Plus,
  QrCode,
  RefreshCw,
  Settings,
  Shield,
  Square,
  Sun,
  Trash2,
  Unlock,
  Upload,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { Badge, Button, Card, Input, Modal, Textarea } from '@/components/ui/primitives';
import { ReportCardView } from '@/components/ReportCard';
import { generateQrSvg } from '@/lib/qr';
import { cn } from '@/lib/utils';
import type {
  AttemptInfo,
  AuthUser,
  MonitorData,
  Question,
  Quiz,
  QuizStatus,
  StudentAttemptPayload,
} from '@/types';

interface Props {
  notify: (msg: string, type?: 'info' | 'success' | 'error') => void;
  isDark?: boolean;
  onToggleTheme?: () => void;
  onAuthChange?: (authed: boolean) => void;
}

type InstructorTab = 'proctor' | 'questions' | 'analytics';

const SkeletonBlock: React.FC<{ className?: string }> = ({ className }) => (
  <div className={cn('animate-pulse rounded-lg bg-surface-hover', className)} />
);

const IntegrityRadialGauge: React.FC<{ riskScore: number }> = ({ riskScore }) => {
  const clamped = Math.max(0, Math.min(100, Math.round(riskScore)));
  const r = 42;
  const circ = 2 * Math.PI * r;
  const offset = circ - (clamped / 100) * circ;
  const strokeColor =
    clamped >= 65 ? 'var(--error)' : clamped >= 30 ? 'var(--warning)' : 'var(--success)';
  const textColor =
    clamped >= 65 ? 'text-error' : clamped >= 30 ? 'text-warning' : 'text-success';

  return (
    <div className="relative grid h-24 w-24 shrink-0 place-items-center" aria-hidden="true">
      <svg className="h-24 w-24 -rotate-90" viewBox="0 0 100 100">
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          stroke="var(--border)"
          strokeWidth="8"
          opacity="0.45"
        />
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          stroke={strokeColor}
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 0.4s ease, stroke 0.25s ease' }}
        />
      </svg>
      <span className={cn('absolute font-mono text-xl font-extrabold', textColor)}>{clamped}</span>
    </div>
  );
};

const EducationIllustration: React.FC = () => (
  <svg
    viewBox="0 0 320 190"
    fill="none"
    className="mx-auto w-full max-w-[300px]"
    aria-hidden="true"
  >
    {/* Subtle arched backdrop */}
    <rect x="20" y="20" width="280" height="150" rx="18" fill="var(--surface-low)" stroke="var(--border)" strokeWidth="1.2" />

    {/* Stack of books on bottom left */}
    <rect x="44" y="128" width="66" height="13" rx="3" fill="var(--surface-hover)" stroke="var(--border)" strokeWidth="1.2" />
    <rect x="48" y="114" width="58" height="13" rx="3" fill="var(--primary)" fillOpacity="0.22" stroke="var(--primary)" strokeWidth="1.2" />
    <rect x="42" y="142" width="72" height="13" rx="3" fill="var(--secondary)" fillOpacity="0.2" stroke="var(--secondary)" strokeWidth="1.2" />

    {/* Exam / Quiz sheet centered */}
    <rect x="118" y="42" width="96" height="114" rx="10" fill="var(--surface-card)" stroke="var(--border)" strokeWidth="1.5" />
    <rect x="134" y="58" width="44" height="7" rx="3.5" fill="var(--primary)" fillOpacity="0.85" />
    {/* Question rows with checkmarks */}
    <circle cx="139" cy="82" r="6" fill="var(--success-container)" stroke="var(--success)" strokeWidth="1.2" />
    <path d="M136.5 82l1.8 1.8 3.2-3.6" stroke="var(--success-text)" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    <rect x="152" y="79" width="46" height="6" rx="3" fill="var(--border)" />

    <circle cx="139" cy="103" r="6" fill="var(--success-container)" stroke="var(--success)" strokeWidth="1.2" />
    <path d="M136.5 103l1.8 1.8 3.2-3.6" stroke="var(--success-text)" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    <rect x="152" y="100" width="38" height="6" rx="3" fill="var(--border)" />

    <circle cx="139" cy="124" r="6" fill="var(--surface-hover)" stroke="var(--primary)" strokeWidth="1.2" />
    <rect x="152" y="121" width="44" height="6" rx="3" fill="var(--border)" />

    {/* Mini score bar on sheet */}
    <rect x="134" y="140" width="64" height="5" rx="2.5" fill="var(--surface-hover)" />
    <rect x="134" y="140" width="48" height="5" rx="2.5" fill="var(--secondary)" />

    {/* Graduation Cap badge floating top-left */}
    <circle cx="76" cy="70" r="24" fill="var(--surface-card)" stroke="var(--primary)" strokeWidth="1.4" />
    <path d="M76 58l17 8-17 8-17-8 17-8z" fill="var(--primary)" fillOpacity="0.3" stroke="var(--primary)" strokeWidth="1.5" strokeLinejoin="round" />
    <path d="M66 71v8c0 2.5 4.5 5 10 5s10-2.5 10-5v-8" stroke="var(--primary)" strokeWidth="1.4" strokeLinecap="round" />
    <path d="M93 66v11" stroke="var(--primary)" strokeWidth="1.4" strokeLinecap="round" />

    {/* Integrity Shield floating top-right */}
    <circle cx="246" cy="74" r="24" fill="var(--surface-card)" stroke="var(--secondary)" strokeWidth="1.4" />
    <path
      d="M246 58l12 5v9c0 8-5.2 14-12 16-6.8-2-12-8-12-16v-9l12-5z"
      fill="var(--secondary)"
      fillOpacity="0.22"
      stroke="var(--secondary)"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
    <path d="M241 74l3.5 3.5 7-7.5" stroke="var(--secondary)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />

    {/* Analytics mini card bottom-right */}
    <rect x="224" y="116" width="54" height="39" rx="8" fill="var(--surface-card)" stroke="var(--border)" strokeWidth="1.2" />
    <rect x="234" y="136" width="6" height="11" rx="1.5" fill="var(--primary)" fillOpacity="0.55" />
    <rect x="244" y="130" width="6" height="17" rx="1.5" fill="var(--secondary)" />
    <rect x="254" y="124" width="6" height="23" rx="1.5" fill="var(--primary)" />
    <rect x="264" y="133" width="6" height="14" rx="1.5" fill="var(--secondary)" fillOpacity="0.65" />
  </svg>
);

const InstructorDashboardSkeleton: React.FC = () => (
  <div className="mx-auto max-w-[1600px] space-y-5 px-4 pb-24 pt-6 md:pb-16">
    <Card className="flex flex-wrap items-center justify-between gap-4 p-5">
      <div className="space-y-2">
        <SkeletonBlock className="h-6 w-60" />
        <SkeletonBlock className="h-3.5 w-72" />
      </div>
      <div className="flex gap-2">
        <SkeletonBlock className="h-10 w-28 rounded-xl" />
        <SkeletonBlock className="h-10 w-36 rounded-xl" />
        <SkeletonBlock className="h-10 w-20 rounded-xl" />
      </div>
    </Card>
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[310px_1fr]">
      <Card className="space-y-3 p-5">
        <SkeletonBlock className="h-4 w-28" />
        <SkeletonBlock className="h-20 w-full rounded-xl" />
        <SkeletonBlock className="h-20 w-full rounded-xl" />
        <SkeletonBlock className="h-20 w-full rounded-xl" />
      </Card>
      <div className="space-y-4">
        <Card className="flex flex-wrap items-center justify-between gap-4 p-5">
          <div className="space-y-2">
            <SkeletonBlock className="h-5 w-40" />
            <SkeletonBlock className="h-6 w-64" />
            <SkeletonBlock className="h-3.5 w-48" />
          </div>
          <div className="flex gap-2">
            <SkeletonBlock className="h-10 w-24 rounded-xl" />
            <SkeletonBlock className="h-10 w-24 rounded-xl" />
            <SkeletonBlock className="h-10 w-28 rounded-xl" />
          </div>
        </Card>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Card className="p-4"><SkeletonBlock className="mx-auto h-12 w-20" /></Card>
          <Card className="p-4"><SkeletonBlock className="mx-auto h-12 w-20" /></Card>
          <Card className="p-4"><SkeletonBlock className="mx-auto h-12 w-20" /></Card>
          <Card className="p-4"><SkeletonBlock className="mx-auto h-12 w-20" /></Card>
        </div>
        <Card className="space-y-3 p-5">
          <SkeletonBlock className="h-5 w-52" />
          <SkeletonBlock className="h-10 w-full" />
          <SkeletonBlock className="h-10 w-full" />
          <SkeletonBlock className="h-10 w-full" />
        </Card>
      </div>
    </div>
  </div>
);

export const InstructorConsole: React.FC<Props> = ({
  notify,
  isDark = true,
  onToggleTheme,
  onAuthChange,
}) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [usernameInput, setUsernameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authChecking, setAuthChecking] = useState(true);
  const [submittingLogin, setSubmittingLogin] = useState(false);

  const [joinBaseUrl, setJoinBaseUrl] = useState(window.location.origin);
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [loadingQuizzes, setLoadingQuizzes] = useState(false);
  const [selectedQuizId, setSelectedQuizId] = useState<number | null>(null);
  const [quizDetails, setQuizDetails] = useState<{ quiz: Quiz; questions: Question[] } | null>(null);
  const [monitor, setMonitor] = useState<MonitorData | null>(null);
  const [loadingQuizData, setLoadingQuizData] = useState(false);
  const [activeTab, setActiveTab] = useState<InstructorTab>('proctor');

  // Super Admin state
  const [adminOpen, setAdminOpen] = useState(false);
  const [instructors, setInstructors] = useState<AuthUser[]>([]);
  const [loadingInstructors, setLoadingInstructors] = useState(false);
  const [newInstName, setNewInstName] = useState('');
  const [newInstUser, setNewInstUser] = useState('');
  const [newInstPass, setNewInstPass] = useState('');

  const detailsCacheRef = useRef<Map<number, { quiz: Quiz; questions: Question[] }>>(new Map());
  const monitorCacheRef = useRef<Map<number, MonitorData>>(new Map());
  const selectedQuizIdRef = useRef<number | null>(null);
  const monitorInFlightQuizRef = useRef<number | null>(null);
  const detailsAbortRef = useRef<AbortController | null>(null);
  const monitorAbortRef = useRef<AbortController | null>(null);

  selectedQuizIdRef.current = selectedQuizId;
  const authed = !!user;
  const isSuperAdmin = user?.role === 'super_admin';

  useEffect(() => {
    onAuthChange?.(authed);
  }, [authed, onAuthChange]);

  useEffect(() => {
    return () => {
      onAuthChange?.(false);
    };
  }, [onAuthChange]);

  // Modals
  const [createOpen, setCreateOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [pwOpen, setPwOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [timelineAttempt, setTimelineAttempt] = useState<AttemptInfo | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportLoading, setReportLoading] = useState(false);
  const [reportData, setReportData] = useState<StudentAttemptPayload | null>(null);

  // Create Quiz form
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newTime, setNewTime] = useState(15);
  const [newStrikes, setNewStrikes] = useState(3);
  const [newShuffleQ, setNewShuffleQ] = useState(true);
  const [newShuffleO, setNewShuffleO] = useState(true);
  const [newPerQSec, setNewPerQSec] = useState(0);
  const [newDisableBack, setNewDisableBack] = useState(false);
  const [newCamProctor, setNewCamProctor] = useState(false);
  const [snapshotPreview, setSnapshotPreview] = useState<{ src: string; caption: string } | null>(
    null
  );

  // Add Question form
  const [qPrompt, setQPrompt] = useState('');
  const [opts, setOpts] = useState(['', '', '', '']);
  const [qCorrect, setQCorrect] = useState(0);
  const [qPoints, setQPoints] = useState(10);
  const [qExp, setQExp] = useState('');
  const [bulkJson, setBulkJson] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  // Change Password form
  const [curPw, setCurPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confPw, setConfPw] = useState('');

  const headers = useCallback(
    () => ({
      'Content-Type': 'application/json',
    }),
    []
  );

  const loadServerInfo = useCallback(async () => {
    try {
      const res = await fetch('/api/server-info', { credentials: 'include' });
      const data = await res.json();
      if (data.join_base_url) setJoinBaseUrl(data.join_base_url);
    } catch {
      // ignore
    }
  }, []);

  const loadQuizzes = useCallback(async () => {
    setLoadingQuizzes(true);
    try {
      let res = await fetch('/api/instructor/quizzes', {
        headers: headers(),
        credentials: 'include',
      });
      if (!res.ok && res.status >= 500) {
        await new Promise((r) => setTimeout(r, 400));
        res = await fetch('/api/instructor/quizzes', {
          headers: headers(),
          credentials: 'include',
        });
      }
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        notify(err.error || `Failed to load quizzes (${res.status})`, 'error');
        return;
      }
      const list: Quiz[] = await res.json();
      setQuizzes(list);
      setSelectedQuizId((prev) =>
        prev && list.some((q) => q.id === prev) ? prev : list.length > 0 ? list[0].id : null
      );
    } catch {
      notify('Could not reach server to load quizzes', 'error');
    } finally {
      setLoadingQuizzes(false);
    }
  }, [headers, notify]);

  const loadInstructors = useCallback(async () => {
    setLoadingInstructors(true);
    try {
      const res = await fetch('/api/admin/instructors', { credentials: 'include' });
      if (res.ok) {
        setInstructors(await res.json());
      }
    } finally {
      setLoadingInstructors(false);
    }
  }, []);

  const loadQuizDetails = useCallback(
    async (qid: number, signal?: AbortSignal) => {
      try {
        const res = await fetch(`/api/instructor/quizzes/${qid}/details`, {
          headers: headers(),
          credentials: 'include',
          signal,
        });
        if (!res.ok) return;
        const data = await res.json();
        detailsCacheRef.current.set(qid, data);
        if (selectedQuizIdRef.current === qid) {
          setQuizDetails(data);
        }
      } catch (err) {
        if ((err as DOMException)?.name === 'AbortError') return;
      }
    },
    [headers]
  );

  const refreshMonitor = useCallback(
    async (qid: number, options?: { force?: boolean; signal?: AbortSignal }) => {
      if (!options?.force && monitorInFlightQuizRef.current === qid) return;
      monitorInFlightQuizRef.current = qid;
      try {
        const res = await fetch(`/api/instructor/quizzes/${qid}/monitor`, {
          headers: headers(),
          credentials: 'include',
          signal: options?.signal,
        });
        if (!res.ok) return;
        const data: MonitorData = await res.json();
        monitorCacheRef.current.set(qid, data);
        if (selectedQuizIdRef.current === qid) {
          setMonitor(data);
        }
      } catch (err) {
        if ((err as DOMException)?.name === 'AbortError') return;
      } finally {
        if (monitorInFlightQuizRef.current === qid) {
          monitorInFlightQuizRef.current = null;
        }
      }
    },
    [headers]
  );

  // Restore HttpOnly cookie session on mount
  useEffect(() => {
    let cancelled = false;
    fetch('/api/auth/me', { credentials: 'include' })
      .then(async (res) => {
        if (cancelled) return;
        if (res.ok) {
          const data = await res.json();
          setUser(data.user);
          loadServerInfo();
          loadQuizzes();
        } else {
          setUser(null);
        }
      })
      .catch(() => {
        if (!cancelled) setUser(null);
      })
      .finally(() => {
        if (!cancelled) setAuthChecking(false);
      });
    return () => {
      cancelled = true;
    };
  }, [loadServerInfo, loadQuizzes]);

  // Load selected quiz details immediately from cache (if available) + abort stale requests
  useEffect(() => {
    if (!authed || !selectedQuizId) return;
    detailsAbortRef.current?.abort();
    monitorAbortRef.current?.abort();
    const detailsController = new AbortController();
    const monitorController = new AbortController();
    detailsAbortRef.current = detailsController;
    monitorAbortRef.current = monitorController;
    monitorInFlightQuizRef.current = null;

    const cachedDetails = detailsCacheRef.current.get(selectedQuizId);
    const cachedMonitor = monitorCacheRef.current.get(selectedQuizId);
    setQuizDetails(cachedDetails ?? null);
    setMonitor(cachedMonitor ?? null);
    setLoadingQuizData(!cachedDetails);

    Promise.all([
      loadQuizDetails(selectedQuizId, detailsController.signal),
      refreshMonitor(selectedQuizId, { force: true, signal: monitorController.signal }),
    ]).finally(() => {
      if (selectedQuizIdRef.current === selectedQuizId) {
        setLoadingQuizData(false);
      }
    });

    return () => {
      detailsController.abort();
      monitorController.abort();
    };
  }, [authed, selectedQuizId, loadQuizDetails, refreshMonitor]);

  // Smooth polling (paused on hidden tabs, skipped on questions tab, no overlapping requests)
  useEffect(() => {
    if (!authed || !selectedQuizId || activeTab === 'questions') return;
    const id = window.setInterval(() => {
      if (document.hidden) return;
      refreshMonitor(selectedQuizId);
    }, 3000);
    return () => window.clearInterval(id);
  }, [authed, selectedQuizId, activeTab, refreshMonitor]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingLogin(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          username: usernameInput.trim(),
          password: passwordInput,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        notify(data.error || 'Invalid username or password', 'error');
        return;
      }
      setUser(data.user);
      setUsernameInput('');
      setPasswordInput('');
      notify(`Welcome, ${data.user.display_name}!`, 'success');
      loadServerInfo();
      loadQuizzes();
    } catch {
      notify('Network error signing in', 'error');
    } finally {
      setSubmittingLogin(false);
    }
  };

  const handleLogout = async () => {
    detailsAbortRef.current?.abort();
    monitorAbortRef.current?.abort();
    monitorInFlightQuizRef.current = null;
    detailsCacheRef.current.clear();
    monitorCacheRef.current.clear();
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' }).catch(() => {});
    setUser(null);
    setQuizzes([]);
    setInstructors([]);
    setSelectedQuizId(null);
    setQuizDetails(null);
    setMonitor(null);
  };

  const handleCreateInstructor = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/instructors', {
      method: 'POST',
      headers: headers(),
      credentials: 'include',
      body: JSON.stringify({
        display_name: newInstName.trim(),
        username: newInstUser.trim(),
        password: newInstPass,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      notify(data.error || 'Could not create instructor', 'error');
      return;
    }
    setNewInstName('');
    setNewInstUser('');
    setNewInstPass('');
    notify(`Created instructor account for ${data.display_name}`, 'success');
    loadInstructors();
  };

  const handleDeleteInstructor = async (id: number, name: string) => {
    if (!window.confirm(`Remove instructor "${name}"? Their account will no longer be able to log in.`)) return;
    const prev = instructors;
    setInstructors((list) => list.filter((u) => u.id !== id));
    const res = await fetch(`/api/admin/instructors/${id}`, {
      method: 'DELETE',
      credentials: 'include',
    });
    if (!res.ok) {
      setInstructors(prev);
      notify('Failed to remove instructor', 'error');
      return;
    }
    notify(`Removed ${name}`, 'info');
  };

  const handleDownloadBackup = async () => {
    const res = await fetch('/api/admin/backup', { credentials: 'include' });
    if (!res.ok) {
      notify('Failed to generate backup', 'error');
      return;
    }
    const contentType = res.headers.get('content-type') || '';
    const isXlsx = contentType.includes('spreadsheetml.sheet');
    if (!isXlsx) {
      notify('Backend is running an older version — restart python server.py to export .xlsx', 'error');
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `proctorplus_backup_${new Date().toISOString().slice(0, 10)}.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
    notify('Excel backup (.xlsx) downloaded!', 'success');
  };

  const handleCreateQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/instructor/quizzes', {
      method: 'POST',
      headers: headers(),
      credentials: 'include',
      body: JSON.stringify({
        title: newTitle.trim(),
        description: newDesc.trim(),
        time_limit_minutes: newTime,
        max_violations: newStrikes,
        shuffle_questions: newShuffleQ,
        shuffle_options: newShuffleO,
        per_question_seconds: newPerQSec,
        disable_backtracking: newDisableBack,
        camera_proctoring: newCamProctor,
      }),
    });
    if (res.ok) {
      const created: Quiz = await res.json();
      setCreateOpen(false);
      setNewTitle('');
      setNewDesc('');
      setNewPerQSec(0);
      setNewDisableBack(false);
      setNewCamProctor(false);
      notify('Quiz created!', 'success');
      await loadQuizzes();
      setSelectedQuizId(created.id);
      setActiveTab('questions');
    } else {
      notify('Could not create quiz', 'error');
    }
  };

  const handleDeleteQuiz = async (quizId: number, title: string) => {
    if (!window.confirm(`Delete quiz "${title}" and all its questions & student results?`)) return;
    const prevList = quizzes;
    setQuizzes((list) => list.filter((q) => q.id !== quizId));
    if (selectedQuizId === quizId) {
      setSelectedQuizId(null);
      setQuizDetails(null);
      setMonitor(null);
    }
    const res = await fetch(`/api/instructor/quizzes/${quizId}`, {
      method: 'DELETE',
      headers: headers(),
      credentials: 'include',
    });
    if (res.ok) {
      detailsCacheRef.current.delete(quizId);
      monitorCacheRef.current.delete(quizId);
      notify('Quiz deleted', 'info');
      await loadQuizzes();
    } else {
      setQuizzes(prevList);
      notify('Failed to delete quiz', 'error');
    }
  };

  const handleSetStatus = async (status: QuizStatus) => {
    if (!selectedQuizId) return;
    const prevDetails = quizDetails;
    const prevQuizzes = quizzes;
    // Optimistic UI update
    if (quizDetails && quizDetails.quiz.id === selectedQuizId) {
      setQuizDetails({ ...quizDetails, quiz: { ...quizDetails.quiz, status } });
    }
    setQuizzes((list) => list.map((q) => (q.id === selectedQuizId ? { ...q, status } : q)));
    const res = await fetch(`/api/instructor/quizzes/${selectedQuizId}/status`, {
      method: 'POST',
      headers: headers(),
      credentials: 'include',
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      notify(`Quiz is now ${status.toUpperCase()}`, 'success');
      await loadQuizDetails(selectedQuizId);
      await loadQuizzes();
    } else {
      setQuizDetails(prevDetails);
      setQuizzes(prevQuizzes);
      notify('Failed to update quiz status', 'error');
    }
  };

  const handleAddQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedQuizId) return;
    const res = await fetch(`/api/instructor/quizzes/${selectedQuizId}/questions`, {
      method: 'POST',
      headers: headers(),
      credentials: 'include',
      body: JSON.stringify({
        prompt: qPrompt.trim(),
        options: opts.map((o) => o.trim()),
        correct_index: qCorrect,
        points: qPoints,
        explanation: qExp.trim(),
      }),
    });
    if (res.ok) {
      setQPrompt('');
      setOpts(['', '', '', '']);
      setQCorrect(0);
      setQPoints(10);
      setQExp('');
      notify('Question added', 'success');
      await loadQuizDetails(selectedQuizId);
      await loadQuizzes();
    } else {
      const err = await res.json();
      notify(err.error || 'Invalid question', 'error');
    }
  };

  const handleDeleteQuestion = async (qId: number) => {
    if (!selectedQuizId) return;
    const prevDetails = quizDetails;
    if (quizDetails) {
      setQuizDetails({
        ...quizDetails,
        questions: quizDetails.questions.filter((q) => q.id !== qId),
      });
    }
    const res = await fetch(`/api/instructor/questions/${qId}`, {
      method: 'DELETE',
      headers: headers(),
      credentials: 'include',
    });
    if (res.ok) {
      notify('Question deleted', 'info');
      await loadQuizDetails(selectedQuizId);
      await loadQuizzes();
    } else {
      setQuizDetails(prevDetails);
      notify('Failed to delete question', 'error');
    }
  };

  const handleBulkJson = async () => {
    if (!selectedQuizId || !bulkJson.trim()) return;
    try {
      const parsed = JSON.parse(bulkJson.trim());
      const res = await fetch(`/api/instructor/quizzes/${selectedQuizId}/questions`, {
        method: 'POST',
        headers: headers(),
        credentials: 'include',
        body: JSON.stringify({ questions: parsed }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || 'Import failed', 'error');
        return;
      }
      setBulkJson('');
      notify(`Imported ${data.inserted_ids.length} questions!`, 'success');
      await loadQuizDetails(selectedQuizId);
      await loadQuizzes();
    } catch {
      notify('Invalid JSON format', 'error');
    }
  };

  const handleFileUpload = async () => {
    if (!selectedQuizId || !selectedFile) {
      notify('Select a .docx, .xlsx, or .csv file first', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const res = await fetch(`/api/instructor/quizzes/${selectedQuizId}/import-file`, {
          method: 'POST',
          headers: headers(),
          credentials: 'include',
          body: JSON.stringify({
            filename: selectedFile.name,
            content_base64: reader.result,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          notify(data.error || 'File import failed', 'error');
          return;
        }
        notify(`Imported ${data.inserted_count} questions from ${selectedFile.name}!`, 'success');
        setSelectedFile(null);
        await loadQuizDetails(selectedQuizId);
        await loadQuizzes();
      } catch {
        notify('Network error uploading file', 'error');
      }
    };
    reader.readAsDataURL(selectedFile);
  };

  const handleAttemptAction = async (attemptId: number, action: 'unlock' | 'lock' | 'force_submit') => {
    if (!selectedQuizId) return;
    const res = await fetch(`/api/instructor/attempts/${attemptId}/action`, {
      method: 'POST',
      headers: headers(),
      credentials: 'include',
      body: JSON.stringify({ action }),
    });
    if (res.ok) {
      notify(`Action '${action}' applied`, 'success');
      refreshMonitor(selectedQuizId);
    }
  };

  const handleDeleteAttempt = async (attemptId: number, name: string) => {
    if (!selectedQuizId) return;
    if (!window.confirm(`Delete ${name}'s attempt? They will be able to re-attempt the quiz.`)) return;
    const res = await fetch(`/api/instructor/attempts/${attemptId}`, {
      method: 'DELETE',
      headers: headers(),
      credentials: 'include',
    });
    if (res.ok) {
      notify(`Deleted ${name}'s attempt — they can now re-attempt`, 'success');
      refreshMonitor(selectedQuizId);
    }
  };

  const handleOpenReportCard = async (attemptId: number) => {
    setReportOpen(true);
    setReportLoading(true);
    setReportData(null);
    try {
      const res = await fetch(`/api/instructor/attempts/${attemptId}/report-card`, {
        credentials: 'include',
      });
      if (!res.ok) {
        notify('Could not load student report card', 'error');
        setReportOpen(false);
        return;
      }
      const data: StudentAttemptPayload = await res.json();
      setReportData(data);
    } catch {
      notify('Network error loading report card', 'error');
      setReportOpen(false);
    } finally {
      setReportLoading(false);
    }
  };

  const handleExportCsv = async () => {
    if (!selectedQuizId || !quizDetails) return;
    const res = await fetch(`/api/instructor/quizzes/${selectedQuizId}/export`, {
      headers: headers(),
      credentials: 'include',
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `quiz_${quizDetails.quiz.join_code}_results.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPw.trim() !== confPw.trim()) {
      notify('New passwords do not match', 'error');
      return;
    }
    const res = await fetch('/api/auth/change-password', {
      method: 'POST',
      headers: headers(),
      credentials: 'include',
      body: JSON.stringify({
        current_password: curPw,
        new_password: newPw.trim(),
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      notify(data.error || 'Could not update password', 'error');
      return;
    }
    setCurPw('');
    setNewPw('');
    setConfPw('');
    setPwOpen(false);
    notify('Password updated securely with Argon2id!', 'success');
  };

  if (authChecking) {
    return <InstructorDashboardSkeleton />;
  }

  if (!authed) {
    const previewRows = [
      { name: 'Aarav Kulkarni', meta: 'DIV A · ROLL 04', status: 'CLEAN', risk: 0, v: 'live' as const },
      { name: 'Sneha Patil', meta: 'DIV A · ROLL 17', status: 'EYE WARN', risk: 15, v: 'draft' as const },
      { name: 'Rohan Deshmukh', meta: 'DIV B · ROLL 29', status: 'PHONE FLAG', risk: 65, v: 'danger' as const },
    ];
    return (
      <div className="mx-auto flex min-h-[calc(100vh-84px)] max-w-[1380px] items-center px-5 pb-16 pt-8 lg:px-8">
        <div className="grid w-full grid-cols-1 items-stretch gap-8 lg:grid-cols-[1.22fr_450px] xl:gap-12">
          {/* Left Command Desk Showcase */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22 }}
            className="flex flex-col justify-between gap-6"
          >
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="cyan">
                  <GraduationCap className="h-3.5 w-3.5" /> Educator &amp; Admin Portal
                </Badge>
                <Badge variant="live">
                  <span className="h-2 w-2 rounded-full bg-success animate-pulse" />
                  Isolated Workspaces
                </Badge>
              </div>
              <h1 className="fluid-h1 font-display font-extrabold text-fg">
                Your private desk for{' '}
                <span className="text-primary">live, fair exams.</span>
              </h1>
              <p className="max-w-xl text-sm leading-relaxed text-muted sm:text-base">
                Every instructor gets a dedicated workspace so tests never collide. Track
                risk-ranked rosters, review high-clarity flagged snapshots, and export graded
                CSV reports in seconds.
              </p>
            </div>

            {/* Realistic Mini Console Preview */}
            <Card className="glass-panel space-y-4 p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline pb-3">
                <div className="flex items-center gap-2">
                  <Activity className="h-4 w-4 text-primary" />
                  <span className="font-display text-sm font-extrabold text-fg">
                    Live Monitor Preview
                  </span>
                </div>
                <span className="font-mono text-[11px] text-muted">
                  Sample Roster · 3 Active
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2.5 text-center">
                <div className="rounded-xl border border-hairline bg-surface-low p-3">
                  <span className="block font-mono text-lg font-extrabold text-fg">28</span>
                  <span className="text-[11px] text-muted">Active Students</span>
                </div>
                <div className="rounded-xl border border-hairline bg-surface-low p-3">
                  <span className="block font-mono text-lg font-extrabold text-success">92%</span>
                  <span className="text-[11px] text-muted">Clean Sessions</span>
                </div>
                <div className="rounded-xl border border-hairline bg-surface-low p-3">
                  <span className="block font-mono text-lg font-extrabold text-warning">2</span>
                  <span className="text-[11px] text-muted">Need Review</span>
                </div>
              </div>

              <div className="space-y-2">
                {previewRows.map((row) => (
                  <div
                    key={row.name}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-hairline bg-surface-low px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <div className="font-bold text-fg">{row.name}</div>
                      <div className="font-mono text-[10px] text-muted">{row.meta}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] text-muted">
                        Risk {row.risk}
                      </span>
                      <Badge variant={row.v}>{row.status}</Badge>
                    </div>
                  </div>
                ))}
              </div>
            </Card>

            {/* Feature Strip */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-hairline bg-surface-card/75 p-4">
                <Users className="mb-2 h-4 w-4 text-primary" />
                <div className="text-xs font-extrabold text-fg">Per-Instructor Panels</div>
                <p className="mt-0.5 text-[11px] text-muted">
                  Separate logins so quizzes never mix across teachers.
                </p>
              </div>
              <div className="rounded-xl border border-hairline bg-surface-card/75 p-4">
                <FileSpreadsheet className="mb-2 h-4 w-4 text-primary" />
                <div className="text-xs font-extrabold text-fg">DOCX · XLSX · CSV</div>
                <p className="mt-0.5 text-[11px] text-muted">
                  Bulk-import questions and export graded sheets in one click.
                </p>
              </div>
              <div className="rounded-xl border border-hairline bg-surface-card/75 p-4">
                <Download className="mb-2 h-4 w-4 text-primary" />
                <div className="text-xs font-extrabold text-fg">Automated Backups</div>
                <p className="mt-0.5 text-[11px] text-muted">
                  Super Admins can download full JSON snapshots anytime.
                </p>
              </div>
            </div>
          </motion.div>

          {/* Right Sign-In Card */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22, delay: 0.04 }}
            className="flex"
          >
            <Card className="glass-panel flex w-full flex-col justify-center gap-6 p-7 sm:p-9">
              <div className="space-y-3 text-center">
                <img
                  src="/proctorplus.jpg"
                  alt="ProctorPlus"
                  className="mx-auto h-14 w-14 rounded-2xl border border-hairline object-cover"
                />
                <div>
                  <h2 className="font-display text-2xl font-extrabold text-fg">
                    Staff Sign In
                  </h2>
                  <p className="mt-1 text-sm text-muted">
                    Enter your instructor or super admin credentials to continue.
                  </p>
                </div>
              </div>

              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label htmlFor="staffUsername" className="mb-1.5 block text-xs font-semibold text-muted">
                    Username or Email
                  </label>
                  <Input
                    id="staffUsername"
                    type="text"
                    autoComplete="username"
                    value={usernameInput}
                    onChange={(e) => setUsernameInput(e.target.value)}
                    placeholder="you@college.edu"
                    required
                    disabled={submittingLogin}
                    className="h-11"
                  />
                </div>
                <div>
                  <label htmlFor="staffPassword" className="mb-1.5 block text-xs font-semibold text-muted">
                    Password
                  </label>
                  <div className="relative">
                    <Input
                      id="staffPassword"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={passwordInput}
                      onChange={(e) => setPasswordInput(e.target.value)}
                      placeholder="••••••••"
                      required
                      disabled={submittingLogin}
                      className="h-11 pr-11"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted transition-colors hover:text-fg"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
                <Button type="submit" size="lg" disabled={submittingLogin}>
                  {submittingLogin ? 'Signing in...' : 'Sign In to Console'}
                </Button>
              </form>

              <div className="grid grid-cols-3 gap-2 border-t border-hairline pt-4 text-center font-mono text-[10px] font-bold uppercase tracking-wider text-muted">
                <span>Argon2id</span>
                <span className="border-x border-hairline">HttpOnly</span>
                <span>Rate-Limited</span>
              </div>
            </Card>
          </motion.div>
        </div>
      </div>
    );
  }

  const currentQuiz =
    quizDetails && quizDetails.quiz.id === selectedQuizId ? quizDetails.quiz : undefined;
  const attempts = currentQuiz ? monitor?.attempts || [] : [];
  const violations = currentQuiz ? monitor?.violations || [] : [];
  const activeCount = attempts.filter((a) => a.status === 'in_progress').length;
  const submittedCount = attempts.filter((a) => a.status === 'submitted').length;
  const lockedCount = attempts.filter((a) => a.status === 'locked').length;
  const joinUrl = currentQuiz ? `${joinBaseUrl}/?code=${currentQuiz.join_code}` : '';

  return (
    <div className="mx-auto max-w-[1600px] space-y-5 px-4 pb-24 pt-6 md:pb-16">
      {/* Top Bar */}
      <Card className="flex flex-wrap items-center justify-between gap-4 p-5">
        <div className="flex items-center gap-3">
          <img
            src="/proctorplus.jpg"
            alt="ProctorPlus logo"
            className="h-10 w-10 rounded-xl border border-hairline object-cover"
          />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-xl font-extrabold text-fg">
                {isSuperAdmin ? 'Super Admin Command Center' : `${user?.display_name}'s Console`}
              </h2>
              <Badge variant={isSuperAdmin ? 'cyan' : 'info'}>
                {isSuperAdmin ? 'SUPER ADMIN' : 'INSTRUCTOR'}
              </Badge>
            </div>
            <p className="mt-0.5 text-xs text-muted">
              Manage quizzes, live proctoring, and student results
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" /> New Quiz
          </Button>
          {isSuperAdmin && (
            <>
              <Button
                variant="ghost"
                onClick={() => {
                  setAdminOpen(true);
                  loadInstructors();
                }}
              >
                <Users className="h-4 w-4 text-primary" /> Instructors
              </Button>
              <Button variant="ghost" onClick={handleDownloadBackup}>
                <Download className="h-4 w-4" /> Backup
              </Button>
            </>
          )}
          <Button variant="ghost" onClick={() => setSettingsOpen(true)}>
            <Settings className="h-4 w-4" /> Settings
          </Button>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[310px_1fr]">
        {/* Sidebar: Quizzes */}
        <Card className="h-fit p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-display text-sm font-bold uppercase tracking-wider text-muted">
              Your Quizzes
            </h3>
            <Button variant="ghost" size="icon" onClick={() => loadQuizzes()} title="Refresh">
              <RefreshCw className={cn('h-3.5 w-3.5', loadingQuizzes && 'animate-spin')} />
            </Button>
          </div>
          <div className="space-y-2.5">
            {loadingQuizzes && quizzes.length === 0 ? (
              <>
                <SkeletonBlock className="h-20 w-full rounded-xl" />
                <SkeletonBlock className="h-20 w-full rounded-xl" />
                <SkeletonBlock className="h-20 w-full rounded-xl" />
              </>
            ) : quizzes.length === 0 ? (
              <p className="text-xs text-muted">No quizzes yet. Click &quot;+ New Quiz&quot;.</p>
            ) : (
              quizzes.map((q) => (
                <div
                  key={q.id}
                  onClick={() => setSelectedQuizId(q.id)}
                  className={cn(
                    'cursor-pointer rounded-xl border p-3 transition-colors',
                    q.id === selectedQuizId
                      ? 'border-primary bg-surface-hover'
                      : 'border-hairline bg-surface-low hover:bg-surface-hover'
                  )}
                >
                  <div className="mb-1.5 flex items-center justify-between">
                    <Badge variant={q.status}>{q.status}</Badge>
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-xs font-bold text-primary">
                        {q.join_code}
                      </span>
                      <button
                        type="button"
                        title="Delete quiz"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteQuiz(q.id, q.title);
                        }}
                        className="grid h-6 w-6 place-items-center rounded-md border border-hairline bg-surface-card text-error hover:bg-error-container hover:text-error-text"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                  <div className="text-sm font-bold text-fg">{q.title}</div>
                  {isSuperAdmin && q.owner_name && (
                    <div className="mt-0.5 font-mono text-[10px] text-primary">
                      Owner: {q.owner_name}
                    </div>
                  )}
                  <div className="mt-1 text-xs text-muted">
                    {q.question_count ?? 0} Qs · {q.attempt_count ?? 0} students ·{' '}
                    {q.violation_count ?? 0} alerts
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>

        {/* Workspace */}
        <div className="space-y-4">
          {loadingQuizData && !currentQuiz ? (
            <div className="space-y-4">
              <Card className="flex flex-wrap items-center justify-between gap-4 p-5">
                <div className="space-y-2">
                  <SkeletonBlock className="h-5 w-40" />
                  <SkeletonBlock className="h-6 w-64" />
                  <SkeletonBlock className="h-3.5 w-48" />
                </div>
                <div className="flex gap-2">
                  <SkeletonBlock className="h-10 w-24 rounded-xl" />
                  <SkeletonBlock className="h-10 w-24 rounded-xl" />
                  <SkeletonBlock className="h-10 w-28 rounded-xl" />
                </div>
              </Card>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Card className="p-4"><SkeletonBlock className="mx-auto h-12 w-20" /></Card>
                <Card className="p-4"><SkeletonBlock className="mx-auto h-12 w-20" /></Card>
                <Card className="p-4"><SkeletonBlock className="mx-auto h-12 w-20" /></Card>
                <Card className="p-4"><SkeletonBlock className="mx-auto h-12 w-20" /></Card>
              </div>
              <Card className="space-y-3 p-5">
                <SkeletonBlock className="h-5 w-52" />
                <SkeletonBlock className="h-10 w-full" />
                <SkeletonBlock className="h-10 w-full" />
                <SkeletonBlock className="h-10 w-full" />
              </Card>
            </div>
          ) : !currentQuiz ? (
            <Card className="py-14 text-center text-sm text-muted">
              Select a quiz on the left or create a new one to manage questions and monitor students
              live.
            </Card>
          ) : (
            <>
              <Card className="flex flex-wrap items-center justify-between gap-4 p-5">
                <div>
                  <div className="mb-1.5 flex flex-wrap items-center gap-2">
                    <Badge variant={currentQuiz.status}>{currentQuiz.status}</Badge>
                    <Badge variant="info">CODE: {currentQuiz.join_code}</Badge>
                    {Boolean(currentQuiz.camera_proctoring) && (
                      <Badge variant="cyan">AI CAM ON</Badge>
                    )}
                    {Number(currentQuiz.per_question_seconds || 0) > 0 && (
                      <Badge variant="draft">{currentQuiz.per_question_seconds}s / Q</Badge>
                    )}
                    {Boolean(currentQuiz.disable_backtracking) && (
                      <Badge variant="ended">Forward-Only</Badge>
                    )}
                  </div>
                  <h2 className="font-display text-xl font-extrabold text-fg">{currentQuiz.title}</h2>
                  <p className="text-xs text-muted">
                    {currentQuiz.time_limit_minutes} min · Max {currentQuiz.max_violations} strikes
                    · {quizDetails?.questions.length ?? 0} questions
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {currentQuiz.status !== 'live' && (
                    <Button variant="success" onClick={() => handleSetStatus('live')}>
                      <Play className="h-4 w-4" /> Go Live
                    </Button>
                  )}
                  {currentQuiz.status === 'live' && (
                    <Button variant="danger" onClick={() => handleSetStatus('ended')}>
                      <Square className="h-4 w-4" /> End Quiz
                    </Button>
                  )}
                  <Button variant="ghost" onClick={() => setQrOpen(true)}>
                    <QrCode className="h-4 w-4" /> QR Join
                  </Button>
                  <Button variant="ghost" onClick={handleExportCsv}>
                    <Download className="h-4 w-4" /> Export CSV
                  </Button>
                  <Button
                    variant="danger"
                    onClick={() => handleDeleteQuiz(currentQuiz.id, currentQuiz.title)}
                  >
                    <Trash2 className="h-4 w-4" /> Delete Quiz
                  </Button>
                </div>
              </Card>

              {/* Subtabs */}
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ['proctor', 'Live Proctor Monitor', Activity],
                    ['questions', 'Questions & Import', FileSpreadsheet],
                    ['analytics', 'Question Analytics', BarChart3],
                  ] as const
                ).map(([key, label, Icon]) => (
                  <Button
                    key={key}
                    variant={activeTab === key ? 'primary' : 'ghost'}
                    onClick={() => setActiveTab(key)}
                  >
                    <Icon className="h-4 w-4" /> {label}
                  </Button>
                ))}
              </div>

              {/* TAB 1: LIVE PROCTOR */}
              {activeTab === 'proctor' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 gap-3 lg:grid-cols-[auto_1fr]">
                    {/* Instant SVG Integrity Gauge (zero WebGL lag) */}
                    <Card className="flex items-center gap-4 p-4">
                      <IntegrityRadialGauge riskScore={monitor?.class_risk_score ?? 0} />
                      <div>
                        <span className="block text-[11px] font-bold uppercase tracking-wider text-muted">
                          Class Integrity Risk
                        </span>
                        <span className="font-mono text-2xl font-extrabold text-fg">
                          {monitor?.class_risk_score ?? 0}/100
                        </span>
                        <p className="mt-0.5 text-xs text-muted">
                          Rate: <strong className="text-fg">{monitor?.violation_rate ?? 0}</strong>{' '}
                          alerts/student
                        </p>
                      </div>
                    </Card>

                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <Card className="tilt-card p-4 text-center">
                        <span className="block text-[11px] uppercase text-muted">Active</span>
                        <span className="font-mono text-2xl font-extrabold text-fg">
                          {activeCount}
                        </span>
                      </Card>
                      <Card className="tilt-card p-4 text-center">
                        <span className="block text-[11px] uppercase text-muted">Submitted</span>
                        <span className="font-mono text-2xl font-extrabold text-success">
                          {submittedCount}
                        </span>
                      </Card>
                      <Card className="tilt-card p-4 text-center">
                        <span className="block text-[11px] uppercase text-muted">Locked</span>
                        <span className="font-mono text-2xl font-extrabold text-error">
                          {lockedCount}
                        </span>
                      </Card>
                      <Card className="tilt-card p-4 text-center">
                        <span className="block text-[11px] uppercase text-muted">Violations</span>
                        <span className="font-mono text-2xl font-extrabold text-warning">
                          {violations.length}
                        </span>
                      </Card>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.5fr_1fr]">
                    <Card className="p-5">
                      <div className="mb-3 flex items-center justify-between">
                        <h3 className="flex items-center gap-2 font-display text-sm font-bold text-fg">
                          <Users className="h-4 w-4 text-primary" /> Live Student Roster (Risk-Ranked)
                        </h3>
                        <span className="flex items-center gap-1.5 text-xs font-medium text-success">
                          <span className="h-2 w-2 rounded-full bg-success animate-pulse" />
                          Auto-refresh 2s
                        </span>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className="border-b border-hairline text-[11px] uppercase text-muted">
                              <th className="py-2 pr-3">Student</th>
                              <th className="py-2 pr-3">Status</th>
                              <th className="py-2 pr-3">Risk</th>
                              <th className="py-2 pr-3">Progress</th>
                              <th className="py-2 pr-3">Strikes</th>
                              <th className="py-2 pr-3">Score</th>
                              <th className="py-2">Actions</th>
                            </tr>
                          </thead>
                          <tbody>
                            {attempts.length === 0 ? (
                              <tr>
                                <td colSpan={7} className="py-8 text-center text-muted">
                                  Waiting for students to join...
                                </td>
                              </tr>
                            ) : (
                              attempts.map((a) => {
                                const initials = (a.student_name || '?')
                                  .split(' ')
                                  .map((p) => p[0])
                                  .join('')
                                  .slice(0, 2)
                                  .toUpperCase();
                                const riskScore = a.risk_score ?? 0;
                                const riskVariant =
                                  riskScore >= 65
                                    ? 'danger'
                                    : riskScore >= 30
                                    ? 'draft'
                                    : riskScore > 0
                                    ? 'cyan'
                                    : 'live';
                                return (
                                  <tr key={a.id} className="border-b border-hairline/60">
                                    <td className="py-2.5 pr-3">
                                      <div className="flex items-center gap-2.5">
                                        {a.avatar_data ? (
                                          <img
                                            src={a.avatar_data}
                                            alt=""
                                            className="h-8 w-8 rounded-full border border-primary/40 object-cover"
                                          />
                                        ) : (
                                          <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-surface-hover font-bold text-primary border border-hairline">
                                            {initials}
                                          </div>
                                        )}
                                        <div>
                                          <div className="font-bold text-fg">
                                            {a.student_name}
                                          </div>
                                          <div className="font-mono text-[11px] text-muted">
                                            {a.student_id}
                                          </div>
                                        </div>
                                      </div>
                                    </td>
                                    <td className="py-2.5 pr-3">
                                      {a.status === 'locked' ? (
                                        <Badge variant="danger">LOCKED</Badge>
                                      ) : a.status === 'submitted' ? (
                                        <Badge variant="live">SUBMITTED</Badge>
                                      ) : (
                                        <Badge variant="draft">
                                          {a.is_online ? '● LIVE' : 'IDLE'}
                                        </Badge>
                                      )}
                                    </td>
                                    <td className="py-2.5 pr-3">
                                      <button
                                        type="button"
                                        onClick={() => setTimelineAttempt(a)}
                                        className="text-left hover:opacity-85"
                                        title="View violation timeline"
                                      >
                                        <Badge variant={riskVariant}>
                                          {riskScore} · {a.risk_tier || 'Clean'}
                                        </Badge>
                                      </button>
                                    </td>
                                    <td className="py-2.5 pr-3 font-mono text-fg">
                                      {a.answered_count ?? 0}/{a.total_questions ?? 0}
                                    </td>
                                    <td
                                      className={cn(
                                        'py-2.5 pr-3 font-mono font-bold',
                                        a.violation_count > 0 ? 'text-error' : 'text-muted'
                                      )}
                                    >
                                      {a.violation_count}/{currentQuiz.max_violations}
                                    </td>
                                    <td className="py-2.5 pr-3 font-mono text-fg">
                                      {a.score ?? 0}/{a.max_score}
                                    </td>
                                    <td className="py-2.5">
                                      <div className="flex flex-wrap gap-1">
                                        {a.status === 'locked' && (
                                          <Button
                                            size="sm"
                                            variant="success"
                                            onClick={() => handleAttemptAction(a.id, 'unlock')}
                                          >
                                            <Unlock className="h-3 w-3" /> Unlock
                                          </Button>
                                        )}
                                        {a.status === 'in_progress' && (
                                          <>
                                            <Button
                                              size="sm"
                                              variant="ghost"
                                              onClick={() =>
                                                handleAttemptAction(a.id, 'force_submit')
                                              }
                                            >
                                              Submit
                                            </Button>
                                            <Button
                                              size="sm"
                                              variant="danger"
                                              onClick={() => handleAttemptAction(a.id, 'lock')}
                                            >
                                              Lock
                                            </Button>
                                          </>
                                        )}
                                        <Button
                                          size="sm"
                                          variant="ghost"
                                          onClick={() => handleOpenReportCard(a.id)}
                                        >
                                          <FileText className="h-3 w-3" /> Report
                                        </Button>
                                        <Button
                                          size="sm"
                                          variant="ghost"
                                          onClick={() => setTimelineAttempt(a)}
                                        >
                                          Timeline
                                        </Button>
                                        <Button
                                          size="sm"
                                          variant="danger"
                                          onClick={() => handleDeleteAttempt(a.id, a.student_name)}
                                        >
                                          Delete
                                        </Button>
                                      </div>
                                    </td>
                                  </tr>
                                );
                              })
                            )}
                          </tbody>
                        </table>
                      </div>
                    </Card>

                    <Card className="p-5">
                      <h3 className="mb-3 flex items-center gap-2 font-display text-sm font-bold text-fg">
                        <AlertOctagon className="h-4 w-4 text-error" /> Anti-Cheat Event Feed
                      </h3>
                      <div className="max-h-[420px] space-y-2 overflow-y-auto pr-1">
                        {violations.length === 0 ? (
                          <p className="text-xs text-muted">
                            No anti-cheat violations detected yet.
                          </p>
                        ) : (
                          violations.map((v) => (
                            <div
                              key={v.id}
                              className="rounded-xl border border-error/40 border-l-4 border-l-error bg-error-container p-3 text-xs text-error-text"
                            >
                              <div className="mb-0.5 flex items-center justify-between font-bold">
                                <span>
                                  {v.student_name} ({v.student_id})
                                </span>
                                <span className="font-mono text-[11px] opacity-85">
                                  {new Date(v.created_at).toLocaleTimeString()}
                                </span>
                              </div>
                              <div>
                                <strong>{v.event_type}</strong> — {v.details}
                              </div>
                              {v.snapshot_data && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSnapshotPreview({
                                      src: v.snapshot_data!,
                                      caption: `${v.student_name} • ${v.event_type} (${new Date(
                                        v.created_at
                                      ).toLocaleTimeString()})`,
                                    })
                                  }
                                  className="mt-2 inline-flex items-center gap-2 rounded-lg border border-error/40 bg-surface-card p-1 text-[10px] font-mono font-bold text-fg hover:opacity-90"
                                >
                                  <img
                                    src={v.snapshot_data}
                                    alt="Flagged snapshot"
                                    className="h-9 w-12 rounded object-cover"
                                  />
                                  View Snapshot
                                </button>
                              )}
                            </div>
                          ))
                        )}
                      </div>
                    </Card>
                  </div>
                </div>
              )}

              {/* TAB 2: QUESTIONS & IMPORT */}
              {activeTab === 'questions' && (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <Card className="space-y-5 p-5">
                    <div>
                      <h3 className="mb-3 font-display text-base font-bold text-fg">Add Question</h3>
                      <form onSubmit={handleAddQuestion} className="space-y-3">
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-muted">
                            Question Prompt
                          </label>
                          <Textarea
                            rows={3}
                            value={qPrompt}
                            onChange={(e) => setQPrompt(e.target.value)}
                            required
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-2.5">
                          {['A', 'B', 'C', 'D'].map((lbl, i) => (
                            <div key={lbl}>
                              <label className="mb-1 block text-xs font-semibold text-muted">
                                Option {lbl}
                              </label>
                              <Input
                                value={opts[i]}
                                onChange={(e) => {
                                  const next = [...opts];
                                  next[i] = e.target.value;
                                  setOpts(next);
                                }}
                                required
                              />
                            </div>
                          ))}
                        </div>
                        <div className="grid grid-cols-2 gap-2.5">
                          <div>
                            <label className="mb-1 block text-xs font-semibold text-muted">
                              Correct Option
                            </label>
                            <select
                              value={qCorrect}
                              onChange={(e) => setQCorrect(Number(e.target.value))}
                              className="w-full rounded-xl border border-hairline bg-surface-low px-3 py-2.5 text-sm text-fg outline-none focus:border-primary"
                            >
                              <option value={0}>Option A</option>
                              <option value={1}>Option B</option>
                              <option value={2}>Option C</option>
                              <option value={3}>Option D</option>
                            </select>
                          </div>
                          <div>
                            <label className="mb-1 block text-xs font-semibold text-muted">
                              Points
                            </label>
                            <Input
                              type="number"
                              min={1}
                              value={qPoints}
                              onChange={(e) => setQPoints(Number(e.target.value))}
                            />
                          </div>
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-muted">
                            Explanation (shown after submission)
                          </label>
                          <Input value={qExp} onChange={(e) => setQExp(e.target.value)} />
                        </div>
                        <Button type="submit">Add Question</Button>
                      </form>
                    </div>

                    <hr className="border-hairline" />

                    <div>
                      <h4 className="mb-1 font-display text-sm font-bold text-fg">
                        Upload Word (.docx), Excel (.xlsx), or CSV
                      </h4>
                      <p className="mb-3 text-xs text-muted">
                        <strong>Excel/CSV:</strong>{' '}
                        <code className="font-mono">Question | Option A | Option B | Option C | Option D | Correct | Points</code>
                        <br />
                        <strong>Word (.docx):</strong> Table with same columns, or numbered lines with{' '}
                        <code className="font-mono">A) ...</code> and <code className="font-mono">Answer: A</code>.
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="file"
                          accept=".docx,.xlsx,.csv"
                          onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                          className="flex-1 rounded-xl border border-hairline bg-surface-low px-3 py-2 text-xs text-muted"
                        />
                        <Button type="button" onClick={handleFileUpload}>
                          <Upload className="h-4 w-4" /> Upload &amp; Import
                        </Button>
                      </div>
                    </div>

                    <hr className="border-hairline" />

                    <div>
                      <h4 className="mb-1 font-display text-sm font-bold text-fg">Bulk Import (JSON)</h4>
                      <Textarea
                        rows={3}
                        value={bulkJson}
                        onChange={(e) => setBulkJson(e.target.value)}
                        placeholder='[{"prompt":"2+2=?","options":["3","4","5","6"],"correct_index":1,"points":10}]'
                      />
                      <Button variant="ghost" className="mt-2" onClick={handleBulkJson}>
                        Import JSON Questions
                      </Button>
                    </div>
                  </Card>

                  <Card className="space-y-5 p-5">
                    <div>
                      <h3 className="mb-2 font-display text-base font-bold text-fg">
                        Live Student Preview
                      </h3>
                      <div className="rounded-xl border border-hairline bg-surface-low p-4">
                        <div className="mb-2 flex justify-between text-[11px] text-muted">
                          <span>Question Preview</span>
                          <span className="font-mono text-secondary">{qPoints} pts</span>
                        </div>
                        <p className="mb-3 text-sm font-bold text-fg">
                          {qPrompt.trim() || 'Start typing a question on the left to preview it...'}
                        </p>
                        <div className="space-y-1.5">
                          {['A', 'B', 'C', 'D'].map((lbl, idx) => (
                            <div
                              key={lbl}
                              className={cn(
                                'flex items-center gap-2 rounded-lg border px-3 py-2 text-xs',
                                idx === qCorrect
                                  ? 'border-success/40 bg-success-container text-success-text'
                                  : 'border-hairline bg-surface-card text-fg'
                              )}
                            >
                              <span className="font-mono font-bold">{lbl}.</span>
                              <span>{opts[idx].trim() || `Option ${lbl}`}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div>
                      <h3 className="mb-3 font-display text-base font-bold text-fg">
                        Question Bank ({quizDetails?.questions.length ?? 0})
                      </h3>
                    <div className="max-h-[680px] space-y-3 overflow-y-auto pr-1">
                      {(quizDetails?.questions || []).length === 0 ? (
                        <p className="text-xs text-muted">No questions added yet.</p>
                      ) : (
                        quizDetails?.questions.map((q, idx) => (
                          <div
                            key={q.id}
                            className="rounded-xl border border-hairline bg-surface-low p-3.5"
                          >
                            <div className="mb-2 flex items-start justify-between gap-2">
                              <strong className="text-sm text-fg">
                                Q{idx + 1}. {q.prompt}{' '}
                                <span className="font-mono text-xs text-secondary">
                                  ({q.points} pts)
                                </span>
                              </strong>
                              <Button
                                size="sm"
                                variant="danger"
                                onClick={() => handleDeleteQuestion(q.id)}
                              >
                                Delete
                              </Button>
                            </div>
                            <ol className="list-[upper-alpha] space-y-0.5 pl-5 text-xs text-muted">
                              {q.options.map((o, i) => (
                                <li
                                  key={i}
                                  className={
                                    i === q.correct_index ? 'font-bold text-success' : ''
                                  }
                                >
                                  {o}
                                </li>
                              ))}
                            </ol>
                          </div>
                        ))
                      )}
                    </div>
                    </div>
                  </Card>
                </div>
              )}

              {/* TAB 3: QUESTION ANALYTICS */}
              {activeTab === 'analytics' && (
                <Card className="p-5">
                  <h3 className="mb-4 font-display text-base font-bold text-fg">
                    Per-Question Accuracy &amp; Student Breakdown
                  </h3>
                  <div className="space-y-4">
                    {(monitor?.question_stats || []).map((s, idx) => {
                      const pct =
                        s.total_answers > 0
                          ? Math.round((s.correct_answers / s.total_answers) * 100)
                          : 0;
                      return (
                        <div
                          key={s.id}
                          className="rounded-xl border border-hairline bg-surface-low p-4"
                        >
                          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                            <strong className="text-sm text-fg">
                              Q{idx + 1}. {s.prompt}
                            </strong>
                            <div className="flex flex-wrap items-center gap-2">
                              <Badge
                                variant={
                                  s.difficulty === 'Easy'
                                    ? 'live'
                                    : s.difficulty === 'Medium'
                                    ? 'draft'
                                    : s.difficulty === 'Hard'
                                    ? 'danger'
                                    : 'ended'
                                }
                              >
                                {s.difficulty || 'No Data'}
                              </Badge>
                              <Badge variant="info">
                                Avg {s.avg_answer_seconds ?? 0}s
                              </Badge>
                              <span className="font-mono text-xs font-bold text-secondary">
                                {pct}% ({s.correct_answers}/{s.total_answers})
                              </span>
                            </div>
                          </div>
                          <div className="mb-3 h-1.5 w-full overflow-hidden rounded-full bg-surface-hover">
                            <div
                              className="h-full bg-secondary"
                              style={{ width: `${pct}%` }}
                            />
                          </div>

                          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                            <div className="rounded-xl border border-success/40 bg-surface-card p-3">
                              <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-success">
                                <CheckCircle2 className="h-3.5 w-3.5" /> Answered Correctly (
                                {s.correct_students.length})
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                {s.correct_students.length === 0 ? (
                                  <span className="text-xs text-muted">None</span>
                                ) : (
                                  s.correct_students.map((st, i) => (
                                    <span
                                      key={i}
                                      className="rounded-full border border-success/30 bg-success-container px-2.5 py-0.5 text-[11px] font-semibold text-success-text"
                                    >
                                      {st.student_name} ({st.roll_no || st.student_id})
                                    </span>
                                  ))
                                )}
                              </div>
                            </div>

                            <div className="rounded-xl border border-error/40 bg-surface-card p-3">
                              <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-error">
                                <XCircle className="h-3.5 w-3.5" /> Answered Wrong (
                                {s.wrong_students.length})
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                {s.wrong_students.length === 0 ? (
                                  <span className="text-xs text-muted">None</span>
                                ) : (
                                  s.wrong_students.map((st, i) => (
                                    <span
                                      key={i}
                                      className="rounded-full border border-error/30 bg-error-container px-2.5 py-0.5 text-[11px] font-semibold text-error-text"
                                    >
                                      {st.student_name} ({st.roll_no || st.student_id})
                                    </span>
                                  ))
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </Card>
              )}
            </>
          )}
        </div>
      </div>

      {/* CREATE QUIZ MODAL */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create New Quiz">
        <form onSubmit={handleCreateQuiz} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-semibold text-muted">Quiz Title</label>
            <Input value={newTitle} onChange={(e) => setNewTitle(e.target.value)} required />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-muted">Description</label>
            <Input value={newDesc} onChange={(e) => setNewDesc(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-muted">
                Time Limit (min)
              </label>
              <Input
                type="number"
                min={1}
                value={newTime}
                onChange={(e) => setNewTime(Number(e.target.value))}
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-muted">
                Max Strikes
              </label>
              <Input
                type="number"
                min={1}
                max={10}
                value={newStrikes}
                onChange={(e) => setNewStrikes(Number(e.target.value))}
                required
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-muted">
                Per-Question Timer (sec)
              </label>
              <Input
                type="number"
                min={0}
                max={600}
                value={newPerQSec}
                onChange={(e) => setNewPerQSec(Number(e.target.value))}
              />
              <span className="mt-0.5 block text-[10px] text-muted">0 = no per-question limit</span>
            </div>
            <div className="flex flex-col justify-center gap-2 text-xs text-fg pt-2">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={newDisableBack}
                  onChange={(e) => setNewDisableBack(e.target.checked)}
                  className="accent-primary"
                />
                Forward-Only (no back)
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={newCamProctor}
                  onChange={(e) => setNewCamProctor(e.target.checked)}
                  className="accent-primary"
                />
                AI Camera Proctoring
              </label>
            </div>
          </div>
          <div className="flex gap-4 text-xs text-fg">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={newShuffleQ}
                onChange={(e) => setNewShuffleQ(e.target.checked)}
                className="accent-primary"
              />
              Shuffle Questions
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={newShuffleO}
                onChange={(e) => setNewShuffleO(e.target.checked)}
                className="accent-primary"
              />
              Shuffle Options
            </label>
          </div>
          <Button type="submit" size="lg">
            Create Quiz
          </Button>
        </form>
      </Modal>

      {/* CHANGE PASSWORD MODAL */}
      <Modal
        open={pwOpen}
        onClose={() => setPwOpen(false)}
        title="Change Account Password"
      >
        <form onSubmit={handleChangePassword} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-semibold text-muted">
              Current Password
            </label>
            <Input
              type="password"
              value={curPw}
              onChange={(e) => setCurPw(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-muted">
              New Password (min 6 chars)
            </label>
            <Input
              type="password"
              minLength={6}
              value={newPw}
              onChange={(e) => setNewPw(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-muted">
              Confirm New Password
            </label>
            <Input
              type="password"
              minLength={6}
              value={confPw}
              onChange={(e) => setConfPw(e.target.value)}
              required
            />
          </div>
          <Button type="submit" size="lg">
            Update Password
          </Button>
        </form>
      </Modal>

      {/* STUDENT VIOLATION TIMELINE MODAL */}
      <Modal
        open={!!timelineAttempt}
        onClose={() => setTimelineAttempt(null)}
        title={
          timelineAttempt
            ? `${timelineAttempt.student_name} — Integrity Timeline`
            : 'Integrity Timeline'
        }
        maxWidth="max-w-lg"
      >
        {timelineAttempt && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-hairline bg-surface-low p-3">
              <div>
                <div className="font-mono text-xs text-muted">{timelineAttempt.student_id}</div>
                <div className="text-sm font-bold text-fg">
                  Risk Score: {timelineAttempt.risk_score ?? 0}/100 ({timelineAttempt.risk_tier || 'Clean'})
                </div>
              </div>
              <Badge
                variant={
                  (timelineAttempt.risk_score ?? 0) >= 65
                    ? 'danger'
                    : (timelineAttempt.risk_score ?? 0) >= 30
                    ? 'draft'
                    : 'live'
                }
              >
                {timelineAttempt.violation_count} Violations
              </Badge>
            </div>

            <div className="max-h-80 space-y-2.5 overflow-y-auto pr-1">
              {(timelineAttempt.violation_timeline || []).length === 0 ? (
                <p className="py-6 text-center text-xs text-muted">
                  No violations recorded — clean attempt.
                </p>
              ) : (
                timelineAttempt.violation_timeline?.map((v, i) => (
                  <div
                    key={v.id}
                    className="rounded-xl border border-error/40 border-l-4 border-l-error bg-error-container p-3 text-xs text-error-text"
                  >
                    <div className="mb-1 flex items-center justify-between">
                      <span className="font-bold">
                        #{i + 1} · {v.event_type}
                      </span>
                      <span className="font-mono text-[11px] opacity-85">
                        +{v.weight ?? 15} risk · {new Date(v.created_at).toLocaleTimeString()}
                      </span>
                    </div>
                    <p>{v.details}</p>
                    {v.snapshot_data && (
                      <button
                        type="button"
                        onClick={() =>
                          setSnapshotPreview({
                            src: v.snapshot_data!,
                            caption: `${timelineAttempt.student_name} • ${v.event_type} (${new Date(
                              v.created_at
                            ).toLocaleTimeString()})`,
                          })
                        }
                        className="mt-2 inline-flex items-center gap-2 rounded-lg border border-error/40 bg-surface-card p-1 text-[10px] font-mono font-bold text-fg hover:opacity-90"
                      >
                        <img
                          src={v.snapshot_data}
                          alt="Flagged snapshot"
                          className="h-10 w-14 rounded object-cover"
                        />
                        View Flagged Snapshot
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* FLAGGED SNAPSHOT PREVIEW MODAL */}
      <Modal
        open={!!snapshotPreview}
        onClose={() => setSnapshotPreview(null)}
        title="Flagged Proctoring Snapshot"
        maxWidth="max-w-md"
      >
        {snapshotPreview && (
          <div className="space-y-3">
            <img
              src={snapshotPreview.src}
              alt="Flagged proctoring frame"
              className="w-full rounded-xl border border-hairline object-cover"
            />
            <p className="text-center font-mono text-xs text-muted">{snapshotPreview.caption}</p>
          </div>
        )}
      </Modal>

      {/* SUPER ADMIN: MANAGE INSTRUCTORS MODAL */}
      <Modal
        open={adminOpen}
        onClose={() => setAdminOpen(false)}
        title="Manage Instructors & Accounts"
        maxWidth="max-w-2xl"
      >
        <div className="space-y-5">
          <form onSubmit={handleCreateInstructor} className="rounded-xl border border-hairline bg-surface-low p-4 space-y-3">
            <h4 className="font-display text-sm font-bold text-fg">Add New Instructor</h4>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <Input
                placeholder="Full Name"
                value={newInstName}
                onChange={(e) => setNewInstName(e.target.value)}
                required
              />
              <Input
                placeholder="Username / Email"
                value={newInstUser}
                onChange={(e) => setNewInstUser(e.target.value)}
                required
              />
              <Input
                type="password"
                minLength={6}
                placeholder="Password (min 6)"
                value={newInstPass}
                onChange={(e) => setNewInstPass(e.target.value)}
                required
              />
            </div>
            <Button type="submit" size="sm">
              <Plus className="h-3.5 w-3.5" /> Create Instructor Account
            </Button>
          </form>

          <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
            {loadingInstructors ? (
              <>
                <SkeletonBlock className="h-14 w-full rounded-xl" />
                <SkeletonBlock className="h-14 w-full rounded-xl" />
              </>
            ) : instructors.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted">
                No instructor accounts yet. Add one above to give them an isolated quiz panel.
              </p>
            ) : (
              instructors.map((inst) => (
                <div
                  key={inst.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-hairline bg-surface-low px-4 py-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-fg">{inst.display_name}</span>
                      <Badge variant={inst.role === 'super_admin' ? 'cyan' : 'info'}>
                        {inst.role === 'super_admin' ? 'ADMIN' : 'INSTRUCTOR'}
                      </Badge>
                    </div>
                    <div className="font-mono text-[11px] text-muted">
                      {inst.username} · {inst.quiz_count ?? 0} quizzes · {inst.student_count ?? 0} students
                    </div>
                  </div>
                  {inst.role !== 'super_admin' && (
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => handleDeleteInstructor(inst.id, inst.display_name)}
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Remove
                    </Button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </Modal>

      {/* INSTRUCTOR SETTINGS MODAL (Theme, Account, Join URL, Password, Sign Out) */}
      <Modal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        title="Settings"
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          {/* Account & Student Join URL */}
          <div className="rounded-xl border border-hairline bg-surface-low p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted">
                Signed In Account
              </span>
              <Badge variant={isSuperAdmin ? 'cyan' : 'info'}>
                {isSuperAdmin ? 'SUPER ADMIN' : 'INSTRUCTOR'}
              </Badge>
            </div>
            <div className="text-sm font-bold text-fg">{user?.username}</div>
          </div>

          {/* Appearance */}
          {onToggleTheme && (
            <div className="flex items-center justify-between rounded-xl border border-hairline bg-surface-low px-4 py-3">
              <div>
                <div className="text-sm font-bold text-fg">Appearance</div>
                <div className="text-xs text-muted">
                  Currently using {isDark ? 'Dark' : 'Light'} mode
                </div>
              </div>
              <Button type="button" variant="ghost" size="sm" onClick={onToggleTheme}>
                {isDark ? (
                  <>
                    <Sun className="h-4 w-4 text-primary" /> Light
                  </>
                ) : (
                  <>
                    <Moon className="h-4 w-4 text-primary" /> Dark
                  </>
                )}
              </Button>
            </div>
          )}

          {/* Security & Sign Out */}
          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setSettingsOpen(false);
                setPwOpen(true);
              }}
            >
              <KeyRound className="h-4 w-4" /> Password
            </Button>
            <Button
              type="button"
              variant="danger"
              onClick={() => {
                setSettingsOpen(false);
                handleLogout();
              }}
            >
              <Lock className="h-4 w-4" /> Sign Out
            </Button>
          </div>
        </div>
      </Modal>

      {/* INDIVIDUAL STUDENT REPORT CARD MODAL */}
      <Modal
        open={reportOpen}
        onClose={() => {
          setReportOpen(false);
          setReportData(null);
        }}
        title="Individual Student Report Card"
        maxWidth="max-w-3xl"
      >
        {reportLoading ? (
          <div className="space-y-3 py-4">
            <SkeletonBlock className="h-14 w-full rounded-xl" />
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <SkeletonBlock className="h-20 w-full rounded-xl" />
              <SkeletonBlock className="h-20 w-full rounded-xl" />
              <SkeletonBlock className="h-20 w-full rounded-xl" />
              <SkeletonBlock className="h-20 w-full rounded-xl" />
            </div>
            <SkeletonBlock className="h-32 w-full rounded-xl" />
          </div>
        ) : reportData && reportData.report_card ? (
          <div className="max-h-[75vh] overflow-y-auto pr-1">
            <ReportCardView
              attempt={reportData.attempt}
              quiz={reportData.quiz}
              questions={reportData.questions}
              report={reportData.report_card}
              compact
            />
          </div>
        ) : (
          <p className="py-6 text-center text-sm text-muted">Report card data unavailable.</p>
        )}
      </Modal>

      {/* QR JOIN MODAL */}
      <Modal open={qrOpen} onClose={() => setQrOpen(false)} title="Join from Phone or Laptop">
        <div className="text-center">
          <p className="mb-4 text-xs text-muted">
            Scan on a phone or open the link below in any laptop/desktop browser:
          </p>
          <div
            className="mx-auto mb-3 inline-block rounded-2xl border border-hairline bg-white p-3"
            dangerouslySetInnerHTML={{ __html: generateQrSvg(joinUrl, 210) }}
          />
          <div className="mb-2 break-all font-mono text-xs text-secondary">{joinUrl}</div>
          <Button
            variant="ghost"
            size="sm"
            className="mb-3"
            onClick={() => {
              navigator.clipboard?.writeText(joinUrl);
              notify('Join link copied!', 'success');
            }}
          >
            <Copy className="h-3.5 w-3.5" /> Copy Join Link
          </Button>
          <div className="font-mono text-2xl font-extrabold tracking-[0.2em] text-fg">
            {currentQuiz?.join_code}
          </div>
        </div>
      </Modal>
    </div>
  );
};
