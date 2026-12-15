'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { LEVELS, type Language, type Level } from '@ft/shared';

import { setCourseLevel } from '@/lib/courses/courses-client';
import { useCourseSave } from '@/lib/courses/use-course-save';
import { FormError } from '@/components/common/form';
import { Segmented } from './segmented';

/**
 * The level as a course setting, next to the goal. It names the level the
 * course teaches, A1 to C2, where LevelPicker asks what the learner has
 * mastered. Progress in the old level stays: only the proposal follows.
 *
 * Unlike GoalPicker it saves with a button. In a radio group every arrow key
 * picks the next one, so saving on change would rewrite the course at each
 * level a keyboard user looks at. The button shows only once the pick differs,
 * and the radios are never disabled, so the focus stays where it is.
 */
export function DirectLevelPicker({ lang, level }: { lang: Language; level: Level }) {
  const t = useTranslations('Course');
  const { pending, error, save } = useCourseSave();
  const [value, setValue] = useState(level);
  const [saved, setSaved] = useState<Level | null>(null);

  // A new level from the server (after a refresh, or Start A2) is the pick.
  useEffect(() => setValue(level), [level]);

  async function onSave() {
    if (pending) {
      return;
    }
    const next = value;
    if (await save(() => setCourseLevel(lang, { level: next }))) {
      setSaved(next);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <Segmented
        label={t('level')}
        name="level"
        options={LEVELS}
        value={value}
        onChange={setValue}
        optionLabel={(option) => option}
      />
      {value === level ? null : (
        <button
          type="button"
          onClick={onSave}
          aria-disabled={pending}
          className="press glass-control min-h-11 cursor-pointer rounded-full px-3.5 text-sm font-medium text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent aria-disabled:opacity-60 lg:min-h-9"
        >
          {t('saveLevel')}
        </button>
      )}
      {/* Announces the save, since the page re-renders without moving the focus. */}
      <p role="status" className="sr-only">
        {saved === null ? '' : t('levelSaved', { level: saved })}
      </p>
      <FormError message={error} />
    </div>
  );
}
