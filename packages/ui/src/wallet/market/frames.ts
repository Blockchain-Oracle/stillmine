/** A drawing asks for its next picture here. Another size empties the paper, and then that picture can't wait (`now`). */
export function frames() {
  const waits = new Set<(at: number) => void>()
  return {
    now: () => {
      const all = [...waits]
      waits.clear()
      for (const draw of all) draw(performance.now())
    },
    soon: (draw: (at: number) => void) => {
      waits.add(draw)
      requestAnimationFrame((at) => {
        if (waits.delete(draw)) draw(at)
      })
    },
  }
}
