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

interface SubmitDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  total: number
  answered: number
  marked: number
  onReview: () => void
  onSubmit: () => void
}

export function SubmitDialog({ open, onOpenChange, total, answered, marked, onReview, onSubmit }: SubmitDialogProps) {
  const unanswered = total - answered
  const rows: [string, number][] = [['Total questions', total], ['Answered', answered], ['Unanswered', unanswered]]
  if (marked > 0) rows.push(['Marked for review', marked])
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="data-[size=default]:sm:max-w-lg">
        <AlertDialogHeader>
          <AlertDialogTitle>Submit your exam?</AlertDialogTitle>
          <AlertDialogDescription>This ends the exam. You can’t go back or change your answers afterwards.</AlertDialogDescription>
        </AlertDialogHeader>
        <dl className="divide-y rounded-lg border text-sm">
          {rows.map(([label, value]) => (
            <div key={label} className="flex justify-between px-4 py-2.5">
              <dt>{label}</dt>
              <dd className="font-medium tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        <AlertDialogFooter>
          <AlertDialogCancel>Return to exam</AlertDialogCancel>
          {unanswered > 0 && <AlertDialogAction variant="outline" onClick={onReview}>Review unanswered</AlertDialogAction>}
          <AlertDialogAction onClick={onSubmit}>Submit exam</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
