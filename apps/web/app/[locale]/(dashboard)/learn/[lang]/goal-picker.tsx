'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { CourseSchema, DAILY_GOALS, type DailyGoal, type Language } from '@ft/shared';

import { clientPatch } from '@/lib/api/api-client';
import { useCourseSave } from '@/lib/courses/use-course-save';
import { FormError } from '@/components/common/form';
import { Segmented } from './segmented';

/**
 * Saves on change: three values and no other field, so a button adds a click.
 * The pick shows at once and the radios stay enabled while it saves, so the
 * focus stays on them. A refused save falls back to the stored goal, unless a
 * newer pick came after it: that one is what the learner sees.
 */
export function GoalPicker({ lang, dailyGoal }: { lang: Language; dailyGoal: DailyGoal }) {
  const t = useTranslations('Course');
  const { error, save } = useCourseSave();
  const [value, setValue] = useState(dailyGoal);
  const latest = useRef(0);

  useEffect(() => setValue(dailyGoal), [dailyGoal]);

  async function onChange(next: DailyGoal) {
    setValue(next);
    const pick = ++latest.current;
    const saved = await save(() =>
      clientPatch(CourseSchema, `/api/courses/${lang}`, { dailyGoal: next }),
    );
    if (!saved && pick === latest.current) {
      setValue(dailyGoal);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <Segmented
        label={t('dailyGoal')}
        name="daily-goal"
        options={DAILY_GOALS.map(String)}
        value={String(value)}
        onChange={(next) => onChange(Number(next) as DailyGoal)}
        optionLabel={(goal) => t('minutesPerDay', { minutes: Number(goal) })}
      />
      <FormError message={error} />
    </div>
  );
}
