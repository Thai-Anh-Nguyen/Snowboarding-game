// ── engine/platform.ts — cross-platform auto-detect with hot-swap ──
// MOBILE = touch support AND coarse pointer; otherwise PC. Re-checked on
// resize/orientation change, and hot-swapped by the ACTIVE input: a real touch
// switches to mobile UI, a mouse move / keypress switches back to PC.

import { useEffect, useState } from 'react'

export type Platform = 'pc' | 'mobile'

export function detectPlatform(): Platform {
  const touch = typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0
  const coarse = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches
  return touch && coarse ? 'mobile' : 'pc'
}

export function usePlatform(): Platform {
  const [platform, setPlatform] = useState<Platform>(detectPlatform)

  useEffect(() => {
    const recheck = () => setPlatform(detectPlatform())

    // hot-swap on the input actually being used
    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch' && navigator.maxTouchPoints > 0) setPlatform('mobile')
      else if (e.pointerType === 'mouse') setPlatform('pc')
    }
    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') setPlatform('pc')
    }
    const onKeyDown = () => setPlatform('pc')

    window.addEventListener('resize', recheck)
    window.addEventListener('orientationchange', recheck)
    window.addEventListener('pointerdown', onPointerDown, true)
    window.addEventListener('pointermove', onPointerMove, true)
    window.addEventListener('keydown', onKeyDown, true)
    return () => {
      window.removeEventListener('resize', recheck)
      window.removeEventListener('orientationchange', recheck)
      window.removeEventListener('pointerdown', onPointerDown, true)
      window.removeEventListener('pointermove', onPointerMove, true)
      window.removeEventListener('keydown', onKeyDown, true)
    }
  }, [])

  return platform
}

// Haptics — enhancement only; silently unsupported on iOS Safari.
export function buzz(pattern: number | number[]): void {
  try {
    navigator.vibrate?.(pattern)
  } catch {
    // no haptics available
  }
}
