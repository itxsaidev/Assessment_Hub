import { config } from '@/config'
import { graphRequest } from './graph-client'

export interface ItemMeta {
  itemId: string
  etag: string
  authorId?: string
  authorEmail?: string
}

export type ListItem<T> = T & ItemMeta

interface GraphItem {
  id: string
  eTag: string
  createdBy?: { user?: { id?: string; email?: string } }
  fields: Record<string, unknown>
}

interface Page {
  value: GraphItem[]
  '@odata.nextLink'?: string
}

interface ListOptions {
  filter?: string
  orderBy?: string
}

let siteId: Promise<string> | undefined

function getSiteId(): Promise<string> {
  const { hostname, pathname } = new URL(config.siteUrl)
  siteId ??= graphRequest<{ id: string }>(`/sites/${hostname}:${pathname}?$select=id`).then(
    (site) => site.id,
    (error) => {
      siteId = undefined // let the next call try again
      throw error
    },
  )
  return siteId
}

export const odataString = (value: string) => `'${value.replaceAll("'", "''")}'`

/**
 * Typed create, read, update and delete for one existing SharePoint list.
 * Property names are the SharePoint column names, and `blank` supplies the column set
 * plus the value to use when SharePoint omits an empty column.
 */
export function createListRepository<T extends object>(listName: string, blank: T, titleColumn: keyof T & string) {
  const columns = Object.keys(blank) as (keyof T & string)[]
  const itemsPath = async () => `/sites/${await getSiteId()}/lists/${listName}/items`

  const toItem = (item: GraphItem): ListItem<T> => {
    const data = { ...blank }
    for (const column of columns) {
      const value = item.fields[column]
      if (value !== undefined && value !== null) data[column] = value as T[typeof column]
    }
    const user = item.createdBy?.user
    return { ...data, itemId: item.id, etag: item.eTag, authorId: user?.id, authorEmail: user?.email }
  }

  /** Keeps only real columns; blank text becomes null, which clears the column. */
  const toFields = (data: Partial<T>) =>
    Object.fromEntries(
      columns.filter((column) => data[column] !== undefined).map((column) => [column, data[column] === '' ? null : data[column]]),
    )

  return {
    async list({ filter, orderBy }: ListOptions = {}): Promise<ListItem<T>[]> {
      const query = [
        '$select=id,eTag,createdBy',
        `$expand=fields($select=${columns.join(',')})`,
        '$top=1000',
        ...(filter ? [`$filter=${encodeURIComponent(filter)}`] : []),
        ...(orderBy ? [`$orderby=${encodeURIComponent(orderBy)}`] : []),
      ].join('&')
      const items: ListItem<T>[] = []
      let next: string | undefined = `${await itemsPath()}?${query}`
      while (next) {
        const page: Page = await graphRequest<Page>(next)
        items.push(...page.value.map(toItem))
        next = page['@odata.nextLink']
      }
      return items
    },

    async create(data: T): Promise<void> {
      const fields = Object.fromEntries(Object.entries(toFields(data)).filter(([, value]) => value !== null))
      // Title is SharePoint's built-in link column; filling it keeps the list usable in SharePoint itself.
      await graphRequest(await itemsPath(), { method: 'POST', body: { fields: { Title: data[titleColumn], ...fields } } })
    },

    /** Pass `etag` to refuse the update if someone else changed the item first. */
    async update(itemId: string, changes: Partial<T>, etag?: string): Promise<void> {
      await graphRequest(`${await itemsPath()}/${itemId}/fields`, { method: 'PATCH', body: toFields(changes), ifMatch: etag })
    },

    async remove(itemId: string): Promise<void> {
      await graphRequest(`${await itemsPath()}/${itemId}`, { method: 'DELETE' })
    },
  }
}
