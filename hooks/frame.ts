// Pure layout: a sample and its history in, one row of colored runs out.
// Type-only imports, so a plain `node frame.ts` preview can render it too.
import type { Sample, Vitals } from '../types'
import { cells, faceAt, type Mood } from './faces.ts'

export type History = Omit<Vitals, 'now'>
export type Run = { text: string; color?: string; bold?: boolean }

const INK = {
  cpu: '#c3b1ff',
  ram: '#8fe3c4',
  gpu: '#ffb997',
  warm: '#ffd88a',
  hot: '#ff8fab',
  track: '#4a4c6a',
  muted: '#6f7299',
  soft: '#a9abc9',
} as const

const SPARK = '▁▂▃▄▅▆▇█'

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))

// Three crisp steps, no blending: pastel mixes turn muddy in between.
// Each metric keeps its own color while calm, turns butter when busy, rose when hot.
const heat = (base: string, pct: number): string => (pct >= 88 ? INK.hot : pct >= 70 ? INK.warm : base)

const merge = (cells: Run[]): Run[] =>
  cells.reduce<Run[]>((runs, c) => {
    const last = runs.at(-1)
    if (last && last.color === c.color && last.bold === c.bold) last.text += c.text
    else runs.push({ ...c })
    return runs
  }, [])

const spark = (base: string, values: number[], width: number): Run[] => {
  const tail = values.slice(-width)
  const blanks = Array<Run>(width - tail.length).fill({ text: SPARK[0]!, color: INK.track })
  const cells = tail.map(v => ({
    text: SPARK[clamp(Math.round((v / 100) * (SPARK.length - 1)), 0, SPARK.length - 1)]!,
    color: heat(base, v),
  }))
  return merge([...blanks, ...cells])
}

const gauge = (base: string, pct: number, width: number): Run[] => {
  const filled = clamp(Math.round((pct / 100) * width), pct > 0 ? 1 : 0, width)
  return merge([
    ...Array<Run>(filled).fill({ text: '▰', color: heat(base, pct) }),
    ...Array<Run>(width - filled).fill({ text: '▱', color: INK.track }),
  ])
}

const pct = (n: number) => `${Math.round(n)}%`.padStart(4)

type Detail = 'full' | 'short' | 'none'
type Variant = { graph: number; detail: Detail; face: boolean }

const ramPct = (s: Sample) => (s.ramUsedGb / s.ramTotalGb) * 100

const MOOD_INK: Record<Mood, string> = {
  sleepy: INK.soft,
  happy: INK.ram,
  busy: INK.warm,
  hot: INK.hot,
  dizzy: INK.hot,
}

// Mood follows activity (cpu, gpu); memory only matters once it is nearly full.
const mood = (s: Sample): Mood => {
  const busy = Math.max(s.cpu, s.gpu?.util ?? 0)
  if (ramPct(s) >= 92) return 'dizzy'
  if (busy >= 85) return 'hot'
  if (busy >= 55) return 'busy'
  if (busy >= 12) return 'happy'
  return 'sleepy'
}

const metric = (label: string, base: string, value: number, graph: Run[], detail: Run[]): Run[] => [
  { text: `${label} `, color: base, bold: true },
  ...(graph.length ? [...graph, { text: ' ' }] : []),
  { text: pct(value), color: heat(base, value), bold: true },
  ...detail,
]

const SEP: Run = { text: '  ·  ', color: INK.muted }

const build = (s: Sample, h: History, v: Variant, tick: number): Run[] => {
  const ram = ramPct(s)
  const parts: Run[][] = [
    metric('cpu', INK.cpu, s.cpu, v.graph ? spark(INK.cpu, h.cpu, v.graph) : [], []),
    metric(
      'ram',
      INK.ram,
      ram,
      v.graph ? gauge(INK.ram, ram, Math.max(4, Math.round(v.graph * 0.6))) : [],
      v.detail === 'none' ? [] : [{ text: ` ${s.ramUsedGb.toFixed(1)}/${s.ramTotalGb.toFixed(0)}G`, color: INK.soft }],
    ),
  ]
  if (s.gpu) {
    const g = s.gpu
    const temp: Run = { text: `${Math.round(g.tempC)}°`, color: heat(INK.soft, ((g.tempC - 45) / 40) * 100) }
    const detail: Run[] =
      v.detail === 'full'
        ? [{ text: ` ${g.usedGb.toFixed(1)}/${g.totalGb.toFixed(0)}G `, color: INK.soft }, temp]
        : v.detail === 'short'
          ? [{ text: ' ' }, temp]
          : []
    parts.push(metric('gpu', INK.gpu, g.util, v.graph ? spark(INK.gpu, h.gpu, v.graph) : [], detail))
  }
  const body = parts.flatMap((p, i) => (i === 0 ? p : [SEP, ...p]))
  if (!v.face) return body
  const m = mood(s)
  return [{ text: faceAt(m, tick), color: MOOD_INK[m] }, { text: ' ' }, ...body]
}

const VARIANTS: Variant[] = [
  { graph: 24, detail: 'full', face: true },
  { graph: 16, detail: 'full', face: true },
  { graph: 12, detail: 'full', face: true },
  { graph: 8, detail: 'full', face: true },
  { graph: 8, detail: 'short', face: true },
  { graph: 5, detail: 'short', face: true },
  { graph: 5, detail: 'short', face: false },
  { graph: 0, detail: 'short', face: true },
  { graph: 0, detail: 'short', face: false },
  { graph: 0, detail: 'none', face: false },
]

export const width = (runs: Run[]) => runs.reduce((n, r) => n + cells(r.text), 0)

export const frame = (s: Sample | null, h: History, columns: number, tick = 0): Run[] => {
  if (!s) return [{ text: `${faceAt('sleepy', tick)} warming up…`, color: INK.soft }]
  for (const v of VARIANTS) {
    const runs = build(s, h, v, tick)
    if (width(runs) <= columns) return runs
  }
  return build(s, h, VARIANTS.at(-1)!, tick)
}
