import { describe, expect, it } from 'vitest';

import {
  CourseSchema,
  CreateUserSchema,
  DailyGoalSchema,
  DEFAULT_LOCALE,
  DisableTwoFactorSchema,
  EnableTwoFactorSchema,
  HealthResponseSchema,
  LanguageSchema,
  LocaleSchema,
  LoginSchema,
  PlacementQuestionSchema,
  PlacementReportEntrySchema,
  PlacementResultSchema,
  PublicUserSchema,
  SecondFactorSchema,
  SetGoalSchema,
  SetLevelSchema,
  SignUpFormSchema,
  StartCourseSchema,
  StartPlacementSchema,
  SubmitAnswerSchema,
  SUPPORTED_LOCALES,
  TimeZoneSchema,
  TUTOR_CHECK_STATUSES,
  TutorCheckSchema,
  TutorCheckStatusSchema,
  UpdateProfileSchema,
  UserIdInputSchema,
  UserSchema,
  UserSearchQuerySchema,
  isErrorCode,
  isLocale,
} from './index';

const validUser = {
  id: '3f0f9d1e-8a2c-4f3b-9c1d-6d2c5b8a7e41',
  email: 'ada@example.com',
  displayName: 'ada_lovelace',
  avatarUrl: '/api/uploads/avatars/a.png',
  locale: 'fr',
  timeZone: 'UTC',
  role: 'USER',
  createdAt: '2026-08-01T10:00:00.000Z',
  updatedAt: '2026-08-01T10:00:00.000Z',
};

describe('locale', () => {
  it('offers at least the three languages the i18n module requires', () => {
    expect(SUPPORTED_LOCALES.length).toBeGreaterThanOrEqual(3);
    expect(LocaleSchema.parse(DEFAULT_LOCALE)).toBe(DEFAULT_LOCALE);
  });

  it('narrows unknown values', () => {
    expect(isLocale('de')).toBe(true);
    expect(isLocale('klingon')).toBe(false);
    expect(isLocale(42)).toBe(false);
  });
});

describe('HealthResponseSchema', () => {
  it('accepts a healthy payload and defaults the dependency list', () => {
    const parsed = HealthResponseSchema.parse({
      status: 'ok',
      service: 'api',
      version: '0.0.0',
      uptimeSeconds: 12.5,
      checkedAt: '2026-08-01T10:00:00.000Z',
    });

    expect(parsed.dependencies).toEqual([]);
  });

  it('accepts declared dependencies', () => {
    const parsed = HealthResponseSchema.parse({
      status: 'degraded',
      service: 'api',
      version: '0.0.0',
      uptimeSeconds: 0,
      checkedAt: '2026-08-01T10:00:00.000Z',
      dependencies: [{ name: 'redis', status: 'down', latencyMs: 0 }],
    });

    expect(parsed.dependencies[0]?.name).toBe('redis');
  });

  it('rejects an unknown status and a negative uptime', () => {
    expect(
      HealthResponseSchema.safeParse({
        status: 'fine',
        service: 'api',
        version: '0.0.0',
        uptimeSeconds: 1,
        checkedAt: '2026-08-01T10:00:00.000Z',
      }).success,
    ).toBe(false);

    expect(
      HealthResponseSchema.safeParse({
        status: 'ok',
        service: 'api',
        version: '0.0.0',
        uptimeSeconds: -1,
        checkedAt: '2026-08-01T10:00:00.000Z',
      }).success,
    ).toBe(false);
  });
});

describe('TutorCheckSchema', () => {
  const fixture = {
    provider: 'fixture',
    model: null,
    status: 'fixture',
    latencyMs: null,
    httpStatus: null,
    retryAt: null,
    checkedAt: new Date().toISOString(),
  };
  const working = {
    ...fixture,
    provider: 'gemini',
    model: 'gemini-3.6-flash',
    status: 'ok',
    latencyMs: 171,
    httpStatus: 200,
  };

  it('accepts a check that made no call, and one Google answered', () => {
    expect(TutorCheckSchema.parse(fixture)).toEqual(fixture);
    expect(TutorCheckSchema.parse(working)).toEqual(working);
  });

  it("accepts the quota of the day, with or without Google's time", () => {
    const day = { ...working, status: 'quota_day', httpStatus: 429 };

    expect(TutorCheckSchema.parse({ ...day, retryAt: '2026-11-28T08:00:00.000Z' })).toEqual({
      ...day,
      retryAt: '2026-11-28T08:00:00.000Z',
    });
    expect(TutorCheckSchema.parse({ ...day, retryAt: null }).retryAt).toBeNull();
  });

  it.each([
    ['an unknown status', { status: 'broken' }],
    ['an unknown provider', { provider: 'openai' }],
    ['a negative latency', { latencyMs: -1 }],
    ['a latency that is not whole', { latencyMs: 1.5 }],
    ['a number that is no HTTP status', { httpStatus: 42 }],
    ['an empty model', { model: '' }],
    ['a retryAt that is no date', { retryAt: 'tomorrow' }],
    ['no retryAt', { retryAt: undefined }],
  ])('rejects %s', (_, change) => {
    expect(TutorCheckSchema.safeParse({ ...working, ...change }).success).toBe(false);
  });

  // The web's sentences and hints are keyed by this list (apps/web/lib/i18n/messages.test.ts).
  it('lists every status in TUTOR_CHECK_STATUSES', () => {
    expect(TutorCheckStatusSchema.options).toEqual([...TUTOR_CHECK_STATUSES]);
  });
});

describe('ERROR_CODES', () => {
  // The discussion's error event tells the two quotas apart (discussion.controller.ts).
  it('has a code for the quota of the minute and one for the quota of the day', () => {
    expect(isErrorCode('llm.rateLimited')).toBe(true);
    expect(isErrorCode('llm.quotaExhausted')).toBe(true);
  });
});

describe('UserSchema', () => {
  it('accepts a well formed user', () => {
    expect(UserSchema.parse(validUser).displayName).toBe('ada_lovelace');
  });

  it('accepts a null avatar', () => {
    expect(UserSchema.parse({ ...validUser, avatarUrl: null }).avatarUrl).toBeNull();
  });

  it('rejects a bad id, email, display name and role', () => {
    expect(UserSchema.safeParse({ ...validUser, id: 'nope' }).success).toBe(false);
    expect(UserSchema.safeParse({ ...validUser, email: 'not-an-email' }).success).toBe(false);
    expect(UserSchema.safeParse({ ...validUser, displayName: 'a b' }).success).toBe(false);
    expect(UserSchema.safeParse({ ...validUser, role: 'ROOT' }).success).toBe(false);
  });

  it('reads a stored zone this ICU does not know', () => {
    expect(UserSchema.parse({ ...validUser, timeZone: 'Mars/Olympus' }).timeZone).toBe(
      'Mars/Olympus',
    );
  });

  it('keeps the email out of the public projection', () => {
    const publicUser = PublicUserSchema.parse(validUser);

    expect(publicUser).not.toHaveProperty('email');
    expect(Object.keys(publicUser).sort()).toEqual(['avatarUrl', 'displayName', 'id']);
  });
});

describe('UserIdInputSchema', () => {
  // Postgres returns lower case: as typed, one person could pass for two.
  it('lower-cases a user id, and refuses what is not one', () => {
    expect(UserIdInputSchema.parse(validUser.id.toUpperCase())).toBe(validUser.id);
    expect(UserIdInputSchema.safeParse('nope').success).toBe(false);
  });
});

describe('UserSearchQuerySchema', () => {
  it('trims the query before checking it', () => {
    expect(UserSearchQuerySchema.parse({ q: '  Ali  ' }).q).toBe('Ali');
  });
});

describe('TimeZoneSchema', () => {
  // UTC and Europe/Kyiv are the two Intl.supportedValuesOf leaves out.
  it.each(['UTC', 'Etc/UTC', 'Europe/Kyiv', 'Pacific/Honolulu'])('keeps %s as given', (zone) => {
    expect(TimeZoneSchema.parse(zone)).toBe(zone);
  });

  it.each(['Mars/Olympus', '', `Europe/${'x'.repeat(64)}`])('rejects %j with its code', (zone) => {
    const result = TimeZoneSchema.safeParse(zone);

    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.message)).toEqual(['profile.invalidTimeZone']);
  });

  // The Intl check rejects a long value too, so only the code shows the length check ran.
  it('stops a long value at the length check', () => {
    const result = TimeZoneSchema.safeParse(`Europe/${'x'.repeat(64)}`);

    expect(result.error?.issues.map((issue) => issue.code)).toEqual(['too_big']);
  });
});

describe('CreateUserSchema', () => {
  const signup = {
    email: 'ada@example.com',
    displayName: 'ada_lovelace',
    password: 'correct-Horse1',
  };

  it('accepts a valid signup', () => {
    expect(CreateUserSchema.parse(signup).locale).toBeUndefined();
    expect(CreateUserSchema.parse({ ...signup, locale: 'de' }).locale).toBe('de');
  });

  it('reports every password rule it breaks', () => {
    const result = CreateUserSchema.safeParse({ ...signup, password: 'short' });

    expect(result.success).toBe(false);
    expect(result.error?.issues.length).toBeGreaterThan(1);
  });

  it('rejects a long password without a digit', () => {
    expect(CreateUserSchema.safeParse({ ...signup, password: 'NoDigitsInHere' }).success).toBe(
      false,
    );
  });
});

describe('SignUpFormSchema', () => {
  const valid = {
    email: 'learner@example.com',
    displayName: 'learner',
    password: 'Correct-Horse-9',
    confirmPassword: 'Correct-Horse-9',
  };

  it('accepts a matching confirmation', () => {
    expect(SignUpFormSchema.safeParse(valid).success).toBe(true);
  });

  // The message has to land on the confirmation, not the password: blaming the
  // first field sends the user to correct the one they probably typed right.
  it('reports a mismatch against the confirmation field', () => {
    const result = SignUpFormSchema.safeParse({ ...valid, confirmPassword: 'Correct-Horse-8' });

    expect(result.success).toBe(false);
    expect(result.error?.issues[0].path).toEqual(['confirmPassword']);
    expect(result.error?.issues[0].message).toBe('password.mismatch');
  });

  // The confirmation is a form concern; CreateUserSchema stays the wire contract.
  it('is not part of what the API accepts', () => {
    expect(Object.keys(CreateUserSchema.shape)).not.toContain('confirmPassword');
  });
});

describe('course', () => {
  it('accepts the three goals the interface offers', () => {
    expect([10, 30, 60].map((goal) => DailyGoalSchema.parse(goal))).toEqual([10, 30, 60]);
  });

  // Three buttons in the UI, so a fourth value came from something else.
  it('rejects a goal nobody can pick', () => {
    expect(DailyGoalSchema.safeParse(15).success).toBe(false);
    expect(StartCourseSchema.safeParse({ lang: 'de', dailyGoal: 15 }).success).toBe(false);
  });

  it('accepts a course that has no level yet', () => {
    expect(CourseSchema.parse({ lang: 'de', level: null, dailyGoal: 30 }).level).toBeNull();
  });
});

describe('placement', () => {
  const question = {
    lang: 'de',
    questionId: 'b7c1e4a2-5d38-4f6b-9a02-1e7c8d3f5b64',
    category: 'grammar',
    level: 'B1',
    question: 'Er ___ gestern ins Kino gegangen.',
    options: ['ist', 'hat', 'war', 'wird'],
    timeLimitS: 30,
    remainingS: 27,
    progress: { answered: 2, maxQuestionsRemaining: 6 },
  };
  const entry = {
    questionId: question.questionId,
    level: 'B1',
    question: question.question,
    options: question.options,
    chosen: 'hat',
    correct: 'ist',
    wasCorrect: false,
  };
  const result = { lang: 'de', targetLevel: 'B2', applied: true, report: [entry] };

  it('serves a question with no answer attached', () => {
    expect(Object.keys(PlacementQuestionSchema.shape)).not.toContain('answer');
  });

  // The row this is built from carries the answer; shipping it decorates the exam.
  it('rejects a question payload carrying the answer', () => {
    expect(PlacementQuestionSchema.safeParse({ ...question, answer: 'ist' }).success).toBe(false);
  });

  it('rejects unexpected fields in the progress object', () => {
    expect(
      PlacementQuestionSchema.safeParse({
        ...question,
        progress: { ...question.progress, extra: true },
      }).success,
    ).toBe(false);
  });

  it('requires readText on reading questions', () => {
    const readingQuestion = {
      ...question,
      category: 'reading',
      readText: 'Ein kurzer Text zum Lesen.',
    };
    expect(PlacementQuestionSchema.safeParse(readingQuestion).success).toBe(true);

    expect(
      PlacementQuestionSchema.safeParse({ ...readingQuestion, readText: undefined }).success,
    ).toBe(false);
    expect(PlacementQuestionSchema.safeParse({ ...readingQuestion, readText: null }).success).toBe(
      false,
    );
  });

  it('forbids readText on grammar and vocabulary questions', () => {
    expect(PlacementQuestionSchema.safeParse(question).success).toBe(true);
    expect(PlacementQuestionSchema.safeParse({ ...question, readText: undefined }).success).toBe(
      true,
    );
    expect(PlacementQuestionSchema.safeParse({ ...question, readText: null }).success).toBe(false);
    expect(
      PlacementQuestionSchema.safeParse({ ...question, readText: 'Not allowed here' }).success,
    ).toBe(false);

    const vocabQuestion = { ...question, category: 'vocabulary' };
    expect(PlacementQuestionSchema.safeParse(vocabQuestion).success).toBe(true);
    expect(
      PlacementQuestionSchema.safeParse({ ...vocabQuestion, readText: undefined }).success,
    ).toBe(true);
    expect(PlacementQuestionSchema.safeParse({ ...vocabQuestion, readText: null }).success).toBe(
      false,
    );
    expect(
      PlacementQuestionSchema.safeParse({ ...vocabQuestion, readText: 'Not allowed here' }).success,
    ).toBe(false);
  });

  // A page for one language has to tell another language's run from its own.
  it('names the language of the run on both payloads', () => {
    expect(PlacementQuestionSchema.safeParse({ ...question, lang: undefined }).success).toBe(false);
    expect(PlacementResultSchema.safeParse(result).success).toBe(true);
    expect(PlacementResultSchema.safeParse({ ...result, lang: undefined }).success).toBe(false);
  });

  it('rejects a language nobody can learn on both payloads', () => {
    expect(PlacementQuestionSchema.safeParse({ ...question, lang: 'es' }).success).toBe(false);
    expect(PlacementResultSchema.safeParse({ ...result, lang: 'es' }).success).toBe(false);
  });

  it('rejects a result without a level', () => {
    expect(PlacementResultSchema.safeParse({ ...result, targetLevel: null }).success).toBe(false);
  });

  // Absent would read as not applied, telling a placed learner their level was kept.
  it('requires a result to say whether its verdict was applied', () => {
    expect(PlacementResultSchema.parse({ ...result, applied: false }).applied).toBe(false);
    expect(PlacementResultSchema.safeParse({ ...result, applied: undefined }).success).toBe(false);
  });

  it('rejects a report entry without its question level, or with an unknown one', () => {
    expect(PlacementReportEntrySchema.parse(entry).level).toBe('B1');
    expect(PlacementReportEntrySchema.safeParse({ ...entry, level: undefined }).success).toBe(
      false,
    );
    expect(PlacementReportEntrySchema.safeParse({ ...entry, level: 'D1' }).success).toBe(false);
  });

  it('keeps the text of a reading entry, and rejects an empty or null one', () => {
    const reading = { ...entry, readText: 'Ein kurzer Text zum Lesen.' };

    expect(PlacementReportEntrySchema.parse(reading)).toEqual(reading);
    expect(PlacementReportEntrySchema.safeParse({ ...entry, readText: '' }).success).toBe(false);
    expect(PlacementReportEntrySchema.safeParse({ ...entry, readText: null }).success).toBe(false);
  });

  it('reads an explicit null choice as a timeout', () => {
    const parsed = SubmitAnswerSchema.parse({ questionId: question.questionId, choice: null });

    expect(parsed.choice).toBeNull();
  });

  // Nullable, not optional: an absent field must not pass as a timeout.
  it('rejects a missing choice', () => {
    expect(SubmitAnswerSchema.safeParse({ questionId: question.questionId }).success).toBe(false);
  });

  it('accepts a valid language to start a placement exam', () => {
    expect(StartPlacementSchema.parse({ lang: 'de' })).toEqual({ lang: 'de' });
  });

  it('rejects an invalid language to start a placement exam', () => {
    expect(StartPlacementSchema.safeParse({ lang: 'es' }).success).toBe(false);
  });
});

/**
 * Half of the error contract: every message this package emits is an
 * ERROR_CODES entry rather than a sentence. That each code has three
 * translations is asserted in apps/web/lib/i18n/messages.test.ts.
 *
 * The trap this exists for is Zod's own defaults: a rule declared without an
 * explicit message still produces an issue, in English, that no catalogue can
 * translate.
 */
describe('validation messages', () => {
  const rejected = [
    ['CreateUserSchema', CreateUserSchema, { email: 'nope', displayName: 'x', password: 'short' }],
    ['LoginSchema', LoginSchema, { email: 'nope', password: '' }],
    ['UpdateProfileSchema', UpdateProfileSchema, {}],
    ['UpdateProfileSchema (time zone)', UpdateProfileSchema, { timeZone: 'Mars/Olympus' }],
    [
      'SignUpFormSchema',
      SignUpFormSchema,
      {
        email: 'learner@example.com',
        displayName: 'learner',
        password: 'Correct-Horse-9',
        confirmPassword: 'Different-Horse-9',
      },
    ],
    ['SecondFactorSchema', SecondFactorSchema, { code: 'neither' }],
    ['EnableTwoFactorSchema', EnableTwoFactorSchema, { code: '12' }],
    ['DisableTwoFactorSchema', DisableTwoFactorSchema, { password: '' }],
    ['LanguageSchema', LanguageSchema, 'klingon'],
    // A missing or mistyped field: Zod's "expected string" unless the base type has a code.
    ['CreateUserSchema (missing fields)', CreateUserSchema, {}],
    [
      'CreateUserSchema (locale)',
      CreateUserSchema,
      { email: 'a@b.co', displayName: 'abc', password: 'Correct-Horse-9', locale: 'xx' },
    ],
    ['LoginSchema (missing fields)', LoginSchema, {}],
    [
      'UpdateProfileSchema (wrong types)',
      UpdateProfileSchema,
      { displayName: 5, timeZone: 5, locale: 5 },
    ],
    ['EnableTwoFactorSchema (missing code)', EnableTwoFactorSchema, {}],
    ['DisableTwoFactorSchema (missing password)', DisableTwoFactorSchema, {}],
    ['SecondFactorSchema (wrong type)', SecondFactorSchema, { code: 5 }],
    ['StartCourseSchema', StartCourseSchema, { lang: 'fr', dailyGoal: 15 }],
    ['SetGoalSchema', SetGoalSchema, {}],
    ['SetLevelSchema', SetLevelSchema, { level: 'Z9' }],
    ['StartPlacementSchema', StartPlacementSchema, {}],
    ['SubmitAnswerSchema', SubmitAnswerSchema, { questionId: 'nope', choice: 5 }],
    ['UserSearchQuerySchema', UserSearchQuerySchema, { q: 'a%' }],
    ['UserSearchQuerySchema (missing q)', UserSearchQuerySchema, {}],
  ] as const;

  it.each(rejected)('%s reports codes, not prose', (_name, schema, input) => {
    const result = schema.safeParse(input);

    expect(result.success).toBe(false);
    for (const issue of result.error?.issues ?? []) {
      expect(isErrorCode(issue.message), `not a declared code: ${issue.message}`).toBe(true);
    }
  });
});
