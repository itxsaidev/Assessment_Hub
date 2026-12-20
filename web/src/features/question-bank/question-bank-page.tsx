import { useState } from 'react'
import { BookmarkIcon, EllipsisIcon, PlusIcon, TriangleAlertIcon, XIcon } from 'lucide-react'
import { useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { CountFilter } from '@/components/count-filter'
import { PageHeader } from '@/components/page-header'
import { pageOf, Pager } from '@/components/pager'
import { EmptyState, ErrorState } from '@/components/states'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { DIFFICULTIES, DOMAINS, isComplete, isReadyForAssessment, QUESTION_TYPES } from '@/domain/question'
import { plural } from '@/lib/format'
import { notifyError } from '@/lib/notify'
import { cn } from '@/lib/utils'
import { BankTabs, SearchBox } from './bank-controls'
import { filterQuestions, STATUS_FILTERS, topicsIn } from './filters'
import { useDeleteQuestion, useQuestions, useSetQuestionFlag } from './queries'
import type { QuestionItem } from './queries'
import { QuestionEditor } from './question-editor'

const ANY = 'any' // Select items can't have an empty value

export default function QuestionBankPage() {
  const questions = useQuestions()
  const setFlag = useSetQuestionFlag()
  const [params, setParams] = useSearchParams()
  const [page, setPage] = useState(0)
  const [editing, setEditing] = useState<QuestionItem | 'new'>()
  const [deleting, setDeleting] = useState<QuestionItem>()

  const get = (key: string) => params.get(key) ?? ''
  const setFilter = (key: string, value: string) => {
    setPage(0)
    setParams(
      (current) => {
        if (value) current.set(key, value)
        else current.delete(key)
        if (key === 'domain') current.delete('topic') // topics belong to a domain
        return current
      },
      { replace: true },
    )
  }

  const all = questions.data ?? []
  const active = all.filter((item) => item.IsActive).length
  const ready = all.filter(isReadyForAssessment).length
  const filtered = filterQuestions(all, {
    search: get('q'),
    domain: get('domain'),
    topic: get('topic'),
    difficulty: get('difficulty'),
    type: get('type'),
    status: get('status'),
  })
  const { current, last, visible } = pageOf(filtered, page)
  const choices: { key: string; label: string; any: string; options: readonly string[] }[] = [
    { key: 'domain', label: 'Domain', any: 'All domains', options: DOMAINS },
    { key: 'topic', label: 'Topic', any: 'All topics', options: topicsIn(all, get('domain')) },
    { key: 'difficulty', label: 'Difficulty', any: 'Any difficulty', options: DIFFICULTIES },
    { key: 'type', label: 'Type', any: 'All types', options: QUESTION_TYPES },
  ]
  const filtering = params.size > 0
  const clear = () => setParams({}, { replace: true })
  const addButton = (
    <Button size="lg" onClick={() => setEditing('new')}>
      <PlusIcon /> Add question
    </Button>
  )

  return (
    <div className="space-y-6">
      <PageHeader title="Question bank" actions={all.length > 0 && addButton}>
        {questions.data && (
          <p>
            {plural(all.length, 'question')}, {active.toLocaleString()} active
            {ready !== active && `, ${ready.toLocaleString()} ready for assessments`}
          </p>
        )}
      </PageHeader>
      <BankTabs />

      {questions.isPending ? (
        <div className="space-y-3" aria-busy="true" aria-label="Loading questions">
          {Array.from({ length: 6 }, (_, index) => (
            <Skeleton key={index} className="h-16 w-full" />
          ))}
        </div>
      ) : !questions.data ? (
        <Card>
          <ErrorState title="The question bank didn’t load" error={questions.error} onRetry={() => void questions.refetch()} />
        </Card>
      ) : all.length === 0 ? (
        <Card>
          <EmptyState title="Add your first question" action={addButton}>
            Every practice session and mock exam draws from this bank, so start with a few questions from each domain.
          </EmptyState>
        </Card>
      ) : (
        <>
          <CountFilter label="Status" filters={STATUS_FILTERS} items={all} value={get('status')} onChange={(value) => setFilter('status', value)} />
          <div className="flex flex-wrap gap-2">
            <SearchBox value={get('q')} onChange={(value) => setFilter('q', value)} />
            {choices.map(({ key, label, any, options }) => (
              <Select key={key} value={get(key) || ANY} onValueChange={(value) => setFilter(key, value === ANY ? '' : value)}>
                <SelectTrigger aria-label={label} className="max-w-56">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ANY}>{any}</SelectItem>
                  {options.map((value) => (
                    <SelectItem key={value} value={value}>{value}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ))}
          </div>
          {filtering && visible.length > 0 && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <p role="status">{plural(filtered.length, 'question')} match your filters.</p>
              <Button variant="ghost" size="sm" onClick={clear}><XIcon /> Clear filters</Button>
            </div>
          )}

          <Card className="gap-0 py-0">
            {visible.length === 0 ? (
              <EmptyState title="No questions match" action={<Button variant="outline" onClick={clear}>Clear filters</Button>}>
                Try fewer words or a different filter.
              </EmptyState>
            ) : (
              <Table className="table-fixed">
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-5">Question</TableHead>
                    <TableHead className="hidden w-44 lg:table-cell">Domain</TableHead>
                    <TableHead className="hidden w-28 lg:table-cell">Difficulty</TableHead>
                    <TableHead className="w-14 sm:w-18">Active</TableHead>
                    <TableHead className="w-20 sm:w-24"><span className="sr-only">Actions</span></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visible.map((item) => (
                    <TableRow key={item.itemId}>
                      <TableCell className="py-3.5 pl-5 whitespace-normal">
                        <button
                          type="button"
                          onClick={() => setEditing(item)}
                          className="line-clamp-2 rounded-sm text-left font-medium text-pretty outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
                        >
                          {item.Question}
                        </button>
                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                          <span className="tabular-nums">{item.QuestionID}</span>
                          <span>{item.Topic}</span>
                          <span className="lg:hidden">{[item.Domain, item.Difficulty].filter(Boolean).join(', ')}</span>
                          {item.QuestionType && item.QuestionType !== 'Single Select' && <span>{item.QuestionType}</span>}
                          {(item.ReviewRequired || !isComplete(item)) && (
                            <Badge variant="warning">
                              <TriangleAlertIcon aria-hidden /> {item.ReviewRequired ? 'Needs review' : 'Incomplete'}
                            </Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="hidden whitespace-normal lg:table-cell">{item.Domain}</TableCell>
                      <TableCell className="hidden lg:table-cell">{item.Difficulty}</TableCell>
                      <TableCell>
                        <Switch
                          className="align-middle"
                          checked={item.IsActive}
                          aria-label={`Use ${item.QuestionID} in assessments`}
                          onCheckedChange={(checked) => setFlag.mutate({ itemId: item.itemId, flags: { IsActive: checked } })}
                        />
                      </TableCell>
                      <TableCell className="px-1 text-right whitespace-nowrap sm:pr-3">
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Bookmark ${item.QuestionID}`}
                          aria-pressed={item.IsBookmarked}
                          onClick={() => setFlag.mutate({ itemId: item.itemId, flags: { IsBookmarked: !item.IsBookmarked } })}
                        >
                          <BookmarkIcon className={cn(item.IsBookmarked ? 'fill-primary text-primary' : 'text-muted-foreground')} />
                        </Button>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" aria-label={`More actions for ${item.QuestionID}`}>
                              <EllipsisIcon />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-52">
                            <DropdownMenuItem onSelect={() => setEditing(item)}>Edit</DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => setFlag.mutate({ itemId: item.itemId, flags: { ReviewRequired: !item.ReviewRequired } })}>
                              {item.ReviewRequired ? 'Mark as reviewed' : 'Mark as needing review'}
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(item)}>Delete</DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Card>

          <Pager current={current} last={last} total={filtered.length} onChange={setPage} />
        </>
      )}

      {editing && <QuestionEditor original={editing === 'new' ? undefined : editing} questions={all} onClose={() => setEditing(undefined)} />}
      {deleting && <DeleteQuestion question={deleting} onClose={() => setDeleting(undefined)} />}
    </div>
  )
}

function DeleteQuestion({ question, onClose }: { question: QuestionItem; onClose: () => void }) {
  const remove = useDeleteQuestion()
  return (
    <AlertDialog open onOpenChange={(open) => !open && !remove.isPending && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete {question.QuestionID}?</AlertDialogTitle>
          <AlertDialogDescription>
            This removes the question from SharePoint for everyone. To keep it but leave it out of assessments, turn off Active instead.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={remove.isPending}>Cancel</AlertDialogCancel>
          <Button
            variant="destructive"
            disabled={remove.isPending}
            onClick={() =>
              remove.mutate(question, {
                onSuccess: () => {
                  toast.success(`${question.QuestionID} deleted`)
                  onClose()
                },
                onError: (error) => notifyError('The question wasn’t deleted', error),
              })
            }
          >
            {remove.isPending ? 'Deleting…' : 'Delete'}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
