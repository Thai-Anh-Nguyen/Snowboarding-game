// ── App.tsx — React shell: canvas mount + platform-adaptive DOM overlays ──
// The scene/render loop live in src/game/game.ts; React owns only the HUD.
// Platform (pc | mobile) is auto-detected and hot-swapped by engine/platform.

import { useEffect, useRef, useState } from 'react'
import { useInput } from './engine/input'
import { audio } from './engine/audio'
import { usePlatform, buzz } from './engine/platform'
import { startGame, type GameHandle, type UiSnapshot } from './game/game'
import { STRINGS } from './game/strings'
import { Joystick } from './game/ui/Joystick'
import { ASSETS } from './assets'

const UI_FONT = "'Trebuchet MS', 'Segoe UI', system-ui, sans-serif"

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const gameRef = useRef<GameHandle | null>(null)
  const { inputRef, handlers } = useInput()
  const platform = usePlatform()
  const S = STRINGS[platform]
  const [ui, setUi] = useState<UiSnapshot>({ phase: 'title', distance: 0, best: 0, paused: false })
  const [muted, setMuted] = useState(false)
  const [legendVisible, setLegendVisible] = useState(false)
  const legendShownRef = useRef(false)

  useEffect(() => {
    if (!canvasRef.current) return
    const game = startGame(canvasRef.current, inputRef, setUi)
    gameRef.current = game
    return () => {
      gameRef.current = null
      game.dispose()
    }
  }, [inputRef])

  // control legend on first spawn, fades after 5s
  useEffect(() => {
    if (ui.phase === 'riding' && !legendShownRef.current) {
      legendShownRef.current = true
      setLegendVisible(true)
      const t = setTimeout(() => setLegendVisible(false), 5000)
      return () => clearTimeout(t)
    }
  }, [ui.phase])

  // audio: load + start BGM (starts on first gesture via engine unlock)
  useEffect(() => {
    let alive = true
    void (async () => {
      try {
        await Promise.all([
          ASSETS.bgm_theme ? audio.load('bgm', ASSETS.bgm_theme) : null,
          ASSETS.sfx_carve ? audio.load('carve', ASSETS.sfx_carve) : null,
          ASSETS.sfx_crash ? audio.load('crash', ASSETS.sfx_crash) : null,
          ASSETS.sfx_whoosh ? audio.load('whoosh', ASSETS.sfx_whoosh) : null,
          ASSETS.sfx_wind ? audio.load('wind', ASSETS.sfx_wind) : null,
        ])
        if (alive && ASSETS.bgm_theme) audio.playBgm('bgm', { volume: 0.38 })
      } catch {
        // missing audio degrades silently — never blocks play
      }
    })()
    return () => {
      alive = false
      audio.stopBgm()
    }
  }, [])

  const toggleMute = () => {
    const m = !audio.muted
    audio.setMuted(m)
    setMuted(m)
  }

  const isMobile = platform === 'mobile'

  return (
    <div
      {...handlers}
      style={{
        position: 'relative',
        width: '100vw',
        height: '100dvh',
        overflow: 'hidden',
        touchAction: 'none',
        background: '#7ec3f2',
      }}
    >
      <canvas
        ref={canvasRef}
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block' }}
      />

      {/* score HUD while riding */}
      {ui.phase === 'riding' && (
        <div
          style={{
            position: 'absolute',
            top: 'calc(12px + env(safe-area-inset-top))',
            left: 0,
            right: 0,
            display: 'flex',
            justifyContent: 'center',
            pointerEvents: 'none',
            fontFamily: UI_FONT,
          }}
        >
          <div
            style={{
              padding: '6px 22px',
              borderRadius: 999,
              background: 'rgba(255,255,255,0.75)',
              color: '#1d3a5f',
              fontSize: 22,
              fontWeight: 800,
              letterSpacing: 1,
              boxShadow: '0 2px 10px rgba(29,58,95,0.15)',
              backdropFilter: 'blur(4px)',
            }}
          >
            {ui.distance} m
          </div>
        </div>
      )}

      {/* control legend on first spawn (per-platform, fades after 5s) */}
      {ui.phase === 'riding' && !ui.paused && (
        <div
          style={{
            position: 'absolute',
            top: 'calc(64px + env(safe-area-inset-top))',
            left: 0,
            right: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 4,
            pointerEvents: 'none',
            opacity: legendVisible ? 1 : 0,
            transition: 'opacity 0.8s ease',
            fontFamily: UI_FONT,
          }}
        >
          {S.legendLines.map((line) => (
            <div
              key={line}
              style={{
                padding: '4px 14px',
                borderRadius: 999,
                background: 'rgba(29,58,95,0.55)',
                color: '#fff',
                fontSize: 14,
                fontWeight: 700,
              }}
            >
              {line}
            </div>
          ))}
        </div>
      )}

      {/* title screen */}
      {ui.phase === 'title' && (
        <div style={overlayStyle}>
          <div
            style={{
              fontFamily: UI_FONT,
              fontSize: 'clamp(44px, 11vw, 84px)',
              fontWeight: 900,
              color: '#ffffff',
              letterSpacing: 2,
              textShadow: '0 4px 0 #2b5aa8, 0 8px 24px rgba(29,58,95,0.45)',
              transform: 'rotate(-3deg)',
              animation: 'bob 2.4s ease-in-out infinite',
            }}
          >
            POWDER RUN
          </div>
          <div
            style={{
              marginTop: 10,
              fontFamily: UI_FONT,
              fontSize: 'clamp(15px, 3.6vw, 20px)',
              fontWeight: 700,
              color: '#eaf4ff',
              textShadow: '0 2px 8px rgba(29,58,95,0.6)',
            }}
          >
            {S.titleTagline}
          </div>
          {ui.best > 0 && (
            <div style={{ marginTop: 8, fontFamily: UI_FONT, fontSize: 16, fontWeight: 700, color: '#ffe08a', textShadow: '0 2px 6px rgba(29,58,95,0.6)' }}>
              best {ui.best} m
            </div>
          )}
          <div
            style={{
              marginTop: 34,
              padding: '12px 34px',
              borderRadius: 999,
              background: '#e6402e',
              color: '#fff',
              fontFamily: UI_FONT,
              fontSize: 20,
              fontWeight: 800,
              letterSpacing: 1,
              boxShadow: '0 6px 18px rgba(230,64,46,0.5)',
              animation: 'pulse 1.6s ease-in-out infinite',
            }}
          >
            {S.titleStart}
          </div>
          <div style={{ marginTop: 16, fontFamily: UI_FONT, fontSize: 13, color: 'rgba(255,255,255,0.85)', textShadow: '0 1px 4px rgba(29,58,95,0.6)' }}>
            {S.titleControls}
          </div>
        </div>
      )}

      {/* crash screen */}
      {ui.phase === 'crashed' && (
        <div style={{ ...overlayStyle, justifyContent: 'flex-end', paddingBottom: '14dvh' }}>
          <div
            style={{
              fontFamily: UI_FONT,
              fontSize: 'clamp(30px, 8vw, 52px)',
              fontWeight: 900,
              color: '#fff',
              textShadow: '0 3px 0 #e6402e, 0 6px 20px rgba(29,58,95,0.5)',
              animation: 'slideUp 0.35s ease-out',
            }}
          >
            WIPED OUT!
          </div>
          <div style={{ marginTop: 12, fontFamily: UI_FONT, fontSize: 22, fontWeight: 800, color: '#eaf4ff', textShadow: '0 2px 8px rgba(29,58,95,0.6)' }}>
            {ui.distance} m{ui.distance >= ui.best && ui.distance > 0 ? ' — new best!' : ` · best ${ui.best} m`}
          </div>
          <div
            style={{
              marginTop: 22,
              fontFamily: UI_FONT,
              fontSize: 17,
              fontWeight: 700,
              color: '#fff',
              padding: '10px 28px',
              borderRadius: 999,
              background: 'rgba(43,90,168,0.85)',
              boxShadow: '0 4px 14px rgba(29,58,95,0.4)',
              animation: 'pulse 1.6s ease-in-out infinite',
            }}
          >
            {S.crashRestart}
          </div>
        </div>
      )}

      {/* pause overlay */}
      {ui.paused && (
        <div
          style={{
            ...overlayStyle,
            pointerEvents: 'auto',
            background: 'rgba(20,38,60,0.55)',
            backdropFilter: 'blur(3px)',
            zIndex: 30,
          }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div style={{ fontFamily: UI_FONT, fontSize: 'clamp(34px, 9vw, 60px)', fontWeight: 900, color: '#fff', letterSpacing: 3, textShadow: '0 4px 0 #2b5aa8' }}>
            {S.pauseTitle}
          </div>
          <button
            onClick={() => {
              gameRef.current?.togglePause()
              if (isMobile) buzz(12)
            }}
            style={{
              marginTop: 28,
              padding: '14px 44px',
              minWidth: 44,
              minHeight: 44,
              borderRadius: 999,
              border: 'none',
              background: '#e6402e',
              color: '#fff',
              fontFamily: UI_FONT,
              fontSize: 20,
              fontWeight: 800,
              letterSpacing: 1,
              cursor: 'pointer',
              boxShadow: '0 6px 18px rgba(230,64,46,0.5)',
            }}
          >
            {S.pauseResume}
          </button>
          <div style={{ marginTop: 14, fontFamily: UI_FONT, fontSize: 13, color: 'rgba(255,255,255,0.8)' }}>
            {S.pauseHint}
          </div>
        </div>
      )}

      {/* ── MOBILE-ONLY touch UI ── */}
      {isMobile && (ui.phase === 'riding' || ui.phase === 'crashed') && !ui.paused && (
        <>
          {ui.phase === 'riding' && (
            <Joystick onMove={(v) => gameRef.current?.setJoystick(v.x)} />
          )}
          {/* floating action buttons, right side */}
          <div
            style={{
              position: 'absolute',
              right: 'calc(16px + env(safe-area-inset-right))',
              bottom: 'calc(32px + env(safe-area-inset-bottom))',
              display: 'flex',
              flexDirection: 'column',
              gap: 14,
              zIndex: 20,
            }}
          >
            {ui.phase === 'riding' && (
              <button
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => {
                  buzz(12)
                  gameRef.current?.togglePause()
                }}
                style={fabStyle}
                aria-label="pause"
              >
                ⏸
              </button>
            )}
            {ui.phase === 'crashed' && (
              <button
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => {
                  buzz(12)
                  gameRef.current?.restart()
                }}
                style={{ ...fabStyle, background: 'rgba(230,64,46,0.9)', color: '#fff' }}
                aria-label="restart"
              >
                ↻
              </button>
            )}
          </div>
        </>
      )}

      {/* mute toggle (both platforms) */}
      <button
        onClick={toggleMute}
        onPointerDown={(e) => e.stopPropagation()}
        style={{
          position: 'absolute',
          top: 'calc(10px + env(safe-area-inset-top))',
          right: 12,
          width: 44,
          height: 44,
          borderRadius: '50%',
          border: 'none',
          background: 'rgba(255,255,255,0.7)',
          fontSize: 20,
          cursor: 'pointer',
          boxShadow: '0 2px 8px rgba(29,58,95,0.2)',
          zIndex: 25,
        }}
        aria-label={muted ? 'unmute' : 'mute'}
      >
        {muted ? '🔇' : '🔊'}
      </button>

      <style>{`
        @keyframes bob { 0%,100% { transform: rotate(-3deg) translateY(0) } 50% { transform: rotate(-3deg) translateY(-10px) } }
        @keyframes pulse { 0%,100% { transform: scale(1) } 50% { transform: scale(1.06) } }
        @keyframes slideUp { from { opacity: 0; transform: translateY(24px) } to { opacity: 1; transform: translateY(0) } }
      `}</style>
    </div>
  )
}

const overlayStyle: React.CSSProperties = {
  position: 'absolute',
  inset: 0,
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  pointerEvents: 'none',
  textAlign: 'center',
  padding: 16,
}

const fabStyle: React.CSSProperties = {
  width: 54,
  height: 54,
  borderRadius: '50%',
  border: 'none',
  background: 'rgba(255,255,255,0.8)',
  color: '#1d3a5f',
  fontSize: 24,
  fontWeight: 800,
  cursor: 'pointer',
  boxShadow: '0 3px 12px rgba(29,58,95,0.3)',
  backdropFilter: 'blur(3px)',
}
