/** 24 new words, and which three of them are asked. Kept in memory only, for as long as the page is open. */
import { useEffect, useState } from 'react'

const words = () => import('@stillmine/core/keys/words')
export const useNewWords = () => {
  const [all, setAll] = useState<string[]>()
  useEffect(() => {
    let here = true
    void words().then(({ newWords }) => here && setAll(newWords().split(' ')))
    return () => {
      here = false
    }
  }, [])
  return all
}

/** Three of their places, each with a few words to choose from. */
export function useQuestions(all: string[]) {
  const [asked, setAsked] = useState<{ n: number; among: string[] }[]>([])
  useEffect(() => {
    let here = true
    void words().then(
      ({ ask, choices }) => here && setAsked(ask().map((n) => ({ n, among: choices(all, n) }))),
    )
    return () => {
      here = false
    }
  }, [all])
  return asked
}
