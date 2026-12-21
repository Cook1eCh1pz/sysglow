export type Gpu = { util: number; usedGb: number; totalGb: number; tempC: number }

export type Sample = {
  cpu: number
  ramUsedGb: number
  ramTotalGb: number
  gpu: Gpu | null
}

export type Vitals = {
  now: Sample | null
  cpu: number[]
  ram: number[]
  gpu: number[]
}

declare module 'claude-code' {
  interface PluginState {
    sysglow: { vitals: Shaped<Vitals>; tick: number }
  }
}
