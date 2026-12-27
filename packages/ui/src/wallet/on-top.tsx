/** What a link is about, for the top of a page. Small, because the first page shows it too. */
import { t } from '@lingui/core/macro'
import { toUnits } from '@stillmine/core/money'
import { called as plainly } from '@stillmine/core/words'
import { Coins } from './drawn.tsx'
import type { Asked } from './link.ts'
import { codeOf, exact } from './pieces.tsx'

/** What they were asked for, where their money will be. Nothing when the link leaves the amount to them. */
export const onTop = (asked: Pick<Asked, 'link' | 'held'> | undefined, called = plainly) =>
  asked?.link.kind === 'take'
    ? asked.held && sentIn(asked.held, called)
    : asked?.link.kind === 'ask' && asked.link.ask.amount
      ? {
          above: t`To ${called(asked.link.ask.to)}`,
          held: <Coins amount={exact(toUnits(asked.link.ask.amount))} code={codeOf(asked.link.ask.coin)} />,
        }
      : undefined

/** What somebody sent. Their address says nothing to whoever doesn't know them, so it isn't what's on top. */
export const sentIn = (h: NonNullable<Asked['held']>, called = plainly) => ({
  above: called(h.by) === plainly(h.by) ? t`Sent to you` : t`${called(h.by)} sent you`,
  held: <Coins amount={exact(toUnits(h.amount))} code={h.coin.code} />,
})
