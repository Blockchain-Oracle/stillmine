/** Puts a file among this person's downloads. False when they changed their mind, where that can be known. */
export async function saveFile(name: string, text: string, type: string): Promise<boolean> {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
  return true
}
