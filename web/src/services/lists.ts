import { blankAnswer, blankAttempt } from '@/domain/assessment'
import { certification } from '@/domain/certification'
import { blankQuestion } from '@/domain/question'
import { createListRepository } from './list-repository'

export const questionsRepository = createListRepository(certification.lists.questions, blankQuestion, 'QuestionID')
export const attemptsRepository = createListRepository(certification.lists.attempts, blankAttempt, 'AssessmentName')
export const answersRepository = createListRepository(certification.lists.answers, blankAnswer, 'ResponseID')
