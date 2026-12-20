export interface Reference {
  title: string
  url: string
  /** The question stores no address for this reference, so the link searches Microsoft Learn for its title. */
  isSearch: boolean
}

const HEADING = /(?:^|\n+)Microsoft Learn references:\n/

/** Separates the explanation from the reference list stored under it. */
export function readExplanation(explanation: string): { text: string; references: Reference[] } {
  const [text, list = ''] = explanation.split(HEADING)
  const references = list
    .split('\n')
    .map((line) => line.replace(/^-\s*/, '').trim())
    .filter(Boolean)
    .map((line) => {
      const saved = /^(.*?)\s*\((https:\/\/[^\s)]+)\)$/.exec(line)
      if (saved) return { title: saved[1], url: saved[2], isSearch: false }
      const terms = line.split(' | ')[0]
      return { title: line, url: `https://learn.microsoft.com/search/?terms=${encodeURIComponent(terms)}`, isSearch: true }
    })
  return { text: text.trim(), references }
}
