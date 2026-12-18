import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Activity,
  AlertOctagon,
  BarChart3,
  CheckCircle2,
  Copy,
  Download,
  FileSpreadsheet,
  KeyRound,
  Lock,
  Play,
  Plus,
  QrCode,
  RefreshCw,
  Shield,
  Square,
  Trash2,
  Unlock,
  Upload,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { Badge, Button, Card, Input, Modal, Textarea } from '@/components/ui/primitives';
import { IntegrityGaugeFallback, LazyThreeWrapper } from '@/components/three/ThreeGuard';
import { generateQrSvg } from '@/lib/qr';
import { cn } from '@/lib/utils';
import type { AttemptInfo, MonitorData, Question, Quiz, QuizStatus } from '@/types';

const IntegrityGauge3D = React.lazy(() => import('@/components/three/IntegrityGauge3D'));

interface Props {
  notify: (msg: string, type?: 'info' | 'success' | 'error') => void;
}

type InstructorTab = 'proctor' | 'questions' | 'analytics';

export const InstructorConsole: React.FC<Props> = ({ notify }) => {
  const [pin, setPin] = useState(() => sessionStorage.getItem('pp_instructor_pin') || '');
  const [pinInput, setPinInput] = useState('');
  const [authed, setAuthed] = useState(false);

  const [joinBaseUrl, setJoinBaseUrl] = useState(window.location.origin);
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [selectedQuizId, setSelectedQuizId] = useState<number | null>(null);
  const [quizDetails, setQuizDetails] = useState<{ quiz: Quiz; questions: Question[] } | null>(null);
  const [monitor, setMonitor] = useState<MonitorData | null>(null);
  const [activeTab, setActiveTab] = useState<InstructorTab>('proctor');

  // Modals
  const [createOpen, setCreateOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [pwOpen, setPwOpen] = useState(false);
  // Store the id, not a snapshot, so the timeline modal keeps updating with live polling.
  const [timelineAttemptId, setTimelineAttemptId] = useState<number | null>(null);
  const setTimelineAttempt = (a: AttemptInfo | null) => setTimelineAttemptId(a ? a.id : null);
  const selectedQuizIdRef = useRef<number | null>(null);
  selectedQuizIdRef.current = selectedQuizId;

  // Create Quiz form
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newTime, setNewTime] = useState(15);
  const [newStrikes, setNewStrikes] = useState(3);
  const [newShuffleQ, setNewShuffleQ] = useState(true);
  const [newShuffleO, setNewShuffleO] = useState(true);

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
      'X-Instructor-Pin': pin,
    }),
    [pin]
  );

  const verifyPin = useCallback(async (candidate: string) => {
    try {
      const res = await fetch('/api/instructor/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: candidate }),
      });
      return res.ok;
    } catch {
      return false;
    }
  }, []);

  const loadServerInfo = useCallback(async () => {
    try {
      const res = await fetch('/api/server-info');
      const data = await res.json();
      if (data.join_base_url) setJoinBaseUrl(data.join_base_url);
    } catch {
      // ignore
    }
  }, []);

  const loadQuizzes = useCallback(async () => {
    try {
      let res = await fetch('/api/instructor/quizzes', { headers: headers() });
      if (!res.ok && res.status >= 500) {
        await new Promise((r) => setTimeout(r, 600));
        res = await fetch('/api/instructor/quizzes', { headers: headers() });
      }
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        notify(err.error || `Failed to load quizzes (${res.status})`, 'error');
        return;
      }
      const list: Quiz[] = await res.json();
      setQuizzes(list);
      setSelectedQuizId((prev) => prev ?? (list.length > 0 ? list[0].id : null));
    } catch {
      notify('Could not reach server to load quizzes', 'error');
    }
  }, [headers, notify]);

  const loadQuizDetails = useCallback(
    async (qid: number) => {
      const res = await fetch(`/api/instructor/quizzes/${qid}/details`, { headers: headers() });
      if (!res.ok) return;
      const data = await res.json();
      if (selectedQuizIdRef.current !== qid) return; // user switched quiz meanwhile
      setQuizDetails(data);
    },
    [headers]
  );

  const refreshMonitor = useCallback(
    async (qid: number) => {
      const res = await fetch(`/api/instructor/quizzes/${qid}/monitor`, { headers: headers() });
      if (!res.ok) return;
      const data: MonitorData = await res.json();
      if (selectedQuizIdRef.current !== qid) return; // stale response for a previous quiz
      setMonitor(data);
    },
    [headers]
  );

  // Auto-login if session PIN exists
  useEffect(() => {
    if (!pin) {
      setAuthed(false);
      return;
    }
    verifyPin(pin).then((ok) => {
      if (ok) {
        setAuthed(true);
        loadServerInfo();
        loadQuizzes();
      } else {
        setPin('');
        sessionStorage.removeItem('pp_instructor_pin');
        setAuthed(false);
      }
    });
  }, [pin, verifyPin, loadServerInfo, loadQuizzes]);

  // Load selected quiz details + 2s polling
  useEffect(() => {
    if (!authed || !selectedQuizId) return;
    loadQuizDetails(selectedQuizId);
    refreshMonitor(selectedQuizId);
    const id = window.setInterval(() => {
      if (!document.hidden) refreshMonitor(selectedQuizId).catch(() => undefined);
    }, 2000);
    return () => window.clearInterval(id);
  }, [authed, selectedQuizId, loadQuizDetails, refreshMonitor]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const candidate = pinInput.trim();
    if (await verifyPin(candidate)) {
      sessionStorage.setItem('pp_instructor_pin', candidate);
      setPin(candidate);
      setPinInput('');
    } else {
      notify('Incorrect password / PIN', 'error');
    }
  };

  const handleLogout = () => {
    sessionStorage.removeItem('pp_instructor_pin');
    setPin('');
    setAuthed(false);
  };

  const handleCreateQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/instructor/quizzes', {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify({
        title: newTitle.trim(),
        description: newDesc.trim(),
        time_limit_minutes: newTime,
        max_violations: newStrikes,
        shuffle_questions: newShuffleQ,
        shuffle_options: newShuffleO,
      }),
    });
    if (res.ok) {
      const created: Quiz = await res.json();
      setCreateOpen(false);
      setNewTitle('');
      setNewDesc('');
      notify('Quiz created!', 'success');
      await loadQuizzes();
      setSelectedQuizId(created.id);
      setActiveTab('questions');
    } else {
      const err = await res.json().catch(() => ({}));
      notify(err.error || 'Could not create quiz', 'error');
    }
  };

  const handleDeleteQuiz = async (quizId: number, title: string) => {
    if (!window.confirm(`Delete quiz "${title}" and all its questions & student results?`)) return;
    const res = await fetch(`/api/instructor/quizzes/${quizId}`, {
      method: 'DELETE',
      headers: headers(),
    });
    if (res.ok) {
      notify('Quiz deleted', 'info');
      if (selectedQuizId === quizId) {
        setSelectedQuizId(null);
        setQuizDetails(null);
        setMonitor(null);
      }
      await loadQuizzes();
    } else {
      notify('Failed to delete quiz', 'error');
    }
  };

  const handleSetStatus = async (status: QuizStatus) => {
    if (!selectedQuizId) return;
    const res = await fetch(`/api/instructor/quizzes/${selectedQuizId}/status`, {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      notify(`Quiz is now ${status.toUpperCase()}`, 'success');
      await loadQuizDetails(selectedQuizId);
      await loadQuizzes();
    } else {
      const err = await res.json().catch(() => ({}));
      notify(err.error || 'Could not change quiz status', 'error');
    }
  };

  const handleAddQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedQuizId) return;
    const res = await fetch(`/api/instructor/quizzes/${selectedQuizId}/questions`, {
      method: 'POST',
      headers: headers(),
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
    const res = await fetch(`/api/instructor/questions/${qId}`, {
      method: 'DELETE',
      headers: headers(),
    });
    if (res.ok) {
      notify('Question deleted', 'info');
      await loadQuizDetails(selectedQuizId);
      await loadQuizzes();
    }
  };

  const handleBulkJson = async () => {
    if (!selectedQuizId || !bulkJson.trim()) return;
    try {
      const parsed = JSON.parse(bulkJson.trim());
      const res = await fetch(`/api/instructor/quizzes/${selectedQuizId}/questions`, {
        method: 'POST',
        headers: headers(),
        body: JSON.stringify({ questions: Array.isArray(parsed) ? parsed : [parsed] }),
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
      body: JSON.stringify({ action }),
    });
    if (res.ok) {
      notify(`Action '${action}' applied`, 'success');
      refreshMonitor(selectedQuizId);
    } else {
      notify(`Could not apply '${action}'`, 'error');
    }
  };

  const handleDeleteAttempt = async (attemptId: number, name: string) => {
    if (!selectedQuizId) return;
    if (!window.confirm(`Delete ${name}'s attempt? They will be able to re-attempt the quiz.`)) return;
    const res = await fetch(`/api/instructor/attempts/${attemptId}`, {
      method: 'DELETE',
      headers: headers(),
    });
    if (res.ok) {
      notify(`Deleted ${name}'s attempt — they can now re-attempt`, 'success');
      refreshMonitor(selectedQuizId);
    }
  };

  const handleExportCsv = async () => {
    if (!selectedQuizId || !quizDetails) return;
    const res = await fetch(`/api/instructor/quizzes/${selectedQuizId}/export`, { headers: headers() });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `quiz_${quizDetails.quiz.join_code}_results.csv`;
    a.click();
    // Revoking synchronously can cancel the download in Firefox/Safari.
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (curPw.trim() !== pin) {
      notify('Current password is incorrect', 'error');
      return;
    }
    if (newPw.trim() !== confPw.trim()) {
      notify('New passwords do not match', 'error');
      return;
    }
    const res = await fetch('/api/instructor/change-password', {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify({ new_password: newPw.trim() }),
    });
    const data = await res.json();
    if (!res.ok) {
      notify(data.error || 'Could not update password', 'error');
      return;
    }
    sessionStorage.setItem('pp_instructor_pin', newPw.trim());
    setPin(newPw.trim());
    setCurPw('');
    setNewPw('');
    setConfPw('');
    setPwOpen(false);
    notify('Instructor password updated!', 'success');
  };

  if (!authed) {
    return (
      <div className="mx-auto max-w-md px-4 pt-10">
        <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}>
          <Card>
            <Badge variant="cyan" className="mb-3">
              <Shield className="h-3.5 w-3.5" /> Instructor Command Center
            </Badge>
            <h2 className="text-2xl font-extrabold text-white">Enter Instructor Password</h2>
            <p className="mt-1 mb-5 text-sm text-slate-400">
              Default PIN is <code className="rounded bg-white/10 px-1.5 py-0.5">1234</code>. You
              can change it anytime inside the dashboard.
            </p>
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-400">
                  Access Password / PIN
                </label>
                <Input
                  type="password"
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value)}
                  required
                  className="text-center font-mono text-lg tracking-widest"
                />
              </div>
              <Button type="submit" size="lg">
                Unlock Console
              </Button>
            </form>
          </Card>
        </motion.div>
      </div>
    );
  }

  const currentQuiz = quizDetails?.quiz;
  const attempts = monitor?.attempts || [];
  const violations = monitor?.violations || [];
  const activeCount = attempts.filter((a) => a.status === 'in_progress').length;
  const submittedCount = attempts.filter((a) => a.status === 'submitted').length;
  const lockedCount = attempts.filter((a) => a.status === 'locked').length;
  const joinUrl = currentQuiz ? `${joinBaseUrl}/?code=${currentQuiz.join_code}` : '';
  const timelineAttempt = attempts.find((a) => a.id === timelineAttemptId) ?? null;

  return (
    <div className="mx-auto max-w-[1600px] space-y-5 px-4 pb-24 pt-6 md:pb-16">
      {/* Top Bar */}
      <Card className="flex flex-wrap items-center justify-between gap-4 p-5">
        <div>
          <h2 className="text-xl font-extrabold text-white">Instructor Command Center</h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Students (Phones &amp; Laptops) join at:{' '}
            <code className="font-mono font-bold text-cyan-400">{joinBaseUrl}/</code>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" /> New Quiz
          </Button>
          <Button variant="ghost" onClick={() => setPwOpen(true)}>
            <KeyRound className="h-4 w-4" /> Change Password
          </Button>
          <Button variant="ghost" onClick={handleLogout}>
            <Lock className="h-4 w-4" /> Lock
          </Button>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[310px_1fr]">
        {/* Sidebar: Quizzes */}
        <Card className="h-fit p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-300">
              Your Quizzes
            </h3>
            <Button variant="ghost" size="icon" onClick={loadQuizzes} title="Refresh">
              <RefreshCw className="h-3.5 w-3.5" />
            </Button>
          </div>
          <div className="space-y-2.5">
            {quizzes.length === 0 ? (
              <p className="text-xs text-slate-400">No quizzes yet. Click &quot;+ New Quiz&quot;.</p>
            ) : (
              quizzes.map((q) => (
                <div
                  key={q.id}
                  onClick={() => setSelectedQuizId(q.id)}
                  className={cn(
                    'cursor-pointer rounded-xl border p-3 transition-all',
                    q.id === selectedQuizId
                      ? 'border-indigo-500 bg-indigo-500/15'
                      : 'border-white/10 bg-white/[0.03] hover:bg-white/[0.07]'
                  )}
                >
                  <div className="mb-1.5 flex items-center justify-between">
                    <Badge variant={q.status}>{q.status}</Badge>
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-xs font-bold text-indigo-300">
                        {q.join_code}
                      </span>
                      <button
                        type="button"
                        title="Delete quiz"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteQuiz(q.id, q.title);
                        }}
                        className="grid h-6 w-6 place-items-center rounded-md border border-white/10 bg-white/[0.05] text-rose-300 hover:bg-rose-500/20"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                  <div className="text-sm font-bold text-white">{q.title}</div>
                  <div className="mt-1 text-xs text-slate-400">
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
          {!currentQuiz ? (
            <Card className="py-14 text-center text-sm text-slate-400">
              Select a quiz on the left or create a new one to manage questions and monitor students
              live.
            </Card>
          ) : (
            <>
              <Card className="flex flex-wrap items-center justify-between gap-4 p-5">
                <div>
                  <div className="mb-1.5 flex items-center gap-2">
                    <Badge variant={currentQuiz.status}>{currentQuiz.status}</Badge>
                    <Badge variant="info">CODE: {currentQuiz.join_code}</Badge>
                  </div>
                  <h2 className="text-xl font-extrabold text-white">{currentQuiz.title}</h2>
                  <p className="text-xs text-slate-400">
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
                    {/* Live 3D Integrity Gauge */}
                    <Card className="tilt-card flex items-center gap-4 p-4">
                      <LazyThreeWrapper
                        fallback={<IntegrityGaugeFallback riskScore={monitor?.class_risk_score ?? 0} />}
                      >
                        <IntegrityGauge3D
                          riskScore={monitor?.class_risk_score ?? 0}
                          violationRate={monitor?.violation_rate ?? 0}
                        />
                      </LazyThreeWrapper>
                      <div>
                        <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">
                          Class Integrity Risk
                        </span>
                        <span className="font-mono text-2xl font-extrabold text-white">
                          {monitor?.class_risk_score ?? 0}/100
                        </span>
                        <p className="mt-0.5 text-xs text-slate-400">
                          Rate: <strong className="text-slate-200">{monitor?.violation_rate ?? 0}</strong>{' '}
                          alerts/student
                        </p>
                      </div>
                    </Card>

                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <Card className="tilt-card p-4 text-center">
                        <span className="block text-[11px] uppercase text-slate-400">Active</span>
                        <span className="font-mono text-2xl font-extrabold text-white">
                          {activeCount}
                        </span>
                      </Card>
                      <Card className="tilt-card p-4 text-center">
                        <span className="block text-[11px] uppercase text-slate-400">Submitted</span>
                        <span className="font-mono text-2xl font-extrabold text-emerald-400">
                          {submittedCount}
                        </span>
                      </Card>
                      <Card className="tilt-card p-4 text-center">
                        <span className="block text-[11px] uppercase text-slate-400">Locked</span>
                        <span className="font-mono text-2xl font-extrabold text-rose-400">
                          {lockedCount}
                        </span>
                      </Card>
                      <Card className="tilt-card p-4 text-center">
                        <span className="block text-[11px] uppercase text-slate-400">Violations</span>
                        <span className="font-mono text-2xl font-extrabold text-amber-400">
                          {violations.length}
                        </span>
                      </Card>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.5fr_1fr]">
                    <Card className="p-5">
                      <div className="mb-3 flex items-center justify-between">
                        <h3 className="flex items-center gap-2 text-sm font-bold text-white">
                          <Users className="h-4 w-4 text-indigo-400" /> Live Student Roster (Risk-Ranked)
                        </h3>
                        <span className="flex items-center gap-1.5 text-xs font-medium text-emerald-400">
                          <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                          Auto-refresh 2s
                        </span>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className="border-b border-white/10 text-[11px] uppercase text-slate-400">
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
                                <td colSpan={7} className="py-8 text-center text-slate-400">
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
                                  <tr key={a.id} className="border-b border-white/[0.06]">
                                    <td className="py-2.5 pr-3">
                                      <div className="flex items-center gap-2.5">
                                        {a.avatar_data ? (
                                          <img
                                            src={a.avatar_data}
                                            alt=""
                                            className="h-8 w-8 rounded-full border border-indigo-500/40 object-cover"
                                          />
                                        ) : (
                                          <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-indigo-500/20 font-bold text-indigo-300">
                                            {initials}
                                          </div>
                                        )}
                                        <div>
                                          <div className="font-bold text-white">
                                            {a.student_name}
                                          </div>
                                          <div className="text-[11px] text-slate-400">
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
                                    <td className="py-2.5 pr-3 font-mono">
                                      {a.answered_count ?? 0}/{a.total_questions ?? 0}
                                    </td>
                                    <td
                                      className={cn(
                                        'py-2.5 pr-3 font-mono font-bold',
                                        a.violation_count > 0 ? 'text-rose-400' : 'text-slate-400'
                                      )}
                                    >
                                      {a.violation_count}/{currentQuiz.max_violations}
                                    </td>
                                    <td className="py-2.5 pr-3 font-mono">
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
                      <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-white">
                        <AlertOctagon className="h-4 w-4 text-rose-400" /> Anti-Cheat Event Feed
                      </h3>
                      <div className="max-h-[420px] space-y-2 overflow-y-auto pr-1">
                        {violations.length === 0 ? (
                          <p className="text-xs text-slate-400">
                            No anti-cheat violations detected yet.
                          </p>
                        ) : (
                          violations.map((v) => (
                            <div
                              key={v.id}
                              className="rounded-xl border border-rose-500/25 border-l-4 border-l-rose-500 bg-rose-500/[0.07] p-3 text-xs"
                            >
                              <div className="mb-0.5 flex items-center justify-between font-bold text-white">
                                <span>
                                  {v.student_name} ({v.student_id})
                                </span>
                                <span className="font-mono text-[11px] text-slate-400">
                                  {new Date(v.created_at).toLocaleTimeString()}
                                </span>
                              </div>
                              <div className="text-rose-200">
                                <strong>{v.event_type}</strong> — {v.details}
                              </div>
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
                      <h3 className="mb-3 text-base font-bold text-white">Add Question</h3>
                      <form onSubmit={handleAddQuestion} className="space-y-3">
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-400">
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
                              <label className="mb-1 block text-xs font-semibold text-slate-400">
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
                            <label className="mb-1 block text-xs font-semibold text-slate-400">
                              Correct Option
                            </label>
                            <select
                              value={qCorrect}
                              onChange={(e) => setQCorrect(Number(e.target.value))}
                              className="w-full rounded-xl border border-white/10 bg-[#090d16] px-3 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
                            >
                              <option value={0}>Option A</option>
                              <option value={1}>Option B</option>
                              <option value={2}>Option C</option>
                              <option value={3}>Option D</option>
                            </select>
                          </div>
                          <div>
                            <label className="mb-1 block text-xs font-semibold text-slate-400">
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
                          <label className="mb-1 block text-xs font-semibold text-slate-400">
                            Explanation (shown after submission)
                          </label>
                          <Input value={qExp} onChange={(e) => setQExp(e.target.value)} />
                        </div>
                        <Button type="submit">Add Question</Button>
                      </form>
                    </div>

                    <hr className="border-white/10" />

                    <div>
                      <h4 className="mb-1 text-sm font-bold text-white">
                        Upload Word (.docx), Excel (.xlsx), or CSV
                      </h4>
                      <p className="mb-3 text-xs text-slate-400">
                        <strong>Excel/CSV:</strong>{' '}
                        <code>Question | Option A | Option B | Option C | Option D | Correct | Points</code>
                        <br />
                        <strong>Word (.docx):</strong> Table with same columns, or numbered lines with{' '}
                        <code>A) ...</code> and <code>Answer: A</code>.
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="file"
                          accept=".docx,.xlsx,.csv"
                          onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                          className="flex-1 rounded-xl border border-white/10 bg-[#090d16] px-3 py-2 text-xs text-slate-300"
                        />
                        <Button type="button" onClick={handleFileUpload}>
                          <Upload className="h-4 w-4" /> Upload &amp; Import
                        </Button>
                      </div>
                    </div>

                    <hr className="border-white/10" />

                    <div>
                      <h4 className="mb-1 text-sm font-bold text-white">Bulk Import (JSON)</h4>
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
                      <h3 className="mb-2 text-base font-bold text-white">
                        Live Student Preview
                      </h3>
                      <div className="rounded-xl border border-indigo-500/30 bg-[#090d16]/80 p-4">
                        <div className="mb-2 flex justify-between text-[11px] text-slate-400">
                          <span>Question Preview</span>
                          <span className="font-mono text-cyan-400">{qPoints} pts</span>
                        </div>
                        <p className="mb-3 text-sm font-bold text-white">
                          {qPrompt.trim() || 'Start typing a question on the left to preview it...'}
                        </p>
                        <div className="space-y-1.5">
                          {['A', 'B', 'C', 'D'].map((lbl, idx) => (
                            <div
                              key={lbl}
                              className={cn(
                                'flex items-center gap-2 rounded-lg border px-3 py-2 text-xs',
                                idx === qCorrect
                                  ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-200'
                                  : 'border-white/10 bg-white/[0.02] text-slate-300'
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
                      <h3 className="mb-3 text-base font-bold text-white">
                        Question Bank ({quizDetails?.questions.length ?? 0})
                      </h3>
                    <div className="max-h-[680px] space-y-3 overflow-y-auto pr-1">
                      {(quizDetails?.questions || []).length === 0 ? (
                        <p className="text-xs text-slate-400">No questions added yet.</p>
                      ) : (
                        quizDetails?.questions.map((q, idx) => (
                          <div
                            key={q.id}
                            className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5"
                          >
                            <div className="mb-2 flex items-start justify-between gap-2">
                              <strong className="text-sm text-white">
                                Q{idx + 1}. {q.prompt}{' '}
                                <span className="font-mono text-xs text-cyan-400">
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
                            <ol className="list-[upper-alpha] space-y-0.5 pl-5 text-xs text-slate-400">
                              {q.options.map((o, i) => (
                                <li
                                  key={i}
                                  className={
                                    i === q.correct_index ? 'font-bold text-emerald-400' : ''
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
                  <h3 className="mb-4 text-base font-bold text-white">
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
                          className="rounded-xl border border-white/10 bg-white/[0.03] p-4"
                        >
                          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                            <strong className="text-sm text-white">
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
                              <span className="font-mono text-xs font-bold text-cyan-400">
                                {pct}% ({s.correct_answers}/{s.total_answers})
                              </span>
                            </div>
                          </div>
                          <div className="mb-3 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                            <div
                              className="h-full bg-gradient-to-r from-indigo-500 to-cyan-400"
                              style={{ width: `${pct}%` }}
                            />
                          </div>

                          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                            <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.04] p-3">
                              <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-emerald-400">
                                <CheckCircle2 className="h-3.5 w-3.5" /> Answered Correctly (
                                {s.correct_students.length})
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                {s.correct_students.length === 0 ? (
                                  <span className="text-xs text-slate-500">None</span>
                                ) : (
                                  s.correct_students.map((st, i) => (
                                    <span
                                      key={i}
                                      className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300"
                                    >
                                      {st.student_name} ({st.roll_no || st.student_id})
                                    </span>
                                  ))
                                )}
                              </div>
                            </div>

                            <div className="rounded-xl border border-rose-500/25 bg-rose-500/[0.04] p-3">
                              <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-rose-400">
                                <XCircle className="h-3.5 w-3.5" /> Answered Wrong (
                                {s.wrong_students.length})
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                {s.wrong_students.length === 0 ? (
                                  <span className="text-xs text-slate-500">None</span>
                                ) : (
                                  s.wrong_students.map((st, i) => (
                                    <span
                                      key={i}
                                      className="rounded-full bg-rose-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-rose-300"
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
            <label className="mb-1 block text-xs font-semibold text-slate-400">Quiz Title</label>
            <Input value={newTitle} onChange={(e) => setNewTitle(e.target.value)} required />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-400">Description</label>
            <Input value={newDesc} onChange={(e) => setNewDesc(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-400">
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
              <label className="mb-1 block text-xs font-semibold text-slate-400">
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
          <div className="flex gap-4 text-xs text-slate-300">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={newShuffleQ}
                onChange={(e) => setNewShuffleQ(e.target.checked)}
              />
              Shuffle Questions
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={newShuffleO}
                onChange={(e) => setNewShuffleO(e.target.checked)}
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
        title="Change Instructor Password"
      >
        <form onSubmit={handleChangePassword} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-400">
              Current Password / PIN
            </label>
            <Input
              type="password"
              value={curPw}
              onChange={(e) => setCurPw(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-400">
              New Password / PIN (min 3 chars)
            </label>
            <Input
              type="password"
              minLength={3}
              value={newPw}
              onChange={(e) => setNewPw(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-400">
              Confirm New Password
            </label>
            <Input
              type="password"
              minLength={3}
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
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] p-3">
              <div>
                <div className="text-xs text-slate-400">{timelineAttempt.student_id}</div>
                <div className="text-sm font-bold text-white">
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
                <p className="py-6 text-center text-xs text-slate-400">
                  No violations recorded — clean attempt.
                </p>
              ) : (
                timelineAttempt.violation_timeline?.map((v, i) => (
                  <div
                    key={v.id}
                    className="rounded-xl border border-rose-500/25 border-l-4 border-l-rose-500 bg-rose-500/[0.06] p-3 text-xs"
                  >
                    <div className="mb-1 flex items-center justify-between">
                      <span className="font-bold text-white">
                        #{i + 1} · {v.event_type}
                      </span>
                      <span className="font-mono text-[11px] text-amber-300">
                        +{v.weight ?? 15} risk · {new Date(v.created_at).toLocaleTimeString()}
                      </span>
                    </div>
                    <p className="text-rose-200">{v.details}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* QR JOIN MODAL */}
      <Modal open={qrOpen} onClose={() => setQrOpen(false)} title="Join from Phone or Laptop">
        <div className="text-center">
          <p className="mb-4 text-xs text-slate-400">
            Scan on a phone or open the link below in any laptop/desktop browser:
          </p>
          <div
            className="mx-auto mb-3 inline-block rounded-2xl bg-white p-3"
            dangerouslySetInnerHTML={{ __html: generateQrSvg(joinUrl, 210) }}
          />
          <div className="mb-2 break-all font-mono text-xs text-cyan-400">{joinUrl}</div>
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
          <div className="font-mono text-2xl font-extrabold tracking-[0.2em] text-white">
            {currentQuiz?.join_code}
          </div>
        </div>
      </Modal>
    </div>
  );
};
