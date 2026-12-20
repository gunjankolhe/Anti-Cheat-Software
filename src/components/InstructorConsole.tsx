import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bubble,
  Button,
  ConfirmModal,
  Field,
  Input,
  Modal,
  Status,
  Textarea,
} from '@/components/ui/primitives';
import { generateQrSvg } from '@/lib/qr';
import { cn, eventLabel, LETTERS, plural } from '@/lib/utils';
import type { AttemptInfo, MonitorData, Question, Quiz, QuizStatus } from '@/types';

const clock = (iso: string) =>
  new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

const riskColor = (score: number) =>
  score >= 65 ? 'font-medium text-bad' : score >= 30 ? 'font-medium text-warn' : 'text-fg';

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
  const [confirm, setConfirm] = useState<{
    title: string;
    body: string;
    action: string;
    danger?: boolean;
    run: () => void;
  } | null>(null);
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

  const selectQuiz = (id: number) => {
    if (id === selectedQuizId) return;
    setMonitor(null);
    setQuizDetails(null);
    setSelectedQuizId(id);
  };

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
      selectQuiz(created.id);
      setActiveTab('questions');
    } else {
      const err = await res.json().catch(() => ({}));
      notify(err.error || 'Could not create quiz', 'error');
    }
  };

  const handleDeleteQuiz = async (quizId: number) => {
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
      notify(status === 'live' ? 'Quiz is live. Students can join.' : 'Quiz ended', 'success');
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
      notify({ unlock: 'Unlocked', lock: 'Locked', force_submit: 'Submitted' }[action], 'success');
      refreshMonitor(selectedQuizId);
    } else {
      notify('That did not work. Try again.', 'error');
    }
  };

  const handleDeleteAttempt = async (attemptId: number, name: string) => {
    if (!selectedQuizId) return;
    const res = await fetch(`/api/instructor/attempts/${attemptId}`, {
      method: 'DELETE',
      headers: headers(),
    });
    if (res.ok) {
      notify(`${name} can take the quiz again`, 'success');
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
      <section className="mx-auto w-full max-w-sm px-4 py-12 sm:py-20">
        <h1 className="text-3xl">Instructor sign in</h1>
        <form onSubmit={handleLogin} className="mt-6 space-y-5">
          <Field label="Password or PIN">
            <Input
              type="password"
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              required
              autoFocus
              autoComplete="current-password"
            />
          </Field>
          <Button type="submit" size="lg" className="w-full">
            Sign in
          </Button>
          {['localhost', '127.0.0.1'].includes(window.location.hostname) && (
            <p className="text-sm text-muted">On a local setup the PIN is 1234 until you change it.</p>
          )}
        </form>
      </section>
    );
  }

  const currentQuiz = quizDetails?.quiz;
  const questions = quizDetails?.questions ?? [];
  const attempts = monitor?.attempts ?? [];
  const violations = monitor?.violations ?? [];
  const count = (status: AttemptInfo['status']) => attempts.filter((a) => a.status === status).length;
  const strikeTotal = attempts.reduce((sum, a) => sum + (a.violation_timeline?.length ?? 0), 0);
  const joinUrl = currentQuiz ? `${joinBaseUrl}/?code=${currentQuiz.join_code}` : '';
  const timelineAttempt = attempts.find((a) => a.id === timelineAttemptId) ?? null;

  const copyJoinLink = async () => {
    try {
      await navigator.clipboard.writeText(joinUrl);
      notify('Join link copied', 'success');
    } catch {
      notify('Could not copy. Select the link and copy it.', 'error');
    }
  };

  return (
    <div className="flex flex-1 flex-col lg:flex-row">
      <aside className="border-line bg-surface max-lg:border-b lg:w-60 lg:shrink-0 lg:border-r">
        <div className="flex items-center justify-between gap-3 px-4 py-4 sm:px-6 lg:px-5">
          <h2 className="text-lg max-lg:sr-only">Quizzes</h2>
          <select
            aria-label="Quiz"
            value={selectedQuizId ?? ''}
            onChange={(e) => selectQuiz(Number(e.target.value))}
            className="h-11 min-w-0 flex-1 rounded border border-muted/60 bg-surface px-3 text-base lg:hidden"
          >
            {quizzes.length === 0 && <option value="">No quizzes yet</option>}
            {quizzes.map((q) => (
              <option key={q.id} value={q.id}>
                {q.title}
              </option>
            ))}
          </select>
          <Button onClick={() => setCreateOpen(true)}>New quiz</Button>
        </div>
        <ul className="max-lg:hidden">
          {quizzes.map((q) => (
            <li key={q.id} className="border-t border-line">
              <button
                type="button"
                aria-current={q.id === selectedQuizId ? 'true' : undefined}
                onClick={() => selectQuiz(q.id)}
                className={cn(
                  'block w-full px-5 py-3 text-left -outline-offset-2',
                  q.id === selectedQuizId ? 'bg-ink/[0.07]' : 'hover:bg-page'
                )}
              >
                <span className="block break-words font-medium">{q.title}</span>
                <span className="mt-1 flex items-center justify-between text-sm text-muted">
                  <Status value={q.status} />
                  <span>
                    {q.attempt_count ?? 0} {q.attempt_count === 1 ? 'student' : 'students'}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
        <div className="flex gap-1 border-t border-line px-2 py-2 sm:px-4 lg:flex-col lg:items-start lg:px-3">
          <Button variant="quiet" size="sm" onClick={loadQuizzes}>
            Refresh list
          </Button>
          <Button variant="quiet" size="sm" onClick={() => setPwOpen(true)}>
            Change password
          </Button>
          <Button variant="quiet" size="sm" onClick={handleLogout}>
            Sign out
          </Button>
        </div>
      </aside>

      <div className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        {!currentQuiz ? (
          <div className="py-16 text-center">
            <p className="text-lg font-medium">
              {quizzes.length === 0 ? 'No quizzes yet' : 'Opening quiz…'}
            </p>
            {quizzes.length === 0 && (
              <p className="mt-1 text-muted">Create one, add questions, then share its room code.</p>
            )}
          </div>
        ) : (
          <div className="mx-auto max-w-6xl">
            <header className="flex flex-wrap items-start justify-between gap-x-10 gap-y-5">
              <div className="min-w-0">
                <Status value={currentQuiz.status} />
                <h1 className="mt-1 break-words text-3xl">{currentQuiz.title}</h1>
                <p className="mt-1 text-muted">
                  {plural(questions.length, 'question')}, {plural(currentQuiz.time_limit_minutes, 'minute')},
                  locks at {plural(currentQuiz.max_violations, 'strike')}
                </p>
              </div>
              <div>
                <p className="text-sm text-muted">Room code</p>
                <p className="font-mono text-4xl font-semibold tracking-wider">{currentQuiz.join_code}</p>
              </div>
            </header>

            <div className="mt-5 flex flex-wrap gap-2">
              {currentQuiz.status === 'live' ? (
                <Button
                  variant="danger"
                  onClick={() =>
                    setConfirm({
                      title: 'End this quiz?',
                      body: `${count('in_progress')} still writing. Their exams are submitted as they are now.`,
                      action: 'End quiz',
                      danger: true,
                      run: () => handleSetStatus('ended'),
                    })
                  }
                >
                  End quiz
                </Button>
              ) : (
                <Button onClick={() => handleSetStatus('live')}>
                  {currentQuiz.status === 'ended' ? 'Reopen quiz' : 'Start quiz'}
                </Button>
              )}
              <Button variant="outline" onClick={() => setQrOpen(true)}>
                Show QR code
              </Button>
              <Button variant="outline" onClick={handleExportCsv}>
                Export results
              </Button>
              <Button
                variant="quiet"
                className="text-bad"
                onClick={() =>
                  setConfirm({
                    title: 'Delete this quiz?',
                    body: `"${currentQuiz.title}", its questions and all student results will be gone for good.`,
                    action: 'Delete quiz',
                    danger: true,
                    run: () => handleDeleteQuiz(currentQuiz.id),
                  })
                }
              >
                Delete quiz
              </Button>
            </div>

            <div role="tablist" className="mt-8 flex gap-6 border-b border-line">
              {(
                [
                  ['proctor', 'Students'],
                  ['questions', 'Questions'],
                  ['analytics', 'Analysis'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === key}
                  onClick={() => setActiveTab(key)}
                  className={cn(
                    '-mb-px h-11 border-b-2 font-medium',
                    activeTab === key
                      ? 'border-ink text-fg'
                      : 'border-transparent text-muted hover:text-fg'
                  )}
                >
                  {label}
                </button>
              ))}
            </div>

            {activeTab === 'proctor' && (
              <div className="mt-6 grid gap-x-8 gap-y-10 xl:grid-cols-[minmax(0,1fr)_220px]">
                <section className="min-w-0">
                  {!monitor ? (
                    <p className="py-10 text-muted">Loading students…</p>
                  ) : attempts.length === 0 ? (
                    <div className="py-10">
                      <p className="text-lg font-medium">Nobody has joined yet</p>
                      <p className="mt-1 text-muted">
                        {currentQuiz.status === 'live'
                          ? `Share the code ${currentQuiz.join_code}, or show the QR code on the projector.`
                          : 'Start the quiz so students can join with the room code.'}
                      </p>
                    </div>
                  ) : (
                    <>
                      <p className="text-lg">
                        <strong className="font-semibold">{count('in_progress')} writing</strong>,{' '}
                        {count('submitted')} submitted, {count('locked')} locked
                      </p>
                      <p className="mt-0.5 text-sm text-muted">
                        Class risk {monitor.class_risk_score ?? 0} out of 100. {plural(strikeTotal, 'strike')}{' '}
                        in all, {monitor.violation_rate ?? 0} per student. Riskiest first, updates every 2
                        seconds.
                      </p>

                      <table className="mt-5 w-full text-left text-sm max-md:block">
                        <thead className="border-b border-muted/50 text-muted max-md:hidden">
                          <tr>
                            {['Student', 'Status', 'Risk', 'Answered', 'Strikes', 'Score'].map((h) => (
                              <th key={h} scope="col" className="pb-2 pr-3 font-medium">
                                {h}
                              </th>
                            ))}
                            <th scope="col">
                              <span className="sr-only">Actions</span>
                            </th>
                          </tr>
                        </thead>
                        <tbody className="max-md:block">
                          {attempts.map((a) => {
                            const risk = a.risk_score ?? 0;
                            return (
                              <tr
                                key={a.id}
                                className="border-b border-line max-md:flex max-md:flex-wrap max-md:items-center max-md:gap-x-4 max-md:gap-y-1 max-md:py-3"
                              >
                                <td className="py-2.5 pr-3 max-md:w-full max-md:p-0">
                                  <div className="flex items-center gap-3">
                                    {a.avatar_data && (
                                      <img
                                        src={a.avatar_data}
                                        alt=""
                                        className="h-9 w-9 shrink-0 rounded object-cover"
                                      />
                                    )}
                                    <div className="min-w-0">
                                      <p className="break-words text-base font-medium">{a.student_name}</p>
                                      <p className="break-words text-muted">
                                        {a.roll_no
                                          ? `Roll ${a.roll_no}, Div ${a.division}, Batch ${a.batch}`
                                          : a.student_id}
                                      </p>
                                    </div>
                                  </div>
                                </td>
                                <td className="py-2.5 pr-3 max-md:p-0">
                                  <Status
                                    value={
                                      a.status === 'in_progress'
                                        ? a.is_online
                                          ? 'writing'
                                          : 'idle'
                                        : a.status
                                    }
                                  />
                                </td>
                                <td className="py-2.5 pr-3 max-md:p-0">
                                  <button
                                    type="button"
                                    onClick={() => setTimelineAttemptId(a.id)}
                                    title="Show what happened"
                                    className={cn(
                                      'min-h-8 whitespace-nowrap underline decoration-muted/50 underline-offset-4 hover:decoration-current max-md:min-h-11',
                                      riskColor(risk)
                                    )}
                                  >
                                    {risk} {(a.risk_tier || 'Clean').replace(' Risk', '')}
                                  </button>
                                </td>
                                <td className="py-2.5 pr-3 tabular-nums max-md:p-0">
                                  {a.answered_count ?? 0}/{a.total_questions ?? 0}
                                  <span className="md:hidden"> answered</span>
                                </td>
                                <td className="py-2.5 pr-3 tabular-nums max-md:p-0">
                                  {a.violation_count}/{currentQuiz.max_violations}
                                  <span className="md:hidden"> strikes</span>
                                </td>
                                <td className="py-2.5 pr-3 tabular-nums max-md:p-0">
                                  {a.score ?? 0}/{a.max_score}
                                  <span className="md:hidden"> marks</span>
                                </td>
                                <td className="py-2 max-md:w-full max-md:p-0">
                                  <div
                                    className={cn(
                                      'flex justify-end max-md:justify-start max-md:gap-1 md:-mr-2.5',
                                      a.status !== 'locked' && 'max-md:-ml-3'
                                    )}
                                  >
                                    {a.status === 'locked' && (
                                      <Button
                                        size="sm"
                                        onClick={() => handleAttemptAction(a.id, 'unlock')}
                                      >
                                        Unlock
                                      </Button>
                                    )}
                                    {a.status === 'in_progress' && (
                                      <>
                                        <Button
                                          size="sm"
                                          variant="quiet"
                                          onClick={() => handleAttemptAction(a.id, 'lock')}
                                        >
                                          Lock
                                        </Button>
                                        <Button
                                          size="sm"
                                          variant="quiet"
                                          onClick={() =>
                                            setConfirm({
                                              title: `Submit for ${a.student_name}?`,
                                              body: 'Their exam ends now with the answers saved so far.',
                                              action: 'Submit exam',
                                              run: () => handleAttemptAction(a.id, 'force_submit'),
                                            })
                                          }
                                        >
                                          Submit
                                        </Button>
                                      </>
                                    )}
                                    <Button
                                      size="sm"
                                      variant="quiet"
                                      onClick={() =>
                                        setConfirm({
                                          title: `Delete ${a.student_name}'s attempt?`,
                                          body: 'Their answers and strikes are removed, and they can take the quiz again.',
                                          action: 'Delete attempt',
                                          danger: true,
                                          run: () => handleDeleteAttempt(a.id, a.student_name),
                                        })
                                      }
                                    >
                                      Delete
                                    </Button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </>
                  )}
                </section>

                {violations.length > 0 && (
                  <section>
                    <h2 className="text-lg">Latest strikes</h2>
                    <ol className="mt-3 max-h-[560px] overflow-y-auto border-t border-line text-sm">
                      {violations.map((v) => (
                        <li key={v.id} className="border-b border-line py-2.5">
                          <p className="flex justify-between gap-3">
                            <span className="min-w-0 break-words font-medium">{v.student_name}</span>
                            <time className="shrink-0 text-muted">{clock(v.created_at)}</time>
                          </p>
                          <p className="text-muted" title={v.details}>
                            {eventLabel(v.event_type)}
                          </p>
                        </li>
                      ))}
                    </ol>
                  </section>
                )}
              </div>
            )}

            {activeTab === 'questions' && (
              <div className="mt-6 grid gap-x-12 gap-y-12 lg:grid-cols-2">
                <div className="min-w-0 space-y-10">
                  <section>
                    <h2 className="text-xl">Add a question</h2>
                    <form onSubmit={handleAddQuestion} className="mt-4 space-y-4">
                      <Field label="Question">
                        <Textarea
                          rows={3}
                          value={qPrompt}
                          onChange={(e) => setQPrompt(e.target.value)}
                          required
                        />
                      </Field>
                      <fieldset>
                        <legend className="mb-1.5 text-sm font-medium">
                          Options. Fill the bubble of the correct one.
                        </legend>
                        <div className="space-y-2">
                          {opts.map((opt, i) => (
                            <div key={i} className="flex items-center gap-2">
                              <label className="relative grid h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-full has-[:focus-visible]:outline has-[:focus-visible]:outline-2">
                                <input
                                  type="radio"
                                  name="correct"
                                  checked={qCorrect === i}
                                  onChange={() => setQCorrect(i)}
                                  aria-label={`Option ${LETTERS[i]} is correct`}
                                  className="sr-only"
                                />
                                <Bubble letter={LETTERS[i]} filled={qCorrect === i} />
                              </label>
                              <Input
                                aria-label={`Option ${LETTERS[i]}`}
                                value={opt}
                                onChange={(e) =>
                                  setOpts(opts.map((o, j) => (j === i ? e.target.value : o)))
                                }
                                required
                              />
                            </div>
                          ))}
                        </div>
                      </fieldset>
                      <div className="grid grid-cols-[6rem_1fr] items-end gap-3">
                        <Field label="Marks">
                          <Input
                            type="number"
                            min={1}
                            value={qPoints}
                            onChange={(e) => setQPoints(Number(e.target.value))}
                          />
                        </Field>
                        <Field label="Explanation, shown after the exam">
                          <Input value={qExp} onChange={(e) => setQExp(e.target.value)} />
                        </Field>
                      </div>
                      <Button type="submit">Add question</Button>
                    </form>

                    {qPrompt.trim() && (
                      <div className="mt-6 rounded border border-line bg-surface p-5">
                        <p className="text-sm text-muted">
                          What students will see, {plural(qPoints, 'mark')}
                        </p>
                        <p className="mt-2 whitespace-pre-wrap break-words text-lg font-medium">
                          {qPrompt}
                        </p>
                        <ul className="mt-4 space-y-2">
                          {opts.map((opt, i) => (
                            <li key={i} className="flex items-center gap-3">
                              <Bubble letter={LETTERS[i]} filled={false} />
                              <span className="min-w-0 break-words">{opt}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </section>

                  <section>
                    <h2 className="text-xl">Import from a file</h2>
                    <p className="mt-1 text-sm text-muted">
                      Excel or CSV with the columns Question, Option A, Option B, Option C, Option D,
                      Correct, Points. Word works with the same table, or numbered questions with A) to
                      D) and a line like &quot;Answer: A&quot;.
                    </p>
                    <div className="mt-3 flex flex-wrap items-center gap-3">
                      {selectedFile ? (
                        <>
                          <span className="min-w-0 break-all text-sm">{selectedFile.name}</span>
                          <Button onClick={handleFileUpload}>Import</Button>
                          <Button variant="quiet" onClick={() => setSelectedFile(null)}>
                            Remove
                          </Button>
                        </>
                      ) : (
                        <input
                          type="file"
                          aria-label="Question file"
                          accept=".docx,.xlsx,.csv"
                          onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                          className="min-w-0 max-w-full text-sm file:mr-3 file:h-11 file:cursor-pointer file:rounded file:border file:border-solid file:border-line file:bg-surface file:px-4 file:font-medium"
                        />
                      )}
                    </div>

                    <details className="mt-5">
                      <summary className="cursor-pointer text-sm font-medium">Paste JSON instead</summary>
                      <Textarea
                        rows={5}
                        aria-label="Questions as JSON"
                        value={bulkJson}
                        onChange={(e) => setBulkJson(e.target.value)}
                        placeholder='[{"prompt":"2+2=?","options":["3","4","5","6"],"correct_index":1,"points":10}]'
                        className="mt-3 font-mono"
                      />
                      <Button variant="outline" className="mt-2" onClick={handleBulkJson}>
                        Import JSON
                      </Button>
                    </details>
                  </section>
                </div>

                <section className="min-w-0">
                  <h2 className="text-xl">{plural(questions.length, 'question')} in this quiz</h2>
                  {questions.length === 0 ? (
                    <p className="mt-3 text-muted">
                      Nothing here yet. Write the first one or import a file.
                    </p>
                  ) : (
                    <ol className="mt-4 border-t border-line">
                      {questions.map((q, idx) => (
                        <li key={q.id} className="flex gap-3 border-b border-line py-4">
                          <span className="w-6 shrink-0 text-right font-mono font-medium text-muted">
                            {idx + 1}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="whitespace-pre-wrap break-words font-medium">{q.prompt}</p>
                            <ul className="mt-2 space-y-1.5 text-sm">
                              {q.options.map((o, i) => (
                                <li key={i} className="flex items-center gap-2.5">
                                  <Bubble
                                    letter={LETTERS[i]}
                                    filled={i === q.correct_index}
                                    className="h-6 w-6 text-xs"
                                  />
                                  <span className="min-w-0 break-words">
                                    {o}
                                    {i === q.correct_index && <span className="sr-only"> (correct)</span>}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          </div>
                          <div className="flex shrink-0 flex-col items-end justify-between text-sm text-muted">
                            {plural(q.points, 'mark')}
                            <Button
                              size="sm"
                              variant="quiet"
                              onClick={() =>
                                setConfirm({
                                  title: `Delete question ${idx + 1}?`,
                                  body: 'Any answers students gave to it are removed too.',
                                  action: 'Delete question',
                                  danger: true,
                                  run: () => handleDeleteQuestion(q.id),
                                })
                              }
                            >
                              Delete
                            </Button>
                          </div>
                        </li>
                      ))}
                    </ol>
                  )}
                </section>
              </div>
            )}

            {activeTab === 'analytics' && (
              <section className="mt-6 max-w-4xl">
                <h2 className="text-xl">How each question went</h2>
                {(monitor?.question_stats ?? []).length === 0 && (
                  <p className="mt-3 text-muted">Add questions first, then results show up here.</p>
                )}
                <ol className="mt-4 border-t border-line">
                  {(monitor?.question_stats ?? []).map((s, idx) => {
                    const pct = s.total_answers
                      ? Math.round((s.correct_answers / s.total_answers) * 100)
                      : 0;
                    return (
                      <li key={s.id} className="flex gap-4 border-b border-line py-5">
                        <span className="w-6 shrink-0 text-right font-mono font-medium text-muted">
                          {idx + 1}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="whitespace-pre-wrap break-words font-medium">{s.prompt}</p>
                          {s.total_answers === 0 ? (
                            <p className="mt-1 text-sm text-muted">No answers yet</p>
                          ) : (
                            <>
                              <div className="mt-3 h-2 max-w-md bg-line">
                                <div className="h-full bg-ink" style={{ width: `${pct}%` }} />
                              </div>
                              <p className="mt-2 text-sm">
                                {pct}% correct ({s.correct_answers} of {s.total_answers}). {s.difficulty},{' '}
                                {s.avg_answer_seconds ?? 0} s on average.
                              </p>
                              <details className="mt-2 text-sm">
                                <summary className="cursor-pointer text-muted">Who got it right</summary>
                                <dl className="mt-2 space-y-2">
                                  {(
                                    [
                                      ['Correct', s.correct_students, 'text-good'],
                                      ['Wrong', s.wrong_students, 'text-bad'],
                                    ] as const
                                  ).map(([label, students, color]) => (
                                    <div key={label}>
                                      <dt className={cn('font-medium', color)}>{label}</dt>
                                      <dd className="break-words">
                                        {students
                                          .map((st) => `${st.student_name} (${st.roll_no || st.student_id})`)
                                          .join(', ') || 'Nobody'}
                                      </dd>
                                    </div>
                                  ))}
                                </dl>
                              </details>
                            </>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </section>
            )}
          </div>
        )}
      </div>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="New quiz">
        <form onSubmit={handleCreateQuiz} className="space-y-4">
          <Field label="Title">
            <Input
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              required
              maxLength={200}
              placeholder="DBMS unit test 2"
            />
          </Field>
          <Field label="Description (optional)">
            <Input value={newDesc} onChange={(e) => setNewDesc(e.target.value)} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Time in minutes">
              <Input
                type="number"
                min={1}
                max={1440}
                value={newTime}
                onChange={(e) => setNewTime(Number(e.target.value))}
                required
              />
            </Field>
            <Field label="Strikes to lock">
              <Input
                type="number"
                min={1}
                max={10}
                value={newStrikes}
                onChange={(e) => setNewStrikes(Number(e.target.value))}
                required
              />
            </Field>
          </div>
          <div>
            {(
              [
                ['Shuffle questions for each student', newShuffleQ, setNewShuffleQ],
                ['Shuffle options for each student', newShuffleO, setNewShuffleO],
              ] as const
            ).map(([label, checked, set]) => (
              <label key={label} className="flex min-h-11 items-center gap-3">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={(e) => set(e.target.checked)}
                  className="h-5 w-5 accent-ink"
                />
                {label}
              </label>
            ))}
          </div>
          <Button type="submit" size="lg" className="w-full">
            Create quiz
          </Button>
        </form>
      </Modal>

      <Modal open={pwOpen} onClose={() => setPwOpen(false)} title="Change password">
        <form onSubmit={handleChangePassword} className="space-y-4">
          {(
            [
              ['Current password or PIN', curPw, setCurPw, undefined, 'current-password'],
              ['New password (3 characters or more)', newPw, setNewPw, 3, 'new-password'],
              ['New password again', confPw, setConfPw, 3, 'new-password'],
            ] as const
          ).map(([label, value, set, minLength, autoComplete]) => (
            <Field key={label} label={label}>
              <Input
                type="password"
                value={value}
                onChange={(e) => set(e.target.value)}
                minLength={minLength}
                autoComplete={autoComplete}
                required
              />
            </Field>
          ))}
          <Button type="submit" size="lg" className="w-full">
            Change password
          </Button>
        </form>
      </Modal>

      <Modal
        open={!!timelineAttempt}
        onClose={() => setTimelineAttemptId(null)}
        title={timelineAttempt?.student_name ?? 'Student'}
        className="max-w-lg"
      >
        {timelineAttempt && (
          <>
            <p className={cn('text-lg', riskColor(timelineAttempt.risk_score ?? 0))}>
              Risk {timelineAttempt.risk_score ?? 0} out of 100, {timelineAttempt.risk_tier || 'Clean'}
            </p>
            <p className="text-sm text-muted">{timelineAttempt.student_id}</p>
            {(timelineAttempt.violation_timeline ?? []).length === 0 ? (
              <p className="mt-5">No strikes so far.</p>
            ) : (
              <ol className="mt-5 max-h-[50dvh] overflow-y-auto border-t border-line">
                {timelineAttempt.violation_timeline?.map((v) => (
                  <li
                    key={v.id}
                    className="grid grid-cols-[auto_1fr_auto] gap-x-4 border-b border-line py-3"
                  >
                    <time className="text-sm leading-6 text-muted">{clock(v.created_at)}</time>
                    <div className="min-w-0">
                      <p className="font-medium">{eventLabel(v.event_type)}</p>
                      <p className="break-words text-sm text-muted">{v.details}</p>
                    </div>
                    <span className="text-sm leading-6 text-muted">+{v.weight ?? 15} risk</span>
                  </li>
                ))}
              </ol>
            )}
          </>
        )}
      </Modal>

      <Modal open={qrOpen} onClose={() => setQrOpen(false)} title="Scan to join">
        <div className="text-center">
          <div
            className="mx-auto w-fit bg-white"
            dangerouslySetInnerHTML={{ __html: generateQrSvg(joinUrl, 260) }}
          />
          <p className="mt-4 text-muted">or enter the room code</p>
          <p className="font-mono text-5xl font-semibold tracking-wider">{currentQuiz?.join_code}</p>
          <p className="mt-4 select-all break-all text-sm">{joinUrl}</p>
          <Button variant="outline" className="mt-4" onClick={copyJoinLink}>
            Copy join link
          </Button>
        </div>
      </Modal>

      <ConfirmModal
        open={!!confirm}
        title={confirm?.title ?? ''}
        body={confirm?.body}
        action={confirm?.action ?? ''}
        danger={confirm?.danger}
        onConfirm={() => confirm?.run()}
        onClose={() => setConfirm(null)}
      />
    </div>
  );
};
