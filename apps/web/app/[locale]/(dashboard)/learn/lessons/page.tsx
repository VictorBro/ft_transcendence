import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

import { COURSE_COOKIE } from '@/lib/courses/path';
import { landingPath, requireCourses } from '@/lib/courses/courses';

/** Reads the session, the courses and the ft.lang cookie on every request. */
export const dynamic = 'force-dynamic';

/**
 * The Lessons tab off a course page: the lessons of the course /learn would
 * open, or the onboarding step that course still lacks.
 */
export default async function LearnLessonsPage() {
  const courses = await requireCourses();
  const cookieLang = (await cookies()).get(COURSE_COOKIE)?.value;
  const home = landingPath(cookieLang, courses);

  redirect(home.startsWith('/learn/') ? `${home}/lessons` : home);
}
