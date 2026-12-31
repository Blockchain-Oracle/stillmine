import { defineConfig, defineDocs } from 'fumadocs-mdx/config'

export const docs = defineDocs({
  dir: 'content/docs',
  docs: { postprocess: { includeProcessedMarkdown: true } },
})

type Part = {
  type: string
  tagName?: string
  value?: string
  properties?: Record<string, unknown>
  children?: Part[]
}
const all = (of: Part, name: string): Part[] =>
  (of.children ?? []).flatMap((part) => (part.tagName === name ? [part] : all(part, name)))
const words = (of: Part): string => of.value ?? (of.children ?? []).map(words).join('')

/** Three columns are too many for a phone. There each row stands by itself, so its cells carry their column's name. */
const namedCells = () => (page: Part) => {
  for (const table of all(page, 'table')) {
    const names = all(table, 'th').map(words)
    if (names.length < 3) continue
    table.properties = { ...table.properties, className: 'rows' }
    for (const row of all(table, 'tr'))
      for (const [i, cell] of all(row, 'td').entries())
        if (i) cell.properties = { ...cell.properties, 'data-name': names[i] }
  }
}

export default defineConfig({
  mdxOptions: {
    // What the search finds. Without this it also finds the tags that place our pictures.
    remarkStructureOptions: { types: ['heading', 'paragraph', 'blockquote', 'table'] },
    rehypePlugins: [namedCells],
  },
})
