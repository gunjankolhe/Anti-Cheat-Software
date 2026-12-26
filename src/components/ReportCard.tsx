import React from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Clock,
  Download,
  Gauge,
  Lock,
  ShieldCheck,
  Target,
  Timer,
  XCircle,
  Zap,
} from 'lucide-react';
import { Badge, Button, Card } from '@/components/ui/primitives';
import { cn } from '@/lib/utils';
import type { AttemptInfo, Question, Quiz, ReportCardData } from '@/types';

function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  if (m === 0) return `${rem}s`;
  return `${m}m ${String(rem).padStart(2, '0')}s`;
}

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Opens a clean, print-ready white-paper Report Card in a hidden iframe and triggers
 * the browser's Save as PDF dialog. Works identically in Dark & Light modes with zero dependencies.
 */
export function downloadReportCardPdf(
  attempt: AttemptInfo,
  quiz: Quiz,
  questions: Question[],
  report: ReportCardData
): void {
  const rowsHtml = questions
    .map((q, idx) => {
      const selected =
        q.selected_index !== null && q.selected_index !== undefined
          ? q.options[q.selected_index]
          : 'Unanswered';
      const correct = q.correct_index !== undefined ? q.options[q.correct_index] : '';
      const statusLabel = q.selected_index === null || q.selected_index === undefined
        ? 'SKIPPED'
        : q.is_correct
        ? 'CORRECT'
        : 'WRONG';
      const statusColor = q.is_correct
        ? '#24361D'
        : q.selected_index === null || q.selected_index === undefined
        ? '#6E5A4B'
        : '#9E3E36';
      const statusBg = q.is_correct
        ? '#E3EBDC'
        : q.selected_index === null || q.selected_index === undefined
        ? '#F2EAE1'
        : '#F6DDD9';
      return `
        <div class="q-item" style="border-left: 4px solid ${statusColor};">
          <div class="q-head">
            <span class="q-title">Q${idx + 1}. ${escapeHtml(q.prompt)}</span>
            <span class="q-badge" style="color:${statusColor};background:${statusBg};">${statusLabel}</span>
          </div>
          <div class="q-meta">
            <span><strong>Your Answer:</strong> ${escapeHtml(selected)}</span>
            ${!q.is_correct && correct ? `<span><strong>Correct Answer:</strong> ${escapeHtml(correct)}</span>` : ''}
            <span><strong>Time:</strong> ${q.response_seconds ?? 0}s</span>
            <span><strong>Points:</strong> ${q.is_correct ? q.points : 0}/${q.points}</span>
          </div>
          ${q.explanation ? `<div class="q-exp"><strong>Explanation:</strong> ${escapeHtml(q.explanation)}</div>` : ''}
        </div>
      `;
    })
    .join('');

  const violationsHtml =
    report.violations && report.violations.length > 0
      ? report.violations
          .map(
            (v, i) => `
          <tr>
            <td>${i + 1}</td>
            <td><strong>${escapeHtml(v.event_type)}</strong></td>
            <td>${escapeHtml(v.details)}</td>
            <td>+${v.weight ?? 15}</td>
            <td>${escapeHtml(new Date(v.created_at).toLocaleTimeString())}</td>
          </tr>
        `
          )
          .join('')
      : '';

  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>ProctorPlus Report Card - ${escapeHtml(attempt.student_name)} (${escapeHtml(quiz.join_code)})</title>
  <style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
      color: #2E2118;
      background: #FFFFFF;
      margin: 0;
      padding: 0;
      font-size: 12px;
      line-height: 1.45;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2px solid #6F4529;
      padding-bottom: 12px;
      margin-bottom: 16px;
    }
    .brand { font-size: 20px; font-weight: 800; color: #2E2118; letter-spacing: -0.02em; }
    .brand span { color: #6F4529; }
    .sub { font-size: 10px; color: #6E5A4B; letter-spacing: 0.12em; text-transform: uppercase; font-weight: 700; }
    .doc-title { text-align: right; }
    .doc-title h1 { margin: 0; font-size: 16px; color: #6F4529; }
    .doc-title div { font-size: 10px; color: #6E5A4B; }
    .meta-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 6px 18px;
      background: #FAF5F0;
      border: 1px solid #D6C7B9;
      border-radius: 8px;
      padding: 10px 14px;
      margin-bottom: 14px;
      font-size: 11px;
    }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 10px;
      margin-bottom: 14px;
    }
    .kpi {
      border: 1px solid #D6C7B9;
      border-radius: 8px;
      padding: 10px;
      text-align: center;
      background: #FFFDF9;
    }
    .kpi .label { font-size: 9px; text-transform: uppercase; letter-spacing: 0.08em; color: #6E5A4B; font-weight: 700; }
    .kpi .value { font-size: 18px; font-weight: 800; color: #2E2118; margin-top: 2px; }
    .kpi .note { font-size: 9px; color: #6E5A4B; margin-top: 2px; }
    h2 {
      font-size: 13px;
      margin: 16px 0 8px;
      color: #6F4529;
      border-bottom: 1px solid #E5D9CD;
      padding-bottom: 4px;
      text-transform: uppercase;
      letter-spacing: 0.06em;
    }
    .speed-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 8px;
      margin-bottom: 10px;
    }
    .speed-box {
      border: 1px solid #E5D9CD;
      border-radius: 6px;
      padding: 8px;
      background: #FAF5F0;
      font-size: 11px;
    }
    .speed-box strong { display: block; font-size: 14px; color: #2E2118; margin-top: 2px; }
    .q-item {
      border: 1px solid #E5D9CD;
      border-radius: 6px;
      padding: 8px 10px;
      margin-bottom: 8px;
      page-break-inside: avoid;
      background: #FFFFFF;
    }
    .q-head { display: flex; justify-content: space-between; gap: 10px; margin-bottom: 4px; }
    .q-title { font-weight: 700; font-size: 11.5px; }
    .q-badge {
      font-size: 9px;
      font-weight: 800;
      padding: 2px 6px;
      border-radius: 99px;
      white-space: nowrap;
      height: fit-content;
    }
    .q-meta { display: flex; flex-wrap: wrap; gap: 6px 14px; font-size: 10.5px; color: #4A3A2E; }
    .q-exp { margin-top: 4px; font-size: 10px; color: #6E5A4B; background: #FAF5F0; padding: 4px 6px; border-radius: 4px; }
    table { width: 100%; border-collapse: collapse; font-size: 10.5px; margin-top: 6px; }
    th, td { border: 1px solid #D6C7B9; padding: 5px 7px; text-align: left; }
    th { background: #6F4529; color: #FAF5F0; font-size: 9.5px; text-transform: uppercase; }
    .footer {
      margin-top: 18px;
      padding-top: 8px;
      border-top: 1px solid #D6C7B9;
      display: flex;
      justify-content: space-between;
      font-size: 9.5px;
      color: #6E5A4B;
    }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">Proctor<span>Plus</span></div>
      <div class="sub">Official Assessment Report Card</div>
    </div>
    <div class="doc-title">
      <h1>${escapeHtml(quiz.title)}</h1>
      <div>Room Code: <strong>${escapeHtml(quiz.join_code)}</strong> · Generated ${escapeHtml(new Date(report.generated_at).toLocaleString())}</div>
    </div>
  </div>

  <div class="meta-grid">
    <div><strong>Student Name:</strong> ${escapeHtml(attempt.student_name)}</div>
    <div><strong>Student ID:</strong> ${escapeHtml(attempt.student_id)}</div>
    <div><strong>Division / Batch / Roll:</strong> ${escapeHtml(attempt.division || '-')} / ${escapeHtml(attempt.batch || '-')} / ${escapeHtml(attempt.roll_no || '-')}</div>
    <div><strong>Attempt Status:</strong> ${escapeHtml(attempt.status.toUpperCase())} · <strong>Rank:</strong> #${report.rank} of ${report.total_students}</div>
  </div>

  <div class="kpi-grid">
    <div class="kpi">
      <div class="label">Final Score</div>
      <div class="value">${report.score}/${report.max_score}</div>
      <div class="note">Class Avg: ${report.class_avg_score}</div>
    </div>
    <div class="kpi">
      <div class="label">Accuracy</div>
      <div class="value">${report.accuracy_pct}%</div>
      <div class="note">Class Avg: ${report.class_avg_accuracy}%</div>
    </div>
    <div class="kpi">
      <div class="label">Correct / Wrong</div>
      <div class="value">${report.correct_count} / ${report.wrong_count}</div>
      <div class="note">${report.unanswered_count} skipped of ${report.total_questions}</div>
    </div>
    <div class="kpi">
      <div class="label">Integrity Risk</div>
      <div class="value">${report.risk_score}/100</div>
      <div class="note">${escapeHtml(report.risk_tier)} (${report.violation_count} alerts)</div>
    </div>
  </div>

  <h2>Speed &amp; Time Analysis</h2>
  <div class="speed-grid">
    <div class="speed-box">Total Time Taken<strong>${escapeHtml(formatDuration(report.elapsed_seconds))}</strong></div>
    <div class="speed-box">Avg Time / Question<strong>${report.avg_seconds_per_question}s</strong></div>
    <div class="speed-box">Answering Speed<strong>${report.questions_per_minute} Q/min</strong></div>
    <div class="speed-box">Fastest / Slowest<strong>${report.fastest_question_seconds}s / ${report.slowest_question_seconds}s</strong></div>
  </div>

  <h2>Question-by-Question Review</h2>
  ${rowsHtml}

  ${
    violationsHtml
      ? `<h2>Proctoring Integrity Log (${report.violation_count})</h2>
         <table>
           <thead><tr><th>#</th><th>Event</th><th>Details</th><th>Risk</th><th>Time</th></tr></thead>
           <tbody>${violationsHtml}</tbody>
         </table>`
      : `<h2>Proctoring Integrity Log</h2><p style="font-size:11px;color:#24361D;background:#E3EBDC;padding:8px 10px;border-radius:6px;">Clean Attempt — Zero anti-cheat violations recorded.</p>`
  }

  <div class="footer">
    <span>ProctorPlus · Smart Anti-Cheat Quiz Platform</span>
    <span>Verified Digital Report Card</span>
  </div>
</body>
</html>`;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!doc || !iframe.contentWindow) {
    document.body.removeChild(iframe);
    return;
  }
  doc.open();
  doc.write(html);
  doc.close();

  window.setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      window.setTimeout(() => {
        if (document.body.contains(iframe)) {
          document.body.removeChild(iframe);
        }
      }, 1500);
    }
  }, 250);
}

interface ReportCardViewProps {
  attempt: AttemptInfo;
  quiz: Quiz;
  questions: Question[];
  report: ReportCardData;
  onDownloadPdf?: () => void;
  compact?: boolean;
}

export const ReportCardView: React.FC<ReportCardViewProps> = ({
  attempt,
  quiz,
  questions,
  report,
  onDownloadPdf,
  compact = false,
}) => {
  const handleDownload = () => {
    if (onDownloadPdf) onDownloadPdf();
    else downloadReportCardPdf(attempt, quiz, questions, report);
  };

  const riskVariant =
    report.risk_score >= 65
      ? 'danger'
      : report.risk_score >= 30
      ? 'draft'
      : 'live';

  const accuracyColor =
    report.accuracy_pct >= 75
      ? 'bg-success'
      : report.accuracy_pct >= 45
      ? 'bg-warning'
      : 'bg-error';

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-hairline pb-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            {attempt.status === 'locked' ? (
              <Badge variant="danger">
                <Lock className="h-3 w-3" /> Locked
              </Badge>
            ) : report.violation_count === 0 ? (
              <Badge variant="live">
                <ShieldCheck className="h-3 w-3" /> Clean Attempt
              </Badge>
            ) : (
              <Badge variant="draft">
                <AlertTriangle className="h-3 w-3" /> {report.violation_count} Violation(s)
              </Badge>
            )}
            <Badge variant="info">
              <Award className="h-3 w-3" /> Rank #{report.rank}/{report.total_students}
            </Badge>
          </div>
          <h2 className={cn('font-display font-extrabold text-fg', compact ? 'text-xl' : 'text-2xl')}>
            {quiz.title}
          </h2>
          <p className="font-mono text-xs text-muted">
            {attempt.student_name} · {attempt.student_id} · Code {quiz.join_code}
          </p>
        </div>

        <Button onClick={handleDownload} size={compact ? 'sm' : 'md'}>
          <Download className="h-4 w-4" />
          Download PDF
        </Button>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card className="p-3.5 text-center">
          <span className="block text-[10px] font-bold uppercase tracking-wider text-muted">
            Final Score
          </span>
          <span className="mt-0.5 block font-mono text-xl font-extrabold text-fg">
            {report.score}/{report.max_score}
          </span>
          <span className="text-[10px] text-muted">Class avg {report.class_avg_score}</span>
        </Card>
        <Card className="p-3.5 text-center">
          <span className="block text-[10px] font-bold uppercase tracking-wider text-muted">
            Accuracy
          </span>
          <span className="mt-0.5 block font-mono text-xl font-extrabold text-primary">
            {report.accuracy_pct}%
          </span>
          <span className="text-[10px] text-muted">Class avg {report.class_avg_accuracy}%</span>
        </Card>
        <Card className="p-3.5 text-center">
          <span className="block text-[10px] font-bold uppercase tracking-wider text-muted">
            Correct / Wrong
          </span>
          <span className="mt-0.5 block font-mono text-xl font-extrabold text-fg">
            <span className="text-success">{report.correct_count}</span>
            <span className="mx-1 text-muted">/</span>
            <span className="text-error">{report.wrong_count}</span>
          </span>
          <span className="text-[10px] text-muted">{report.unanswered_count} skipped</span>
        </Card>
        <Card className="p-3.5 text-center">
          <span className="block text-[10px] font-bold uppercase tracking-wider text-muted">
            Integrity Risk
          </span>
          <span className="mt-0.5 block font-mono text-xl font-extrabold text-fg">
            {report.risk_score}/100
          </span>
          <Badge variant={riskVariant} className="mt-1">
            {report.risk_tier}
          </Badge>
        </Card>
      </div>

      {/* Accuracy Progress Bar vs Class Average */}
      <div className="rounded-xl border border-hairline bg-surface-low p-4 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="flex items-center gap-1.5 font-bold text-fg">
            <Target className="h-4 w-4 text-primary" /> Accuracy vs Class Average
          </span>
          <span className="font-mono text-[11px] text-muted">
            You: <strong className="text-fg">{report.accuracy_pct}%</strong> · Class:{' '}
            <strong className="text-fg">{report.class_avg_accuracy}%</strong>
          </span>
        </div>
        <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-surface-hover">
          <div
            className={cn('h-full rounded-full transition-all duration-300', accuracyColor)}
            style={{ width: `${Math.min(100, Math.max(2, report.accuracy_pct))}%` }}
          />
        </div>
      </div>

      {/* Speed & Pacing Analysis */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-hairline bg-surface-low p-3">
          <div className="flex items-center gap-1.5 text-[11px] text-muted">
            <Clock className="h-3.5 w-3.5 text-primary" /> Total Time
          </div>
          <div className="mt-1 font-mono text-base font-extrabold text-fg">
            {formatDuration(report.elapsed_seconds)}
          </div>
        </div>
        <div className="rounded-xl border border-hairline bg-surface-low p-3">
          <div className="flex items-center gap-1.5 text-[11px] text-muted">
            <Timer className="h-3.5 w-3.5 text-primary" /> Avg / Question
          </div>
          <div className="mt-1 font-mono text-base font-extrabold text-fg">
            {report.avg_seconds_per_question}s
          </div>
        </div>
        <div className="rounded-xl border border-hairline bg-surface-low p-3">
          <div className="flex items-center gap-1.5 text-[11px] text-muted">
            <Gauge className="h-3.5 w-3.5 text-primary" /> Speed
          </div>
          <div className="mt-1 font-mono text-base font-extrabold text-fg">
            {report.questions_per_minute} Q/m
          </div>
        </div>
        <div className="rounded-xl border border-hairline bg-surface-low p-3">
          <div className="flex items-center gap-1.5 text-[11px] text-muted">
            <Zap className="h-3.5 w-3.5 text-primary" /> Fast / Slow
          </div>
          <div className="mt-1 font-mono text-base font-extrabold text-fg">
            {report.fastest_question_seconds}s / {report.slowest_question_seconds}s
          </div>
        </div>
      </div>

      {/* Question-by-Question Review */}
      <div className="space-y-2.5">
        <h3 className="font-display text-sm font-extrabold uppercase tracking-wider text-muted">
          Question-by-Question Breakdown ({questions.length})
        </h3>
        <div className={cn('space-y-2.5', compact && 'max-h-80 overflow-y-auto pr-1')}>
          {questions.map((q, idx) => {
            const unanswered = q.selected_index === null || q.selected_index === undefined;
            const yourAns = unanswered ? 'Skipped / No answer' : q.options[q.selected_index!];
            const corrAns = q.correct_index !== undefined ? q.options[q.correct_index] : '';
            return (
              <div
                key={q.id}
                className={cn(
                  'rounded-xl border border-hairline bg-surface-low p-3.5 border-l-4',
                  q.is_correct ? 'border-l-success' : unanswered ? 'border-l-border' : 'border-l-error'
                )}
              >
                <div className="mb-1.5 flex items-start justify-between gap-2 text-sm font-bold text-fg">
                  <span>
                    Q{idx + 1}. {q.prompt}
                  </span>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className="font-mono text-[11px] text-muted">
                      {q.response_seconds ?? 0}s
                    </span>
                    {q.is_correct ? (
                      <CheckCircle2 className="h-4 w-4 text-success" />
                    ) : (
                      <XCircle className="h-4 w-4 text-error" />
                    )}
                  </div>
                </div>
                <p
                  className={cn(
                    'text-xs',
                    q.is_correct ? 'text-success' : unanswered ? 'text-muted' : 'text-error'
                  )}
                >
                  Your answer: {yourAns}
                </p>
                {!q.is_correct && corrAns && (
                  <p className="text-xs text-success">Correct answer: {corrAns}</p>
                )}
                {q.explanation && (
                  <p className="mt-1 text-xs text-muted">{q.explanation}</p>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Integrity Violations Log (if any) */}
      {report.violations.length > 0 && (
        <div className="space-y-2">
          <h3 className="font-display text-sm font-extrabold uppercase tracking-wider text-muted">
            Integrity Violations ({report.violations.length})
          </h3>
          <div className="space-y-1.5">
            {report.violations.map((v, i) => (
              <div
                key={v.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-error/40 bg-error-container px-3 py-2 text-xs text-error-text"
              >
                <span>
                  <strong>
                    #{i + 1} · {v.event_type}
                  </strong>{' '}
                  — {v.details}
                </span>
                <span className="font-mono text-[10px] opacity-85">
                  +{v.weight ?? 15} · {new Date(v.created_at).toLocaleTimeString()}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
