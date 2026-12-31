/** The files the drawing needs: the drawer itself, and our letters. By the name each has once everything is packed. */
import { createRequire } from 'node:module'

const from = createRequire(import.meta.url)
const letters = (weight: string) => from.resolve(`@expo-google-fonts/geist/${weight}/Geist_${weight}.ttf`)
export const BESIDE = {
  'resvg.wasm': from.resolve('@resvg/resvg-wasm/index_bg.wasm'),
  'geist-500.ttf': letters('500Medium'),
  'geist-600.ttf': letters('600SemiBold'),
}
