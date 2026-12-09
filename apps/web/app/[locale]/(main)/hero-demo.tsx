'use client';

import { type ReactNode, useState } from 'react';

/**
 * The one moving part of the landing page: a question card whose language the
 * visitor picks. The rest of the illustration is static and comes in as
 * `children`, server-rendered, onto the same stage.
 *
 * The questions are course content in the language they teach, never
 * translated: each carries its own `lang` so a screen reader reads it right.
 */
const DEMOS = {
  EN: { lang: 'en', question: '___ it a lovely day?', options: ['Is not', "Isn't", 'Not is'] },
  FR: {
    lang: 'fr',
    question: 'Je ___ au cinéma hier soir.',
    options: ['vais', 'suis allé', 'irai'],
  },
  DE: {
    lang: 'de',
    question: 'Ich ___ gestern ins Kino gegangen.',
    options: ['habe', 'bin', 'war'],
  },
} as const;

type DemoId = keyof typeof DEMOS;

/** The right option is the middle one in every demo. */
const RIGHT = 1;

export interface HeroDemoProps {
  labels: { group: string; answer: string; correct: string };
  children: ReactNode;
}

export function HeroDemo({ labels, children }: HeroDemoProps) {
  const [id, setId] = useState<DemoId>('EN');
  const demo = DEMOS[id];

  return (
    // The picker sits outside the stage, so the stage's zoom on a phone never
    // shrinks its buttons below a finger's 44 px.
    <div className="relative mx-auto w-fit">
      <div className="landing-stage relative">
        {children}

        <div className="landing-float-2 absolute top-[300px] right-0 flex w-80 flex-col gap-3 rounded-card bg-surface p-[18px] shadow-float">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-accent">{labels.answer}</span>
            <span className="rounded-full bg-success-soft px-[9px] py-[3px] text-xs font-semibold text-[color-mix(in_oklab,var(--success),var(--ink)_25%)]">
              {labels.correct}
            </span>
          </div>
          <p
            lang={demo.lang}
            aria-live="polite"
            className="m-0 text-[19px] leading-[1.3] font-semibold tracking-[-0.01em]"
          >
            {demo.question}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {demo.options.map((option, i) => (
              <span
                key={option}
                lang={demo.lang}
                className={`rounded-row px-3 py-2 text-sm font-medium ${
                  i === RIGHT
                    ? 'bg-accent-soft text-accent-press shadow-[inset_0_0_0_1.5px_var(--accent)]'
                    : 'shadow-[inset_0_0_0_1px_var(--ring)]'
                }`}
              >
                {option}
              </span>
            ))}
          </div>
        </div>
      </div>

      <div
        role="group"
        aria-label={labels.group}
        className="glass-strong absolute top-0 right-4 flex rounded-full p-1 sm:right-[30px]"
      >
        {(Object.keys(DEMOS) as DemoId[]).map((key) => (
          <button
            key={key}
            type="button"
            aria-pressed={key === id}
            onClick={() => setId(key)}
            className={`h-11 min-w-12 cursor-pointer rounded-full px-3 text-[13px] font-semibold transition-colors lg:h-9 ${
              key === id ? 'bg-ink text-bg' : 'text-ink-2 hover:text-ink'
            }`}
          >
            {key}
          </button>
        ))}
      </div>
    </div>
  );
}
