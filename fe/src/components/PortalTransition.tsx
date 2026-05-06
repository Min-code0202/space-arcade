// "우주 차원이동 웜홀" 전환 효과 — 비디오 우선 + CSS fallback.
//
// 비디오는 풀에서 랜덤 선택 — portal은 게임 결과/시드와 무관하므로 사용자별로 다른 영상이 떠도 OK.
// (오히려 매번 같은 영상이면 지루하니 의도적으로 셔플)
//
// 우선순위:
//   1) CDN/common/portal_assets/wormhole_*.mp4 풀 → 랜덤 선택해 <video> 재생
//   2) 비디오 로드 실패 시 CSS 그라디언트 fallback
//
// 영상 추가/제거: VIDEO_POOL 배열에 파일명 등록만. 자동으로 풀에 합류.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useVisibilityAwareTimeout } from '../lib/useVisibilityAwareTimeout'

// warp 효과음도 CDN 일관 (common/portal_assets/)
const WARP_SFX = 'https://d2org2i71ujebd.cloudfront.net/common/portal_assets/warp.mp3'

interface PortalTransitionProps {
  durationMs?: number
  onComplete?: () => void
  /**
   * 게임 시작 절대 epoch ms (BE의 scheduledStartAt). 도달 시점이 자체 duration보다
   * 빠르면 그 시점에 즉시 onComplete 발화 (포탈 진행 중이어도 컷). null/undefined면 미적용.
   */
  deadlineMs?: number | null
}

// CDN의 common/portal_assets/wormhole_{N}.mp4 풀 — 추가 시 여기 등록
const VIDEO_POOL = ['wormhole_1.mp4', 'wormhole_2.mp4', 'wormhole_3.mp4']

const ASSET = (name: string) => `https://d2org2i71ujebd.cloudfront.net/common/portal_assets/${name}`

type Mode = 'video' | 'css'

export default function PortalTransition({
  durationMs = 3000,
  onComplete,
  deadlineMs = null,
}: PortalTransitionProps) {
  // 비디오부터 즉시 시도 — <video>는 cross-origin 재생에 CORS 헤더 불필요.
  // 로드 실패 시 onError에서 CSS fallback.
  const [mode, setMode] = useState<Mode>('video')
  const videoRef = useRef<HTMLVideoElement>(null)

  // 매 mount 새 비디오 랜덤 선택 — useMemo로 mount 동안 고정.
  // 사용자별로 다른 영상 떠도 OK (시드 무관, 결과에 영향 없음).
  const videoSrc = useMemo(
    () => ASSET(VIDEO_POOL[Math.floor(Math.random() * VIDEO_POOL.length)]),
    [],
  )

  // 탭 백그라운드 throttling 회피 + deadline 컷오프 — 두 timer 중 먼저 발화하는 쪽이 onComplete 트리거.
  const onCompleteRef = useRef(onComplete)
  useEffect(() => {
    onCompleteRef.current = onComplete
  }, [onComplete])
  const firedRef = useRef(false)
  const fireOnce = useCallback(() => {
    if (firedRef.current) return
    firedRef.current = true
    onCompleteRef.current?.()
  }, [])
  useVisibilityAwareTimeout(fireOnce, durationMs)
  // deadlineMs가 durationMs보다 일찍 도래해도 워프 영상은 최소 durationMs(3s)는 보장 노출.
  // (이전엔 deadline에 맞춰 컷 → 자산 로드 직후 사라짐. 사용자 피드백 반영)
  const mountTimeRef = useRef(Date.now())
  useEffect(() => {
    if (deadlineMs == null) return
    const minEndAt = mountTimeRef.current + durationMs
    const effectiveDeadline = Math.max(deadlineMs, minEndAt)
    const compute = () => Math.max(0, effectiveDeadline - Date.now())
    let timeoutId = window.setTimeout(tryFire, compute())
    function tryFire() {
      if (firedRef.current) return
      const remaining = compute()
      if (remaining <= 0) {
        fireOnce()
        return
      }
      window.clearTimeout(timeoutId)
      timeoutId = window.setTimeout(tryFire, remaining)
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible') tryFire()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearTimeout(timeoutId)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [deadlineMs, fireOnce, durationMs])

  // <video>는 cross-origin 재생에 CORS 헤더 불필요 → 즉시 시도. 실패 시 onError가 CSS로 전환.
  const cancelledRef = useRef(false)
  useEffect(() => {
    cancelledRef.current = false
    return () => {
      cancelledRef.current = true
    }
  }, [])

  const handleVideoError = useCallback(() => {
    // 비디오 실패(404/네트워크/코덱) → CSS 그라디언트 fallback.
    if (!cancelledRef.current) {
      console.warn('[PortalTransition] video 사용 불가 → CSS fallback')
      setMode('css')
    }
  }, [])

  // 비디오: durationMs에 맞춰 playbackRate 조정 + autoplay
  useEffect(() => {
    if (mode !== 'video' || !videoRef.current) return
    const v = videoRef.current
    const onMeta = () => {
      if (Number.isFinite(v.duration) && v.duration > 0) {
        v.playbackRate = Math.max(0.25, Math.min(4, v.duration / (durationMs / 1000)))
      }
      v.play().catch(() => undefined)
    }
    v.addEventListener('loadedmetadata', onMeta, { once: true })
    return () => v.removeEventListener('loadedmetadata', onMeta)
  }, [mode, durationMs])

  // warp 효과음 — mode가 결정된 시점(video/css 어느 쪽이든)에 1회 재생.
  // autoplay 차단 시 첫 user gesture에 한 번 더 시도 (PLAGUE BGM과 동일 패턴).
  useEffect(() => {
    const a = new Audio(WARP_SFX)
    a.preload = 'auto'
    a.volume = 0.5
    const onError = () => {
      // MediaError code: 1=ABORTED, 2=NETWORK, 3=DECODE, 4=SRC_NOT_SUPPORTED
      console.error('[warp] audio error', a.error?.code, a.error?.message, WARP_SFX)
    }
    a.addEventListener('error', onError)
    let cleanedUp = false
    const retryHandlers: Array<() => void> = []
    const tryPlay = () => {
      a.play().catch((e) => {
        console.warn('[warp] play() blocked/failed:', e?.name, e?.message)
        const retry = () => {
          if (cleanedUp) return
          a.play().catch((err) => console.warn('[warp] retry failed:', err?.name, err?.message))
        }
        window.addEventListener('pointerdown', retry, { once: true })
        window.addEventListener('keydown', retry, { once: true })
        retryHandlers.push(
          () => window.removeEventListener('pointerdown', retry),
          () => window.removeEventListener('keydown', retry),
        )
      })
    }
    tryPlay()
    return () => {
      cleanedUp = true
      retryHandlers.forEach((off) => off())
      // 리스너를 먼저 떼야 다음 줄의 src='' 가 발화시키는 무해한 SRC_NOT_SUPPORTED 에러가 로그에 안 잡힘.
      a.removeEventListener('error', onError)
      a.pause()
      a.src = ''
    }
  }, [mode])

  return (
    <div
      className="absolute inset-0 z-50 pointer-events-none overflow-hidden"
      style={{ background: '#02010a' }}
    >
      {mode === 'video' && (
        <video
          ref={videoRef}
          src={videoSrc}
          muted
          playsInline
          onError={handleVideoError}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
          }}
        />
      )}

      {mode === 'css' && <CssFallback durationMs={durationMs} />}
    </div>
  )
}

function CssFallback({ durationMs }: { durationMs: number }) {
  return (
    <div
      className="absolute inset-0"
      style={{
        background: 'radial-gradient(circle at center, #d8c8ff 0%, #7048b0 30%, #1a0830 70%, #02010a 100%)',
        animation: `portalFallback ${durationMs}ms ease-in-out forwards`,
      }}
    >
      <style>{`
        @keyframes portalFallback {
          0%   { opacity: 0; transform: scale(0.3); }
          20%  { opacity: 1; transform: scale(1); }
          80%  { opacity: 1; transform: scale(2); }
          100% { opacity: 0; transform: scale(8); }
        }
      `}</style>
    </div>
  )
}
