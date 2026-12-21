import type { On, SessionMachine } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'

import type { Vitals } from '../types'

const BAND = {
  plugin: 'sysglow',
  component: 'AbovePrompt',
  props: {
    hasSurvey: false,
    isCollapsed: false,
    isWorking: false,
    maxRows: 6,
    bodyColumns: 120,
    scroll: { offset: 0, bodyRows: 5 },
    view: {},
  },
} as const

// The host the sampler is started on: PATH as given, plugin at /plugin.
const host = (on: On, path = '/usr/bin:.') => {
  mock.env(on, { PATH: path })
  on('session.machine', () => ({ value: { sysname: 'Linux' } as SessionMachine }))
  on('fs.stat', (_$, e) => ({
    // Every candidate exists, a planted ./node too: only the absolute-path rule keeps it out.
    value: { kind: /node(\.exe)?$/.test(e.path) ? 'file' : 'other', size: 1, mtimeMs: 0, isLink: false },
  }))
  on('ui.log', () => ({ value: undefined }))
  on('process.hookEnv', () => ({ value: { CLAUDE_PLUGIN_ROOT: '/plugin' } }))
}

const VITALS: Vitals = {
  now: { cpu: 42, ramUsedGb: 11.6, ramTotalGb: 15.6, gpu: { util: 93, usedGb: 1.6, totalGb: 8, tempC: 59 } },
  cpu: [10, 42],
  ram: [74, 74],
  gpu: [90, 93],
}

test('the band says it is warming up before the first sample', async $ => {
  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...BAND, surface })
    expect((await ui.find({ type: 'Text', text: /warming up/ }))?.text).toContain('warming up')
    await ui.unmount()
  }
})

test('the band shows cpu, ram and gpu from the stored sample', async ($, on) => {
  on('state.get', (_$, e, next) =>
    e.key === 'vitals' ? { value: { value: { shape: 'vitals-1', value: VITALS }, version: 1 } } : next(e),
  )
  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...BAND, surface })
    const row = (await ui.find({ type: 'Text', text: /cpu/ }))?.text ?? ''
    expect(row).toContain(' 42%')
    expect(row).toContain('11.6/16G')
    expect(row).toContain(' 93%')
    expect(row).toContain('59°')
    await ui.unmount()
  }
})

test('the band yields to a survey', async ($, on) => {
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>survey</Text>
  })
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal', props: { ...BAND.props, hasSurvey: true } })
  expect((await ui.find({ type: 'Text' }))?.text).toBe('survey')
  await ui.unmount()
})

test('samples streamed in split chunks reach the band, last line wins', async ($, on) => {
  mock.clock(on)
  host(on)
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('process.spawn', async function* (_$, _e, _next) {
    yield { stream: 'stdout', text: '{"cpu":5,"ramUsedGb":8,"ramTotalGb":16,"gpu":null}\n{"cpu":7' }
    yield { stream: 'stdout', text: '7,"ramUsedGb":8.5,"ramTotalGb":16,"gpu":null}\n' }
    return { value: { code: 0, signal: null } }
  })

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  const all = (await ui.find({ type: 'Text', text: /cpu/ }))?.text ?? ''
  expect(all).toContain(' 77%')
  expect(all).toContain('8.5/16G')
  expect(all).not.toContain('gpu')
  await ui.unmount()
})

test('the face plays its flipbook as the clock ticks', async ($, on) => {
  const clock = mock.clock(on)
  host(on)
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('process.spawn', async function* (_$, _e, _next) {
    yield { stream: 'stdout', text: '{"cpu":3,"ramUsedGb":8,"ramTotalGb":16,"gpu":null}\n' }
    return { value: { code: 0, signal: null } }
  })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  const seen = new Set<string>()
  for (let i = 0; i < 8; i++) {
    const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
    seen.add((await ui.find({ type: 'Text', text: /\(/ }))?.text ?? '')
    await ui.unmount()
    await clock.advance(500)
  }
  expect(seen.size).toBeGreaterThan(1)
})

test('the sampler runs node by absolute path, inside the plugin folder', async ($, on) => {
  const clock = mock.clock(on)
  host(on)
  const started: { argv: readonly string[]; cwd?: string }[] = []
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('process.spawn', async function* (_$, e, _next) {
    started.push({ argv: e.argv, cwd: e.cwd })
    return { value: { code: 0, signal: null } }
  })
  await $.session.start({ cwd: '/some/repo', surface: 'terminal', isInteractive: true })
  await clock.advance(0)
  expect(started[0]?.argv[0]).toBe('/usr/bin/node')
  expect(started[0]?.cwd).toBe('/plugin')
})

test('a node found only through a relative PATH entry is never run', async ($, on) => {
  const clock = mock.clock(on)
  host(on, '.:bin')
  const started: string[] = []
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('process.spawn', async function* (_$, e, _next) {
    started.push(e.argv[0] ?? '')
    return { value: { code: 0, signal: null } }
  })
  await $.session.start({ cwd: '/some/repo', surface: 'terminal', isInteractive: true })
  await clock.advance(0)
  expect(started).toEqual([])
})
