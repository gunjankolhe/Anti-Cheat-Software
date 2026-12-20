import { useEffect, useRef } from 'react';
import { Bubble } from '@/components/ui/primitives';
import { cn, LETTERS } from '@/lib/utils';
import type { Question } from '@/types';

export const isAnswered = (q: Question) =>
  q.selected_index !== null && q.selected_index !== undefined;

/** The question palette, drawn as the OMR sheet: each row shows what you marked; tap it to go there. */
export function AnswerSheet({
  questions,
  currentIndex,
  onJump,
  className,
}: {
  questions: Question[];
  currentIndex: number;
  onJump: (index: number) => void;
  className?: string;
}) {
  const listRef = useRef<HTMLOListElement>(null);

  useEffect(() => {
    listRef.current?.children[currentIndex]?.scrollIntoView({ block: 'nearest' });
  }, [currentIndex]);

  return (
    <ol
      ref={listRef}
      className={cn(
        'overflow-y-auto rounded border border-sheet-line bg-sheet py-2 text-sheet-ink',
        className
      )}
    >
      {questions.map((q, i) => {
        const current = i === currentIndex;
        return (
          <li key={q.id} className="border-b border-sheet-line last:border-b-0">
            <button
              type="button"
              aria-current={current ? 'step' : undefined}
              aria-label={`Question ${i + 1}, ${
                isAnswered(q) ? `marked ${LETTERS[q.selected_index!]}` : 'not answered'
              }`}
              onClick={() => onJump(i)}
              className={cn(
                'flex h-11 w-full items-center gap-2 pr-3 -outline-offset-2 lg:h-9',
                current ? 'bg-surface text-fg' : 'hover:bg-surface/60'
              )}
            >
              {/* Timing mark, as printed down the edge of a real sheet */}
              <span className={cn('h-1.5 w-3', current ? 'bg-ink' : 'bg-fg/40')} />
              <span className="w-8 text-right font-mono text-sm font-medium">{i + 1}</span>
              <span className="ml-2 flex gap-1.5">
                {q.options.map((_, o) => (
                  <Bubble
                    key={o}
                    letter={LETTERS[o]}
                    filled={q.selected_index === o}
                    className={cn(
                      'h-6 w-6 text-xs',
                      q.selected_index !== o && 'border-sheet-ink/60 text-sheet-ink'
                    )}
                  />
                ))}
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
