import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Sample, Vitals } from '../types'
import { TICK_MS } from './faces.ts'
import { frame } from './frame.ts'
import { SAMPLER } from './sampler.ts'

const KEEP = 32
const EMPTY: Vitals = { now: null, cpu: [], ram: [], gpu: [] }

// Bump the tag when Vitals changes shape: it declines what an older load stored.
const vitals = atom({ plugin: 'sysglow', key: 'vitals' } as const, EMPTY, { shape: 'vitals-1' })

// The face's flipbook frame: a plain counter, bumped every TICK_MS.
const tick = atom({ plugin: 'sysglow', key: 'tick' } as const, 0)

const push = (list: number[], n: number) => [...list, n].slice(-KEEP)

const record = (v: Vitals, s: Sample): Vitals => ({
  now: s,
  cpu: push(v.cpu, s.cpu),
  ram: push(v.ram, (s.ramUsedGb / s.ramTotalGb) * 100),
  gpu: s.gpu ? push(v.gpu, s.gpu.util) : v.gpu,
})

// Absolute path to node, from absolute PATH entries only. A bare 'node' would
// let Windows run a node.exe planted in whatever folder Claude Code was opened in.
const findNode = async ($: EngineInterface): Promise<string | null> => {
  const isWindows = (await $.session.machine()).sysname === 'Windows_NT'
  const path = (await $.env.get('PATH')) ?? (await $.env.get('Path')) ?? ''
  const isAbsolute = (dir: string) => (isWindows ? /^[A-Za-z]:[\\/]/.test(dir) : dir.startsWith('/'))
  const dirs = path.split(isWindows ? ';' : ':').filter(isAbsolute)
  for (const dir of dirs) {
    const candidate = `${dir.replace(/[\\/]+$/, '')}${isWindows ? '\\node.exe' : '/node'}`
    const found = await $.fs.stat(candidate).catch(() => null)
    if (found?.kind === 'file') return candidate
  }
  return null
}

// One node child for the module's life; if it dies, try again in 5 s.
const sample = async ($: EngineInterface) => {
  let pending = ''
  try {
    const node = await findNode($)
    if (!node) {
      $.ui.log('sysglow: no node on PATH', { to: 'debug' })
      return
    }
    // Run inside the plugin's own folder, never the project the session opened.
    const { CLAUDE_PLUGIN_ROOT: cwd } = await $.process.hookEnv()
    for await (const chunk of $.process.spawn({ argv: [node, '-e', SAMPLER], cwd })) {
      if (!('text' in chunk) || chunk.stream !== 'stdout') continue
      pending += chunk.text
      const lines = pending.split('\n')
      pending = lines.pop() ?? ''
      const last = lines.filter(Boolean).at(-1)
      if (!last) continue
      const s = JSON.parse(last) as Sample
      await update($, vitals, v => record(v, s))
    }
  } catch (err) {
    $.ui.log(`sysglow sampler: ${String(err)}`, { to: 'debug' })
  }
  $.clock.after(5000, () => void sample($))
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const started = await next(e)
    void sample($)
    $.clock.every(TICK_MS, () => void update($, tick, n => n + 1))
    return started
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e)
    const [v, t] = await Promise.all([read($, vitals), read($, tick)])
    const { Text } = $.ui.resolve(e)
    const runs = frame(v.now, v, e.props.bodyColumns, t)

    return (
      <Text wrap="truncate-end">
        {runs.map(r => (
          <Text color={r.color} bold={r.bold}>
            {r.text}
          </Text>
        ))}
      </Text>
    )
  })
}
