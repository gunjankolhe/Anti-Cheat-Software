import React from 'react';
import { motion } from 'framer-motion';

/**
 * Bespoke editorial drafting-line SVG artworks for each Home tab.
 * Zero external images or WebGL — crisp at every DPI, theme-aware via CSS variables,
 * and animated with GPU-friendly SVG path drawing.
 */

export const SecuritySealArtwork: React.FC = () => (
  <div className="relative flex h-full min-h-[240px] w-full items-center justify-center overflow-hidden rounded-2xl border border-hairline bg-surface-low p-6">
    {/* Subtle architectural grid */}
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 opacity-35"
      style={{
        backgroundImage:
          'linear-gradient(to right, var(--border) 1px, transparent 1px), linear-gradient(to bottom, var(--border) 1px, transparent 1px)',
        backgroundSize: '28px 28px',
      }}
    />

    <svg
      viewBox="0 0 260 220"
      className="relative z-10 h-52 w-full max-w-[260px]"
      fill="none"
      aria-hidden="true"
    >
      {/* Slowly rotating outer compass ring */}
      <motion.g
        animate={{ rotate: 360 }}
        transition={{ duration: 48, repeat: Infinity, ease: 'linear' }}
        style={{ originX: '130px', originY: '110px' }}
      >
        <circle
          cx="130"
          cy="110"
          r="92"
          stroke="var(--border)"
          strokeWidth="1"
          strokeDasharray="3 7"
        />
        {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => {
          const rad = (deg * Math.PI) / 180;
          const x1 = 130 + Math.cos(rad) * 86;
          const y1 = 110 + Math.sin(rad) * 86;
          const x2 = 130 + Math.cos(rad) * 96;
          const y2 = 110 + Math.sin(rad) * 96;
          return (
            <line
              key={deg}
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke="var(--primary)"
              strokeWidth={deg % 90 === 0 ? 1.8 : 1}
              opacity={deg % 90 === 0 ? 0.9 : 0.5}
            />
          );
        })}
      </motion.g>

      {/* Outer drawn hexagon echoing ProctorPlus logo */}
      <motion.polygon
        points="130,36 194,73 194,147 130,184 66,147 66,73"
        stroke="var(--primary)"
        strokeWidth="2"
        strokeLinejoin="round"
        initial={{ pathLength: 0, opacity: 0.4 }}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={{ duration: 0.9, ease: 'easeOut' }}
      />

      {/* Inner dashed hexagon */}
      <motion.polygon
        points="130,52 180,81 180,139 130,168 80,139 80,81"
        stroke="var(--secondary)"
        strokeWidth="1.2"
        strokeDasharray="4 4"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.9, delay: 0.15, ease: 'easeOut' }}
      />

      {/* Central crisp lock shield */}
      <motion.path
        d="M130 74l26 10v22c0 17-11 30-26 36-15-6-26-19-26-36V84l26-10z"
        fill="var(--surface-card)"
        stroke="var(--primary)"
        strokeWidth="2"
        strokeLinejoin="round"
        initial={{ scale: 0.88, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.45, delay: 0.2 }}
        style={{ originX: '130px', originY: '110px' }}
      />

      {/* Keyhole / checkmark seal */}
      <motion.path
        d="M120 110l7 7 14-16"
        stroke="var(--success)"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.45, delay: 0.45, ease: 'easeOut' }}
      />

      {/* Drafting corner ticks */}
      <path d="M18 28V18H28" stroke="var(--primary)" strokeWidth="1.4" opacity="0.65" />
      <path d="M242 28V18H232" stroke="var(--primary)" strokeWidth="1.4" opacity="0.65" />
      <path d="M18 192V202H28" stroke="var(--primary)" strokeWidth="1.4" opacity="0.65" />
      <path d="M242 192V202H232" stroke="var(--primary)" strokeWidth="1.4" opacity="0.65" />
    </svg>

    <div className="pointer-events-none absolute bottom-3 left-4 right-4 flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-muted">
      <span>ARGON2ID · VAULT</span>
      <span>HTTPONLY · RBAC</span>
    </div>
  </div>
);

export const WorkflowBlueprintLine: React.FC = () => (
  <svg
    viewBox="0 0 1000 28"
    fill="none"
    className="hidden h-7 w-full lg:block"
    aria-hidden="true"
  >
    <motion.line
      x1="80"
      y1="14"
      x2="920"
      y2="14"
      stroke="var(--border)"
      strokeWidth="1.5"
      strokeDasharray="6 6"
      initial={{ pathLength: 0 }}
      animate={{ pathLength: 1 }}
      transition={{ duration: 0.7, ease: 'easeOut' }}
    />
    {[125, 375, 625, 875].map((cx, idx) => (
      <motion.g
        key={cx}
        initial={{ scale: 0, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ delay: 0.1 + idx * 0.1, type: 'spring', stiffness: 320, damping: 22 }}
        style={{ originX: `${cx}px`, originY: '14px' }}
      >
        <circle cx={cx} cy="14" r="7" fill="var(--surface-card)" stroke="var(--primary)" strokeWidth="2" />
        <circle cx={cx} cy="14" r="2.8" fill="var(--primary)" />
      </motion.g>
    ))}
  </svg>
);

export const CreatorCrestArtwork: React.FC = () => (
  <div className="relative overflow-hidden rounded-2xl border border-hairline bg-surface-low p-6">
    {/* Subtle diagonal architectural hatch */}
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 opacity-20"
      style={{
        backgroundImage:
          'repeating-linear-gradient(-45deg, var(--border) 0, var(--border) 1px, transparent 1px, transparent 14px)',
      }}
    />
    <div className="relative z-10 flex items-center justify-between gap-4">
      <div className="space-y-1">
        <span className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-primary">
          Edition 02 · Studio Build
        </span>
        <div className="font-display text-lg font-extrabold text-fg">
          Engineered for Fair Classrooms
        </div>
        <p className="font-mono text-[11px] text-muted">
          React · TypeScript · Python · PostgreSQL · MediaPipe
        </p>
      </div>
      <svg viewBox="0 0 88 88" className="h-20 w-20 shrink-0" fill="none" aria-hidden="true">
        <motion.polygon
          points="44,6 77,25 77,63 44,82 11,63 11,25"
          stroke="var(--primary)"
          strokeWidth="1.8"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.75, ease: 'easeOut' }}
        />
        <circle cx="44" cy="44" r="21" stroke="var(--border)" strokeWidth="1" strokeDasharray="2 3" />
        <text
          x="44"
          y="49"
          textAnchor="middle"
          fill="var(--primary)"
          fontFamily="'Plus Jakarta Sans', sans-serif"
          fontWeight="800"
          fontSize="16"
          letterSpacing="-0.5"
        >
          GK
        </text>
      </svg>
    </div>
  </div>
);
