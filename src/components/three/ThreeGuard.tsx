import React, { Component, Suspense, useEffect, useState } from 'react';

export interface ThreeEnv {
  canRender3D: boolean;
  isMobile: boolean;
  dpr: [number, number];
  isHidden: boolean;
}

function detectWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return !!(
      window.WebGLRenderingContext &&
      (canvas.getContext('webgl2') || canvas.getContext('webgl'))
    );
  } catch {
    return false;
  }
}

export function useThreeEnvironment(): ThreeEnv {
  const [env, setEnv] = useState<ThreeEnv>(() => {
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
    const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 4 : 4;
    const mem =
      typeof navigator !== 'undefined'
        ? (navigator as Navigator & { deviceMemory?: number }).deviceMemory || 4
        : 4;
    const lowEnd = cores <= 2 || mem <= 2;
    const hasWebGL = typeof window !== 'undefined' && detectWebGL();
    return {
      canRender3D: !reduced && !lowEnd && hasWebGL,
      isMobile,
      dpr: [1, isMobile ? 1.5 : 2],
      isHidden: typeof document !== 'undefined' ? document.hidden : false,
    };
  });

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const update = () => {
      const isMobile = window.innerWidth < 768;
      const reduced = mq?.matches ?? false;
      const cores = navigator.hardwareConcurrency || 4;
      const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory || 4;
      setEnv((prev) => ({
        ...prev,
        isMobile,
        dpr: [1, isMobile ? 1.5 : 2],
        canRender3D: !reduced && cores > 2 && mem > 2 && detectWebGL(),
      }));
    };
    const onVis = () => {
      setEnv((prev) => ({ ...prev, isHidden: document.hidden }));
    };
    window.addEventListener('resize', update);
    document.addEventListener('visibilitychange', onVis);
    mq?.addEventListener?.('change', update);
    return () => {
      window.removeEventListener('resize', update);
      document.removeEventListener('visibilitychange', onVis);
      mq?.removeEventListener?.('change', update);
    };
  }, []);

  return env;
}

interface BoundaryProps {
  fallback: React.ReactNode;
  children: React.ReactNode;
}
interface BoundaryState {
  hasError: boolean;
}

export class CanvasErrorBoundary extends Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = { hasError: false };

  static getDerivedStateFromError(): BoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

export const LazyThreeWrapper: React.FC<{
  fallback: React.ReactNode;
  children: React.ReactNode;
}> = ({ fallback, children }) => (
  <CanvasErrorBoundary fallback={fallback}>
    <Suspense fallback={fallback}>{children}</Suspense>
  </CanvasErrorBoundary>
);

export const HeroFallback: React.FC = () => (
  <div
    aria-hidden="true"
    className="relative grid h-full w-full place-items-center overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-indigo-950/60 via-[#0b1222] to-cyan-950/40"
  >
    <div className="h-36 w-36 rounded-full bg-gradient-to-tr from-indigo-500/35 to-cyan-400/35 blur-xl" />
    <svg
      className="absolute h-28 w-28 text-indigo-400/75"
      viewBox="0 0 100 100"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
    >
      <polygon points="50,6 90,28 90,72 50,94 10,72 10,28" />
      <polygon points="50,18 78,34 78,66 50,82 22,66 22,34" stroke="#22d3ee" />
    </svg>
  </div>
);

export const IntegrityGaugeFallback: React.FC<{ riskScore: number }> = ({ riskScore }) => {
  const colorClass =
    riskScore >= 65
      ? 'border-rose-500 text-rose-400 bg-rose-500/15'
      : riskScore >= 30
      ? 'border-amber-500 text-amber-400 bg-amber-500/15'
      : 'border-emerald-500 text-emerald-400 bg-emerald-500/15';
  return (
    <div
      aria-hidden="true"
      className={`grid h-28 w-28 place-items-center rounded-full border-4 font-mono text-xl font-extrabold ${colorClass}`}
    >
      {Math.round(riskScore)}
    </div>
  );
};

export const ResultBadgeFallback: React.FC<{ pct: number }> = ({ pct }) => (
  <div
    aria-hidden="true"
    className="mx-auto mb-3 grid h-20 w-20 place-items-center rounded-full border-2 border-indigo-400/50 bg-indigo-500/15 font-mono text-xl font-extrabold text-indigo-200"
  >
    {pct}%
  </div>
);

export const InstructorSceneFallback: React.FC = () => (
  <div
    aria-hidden="true"
    className="relative grid h-full w-full place-items-center overflow-hidden rounded-2xl border border-hairline bg-surface-low"
  >
    <svg className="h-44 w-44" viewBox="0 0 200 200" fill="none">
      <circle cx="100" cy="100" r="78" stroke="var(--border)" strokeWidth="1" strokeDasharray="4 4" />
      <ellipse cx="100" cy="100" rx="74" ry="28" stroke="var(--primary)" strokeWidth="1.5" transform="rotate(-18 100 100)" />
      <ellipse cx="100" cy="100" rx="64" ry="24" stroke="var(--secondary)" strokeWidth="1.5" transform="rotate(24 100 100)" />
      <polygon points="100,58 134,78 134,122 100,142 66,122 66,78" stroke="var(--primary)" strokeWidth="2" />
      <circle cx="100" cy="100" r="14" stroke="var(--secondary)" strokeWidth="2" />
      <circle cx="168" cy="82" r="5" fill="var(--secondary)" />
      <circle cx="42" cy="126" r="4.5" fill="var(--primary)" />
    </svg>
  </div>
);

