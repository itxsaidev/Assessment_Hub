import { CheckIcon, ExternalLinkIcon, XIcon } from 'lucide-react'
import { readExplanation } from '@/domain/explanation'
import { parseAnswer } from '@/domain/question'
import type { Letter, Question } from '@/domain/question'
import { optionsOf } from '@/domain/session'
import { cn } from '@/lib/utils'

interface AnswerOptionsProps {
  question: Question
  selected: Letter[]
  /** Marks the options and locks them. Until then nothing on the page gives the answer away. */
  revealed: boolean
  onSelect?: (letter: Letter) => void
}

export function AnswerOptions({ question, selected, revealed, onSelect }: AnswerOptionsProps) {
  const multiple = question.QuestionType === 'Multiple Select'
  const answers = revealed ? parseAnswer(question.CorrectAnswer) : []
  return (
    <fieldset disabled={revealed} className="min-w-0 space-y-2.5">
      <legend className="mb-3 text-sm text-muted-foreground">{multiple ? 'Select all that apply.' : 'Select one answer.'}</legend>
      {optionsOf(question).map(({ letter, text }) => {
        const chosen = selected.includes(letter)
        const correct = answers.includes(letter)
        const wrong = revealed && chosen && !correct
        return (
          <label
            key={letter}
            className={cn(
              'flex items-start gap-3 rounded-xl border bg-card p-4 text-sm transition-[color,background-color,border-color,box-shadow] duration-150 has-focus-visible:ring-3 has-focus-visible:ring-ring/50',
              !revealed && 'cursor-pointer hover:border-primary/40 hover:bg-accent/50',
              !revealed && chosen && 'border-primary bg-primary/6 ring-1 ring-primary hover:border-primary hover:bg-primary/6',
              correct && 'border-success/60 bg-success/10',
              wrong && 'border-destructive/60 bg-destructive/10',
            )}
          >
            <input
              type={multiple ? 'checkbox' : 'radio'}
              name={`answer-${question.QuestionID}`}
              checked={chosen}
              onChange={() => onSelect?.(letter)}
              className="mt-0.5 size-4 shrink-0 accent-primary outline-none"
            />
            <span className="w-3 shrink-0 font-medium text-muted-foreground">{letter}</span>
            <span className="flex min-w-0 flex-1 flex-col gap-x-3 gap-y-1 sm:flex-row">
              <span className="min-w-0 flex-1 wrap-break-word">{text}</span>
              {(correct || wrong) && (
                <span className={cn('flex shrink-0 items-center gap-1 text-xs leading-5 font-medium', correct ? 'text-success' : 'text-destructive')}>
                  {correct ? <CheckIcon className="size-4" aria-hidden /> : <XIcon className="size-4" aria-hidden />}
                  {wrong ? 'Your answer' : chosen ? 'Correct' : 'Correct answer'}
                </span>
              )}
            </span>
          </label>
        )
      })}
    </fieldset>
  )
}

/** The explanation and its Microsoft Learn references. Show it only after the question is answered. */
export function Explanation({ question }: { question: Question }) {
  const { text, references } = readExplanation(question.Explanation)
  return (
    <div className="space-y-4 text-sm">
      <p className="max-w-prose leading-relaxed text-pretty whitespace-pre-line">{text || 'This question has no explanation yet.'}</p>
      {references.length > 0 && (
        <div>
          <h3 className="font-medium">Microsoft Learn references</h3>
          <ul className="mt-2 space-y-1.5">
            {references.map(({ title, url }, index) => (
              <li key={index}>
                <a
                  href={url}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-sm text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  {title}
                  <ExternalLinkIcon className="ml-1 inline size-3.5 align-[-2px]" aria-label="(opens in a new tab)" />
                </a>
              </li>
            ))}
          </ul>
          {references.some(({ isSearch }) => isSearch) && (
            <p className="mt-2 text-xs text-muted-foreground">
              {references.every(({ isSearch }) => isSearch) ? 'These links search' : 'Links without a saved address search'} Microsoft Learn for the title.
            </p>
          )}
        </div>
      )}
    </div>
  )
}
