import waiting from 'virtual:prepared-questions'
import { useState } from 'react'
import { EyeIcon, PencilIcon } from 'lucide-react'
import { flushSync } from 'react-dom'
import type { FormEvent, ReactNode } from 'react'
import { toast } from 'sonner'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { draftFrom, knownOptions, validateCompletion } from '@/domain/preparation'
import type { PreparedQuestion } from '@/domain/preparation'
import {
  blankQuestion,
  DIFFICULTIES,
  DOMAINS,
  formatAnswer,
  LETTERS,
  nextQuestionId,
  optionKey,
  parseAnswer,
  QUESTION_TYPES,
  validateQuestion,
} from '@/domain/question'
import type { Letter, Question, QuestionErrors } from '@/domain/question'
import { AnswerOptions, Explanation } from '@/features/assessment/answer-options'
import { notifyError } from '@/lib/notify'
import { cn } from '@/lib/utils'
import { useSaveQuestion } from './queries'
import type { QuestionItem } from './queries'

interface EditorProps {
  /** The question to edit, or undefined to add one. */
  original?: QuestionItem
  /** A question from the local import folder to complete and add. What the source recorded is locked. */
  prepared?: PreparedQuestion
  questions: QuestionItem[]
  onClose: () => void
}

/** IDs kept for questions still being prepared, so a new question can't take one. */
const reservedIds = waiting.map(({ fields }) => fields.QuestionID)

const questionOf = (item: QuestionItem): Question =>
  Object.fromEntries(Object.keys(blankQuestion).map((key) => [key, item[key as keyof Question]])) as unknown as Question

const trimmed = (question: Question): Question =>
  Object.fromEntries(Object.entries(question).map(([key, value]) => [key, typeof value === 'string' ? value.trim() : value])) as unknown as Question

function Field({ id, label, hint, error, className, children }: {
  id: string
  label: string
  hint?: string
  error?: string
  className?: string
  children: ReactNode
}) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error ? (
        <p id={`${id}-note`} className="text-sm text-destructive">{error}</p>
      ) : (
        hint && <p id={`${id}-note`} className="text-sm text-muted-foreground">{hint}</p>
      )}
    </div>
  )
}

/** The question as it looks after answering. */
function Preview({ question }: { question: Question }) {
  return (
    <section aria-label="Preview" className="flex-1 space-y-6 overflow-y-auto px-6 py-6">
      <div>
        <p className="text-sm text-muted-foreground">{[question.Domain, question.Topic].filter(Boolean).join(', ') || 'No domain or topic yet'}</p>
        <h3 className="mt-2 text-lg leading-relaxed font-medium text-pretty whitespace-pre-line">{question.Question.trim() || 'No question text yet'}</h3>
      </div>
      <AnswerOptions question={question} selected={[]} revealed />
      <Explanation question={question} />
    </section>
  )
}

export function QuestionEditor({ original, prepared, questions, onClose }: EditorProps) {
  const isNew = !original && !prepared
  const newId = (justUsed = '') => nextQuestionId([...questions.map((item) => item.QuestionID), ...reservedIds, justUsed])
  const [initial, setInitial] = useState<Question>(() => {
    if (original) return questionOf(original)
    if (prepared) return draftFrom(prepared)
    return { ...blankQuestion, QuestionID: newId(), QuestionType: 'Single Select', Difficulty: 'Medium' }
  })
  const [draft, setDraft] = useState(initial)
  const [errors, setErrors] = useState<QuestionErrors>({})
  const [previewing, setPreviewing] = useState(false)
  const [confirmingClose, setConfirmingClose] = useState(false)
  const [confirmed, setConfirmed] = useState(false)
  const [unconfirmed, setUnconfirmed] = useState(false)
  const save = useSaveQuestion()

  const answers = parseAnswer(draft.CorrectAnswer)
  const multiple = draft.QuestionType === 'Multiple Select'
  const locked = prepared ? knownOptions(prepared) : []
  const trueFalse = draft.QuestionType === 'True/False'
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial)

  const change = (changes: Partial<Question>) => {
    setDraft((current) => ({ ...current, ...changes }))
    setErrors((current) => Object.fromEntries(Object.entries(current).filter(([key]) => !(key in changes))))
  }

  const changeType = (type: Question['QuestionType']) => {
    const leavingTrueFalse = trueFalse && type !== 'True/False'
    change({
      QuestionType: type,
      ...(type === 'True/False' && { OptionA: 'True', OptionB: 'False', OptionC: '', OptionD: '', OptionE: '' }),
      ...(leavingTrueFalse && { OptionA: '', OptionB: '' }),
      // Keep the marked answer only if it still makes sense for the new type.
      CorrectAnswer: type === 'True/False' || leavingTrueFalse || (type !== 'Multiple Select' && answers.length > 1) ? '' : draft.CorrectAnswer,
    })
  }

  const toggleAnswer = (letter: Letter) => {
    if (!multiple) return change({ CorrectAnswer: letter })
    change({ CorrectAnswer: formatAnswer(answers.includes(letter) ? answers.filter((each) => each !== letter) : [...answers, letter]) })
  }

  const requestClose = () => {
    if (save.isPending) return
    if (dirty) setConfirmingClose(true)
    else onClose()
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const addAnother = (event.nativeEvent as SubmitEvent).submitter?.id === 'add-another'
    const question = trimmed(draft)
    const taken = new Set(questions.filter((item) => item.itemId !== original?.itemId).map((item) => item.QuestionID.toLowerCase()))
    if (isNew) reservedIds.forEach((id) => taken.add(id.toLowerCase()))
    const found = prepared ? validateCompletion(question, prepared, taken) : validateQuestion(question, taken)
    setErrors(found)
    setUnconfirmed(!!prepared && !confirmed)
    // The form is hidden while previewing, and a hidden field can't take the focus.
    if (Object.keys(found).length > 0 || (prepared && !confirmed)) flushSync(() => setPreviewing(false))
    const first = Object.keys(blankQuestion).find((key) => key in found)
    if (first) {
      document.getElementById(first)?.focus()
      return
    }
    if (prepared && !confirmed) {
      document.getElementById('confirm-options')?.focus()
      return
    }
    save.mutate(
      { question, original },
      {
        onSuccess: () => {
          toast.success(original ? 'Question saved' : prepared ? `${question.QuestionID} added to the question bank` : 'Question added')
          if (!addAnother) return onClose()
          // The next question is often about the same topic.
          const { Domain, Topic, Difficulty, QuestionType, Source } = question
          const next = { ...blankQuestion, QuestionID: newId(question.QuestionID), Domain, Topic, Difficulty, QuestionType, Source }
          if (QuestionType === 'True/False') Object.assign(next, { OptionA: 'True', OptionB: 'False' })
          setInitial(next)
          setDraft(next)
          setPreviewing(false)
          document.getElementById('Question')?.focus()
        },
        onError: (error) => notifyError('The question wasn’t saved', error),
      },
    )
  }

  const bind = (key: 'QuestionID' | 'Question' | 'Topic' | 'Source' | 'Explanation') => ({
    id: key,
    value: draft[key],
    'aria-invalid': key in errors || undefined,
    'aria-describedby': key in errors ? `${key}-note` : undefined,
    onChange: (event: { target: { value: string } }) => change({ [key]: event.target.value }),
  })

  const picker = (key: 'Domain' | 'Difficulty' | 'QuestionType', options: readonly string[], onPick: (value: string) => void) => (
    <Select value={draft[key]} onValueChange={onPick} disabled={!!prepared && key === 'QuestionType'}>
      <SelectTrigger id={key} className="w-full" aria-invalid={key in errors || undefined} aria-describedby={key in errors ? `${key}-note` : undefined}>
        <SelectValue placeholder="Choose" />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option} value={option}>{option}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  )

  return (
    <>
      <Sheet open onOpenChange={(open) => !open && requestClose()}>
        <SheetContent className="w-full gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-2xl" onInteractOutside={(event) => event.preventDefault()}>
          <SheetHeader className="border-b px-6 py-5">
            <SheetTitle className="text-lg">{original ? `Edit ${original.QuestionID}` : prepared ? `Complete ${initial.QuestionID}` : 'Add a question'}</SheetTitle>
            <SheetDescription>
              {original
                ? 'Changes apply to future assessments only.'
                : prepared
                  ? 'Add the missing options exactly as Microsoft shows them. What your source file recorded is locked.'
                  : 'It’s available for assessments as soon as you save it.'}
            </SheetDescription>
          </SheetHeader>

          {previewing && <Preview question={draft} />}
          <form id="question-form" onSubmit={submit} noValidate className={cn('flex-1 space-y-6 overflow-y-auto px-6 py-6', previewing && 'hidden')}>
            <Field id="Question" label="Question" error={errors.Question}>
              <Textarea {...bind('Question')} rows={3} readOnly={!!prepared} className={cn(prepared && 'bg-muted')} />
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="QuestionType" label="Type" error={errors.QuestionType}>
                {picker('QuestionType', QUESTION_TYPES, (value) => changeType(value as Question['QuestionType']))}
              </Field>
              <Field id="Difficulty" label="Difficulty" error={errors.Difficulty}>
                {picker('Difficulty', DIFFICULTIES, (value) => change({ Difficulty: value as Question['Difficulty'] }))}
              </Field>
            </div>

            <fieldset className="space-y-3">
              <legend className="text-sm font-medium">Options</legend>
              <p className="text-sm text-muted-foreground">{prepared ? 'The correct answer is already marked.' : multiple ? 'Select every correct answer.' : 'Select the correct answer.'}</p>
              {LETTERS.slice(0, trueFalse ? 2 : undefined).map((letter, index) => {
                const key = optionKey(letter)
                const correct = answers.includes(letter)
                return (
                  <div key={letter}>
                    <div className={cn('flex items-start gap-3 rounded-lg border p-3 transition-colors', correct && 'border-primary bg-primary/5')}>
                      <input
                        id={index === 0 ? 'CorrectAnswer' : undefined}
                        type={multiple ? 'checkbox' : 'radio'}
                        name="correct"
                        checked={correct}
                        disabled={!!prepared}
                        onChange={() => toggleAnswer(letter)}
                        aria-label={`Option ${letter} is correct`}
                        className="mt-2 size-4 shrink-0 accent-primary"
                      />
                      {trueFalse ? (
                        <span className="py-1 text-sm">{draft[key]}</span>
                      ) : (
                        <Textarea
                          id={key}
                          aria-label={`Option ${letter}`}
                          placeholder={`Option ${letter}${index > Math.max(1, locked.length) ? ' (optional)' : ''}`}
                          aria-invalid={key in errors || undefined}
                          value={draft[key]}
                          rows={1}
                          readOnly={locked.includes(letter)}
                          className={cn('min-h-8 py-1.5', locked.includes(letter) && 'bg-muted')}
                          onChange={(event) => change({ [key]: event.target.value })}
                        />
                      )}
                    </div>
                    {errors[key] && <p className="mt-1 text-sm text-destructive">{errors[key]}</p>}
                  </div>
                )
              })}
              {errors.CorrectAnswer && <p className="text-sm text-destructive">{errors.CorrectAnswer}</p>}
            </fieldset>

            <Field id="Explanation" label="Explanation" hint="Shown after answering, so a wrong answer teaches something.">
              <Textarea {...bind('Explanation')} rows={3} readOnly={!!prepared} className={cn(prepared && 'bg-muted')} />
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="Domain" label="Domain" error={errors.Domain}>
                {picker('Domain', DOMAINS, (value) => change({ Domain: value as Question['Domain'] }))}
              </Field>
              <Field id="Topic" label="Topic" error={errors.Topic}>
                <Input {...bind('Topic')} list="topics" />
                <datalist id="topics">
                  {[...new Set(questions.map((item) => item.Topic))].filter(Boolean).map((topic) => (
                    <option key={topic} value={topic} />
                  ))}
                </datalist>
              </Field>
              <Field id="QuestionID" label="Question ID" error={errors.QuestionID} hint={original ? 'Past answers refer to this ID, so it can’t change.' : undefined}>
                <Input {...bind('QuestionID')} disabled={!!original || !!prepared} />
              </Field>
              <Field id="Source" label="Source (optional)" error={errors.Source}>
                <Input {...bind('Source')} />
              </Field>
            </div>

            {prepared ? (
              <div className="space-y-4 border-t pt-6 text-sm">
                <div className="flex items-start gap-3">
                  <Checkbox
                    id="confirm-options"
                    className="mt-0.5"
                    checked={confirmed}
                    aria-invalid={unconfirmed || undefined}
                    aria-describedby="confirm-options-note"
                    onCheckedChange={(checked) => {
                      setConfirmed(checked === true)
                      setUnconfirmed(false)
                    }}
                  />
                  <div className="space-y-1">
                    <Label htmlFor="confirm-options" className="leading-5">These are all the original options</Label>
                    <p id="confirm-options-note" className={unconfirmed ? 'text-destructive' : 'text-muted-foreground'}>
                      {unconfirmed
                        ? 'Confirm this once every original option is filled in.'
                        : 'Check them against the original question first.'}
                    </p>
                  </div>
                </div>
                <p className="text-muted-foreground">
                  {prepared.checkAnswer
                    ? `It will be added as inactive and needing review. ${prepared.checkAnswer}`
                    : 'It will be added as active and ready for assessments.'}
                </p>
              </div>
            ) : (
              <div className="space-y-4 border-t pt-6">
                {([
                  ['IsActive', 'Use in assessments'],
                  ['ReviewRequired', 'Needs a content review'],
                ] as const).map(([key, label]) => (
                  <div key={key} className="flex items-center justify-between gap-4">
                    <Label htmlFor={key}>{label}</Label>
                    <Switch id={key} checked={draft[key]} onCheckedChange={(checked) => change({ [key]: checked })} />
                  </div>
                ))}
              </div>
            )}
          </form>

          <div className="flex flex-wrap justify-end gap-2 border-t px-6 py-4">
            <Button variant="ghost" size="lg" className="mr-auto" aria-pressed={previewing} onClick={() => setPreviewing(!previewing)}>
              {previewing ? <PencilIcon /> : <EyeIcon />} {previewing ? 'Back to editing' : 'Preview'}
            </Button>
            <Button variant="outline" size="lg" onClick={requestClose} disabled={save.isPending}>Cancel</Button>
            {isNew && <Button id="add-another" type="submit" form="question-form" variant="outline" size="lg" disabled={save.isPending}>Save and add another</Button>}
            <Button type="submit" form="question-form" size="lg" disabled={save.isPending}>
              {save.isPending ? 'Saving…' : original ? 'Save changes' : prepared ? 'Add to question bank' : 'Add question'}
            </Button>
          </div>
        </SheetContent>
      </Sheet>

      <AlertDialog open={confirmingClose} onOpenChange={setConfirmingClose}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Discard your changes?</AlertDialogTitle>
            <AlertDialogDescription>What you’ve entered for this question hasn’t been saved.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep editing</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={onClose}>Discard</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
