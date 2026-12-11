'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import type { Language, Level } from '@ft/shared';

import { useRouter } from '@/i18n/navigation';
import { setCourseLevel } from '@/lib/courses/courses-client';
import { useErrorMessage } from '@/lib/i18n/error-message';
import { masteredBelow, nextLevel } from '@/lib/courses/level';
import { FormError, SECONDARY_BUTTON, SubmitButton } from '../common/form';
import { LevelPicker } from './level-picker';

/**
 * Sets a course's level without an exam, in a modal dialog like quitting the
 * exam: it floats over the page instead of pushing it around, and brings the
 * focus trap, Escape and the way back to the trigger for free.
 */
export function ChangeLevel({
  lang,
  level,
  label,
  onSaved,
  className = 'inline-flex min-h-11 items-center self-start text-sm font-medium text-accent underline-offset-4 hover:underline',
}: {
  lang: Language;
  level: Level;
  label: string;
  /** Without it the page refreshes to show the new level. */
  onSaved?: (level: Level) => void;
  /** The trigger's look: a link in running text unless told otherwise. */
  className?: string;
}) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);

  // Shown once its content is in, so the focus lands inside it.
  useEffect(() => {
    if (open) dialog.current?.showModal();
  }, [open]);

  // Unmounts the form in the same render as the page's update: the close event
  // comes a task later, and until then the page would show two levels.
  function close() {
    setOpen(false);
    dialog.current?.close();
  }

  function saved(target: Level) {
    if (onSaved) {
      onSaved(target);
    } else {
      router.refresh();
    }
    close();
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={className}>
        {label}
      </button>

      {/* Escape closes it too, and onClose hears both. */}
      <dialog
        ref={dialog}
        aria-label={label}
        onClose={() => setOpen(false)}
        className="m-auto w-[min(36rem,calc(100%-2rem))] rounded-window bg-glass-strong p-5 text-ink shadow-float backdrop-blur-[22px] backdrop-saturate-[1.8]"
      >
        {/* Mounted per opening: a closed dialog leaves no second picker in the
            page, and each opening starts over from the course as it is. */}
        {open ? <LevelForm lang={lang} level={level} onSaved={saved} onCancel={close} /> : null}
      </dialog>
    </>
  );
}

/**
 * Opens on the mastery the current level stands for, so Save stays off until
 * the pick changes the course.
 */
function LevelForm({
  lang,
  level,
  onSaved,
  onCancel,
}: {
  lang: Language;
  level: Level;
  onSaved: (level: Level) => void;
  onCancel: () => void;
}) {
  const t = useTranslations('Level');
  const errorMessage = useErrorMessage();
  const [mastered, setMastered] = useState(() => masteredBelow(level));
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const target = nextLevel(mastered);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      const result = await setCourseLevel(lang, { level: target });
      if (!result.ok) {
        setError(errorMessage(result.code, result.status));
        return;
      }
      onSaved(target);
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-6" noValidate>
      <LevelPicker value={mastered} onChange={setMastered} />
      <FormError message={error} />
      <div className="grid grid-cols-2 gap-3">
        <button type="button" onClick={onCancel} className={SECONDARY_BUTTON}>
          {t('cancel')}
        </button>
        <SubmitButton pending={pending} disabled={target === level}>
          {t('save')}
        </SubmitButton>
      </div>
    </form>
  );
}
