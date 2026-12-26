import type { BaseLayoutProps } from 'fumadocs-ui/layouts/shared'
import { APP, REPO } from './source'

export const shared: BaseLayoutProps = {
  githubUrl: REPO,
  nav: {
    title: (
      <>
        {/* biome-ignore lint/performance/noImgElement: a 600-byte drawing needs no image service */}
        <img src="/mark.svg" alt="" width={24} height={24} />
        <span className="whitespace-nowrap font-semibold text-[16px]">Stillmine docs</span>
      </>
    ),
  },
  links: [
    {
      type: 'custom',
      secondary: true,
      children: (
        <a className="open" href={APP}>
          Open Stillmine
        </a>
      ),
    },
  ],
}
