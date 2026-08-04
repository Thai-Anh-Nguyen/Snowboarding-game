// ── game/strings.ts — every user-facing string, written once per platform ──
// The UI always displays STRINGS[platform].key; PC text never references touch,
// mobile text never references keys.

import type { Platform } from '../engine/platform'

type StringTable = {
  titleTagline: string
  titleStart: string
  titleControls: string
  legendLines: string[]   // key/touch legend shown on first spawn, fades
  crashRestart: string
  pauseTitle: string
  pauseResume: string
  pauseHint: string
}

export const STRINGS: Record<Platform, StringTable> = {
  pc: {
    titleTagline: 'carve the slope — dodge the trees',
    titleStart: 'CLICK TO RIDE',
    titleControls: '◀ ▶ or A / D to carve · SPACE to start · ESC to pause',
    legendLines: ['◀ ▶ / A D — carve', 'ESC — pause'],
    crashRestart: 'press SPACE to restart',
    pauseTitle: 'PAUSED',
    pauseResume: 'RESUME',
    pauseHint: 'press ESC to resume',
    },
  mobile: {
    titleTagline: 'carve the slope — dodge the trees',
    titleStart: 'TAP TO RIDE',
    titleControls: 'drag the joystick to carve',
    legendLines: ['drag joystick to carve'],
    crashRestart: 'tap to restart',
    pauseTitle: 'PAUSED',
    pauseResume: 'RESUME',
    pauseHint: 'tap resume to continue',
  },
}
