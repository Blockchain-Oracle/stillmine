/** A year of history, for a spreadsheet or whoever does their taxes. */
import { asFile } from '@stillmine/core/read/activity'
import { historySince } from '@stillmine/core/read/query'
import { useState } from 'react'
import { saveFile } from '../../save.ts'
import { useAroundWallet, useSaved } from '../bindings.tsx'

const YEAR = 365 * 86_400_000
export function useFile() {
  const { server } = useAroundWallet()
  const { network, owner, guard } = useSaved()
  const [rows, setRows] = useState(0)
  const [is, setIs] = useState<'busy' | 'done' | 'failed'>()
  const save = async () => {
    setIs('busy')
    setRows(0)
    try {
      const all = await historySince(server, network, owner, Date.now() - YEAR, setRows, guard)
      // The mark at the front tells spreadsheets it's UTF-8.
      const name = `stillmine-${new Date().toISOString().slice(0, 10)}.csv`
      setIs((await saveFile(name, `\ufeff${asFile(all)}`, 'text/csv')) ? 'done' : undefined)
    } catch {
      setIs('failed')
    }
  }
  return { rows, is, save }
}
