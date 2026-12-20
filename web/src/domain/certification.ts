/** Everything that differs from one certification to the next. The rest of the app reads it from here. */
interface Certification {
  code: string
  provider: string
  subject: string
  domains: readonly string[]
  exam: {
    questions: number
    minutes: number
    /** Minutes left when a warning appears, earliest first */
    warnings: readonly number[]
  }
  /** The existing SharePoint lists. The app never creates lists or columns. */
  lists: { questions: string; attempts: string; answers: string }
}

const PL900 = {
  code: 'PL-900',
  provider: 'Microsoft',
  subject: 'Power Platform Fundamentals',
  domains: ['Business Value', 'Platform Components', 'Power Apps', 'Power Automate', 'Copilot Studio'],
  exam: { questions: 50, minutes: 60, warnings: [15, 5] },
  lists: { questions: 'PL900_QuestionBank', attempts: 'PL900_AssessmentAttempts', answers: 'PL900_AssessmentAnswers' },
} as const satisfies Certification

/** The certification the app is showing. PL-900 is the only one so far. */
export const certification = PL900
