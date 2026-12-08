import { describe, expect, it } from 'vitest';
import { generateQrSvg } from '../qr';
import { cn } from '../utils';

describe('cn utility', () => {
  it('merges conditional and conflicting tailwind classes', () => {
    expect(cn('px-2 py-1', false && 'hidden', 'px-4')).toBe('py-1 px-4');
  });
});

describe('generateQrSvg', () => {
  it('generates a valid SVG QR code for short URLs', () => {
    const svg = generateQrSvg('https://proctorpulse.onrender.com/?code=DEMO26', 200);
    expect(svg).toContain('<svg');
    expect(svg).toContain('width="200"');
    expect(svg).toContain('<rect');
  });

  it('returns fallback message when URL exceeds compact QR capacity', () => {
    const tooLong = 'https://example.com/' + 'a'.repeat(150);
    const out = generateQrSvg(tooLong);
    expect(out).toContain('URL too long');
  });
});

