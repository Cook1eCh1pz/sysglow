// Runs as `node -e SAMPLER`: prints one JSON Sample per second on stdout.
// GPU comes from a one-shot nvidia-smi per tick (about 80 ms), so no
// long-lived grandchild can outlive this process. No NVIDIA GPU: gpu is null.
// nvidia-smi is run by absolute path only, found in the driver's own folders or
// absolute PATH entries, so a copy planted in the working folder is never run.
export const SAMPLER = String.raw`
const os = require('os')
const fs = require('fs')
const path = require('path')
const { execFile } = require('child_process')

const findNvidiaSmi = () => {
  const isWindows = process.platform === 'win32'
  const name = isWindows ? 'nvidia-smi.exe' : 'nvidia-smi'
  const known = isWindows
    ? [
        path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', name),
        path.join(process.env.ProgramFiles || 'C:\\Program Files', 'NVIDIA Corporation', 'NVSMI', name),
      ]
    : []
  const onPath = (process.env.PATH || '').split(path.delimiter).filter(d => path.isAbsolute(d)).map(d => path.join(d, name))
  return [...known, ...onPath].find(p => { try { return fs.statSync(p).isFile() } catch { return false } }) || null
}
const NVIDIA_SMI = findNvidiaSmi()
const GB = 1024 ** 3
let prev = os.cpus().map(c => c.times)
let gpu = null
let gpuBusy = false
let hasNvidia = NVIDIA_SMI !== null
let misses = 0

const pollGpu = () => {
  if (!hasNvidia || gpuBusy) return
  gpuBusy = true
  execFile(NVIDIA_SMI,
    ['--query-gpu=utilization.gpu,memory.used,memory.total,temperature.gpu', '--format=csv,noheader,nounits'],
    { timeout: 2000, windowsHide: true, cwd: os.tmpdir() },
    (err, out) => {
      gpuBusy = false
      // Keep the last reading through a hiccup so the row does not jump.
      if (err) { if (err.code === 'ENOENT') hasNvidia = false; if (++misses >= 3 || !hasNvidia) gpu = null; return }
      misses = 0
      const rows = String(out).trim().split(/\r?\n/).map(l => l.split(',').map(Number)).filter(v => v.length >= 4 && v.every(n => !Number.isNaN(n)))
      if (!rows.length) { gpu = null; return }
      const top = rows.reduce((a, b) => (b[0] > a[0] ? b : a))
      gpu = { util: top[0], usedGb: top[1] / 1024, totalGb: top[2] / 1024, tempC: top[3] }
    })
}

const cpuPct = () => {
  const cur = os.cpus().map(c => c.times)
  let idle = 0, total = 0
  cur.forEach((t, i) => {
    const p = prev[i] || t
    const d = k => t[k] - p[k]
    idle += d('idle')
    total += d('user') + d('nice') + d('sys') + d('idle') + d('irq')
  })
  prev = cur
  return total > 0 ? 100 * (1 - idle / total) : 0
}

process.stdout.on('error', () => process.exit(0))
pollGpu()
setInterval(() => {
  pollGpu()
  const ramTotal = os.totalmem()
  process.stdout.write(JSON.stringify({
    cpu: cpuPct(),
    ramUsedGb: (ramTotal - os.freemem()) / GB,
    ramTotalGb: ramTotal / GB,
    gpu,
  }) + '\n')
}, 1000)
`
