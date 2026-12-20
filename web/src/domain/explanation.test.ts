import { expect, it } from 'vitest'
import { readExplanation } from './explanation'

it('separates references, using saved addresses and searching for the rest', () => {
  const { text, references } = readExplanation(
    'First.\n\nSecond.\n\nMicrosoft Learn references:\n- Training | Microsoft Learn (https://learn.microsoft.com/training/x/)\n- Action Center | Blog (microsoft.com)\n- Q&A tips',
  )
  expect(text).toBe('First.\n\nSecond.')
  expect(references).toEqual([
    { title: 'Training | Microsoft Learn', url: 'https://learn.microsoft.com/training/x/', isSearch: false },
    { title: 'Action Center | Blog (microsoft.com)', url: 'https://learn.microsoft.com/search/?terms=Action%20Center', isSearch: true },
    { title: 'Q&A tips', url: 'https://learn.microsoft.com/search/?terms=Q%26A%20tips', isSearch: true },
  ])
})

it('copes without references, or without an explanation', () => {
  expect(readExplanation('Only text.')).toEqual({ text: 'Only text.', references: [] })
  expect(readExplanation('')).toEqual({ text: '', references: [] })
  expect(readExplanation('Microsoft Learn references:\n- A').references).toHaveLength(1)
})
