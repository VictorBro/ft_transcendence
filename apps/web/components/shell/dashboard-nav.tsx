import { CourseSwitcher } from '../courses/course-switcher';
import { HeaderMenu } from '../menu/header-menu';
import { LanguageSwitcher } from '../menu/language-switcher';
import { MenuSettings } from '../menu/menu-settings';
import { SessionNav } from './session-nav';
import { loadCourses } from '@/lib/courses/courses';
import { friendPending } from '@/lib/social/friends';
import { loadStreaks } from '@/lib/lesson/lessons';
import { currentUser } from '@/lib/auth/session';

/**
 * HeaderNav plus the course pill and its streak. Separate because HeaderNav
 * also serves (main), where this would fetch courses for anonymous visitors,
 * and (messages), where no course is open.
 */
export async function DashboardNav() {
  const [user, result] = await Promise.all([currentUser(), loadCourses()]);
  const courses = result.status === 'ok' ? result.data.courses : [];
  const items = (
    <>
      <LanguageSwitcher />
      <SessionNav />
    </>
  );

  if (user === null) {
    return <div className="flex min-w-0 items-center gap-2 sm:gap-4">{items}</div>;
  }
  // Each placed course's day, memoised: the course page asks for its own too.
  const [streaks, requests] = await Promise.all([
    loadStreaks(courses.filter((course) => course.level !== null).map((course) => course.lang)),
    friendPending(),
  ]);
  return (
    <div className="flex min-w-0 items-center gap-2">
      {courses.length > 0 ? <CourseSwitcher courses={courses} streaks={streaks} /> : null}
      <HeaderMenu
        user={{ avatarUrl: user.avatarUrl, displayName: user.displayName }}
        requests={requests}
      >
        <MenuSettings />
        <SessionNav />
      </HeaderMenu>
    </div>
  );
}
