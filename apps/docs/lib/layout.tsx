import type { BaseLayoutProps } from 'fumadocs-ui/layouts/shared'
import { APP, REPO, X } from './source'

export const shared: BaseLayoutProps = {
  githubUrl: REPO,
  nav: {
    title: (
      <>
        {/* biome-ignore lint/performance/noImgElement: a 600-byte drawing needs no image service */}
        <img src="/mark.png" alt="" width={24} height={24} />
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
    {
      type: 'icon',
      url: X,
      external: true,
      text: 'X',
      label: 'X @StillmineWallet',
      icon: (
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
      ),
    },
  ],
}
