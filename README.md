# sysglow

A cozy, live CPU / RAM / GPU row for [Claude Code](https://claude.com/claude-code), drawn right above the prompt box, with a little kaomoji that reacts to how hard your machine is working.

```
(^_^)/~~  cpu ▁▁▂▃▅▇▆▅▃▂▁▂▃▅▆▅▃▂▁▁▂▂▃▅  42%  ·  ram ▰▰▰▰▰▰▰▰▰▰▱▱▱▱  70% 11.0/16G  ·  gpu ▁▁▂▃▂▁▁▁▂▃▅▃▂▁▁▁▂▂▁▁▁▂▁▁   7% 2.3/8G 61°
╭──────────────────────────────────────────────────────────────────────────────────────╮
│ > _                                                                                  │
╰──────────────────────────────────────────────────────────────────────────────────────╯
  your status line (claude-hud, or whatever you use) stays down here, untouched
```

It is a **plugin** (a hooks module, sometimes called a mod), not a skill: it adds a row to Claude Code's interface instead of giving Claude instructions. It does not replace your `statusLine`, so it sits happily beside [claude-hud](https://github.com/jarrodwatts/claude-hud) or any other status line.

## Install

At the prompt of a Claude Code terminal session:

```
/plugin install sysglow --marketplace Cook1eCh1pz/sysglow
```

Answer `y` to add the marketplace, then pick a scope (user scope is first; press Enter). The row appears right away.

From a shell:

```
claude plugin install sysglow --marketplace Cook1eCh1pz/sysglow
```

In the desktop app, where `/plugin` does not run: click **+** next to the prompt box, then **Plugins**, **Add marketplace** with `Cook1eCh1pz/sysglow`, then **Add plugin**.

## What you see

| Part | Example | Meaning |
| --- | --- | --- |
| face | `(^_^)/~~` | an animated kaomoji whose mood follows your CPU and GPU load |
| cpu | `▁▂▃▅▇▆▅ 42%` | a sparkline (tiny bar chart) of the last few seconds, then the current load |
| ram | `▰▰▰▰▱▱ 70% 11.0/16G` | a fill gauge, the percent used, then used / total gigabytes |
| gpu | `▁▂▃▂▁ 7% 2.3/8G 61°` | sparkline, GPU load, video memory used / total, temperature (NVIDIA only) |

Each metric has its own pastel color while calm (cpu lavender, ram mint, gpu peach), turns **butter** at 70% and **rose** at 88%.

The row refreshes every second and the face animates twice a second. On a narrow terminal it drops detail step by step so it always fits on one line:

```
wide    (^_^)    cpu ▁▁▁▂▂▂▁▁   3%  ·  ram ▰▰▰▰▱  74% 11.6/16G  ·  gpu ▁▁▁▁▁▁▁▁   2% 1.6/8G 52°
middle  cpu ▂▂▂▁▁   3%  ·  ram ▰▰▰▱  74% 11.6/16G  ·  gpu ▁▁▁▁▁   2% 52°
narrow  cpu   3%  ·  ram  74%  ·  gpu   2%
```

## The faces

Faces come from Wikipedia's [List of emoticons](https://en.wikipedia.org/wiki/List_of_emoticons). Each mood has a shelf of little flipbook scenes; a scene loops for about 8 seconds, then another from the same shelf takes over.

| Mood | When | Some scenes |
| --- | --- | --- |
| sleepy | cpu and gpu under 12% | `(-_-)` → `(-_-)zzz`, `( ^^)_旦~~` (tea), `(︶｡︶✽)` |
| happy | light work | `(^_^)` blink, `(^_-)-☆` wink, `(^_^)/~~~` wave, `(✿◠‿◠)`, `\(^o^)/` |
| busy | 55% and up | `( ..)φφφ` taking notes, `♪┏(・o･)┛♪` dancing, `ᕕ( ᐛ )ᕗ`, `(・_・;)` sweat |
| hot | 85% and up | `(╯°□°)╯︵┻━┻` table flip, `` ε=ε=┌(;´Д`)ﾉ `` running, `` ヽ(`Д´)ﾉ `` |
| dizzy | RAM 92% and up | `(@_@)` ↔ `(+_+)`, `(T_T)` ↔ `(ToT)` |

## Requirements

- Claude Code with plugin hooks modules (any recent version).
- `node` on your `PATH`. Claude Code's own install usually covers this. The sampler is a tiny Node script that reads CPU and RAM through Node's `os` module.
- GPU stats need an NVIDIA GPU with `nvidia-smi`. Without one, the GPU part is simply left out.

Works on Windows, macOS and Linux.

## How it works

```
node sampler ──(one JSON line per second)──▶ sysglow state ──▶ row above the prompt
   │  os.cpus(), os.totalmem(), os.freemem()          ▲
   └─ nvidia-smi, one quick query per tick            └── face tick, every 500 ms
```

- `hooks/sampler.ts`: the Node script, started once per session. It runs `nvidia-smi` as a one-shot query each tick (about 80 ms), so no long-lived helper process can outlive Claude Code.
- `node` and `nvidia-smi` are always run by absolute path, found in the driver's folders or in absolute `PATH` entries, and the sampler runs inside the plugin's own folder. A `node.exe` or `nvidia-smi.exe` planted in a project you open is never run.
- `hooks/frame.ts`: pure layout, turning one sample plus history into colored runs that fit the width.
- `hooks/faces.ts`: the kaomoji shelves, the flipbook timing, and terminal cell widths for wide characters.
- `hooks/register.tsx`: wires it together. It starts the sampler on `session.start` and draws the row on `ui.render` for `AbovePrompt`.

## Customize

Colors live in `INK` at the top of `hooks/frame.ts`. Faces live in `SCENES` in `hooks/faces.ts`: add a scene as a list of frames. Mood thresholds are in `mood()` in `hooks/frame.ts`.

## Develop

```
claude --plugin-dir .          # run Claude Code with this folder loaded
claude plugin validate .       # check the manifest and hooks module
claude plugin test .           # run tests/band.test.tsx in the engine
```

## License

MIT
