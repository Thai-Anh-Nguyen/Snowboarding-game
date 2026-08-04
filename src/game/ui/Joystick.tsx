// ── ui/Joystick.tsx — mobile virtual joystick (left thumb) ──
// 110px base, 45px thumb; reports a normalized vector via onMove. Pointer
// events are captured and stopped so the game's tap/steer fallback never
// double-reads the same touch.

import { useRef, useState } from 'react'
import type * as React from 'react'

const BASE = 110
const THUMB = 45
const TRAVEL = (BASE - THUMB) / 2 // max thumb offset from center

export function Joystick({ onMove }: { onMove: (v: { x: number; y: number }) => void }) {
  const baseRef = useRef<HTMLDivElement>(null)
  const pointerId = useRef<number | null>(null)
  const [thumb, setThumb] = useState({ x: 0, y: 0 })
  const [active, setActive] = useState(false)

  const track = (e: React.PointerEvent) => {
    const el = baseRef.current
    if (!el) return
    const r = el.getBoundingClientRect()
    let dx = e.clientX - (r.left + r.width / 2)
    let dy = e.clientY - (r.top + r.height / 2)
    const len = Math.hypot(dx, dy)
    if (len > TRAVEL) {
      dx = (dx / len) * TRAVEL
      dy = (dy / len) * TRAVEL
    }
    setThumb({ x: dx, y: dy })
    onMove({ x: dx / TRAVEL, y: dy / TRAVEL })
  }

  const release = (e: React.PointerEvent) => {
    if (pointerId.current !== e.pointerId) return
    pointerId.current = null
    setActive(false)
    setThumb({ x: 0, y: 0 })
    onMove({ x: 0, y: 0 }) // release MUST zero movement
  }

  return (
    <div
      ref={baseRef}
      onPointerDown={(e) => {
        e.stopPropagation()
        if (pointerId.current !== null) return
        pointerId.current = e.pointerId
        e.currentTarget.setPointerCapture?.(e.pointerId)
        setActive(true)
        track(e)
      }}
      onPointerMove={(e) => {
        e.stopPropagation()
        if (pointerId.current === e.pointerId) track(e)
      }}
      onPointerUp={release}
      onPointerCancel={release}
      style={{
        position: 'absolute',
        left: 'calc(24px + env(safe-area-inset-left))',
        bottom: 'calc(28px + env(safe-area-inset-bottom))',
        width: BASE,
        height: BASE,
        borderRadius: '50%',
        background: active ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.18)',
        border: '2px solid rgba(255,255,255,0.5)',
        backdropFilter: 'blur(2px)',
        touchAction: 'none',
        zIndex: 20,
      }}
    >
      <div
        style={{
          position: 'absolute',
          left: '50%',
          top: '50%',
          width: THUMB,
          height: THUMB,
          borderRadius: '50%',
          background: 'rgba(255,255,255,0.85)',
          boxShadow: '0 2px 8px rgba(29,58,95,0.35)',
          transform: `translate(calc(-50% + ${thumb.x}px), calc(-50% + ${thumb.y}px))`,
          transition: active ? 'none' : 'transform 0.15s ease-out',
        }}
      />
    </div>
  )
}
