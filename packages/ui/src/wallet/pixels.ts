/** The dots of a picture, drawn as a square of `side` by `side`: red, green, blue and how solid, from 0 to 255. */
export async function pixelsOf(picture: string, side: number): Promise<ArrayLike<number>> {
  const img = new Image()
  img.crossOrigin = 'anonymous'
  img.src = picture
  await img.decode()
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = side
  const to = canvas.getContext('2d', { willReadFrequently: true })
  if (!to) return []
  to.drawImage(img, 0, 0, side, side)
  return to.getImageData(0, 0, side, side).data
}
