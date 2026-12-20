import { createStoredState } from '@/lib/stored-state'

export const PRACTICE_LENGTHS = [5, 10, 20]

export interface Preferences {
  /** How many questions Quick practice suggests. 0 means all of them. */
  practiceLength: number
  /** Whether a mock exam opens in full screen */
  fullScreenExam: boolean
}

const USUAL: Preferences = { practiceLength: 10, fullScreenExam: true }

/** Kept in this browser. The SharePoint lists have no place for them. */
const store = createStoredState<Partial<Preferences>>('assessment-hub-preferences', 'localStorage')

export const usePreferences = (userId: string): Preferences => ({ ...USUAL, ...store.useValue(userId) })
export const savePreferences = (userId: string, changes: Partial<Preferences>) => store.update(userId, (current) => ({ ...current, ...changes }))
