import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Code2,
  ExternalLink,
  Eye,
  GraduationCap,
  Lock,
  Mic,
  MonitorOff,
  QrCode,
  Shield,
  Smartphone,
  Upload,
  Users,
} from 'lucide-react';
import { Badge, Button, Card } from '@/components/ui/primitives';
import {
  CreatorCrestArtwork,
  SecuritySealArtwork,
  WorkflowBlueprintLine,
} from '@/components/TabArtwork';
import { cn } from '@/lib/utils';

export type HomeTab = 'overview' | 'how-it-works' | 'security' | 'about';

const TAB_ORDER: HomeTab[] = ['overview', 'how-it-works', 'security', 'about'];
const TAB_META: Record<HomeTab, { num: string; label: string }> = {
  overview: { num: '01', label: 'Overview' },
  'how-it-works': { num: '02', label: 'How It Works' },
  security: { num: '03', label: 'Security' },
  about: { num: '04', label: 'About' },
};

interface HomeLandingProps {
  activeTab: HomeTab;
  onTabChange: (tab: HomeTab) => void;
  onSelectRole: (role: 'student' | 'instructor') => void;
}

type SimScenario = 'clean' | 'tab' | 'phone' | 'voice';

const SCENARIOS: Record<
  SimScenario,
  {
    label: string;
    risk: number;
    tier: string;
    tierVariant: 'live' | 'draft' | 'danger';
    banner: string | null;
    countdown: string | null;
    camLabel: string;
    micLabel: string;
    log: { event: string; detail: string; weight: string };
    barColor: string;
  }
> = {
  clean: {
    label: 'Normal',
    risk: 0,
    tier: 'Clean',
    tierVariant: 'live',
    banner: null,
    countdown: null,
    camLabel: 'Face centered · OK',
    micLabel: 'Quiet room · OK',
    log: {
      event: 'SESSION_VERIFIED',
      detail: 'Single-device lock active, fullscreen enabled.',
      weight: '0 risk',
    },
    barColor: 'bg-success',
  },
  tab: {
    label: 'Tab Switch',
    risk: 30,
    tier: 'Moderate',
    tierVariant: 'draft',
    banner: 'Tab switch detected — return to the exam tab immediately.',
    countdown: 'Instant log',
    camLabel: 'Face centered · OK',
    micLabel: 'Quiet room · OK',
    log: {
      event: 'TAB_OR_APP_SWITCH',
      detail: 'Browser tab hidden or switched away from quiz.',
      weight: '+30 risk',
    },
    barColor: 'bg-warning',
  },
  phone: {
    label: 'Phone / Book',
    risk: 65,
    tier: 'High Risk',
    tierVariant: 'danger',
    banner: 'Warning: Mobile phone detected — remove it from frame.',
    countdown: 'Strike in 3s',
    camLabel: 'Object flagged · HD snapshot ready',
    micLabel: 'Quiet room · OK',
    log: {
      event: 'PHONE_DETECTED',
      detail: 'High-clarity snapshot attached for instructor review.',
      weight: '+35 risk',
    },
    barColor: 'bg-error',
  },
  voice: {
    label: 'Whispering',
    risk: 35,
    tier: 'Moderate',
    tierVariant: 'draft',
    banner: 'Warning: Lip movement & speech detected — stay silent.',
    countdown: 'Strike in 2s',
    camLabel: 'Lip movement active',
    micLabel: 'मराठी / हिंदी / EN detected',
    log: {
      event: 'VOICE_DETECTED',
      detail: 'Filtered ambient fan noise; flagged sustained speech.',
      weight: '+20 risk',
    },
    barColor: 'bg-warning',
  },
};

const STUDENT_STEPS = [
  {
    icon: QrCode,
    title: 'Join with Room Code or QR',
    desc: 'Scan your instructor’s QR code or enter the room code along with your name, division, batch, and roll number.',
  },
  {
    icon: Camera,
    title: 'Verify Camera & Mic (If Enabled)',
    desc: 'Preview your frame, choose your voice language (English, हिंदी, or मराठी), and confirm permissions before starting.',
  },
  {
    icon: MonitorOff,
    title: 'Stay Focused in Fullscreen',
    desc: 'Answer normally. If a camera or voice check triggers, a clear countdown warning lets you correct it before any strike.',
  },
  {
    icon: CheckCircle2,
    title: 'Submit & See Instant Results',
    desc: 'When you finish, immediately review your score, accuracy, and question-by-question explanations.',
  },
];

const INSTRUCTOR_STEPS = [
  {
    icon: Lock,
    title: 'Sign In to Your Personal Panel',
    desc: 'Each instructor has their own isolated username & password workspace — quizzes never collide across teachers.',
  },
  {
    icon: Upload,
    title: 'Build or Bulk-Import Questions',
    desc: 'Add questions manually or upload Word (.docx), Excel (.xlsx), CSV, or JSON. Set timers, forward-only mode, and AI camera toggle.',
  },
  {
    icon: Shield,
    title: 'Go Live & Monitor Roster',
    desc: 'Share the room code or QR. Watch active students ranked by Integrity Risk Score with sharp flagged snapshots.',
  },
  {
    icon: ClipboardCheck,
    title: 'Review Analytics & Export CSV',
    desc: 'Check difficulty, accuracy, and average answer time per question, handle unlocks/re-attempts, and export results.',
  },
];

const PROTECTIONS = [
  {
    icon: MonitorOff,
    title: 'Tab & Focus Lock',
    desc: 'Detects tab switches, backgrounding, focus loss, fullscreen exits, and split-screen resizing.',
  },
  {
    icon: Lock,
    title: 'Single-Device Binding',
    desc: 'Ties each attempt to one device fingerprint and flags duplicate logins instantly.',
  },
  {
    icon: Eye,
    title: 'Head, Pupil & Lip Tracking',
    desc: 'Runs locally in the browser to spot head turns, off-screen eye gaze, missing/extra faces, and lip movement.',
  },
  {
    icon: Smartphone,
    title: 'Phone & Book Detection',
    desc: 'Flags phones or books in frame and saves a sharp snapshot only when a violation actually triggers.',
  },
  {
    icon: Mic,
    title: 'Smart Voice Filtering',
    desc: 'Ignores fan and room hum while catching whispering or spoken words in English, Hindi, and Marathi.',
  },
  {
    icon: AlertTriangle,
    title: 'Warn-Before-Strike',
    desc: 'Gives students a visible countdown warning to fix posture or silence before any strike is recorded.',
  },
  {
    icon: Users,
    title: 'Isolated Instructor Panels',
    desc: 'Every teacher gets their own username/password console overseen by a Super Admin with automated backups.',
  },
  {
    icon: Shield,
    title: 'Argon2id & Secure Cookies',
    desc: 'Passwords use OWASP-recommended Argon2id hashing with HttpOnly session cookies and login rate limits.',
  },
];

export const HomeLanding: React.FC<HomeLandingProps> = ({
  activeTab,
  onTabChange,
  onSelectRole,
}) => {
  const [scenario, setScenario] = useState<SimScenario>('clean');
  const [guideRole, setGuideRole] = useState<'student' | 'instructor'>('student');
  const prevTabRef = React.useRef<HomeTab>(activeTab);
  const direction =
    TAB_ORDER.indexOf(activeTab) >= TAB_ORDER.indexOf(prevTabRef.current) ? 1 : -1;
  React.useEffect(() => {
    prevTabRef.current = activeTab;
  }, [activeTab]);

  const activeSim = SCENARIOS[scenario];
  const activeSteps = guideRole === 'student' ? STUDENT_STEPS : INSTRUCTOR_STEPS;
  const activeIdx = TAB_ORDER.indexOf(activeTab);

  return (
    <div className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-[1440px] flex-col justify-between gap-8 px-5 py-7 lg:px-8">
      {/* Subtle Editorial Chapter Indicator */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline/70 pb-3">
        <div className="flex items-center gap-2.5 font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-muted">
          <span className="text-primary">{TAB_META[activeTab].num}</span>
          <span>/</span>
          <span>04</span>
          <span className="mx-1 h-1 w-1 rounded-full bg-border" />
          <span className="text-fg">{TAB_META[activeTab].label}</span>
        </div>
        <div className="flex items-center gap-1.5">
          {TAB_ORDER.map((t, i) => (
            <button
              key={t}
              type="button"
              aria-label={`Switch to ${TAB_META[t].label}`}
              onClick={() => onTabChange(t)}
              className={cn(
                'h-1.5 rounded-full transition-all duration-300',
                i === activeIdx
                  ? 'w-7 bg-primary'
                  : i < activeIdx
                  ? 'w-2.5 bg-primary/45 hover:bg-primary/70'
                  : 'w-2.5 bg-border hover:bg-muted'
              )}
            />
          ))}
        </div>
      </div>

      <div className="my-auto">
      <AnimatePresence mode="wait" custom={direction}>
        {activeTab === 'overview' && (
          <motion.section
            key="overview"
            initial={{ opacity: 0, x: direction * 28, scale: 0.99 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: direction * -28, scale: 0.99 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="grid grid-cols-1 items-center gap-10 lg:grid-cols-[1.08fr_0.92fr] xl:gap-16"
          >
            <div className="space-y-6">
              <div className="inline-flex items-center gap-2.5 rounded-full border border-hairline bg-surface-card/80 px-3.5 py-1.5 backdrop-blur-md">
                <img
                  src="/proctorplus.jpg"
                  alt="ProctorPlus"
                  className="h-6 w-6 rounded-md border border-hairline object-cover"
                />
                <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-muted">
                  Zero-Install Exam Integrity
                </span>
              </div>

              <h1 className="fluid-h1 font-display font-extrabold text-fg">
                Classroom quizzes that stay{' '}
                <span className="text-primary">genuinely fair.</span>
              </h1>

              <p className="max-w-xl text-base leading-relaxed text-muted">
                Launch live quizzes in seconds on any phone or laptop. ProctorPlus combines
                browser lockdown with private, on-device AI checks, isolated instructor panels,
                and Argon2id-secured authentication — no installs, no continuous video streaming.
              </p>

              <div className="flex flex-col gap-3 pt-1 sm:flex-row">
                <Button
                  size="lg"
                  className="sm:w-auto sm:min-w-[200px]"
                  onClick={() => onSelectRole('student')}
                >
                  <GraduationCap className="h-5 w-5" />
                  Student Portal
                  <ArrowRight className="h-4 w-4" />
                </Button>
                <Button
                  size="lg"
                  variant="ghost"
                  className="sm:w-auto sm:min-w-[200px]"
                  onClick={() => onSelectRole('instructor')}
                >
                  <Shield className="h-5 w-5 text-primary" />
                  Instructor / Admin
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </div>

              <div className="grid max-w-xl grid-cols-2 gap-4 border-t border-hairline pt-6 sm:grid-cols-4">
                <div>
                  <span className="block font-mono text-xl font-extrabold text-fg">0</span>
                  <span className="text-xs text-muted">App installs</span>
                </div>
                <div>
                  <span className="block font-mono text-xl font-extrabold text-fg">3</span>
                  <span className="text-xs text-muted">EN · HI · MR voice</span>
                </div>
                <div>
                  <span className="block font-mono text-xl font-extrabold text-fg">HD</span>
                  <span className="text-xs text-muted">Flagged snapshots</span>
                </div>
                <div>
                  <span className="block font-mono text-xl font-extrabold text-fg">RBAC</span>
                  <span className="text-xs text-muted">Admin &amp; teachers</span>
                </div>
              </div>
            </div>

            {/* Interactive Live Risk Preview */}
            <Card className="glass-panel space-y-5 p-6 sm:p-7">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline pb-3.5">
                <div>
                  <span className="block font-display text-base font-extrabold text-fg">
                    Try the Live Risk Preview
                  </span>
                  <span className="block text-xs text-muted">
                    Tap a scenario to see how ProctorPlus responds
                  </span>
                </div>
                <Badge variant={activeSim.tierVariant}>
                  {activeSim.risk}/100 · {activeSim.tier}
                </Badge>
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {(Object.keys(SCENARIOS) as SimScenario[]).map((key) => {
                  const selected = scenario === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setScenario(key)}
                      className={cn(
                        'rounded-xl border px-3 py-2 text-xs font-bold transition-colors',
                        selected
                          ? 'border-primary bg-primary text-primary-fg'
                          : 'border-hairline bg-surface-low text-muted hover:bg-surface-hover hover:text-fg'
                      )}
                    >
                      {SCENARIOS[key].label}
                    </button>
                  );
                })}
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between font-mono text-xs text-muted">
                  <span>Integrity Risk Meter</span>
                  <span className="font-bold text-fg">{activeSim.risk}%</span>
                </div>
                <div className="h-3 w-full overflow-hidden rounded-full bg-surface-low">
                  <motion.div
                    className={cn('h-full rounded-full transition-colors duration-300', activeSim.barColor)}
                    initial={false}
                    animate={{ width: `${Math.max(4, activeSim.risk)}%` }}
                    transition={{ type: 'spring', stiffness: 260, damping: 24 }}
                  />
                </div>
              </div>

              <div className="min-h-[52px]">
                <AnimatePresence mode="wait">
                  {activeSim.banner ? (
                    <motion.div
                      key={scenario}
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 4 }}
                      transition={{ duration: 0.14 }}
                      className={cn(
                        'flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-3 text-xs font-bold',
                        activeSim.tierVariant === 'danger'
                          ? 'border-error/50 bg-error-container text-error-text'
                          : 'border-warning/50 bg-warning-container text-warning-text'
                      )}
                    >
                      <span className="flex items-center gap-2">
                        <AlertTriangle className="h-4 w-4 shrink-0" />
                        {activeSim.banner}
                      </span>
                      <span className="rounded bg-surface-card/80 px-2 py-0.5 font-mono text-[11px] text-fg">
                        {activeSim.countdown}
                      </span>
                    </motion.div>
                  ) : (
                    <motion.div
                      key="clean-banner"
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 4 }}
                      transition={{ duration: 0.14 }}
                      className="flex items-center gap-2 rounded-xl border border-success/40 bg-success-container px-4 py-3 text-xs font-bold text-success-text"
                    >
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      All clear — no warnings or strikes active.
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div className="flex items-center gap-2 rounded-xl border border-hairline bg-surface-low px-3.5 py-2.5 text-xs">
                  <Camera className="h-4 w-4 shrink-0 text-primary" />
                  <span className="truncate text-fg">{activeSim.camLabel}</span>
                </div>
                <div className="flex items-center gap-2 rounded-xl border border-hairline bg-surface-low px-3.5 py-2.5 text-xs">
                  <Mic className="h-4 w-4 shrink-0 text-primary" />
                  <span className="truncate text-fg">{activeSim.micLabel}</span>
                </div>
              </div>

              <div className="rounded-xl border border-hairline bg-surface-low p-3.5 font-mono text-xs">
                <div className="flex items-center justify-between text-fg">
                  <span className="font-bold">{activeSim.log.event}</span>
                  <span className="text-primary">{activeSim.log.weight}</span>
                </div>
                <p className="mt-1 font-sans text-xs text-muted">{activeSim.log.detail}</p>
              </div>
            </Card>
          </motion.section>
        )}

        {activeTab === 'how-it-works' && (
          <motion.section
            key="how-it-works"
            initial={{ opacity: 0, x: direction * 28, scale: 0.99 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: direction * -28, scale: 0.99 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-6"
          >
            <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <Badge variant="info" className="mb-3">Interactive Guide</Badge>
                <h2 className="fluid-h1 font-display font-extrabold text-fg">
                  How <span className="text-primary">ProctorPlus</span> works
                </h2>
                <p className="mt-2 max-w-xl text-sm text-muted">
                  Switch between roles to explore the exact 4-step workflow for students and instructors.
                </p>
              </div>
              <div className="inline-flex rounded-xl border border-hairline bg-surface-card p-1">
                <button
                  type="button"
                  onClick={() => setGuideRole('student')}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold transition-colors',
                    guideRole === 'student'
                      ? 'bg-primary text-primary-fg'
                      : 'text-muted hover:text-fg'
                  )}
                >
                  <GraduationCap className="h-3.5 w-3.5" />
                  Student Guide
                </button>
                <button
                  type="button"
                  onClick={() => setGuideRole('instructor')}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold transition-colors',
                    guideRole === 'instructor'
                      ? 'bg-primary text-primary-fg'
                      : 'text-muted hover:text-fg'
                  )}
                >
                  <Shield className="h-3.5 w-3.5" />
                  Instructor Guide
                </button>
              </div>
            </div>

            <WorkflowBlueprintLine />

            <AnimatePresence mode="wait">
              <motion.div
                key={guideRole}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.16 }}
                className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4"
              >
                {activeSteps.map((step, i) => {
                  const Icon = step.icon;
                  return (
                    <Card key={step.title} className="tilt-card flex h-full flex-col gap-4 p-6">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs font-bold text-primary">
                          STEP 0{i + 1}
                        </span>
                        <div className="grid h-10 w-10 place-items-center rounded-xl border border-hairline bg-surface-low text-fg">
                          <Icon className="h-5 w-5" />
                        </div>
                      </div>
                      <h3 className="font-display text-lg font-extrabold text-fg">{step.title}</h3>
                      <p className="text-xs leading-relaxed text-muted">{step.desc}</p>
                    </Card>
                  );
                })}
              </motion.div>
            </AnimatePresence>

            <div className="flex flex-wrap gap-3">
              <Button onClick={() => onSelectRole(guideRole)}>
                {guideRole === 'student' ? 'Go to Student Portal' : 'Go to Instructor Console'}
                <ArrowRight className="h-4 w-4" />
              </Button>
              <Button variant="ghost" onClick={() => onTabChange('security')}>
                Explore Security Safeguards
              </Button>
            </div>
          </motion.section>
        )}

        {activeTab === 'security' && (
          <motion.section
            key="security"
            initial={{ opacity: 0, x: direction * 28, scale: 0.99 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: direction * -28, scale: 0.99 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-7"
          >
            <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-[1.15fr_0.85fr]">
              <div className="space-y-4">
                <Badge variant="live">8 Core Safeguards</Badge>
                <h2 className="fluid-h1 font-display font-extrabold text-fg">
                  Private by design,{' '}
                  <span className="text-primary">tough on cheating.</span>
                </h2>
                <p className="max-w-xl text-sm leading-relaxed text-muted sm:text-base">
                  Every vision and audio check runs locally in the student&apos;s browser — only
                  flagged moments attach a crisp snapshot. Accounts are protected with Argon2id
                  hashing and HttpOnly cookies.
                </p>
                <div className="flex flex-wrap gap-3 pt-1">
                  <Button variant="ghost" onClick={() => onTabChange('about')}>
                    About the Developer
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
              <SecuritySealArtwork />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {PROTECTIONS.map((item) => {
                const Icon = item.icon;
                return (
                  <Card key={item.title} className="tilt-card flex h-full flex-col gap-3 p-6">
                    <div className="grid h-10 w-10 place-items-center rounded-xl border border-hairline bg-surface-low text-primary">
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="font-display text-sm font-extrabold text-fg">{item.title}</h3>
                    <p className="text-xs leading-relaxed text-muted">{item.desc}</p>
                  </Card>
                );
              })}
            </div>
          </motion.section>
        )}

        {activeTab === 'about' && (
          <motion.section
            key="about"
            initial={{ opacity: 0, x: direction * 28, scale: 0.99 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: direction * -28, scale: 0.99 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-6"
          >
            <CreatorCrestArtwork />
            <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-[1.15fr_0.85fr]">
            <Card className="glass-panel flex flex-col justify-between gap-6 p-8">
              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <img
                    src="/proctorplus.jpg"
                    alt="ProctorPlus logo"
                    className="h-12 w-12 rounded-2xl border border-hairline object-cover"
                  />
                  <div>
                    <h2 className="font-display text-2xl font-extrabold text-fg">
                      Proctor<span className="text-primary">Plus</span>
                    </h2>
                    <span className="font-mono text-[11px] font-bold tracking-[0.14em] text-muted">
                      SMART CAMPUS ANTI-CHEAT PLATFORM
                    </span>
                  </div>
                </div>
                <p className="text-sm leading-relaxed text-muted">
                  A zero-install, privacy-first online quiz and live proctoring platform built for
                  colleges, classrooms, and technical lab evaluations on any phone or laptop.
                </p>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  <div className="rounded-xl border border-hairline bg-surface-low p-3">
                    <span className="block font-mono text-xs font-bold text-primary">AUTH</span>
                    <span className="text-xs text-muted">Argon2id + HttpOnly</span>
                  </div>
                  <div className="rounded-xl border border-hairline bg-surface-low p-3">
                    <span className="block font-mono text-xs font-bold text-primary">AI VISION</span>
                    <span className="text-xs text-muted">On-Device MediaPipe</span>
                  </div>
                  <div className="rounded-xl border border-hairline bg-surface-low p-3">
                    <span className="block font-mono text-xs font-bold text-primary">RELIABILITY</span>
                    <span className="text-xs text-muted">Automated Backups</span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline pt-4 text-xs text-muted">
                <span>© {new Date().getFullYear()} ProctorPlus. All rights reserved.</span>
                <div className="flex gap-4">
                  <button
                    type="button"
                    onClick={() => onSelectRole('student')}
                    className="font-semibold text-muted hover:text-primary"
                  >
                    Student Portal
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectRole('instructor')}
                    className="font-semibold text-muted hover:text-primary"
                  >
                    Instructor Console
                  </button>
                </div>
              </div>
            </Card>

            <Card className="glass-panel flex flex-col justify-between gap-6 p-8">
              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <div className="grid h-12 w-12 place-items-center rounded-2xl border border-hairline bg-surface-low text-primary">
                    <Code2 className="h-6 w-6" />
                  </div>
                  <div>
                    <h3 className="font-display text-xl font-extrabold text-fg">
                      About the Developer
                    </h3>
                    <span className="text-xs text-muted">Gunjan Kolhe · Creator of ProctorPlus</span>
                  </div>
                </div>
                <p className="text-sm leading-relaxed text-muted">
                  Designed and engineered with a focus on practical campus exam integrity,
                  responsive design, clean UX, and fast on-device AI proctoring.
                </p>
              </div>
              <div className="flex flex-wrap gap-2.5 border-t border-hairline pt-5">
                {/* Portfolio URL left empty for developer to add later */}
                <a
                  href=""
                  onClick={(e) => e.preventDefault()}
                  aria-label="Developer portfolio link (coming soon)"
                  title="Add your portfolio URL here later"
                  className="inline-flex h-10 items-center gap-2 rounded-xl border border-hairline bg-surface-low px-4 text-xs font-semibold text-fg transition-colors hover:bg-surface-hover"
                >
                  <ExternalLink className="h-4 w-4 text-primary" />
                  Portfolio Website
                </a>
              </div>
            </Card>
            </div>
          </motion.section>
        )}
      </AnimatePresence>
      </div>

      {/* Quick Chapter Navigation Footer Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline/70 pt-4 text-xs text-muted">
        <span>ProctorPlus · Smart Anti-Cheat Quiz Platform</span>
        <div className="flex items-center gap-2">
          {activeIdx > 0 && (
            <button
              type="button"
              onClick={() => onTabChange(TAB_ORDER[activeIdx - 1])}
              className="rounded-lg border border-hairline bg-surface-card px-3 py-1.5 font-semibold text-fg transition-colors hover:bg-surface-hover"
            >
              ← {TAB_META[TAB_ORDER[activeIdx - 1]].label}
            </button>
          )}
          {activeIdx < TAB_ORDER.length - 1 && (
            <button
              type="button"
              onClick={() => onTabChange(TAB_ORDER[activeIdx + 1])}
              className="rounded-lg border border-primary/50 bg-surface-card px-3 py-1.5 font-semibold text-primary transition-colors hover:bg-surface-hover"
            >
              {TAB_META[TAB_ORDER[activeIdx + 1]].label} →
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
