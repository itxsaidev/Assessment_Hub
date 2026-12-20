import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Plugin } from 'vite'

const ID = 'virtual:prepared-questions'

interface SourceRecord {
  fields: Record<string, unknown>
  checkAnswer?: string
}

/**
 * Serves the incomplete questions from the import folder as a module, so that file stays the only copy.
 * Without a folder the list is empty. Production builds do that, because their files can be read without signing in.
 */
export function preparedQuestions(folder?: string): Plugin {
  return {
    name: 'prepared-questions',
    resolveId: (id) => (id === ID ? `\0${ID}` : undefined),
    load(id) {
      if (id !== `\0${ID}`) return
      const path = folder && join(folder, 'pl900-questions-to-complete.json')
      if (!path || !existsSync(path)) return 'export default []'
      const { questions } = JSON.parse(readFileSync(path, 'utf8')) as { questions: SourceRecord[] }
      return `export default ${JSON.stringify(questions.map(({ fields, checkAnswer }) => ({ fields, checkAnswer })))}`
    },
  }
}
