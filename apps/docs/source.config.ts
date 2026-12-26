import { defineConfig, defineDocs } from 'fumadocs-mdx/config'

export const docs = defineDocs({
  dir: 'content/docs',
  docs: { postprocess: { includeProcessedMarkdown: true } },
})

export default defineConfig({
  mdxOptions: {
    // What the search finds. Without this it also finds the tags that place our pictures.
    remarkStructureOptions: { types: ['heading', 'paragraph', 'blockquote', 'table'] },
  },
})
