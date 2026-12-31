/** What the phone's widgets are drawn from, before and while they move. */

/** Bitcoin's real way over twelve days, four hours a candle, in thousandths from the top: open, high, low, close. */
export const CANDLES = [
  [663, 609, 676, 643],
  [643, 642, 768, 722],
  [722, 694, 752, 715],
  [715, 699, 757, 722],
  [722, 596, 797, 738],
  [738, 656, 746, 670],
  [670, 659, 832, 731],
  [731, 726, 857, 849],
  [849, 779, 872, 794],
  [794, 794, 938, 906],
  [906, 872, 977, 902],
  [902, 861, 972, 954],
  [954, 898, 1000, 922],
  [922, 805, 954, 811],
  [811, 800, 980, 935],
  [935, 824, 952, 889],
  [890, 839, 919, 851],
  [851, 838, 937, 866],
  [867, 296, 869, 510],
  [510, 494, 692, 647],
  [647, 584, 661, 591],
  [591, 587, 648, 620],
  [620, 596, 769, 696],
  [696, 629, 701, 640],
  [639, 600, 672, 644],
  [644, 616, 663, 630],
  [630, 520, 635, 539],
  [539, 453, 542, 473],
  [473, 256, 493, 327],
  [327, 247, 475, 467],
  [467, 309, 490, 350],
  [351, 290, 365, 329],
  [329, 213, 350, 264],
  [264, 149, 298, 196],
  [196, 185, 360, 315],
  [315, 298, 340, 316],
  [316, 202, 343, 257],
  [257, 225, 399, 378],
  [378, 341, 417, 348],
  [348, 315, 426, 339],
  [339, 301, 353, 327],
  [327, 277, 342, 310],
  [310, 310, 382, 332],
  [332, 315, 362, 339],
  [339, 287, 355, 297],
  [297, 215, 305, 241],
  [241, 223, 341, 252],
  [251, 188, 264, 215],
  [215, 199, 391, 341],
  [341, 318, 456, 434],
  [434, 434, 560, 516],
  [517, 456, 529, 497],
  [497, 388, 503, 441],
  [441, 421, 485, 435],
  [435, 354, 450, 376],
  [376, 339, 421, 359],
  [359, 338, 452, 447],
  [447, 399, 494, 477],
  [477, 430, 530, 477],
  [477, 467, 553, 536],
  [536, 478, 538, 506],
  [505, 455, 532, 530],
  [530, 396, 558, 431],
  [431, 381, 442, 425],
  [425, 345, 440, 394],
  [394, 386, 490, 457],
  [457, 216, 486, 241],
  [241, 0, 247, 86],
  [86, 40, 125, 67],
  [67, 62, 148, 94],
  [94, 70, 288, 288],
  [288, 269, 393, 362],
] as const
/** So many stand on the graph at once. The rest come one by one. */
export const SHOWN = 31
/** Where the graph has to be so that candle `last` is its newest and `many` can be seen: how far along and up, how wide and tall. */
export function placeOf(last: number, many = SHOWN) {
  const seen = CANDLES.slice(last - many + 1, last + 1)
  const top = Math.min(...seen.map(([, high]) => high))
  const [wide, tall] = [SHOWN / many, 100 / (Math.max(...seen.map(([, , low]) => low)) - top)]
  return [(many - 1 - last) * 10 * wide, -top * tall, wide, tall] as const
}
export const graph = ([along, up, wide, tall]: readonly [number, number, number, number]) =>
  `translate(${along.toFixed(2)}px, ${up.toFixed(2)}px) scale(${wide.toFixed(4)}, ${tall.toFixed(5)})`

/** The threads between two people: one wave, each a little later than the one before, and all meet at both ends. */
export const THREADS = 6
export const threadAt = (x: number, line: number, turned = 0) =>
  30 + 15 * Math.sin(Math.PI * x) * Math.sin(x * Math.PI * 3 + line * 0.42 - turned)
export const thread = (line: number, turned = 0) =>
  Array.from({ length: 41 }, (_, step) => {
    const x = step / 40
    return `${step ? 'L' : 'M'}${x * 100} ${threadAt(x, line, turned).toFixed(1)}`
  }).join('')
