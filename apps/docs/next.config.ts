import { createMDX } from 'fumadocs-mdx/next'
import type { NextConfig } from 'next'

const config: NextConfig = {
  // Plain files, so the docs stay up on their own and need no server.
  output: 'export',
  images: { unoptimized: true },
  devIndicators: false,
}

export default createMDX()(config)
