/** Incomplete questions from the local import folder. See build/prepared-questions.ts. */
declare module 'virtual:prepared-questions' {
  const questions: import('./domain/preparation').PreparedQuestion[]
  export default questions
}
