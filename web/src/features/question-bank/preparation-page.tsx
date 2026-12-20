import { useState } from 'react'
import prepared from 'virtual:prepared-questions'
import { CheckIcon, TriangleAlertIcon } from 'lucide-react'
import { CountFilter } from '@/components/count-filter'
import { PageHeader } from '@/components/page-header'
import { EmptyState, ErrorState } from '@/components/states'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { describeGap, GAPS, knownOptions, pendingQuestions } from '@/domain/preparation'
import type { PreparedQuestion } from '@/domain/preparation'
import { optionKey, parseAnswer } from '@/domain/question'
import { BankTabs, SearchBox } from './bank-controls'
import { useQuestions } from './queries'
import { QuestionEditor } from './question-editor'

/** Incomplete questions from the local import folder. Nothing here is in SharePoint until it's completed and saved. */
export default function PreparationPage() {
  const questions = useQuestions()
  const [gap, setGap] = useState('')
  const [search, setSearch] = useState('')
  const [completing, setCompleting] = useState<PreparedQuestion>()

  const pending = pendingQuestions(prepared, questions.data ?? [])
  const words = search.toLowerCase().split(/\s+/).filter(Boolean)
  const visible = pending.filter((question) => {
    const { QuestionID, Question, Topic, Source } = question.fields
    const text = [QuestionID, Question, Topic, Source].join(' ').toLowerCase()
    return (!gap || GAPS[gap as keyof typeof GAPS].test(question)) && words.every((word) => text.includes(word))
  })
  const clear = () => {
    setGap('')
    setSearch('')
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Question bank">
        These questions are only on this computer, because their original options are incomplete. Complete one to add it to SharePoint.
      </PageHeader>
      <BankTabs />

      {questions.isPending ? (
        <div className="space-y-3" aria-busy="true" aria-label="Loading questions">
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className="h-28 w-full" />
          ))}
        </div>
      ) : !questions.data ? (
        <Card>
          <ErrorState title="The question bank didn’t load" error={questions.error} onRetry={() => void questions.refetch()} />
        </Card>
      ) : pending.length === 0 ? (
        <Card>
          <EmptyState title="Nothing left to complete">Every prepared question is in SharePoint.</EmptyState>
        </Card>
      ) : (
        <>
          <CountFilter label="What’s missing" filters={GAPS} items={pending} value={gap} onChange={setGap} />
          <div className="flex">
            <SearchBox value={search} onChange={setSearch} />
          </div>
          <Card className="gap-0 py-0">
            {visible.length === 0 ? (
              <EmptyState title="No questions match" action={<Button variant="outline" onClick={clear}>Clear filters</Button>}>
                Try fewer words or a different filter.
              </EmptyState>
            ) : (
              <ul className="divide-y">
                {visible.map((question) => (
                  <PendingQuestion key={question.fields.QuestionID} question={question} onComplete={() => setCompleting(question)} />
                ))}
              </ul>
            )}
          </Card>
        </>
      )}

      {completing && <QuestionEditor prepared={completing} questions={questions.data ?? []} onClose={() => setCompleting(undefined)} />}
    </div>
  )
}

function PendingQuestion({ question, onComplete }: { question: PreparedQuestion; onComplete: () => void }) {
  const { fields, checkAnswer } = question
  const answers = parseAnswer(fields.CorrectAnswer)
  return (
    <li className="flex flex-col gap-4 p-5 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0 space-y-3">
        <p className="max-w-prose text-sm font-medium text-pretty whitespace-pre-line">{fields.Question}</p>
        <ul aria-label="Known options" className="space-y-1 text-sm text-muted-foreground">
          {knownOptions(question).map((letter) => (
            <li key={letter} className="flex gap-2">
              <span className="w-4 shrink-0 font-medium">{letter}</span>
              <span className="min-w-0 wrap-break-word">{fields[optionKey(letter)]}</span>
              {answers.includes(letter) && <CheckIcon className="mt-0.5 size-4 shrink-0 text-primary" role="img" aria-label="Correct answer" />}
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span className="tabular-nums">{fields.QuestionID}</span>
          <span>{fields.Domain}</span>
          <Badge variant="secondary">{describeGap(question)}</Badge>
          {checkAnswer && (
            <Badge variant="warning">
              <TriangleAlertIcon aria-hidden /> Check the answer
            </Badge>
          )}
        </div>
        {checkAnswer && <p className="text-xs text-muted-foreground">{checkAnswer}</p>}
      </div>
      <Button variant="outline" className="self-start" aria-label={`Complete ${fields.QuestionID}`} onClick={onComplete}>
        Complete
      </Button>
    </li>
  )
}
