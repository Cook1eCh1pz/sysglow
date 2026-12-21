// Kaomoji from Wikipedia's "List of emoticons", grouped by mood. Each scene
// is a tiny flipbook: one frame per animation tick, looped. The mood picks the
// shelf; every few seconds a different scene from that shelf takes over.

export type Mood = 'sleepy' | 'happy' | 'busy' | 'hot' | 'dizzy'
type Scene = readonly string[]

export const SCENES: Record<Mood, readonly Scene[]> = {
  sleepy: [
    ['(-_-)', '(-_-)z', '(-_-)zz', '(-_-)zzz'],
    ['(︶｡︶✽)', '(︶｡︶✽)', '(︶｡︶✽) z'],
    ['( ^^)_旦', '( ^^)_旦~', '( ^^)_旦~~'],
    ['(=_=)', '(=_=)', '(-_-)', '(=_=)'],
  ],
  happy: [
    ['(^_^)', '(^_^)', '(^_^)', '(-_-)'],
    ['(^_^)', '(^_-)', '(^_-)-☆', '(^_^)'],
    ['(^_^)/', '(^_^)/~', '(^_^)/~~', '(^_^)/~~~'],
    ['(✿◠‿◠)', '(✿◠‿◠)', '(✿-‿-)'],
    ['(・∀・)', '(・∀・)', '(・∀・)ノ'],
    ['(^o^)', '\\(^o^)/', '(^o^)', '\\(^o^)/'],
    ['ヽ(´ー｀)ノ', 'ヽ(´ー｀)ﾉ', '(´ー｀)'],
  ],
  busy: [
    ['( ..)φ', '( ..)φφ', '( ..)φφφ'],
    ['♪┏(・o･)┛♪', '♪┗( ･o･)┓♪'],
    ['ᕕ( ᐛ )ᕗ', 'ᕙ( ᐛ )ᕗ'],
    ['(・_・;)', '(・_・;;)', '(・_・;)'],
    ['(^_^;)', '(-_-;)', '(~_~;)'],
    ['(°_°)', '(°-°)', '(°.°)'],
  ],
  hot: [
    ['(°□°)  ┬─┬', '(╯°□°)╯ ┬─┬', '(╯°□°)╯︵┻━┻'],
    ['ε=┌(;´Д`)ﾉ', 'ε=ε=┌(;´Д`)ﾉ', 'ε=ε=ε=┌(;´Д`)ﾉ'],
    ['ヽ(`Д´)ﾉ', 'ヾ(`Д´)ﾉ'],
    ['(>_<)', '(>_<)', '(>w<)'],
    ['Σ(ﾟДﾟ)', '(ﾟДﾟ)', 'Σ(ﾟДﾟ)'],
  ],
  dizzy: [
    ['(@_@)', '(+_+)', '(@_@)'],
    ['(T_T)', '(ToT)', '(T_T)'],
  ],
}

// Terminal cells a character takes: CJK, fullwidth forms and emoji take two.
const isWide = (cp: number) =>
  (cp >= 0x1100 && cp <= 0x115f) ||
  (cp >= 0x2e80 && cp <= 0xa4cf && cp !== 0x303f) ||
  (cp >= 0xac00 && cp <= 0xd7a3) ||
  (cp >= 0xf900 && cp <= 0xfaff) ||
  (cp >= 0xfe30 && cp <= 0xfe4f) ||
  (cp >= 0xff00 && cp <= 0xff60) ||
  (cp >= 0xffe0 && cp <= 0xffe6) ||
  (cp >= 0x1f300 && cp <= 0x1faff)

export const cells = (text: string) =>
  [...text].reduce((n, ch) => n + (isWide(ch.codePointAt(0) ?? 0) ? 2 : 1), 0)

// Each frame pads to its mood's widest, so the stats beside the face hold still
// while a scene plays; they move only when the mood itself changes.
const SLOT = Object.fromEntries(
  Object.entries(SCENES).map(([mood, shelf]) => [mood, Math.max(...shelf.flat().map(cells))]),
) as Record<Mood, number>

export const TICK_MS = 500
const TICKS_PER_SCENE = 16

// Cheap, stable shuffle: the same tick always shows the same frame.
const pick = (n: number, len: number) => ((n * 2654435761) >>> 0) % len

export const faceAt = (mood: Mood, tick: number): string => {
  const shelf = SCENES[mood]
  const scene = shelf[pick(Math.floor(tick / TICKS_PER_SCENE), shelf.length)]!
  const text = scene[tick % scene.length]!
  return text + ' '.repeat(SLOT[mood] - cells(text))
}
