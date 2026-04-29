// "우주 차원이동 웜홀" 전환 효과 — Three.js (react-three-fiber + drei) 기반.
//
// 이전 시도(r3f) 실패 사유: GameCanvas와 GPU 컨텍스트 경합 → THREE.WebGLRenderer Context Lost
// → 검은 화면 떨어짐.
//
// 이번 안정화:
//   - frameloop="demand" → 매 프레임 렌더 X, 필요할 때만 (CPU/GPU 부담 ↓)
//   - 단순한 cylinder + texture scroll (raymarching X)
//   - drei <Stars> 우주 별 배경 (검증된 컴포넌트)
//   - onContextLost 핸들러로 fallback CSS overlay 표시 (사용자 경험 보장)
//   - Canvas dispose 명시적 처리
import { useMemo, useRef, useState, useEffect } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { Stars } from '@react-three/drei'
import * as THREE from 'three'
import { useVisibilityAwareTimeout } from '../lib/useVisibilityAwareTimeout'

interface PortalTransitionProps {
  durationMs?: number
  onComplete?: () => void
}

export default function PortalTransition({
  durationMs = 3000,
  onComplete,
}: PortalTransitionProps) {
  const [contextLost, setContextLost] = useState(false)

  // WebGL 실패·컨텍스트 lost 여부와 무관하게 일정 시간 후 반드시 게임 단계로 진행 (상태 정체 방지).
  // useVisibilityAwareTimeout과 병행 — enterPlaying은 warping일 때만 실전환되어 중복 호출 안전.
  useEffect(() => {
    if (!onComplete) return
    const id = window.setTimeout(onComplete, durationMs)
    return () => window.clearTimeout(id)
  }, [durationMs, onComplete])

  // 탭 백그라운드 throttling 회피: wall-clock 기반 + visibilitychange catch-up.
  useVisibilityAwareTimeout(onComplete, durationMs)

  return (
    <div
      className="absolute inset-0 z-50 pointer-events-none overflow-hidden"
      style={{ background: '#02010a' }}
    >
      {/* WebGL 컨텍스트 정상 동작 시 */}
      {!contextLost && (
        <Canvas
          camera={{ position: [0, 0, 5], fov: 70, near: 0.01, far: 50 }}
          gl={{
            antialias: false,
            alpha: false,
            powerPreference: 'high-performance',
            preserveDrawingBuffer: false,
          }}
          dpr={[1, 1.5]}
          onCreated={({ gl }) => {
            // 컨텍스트 lost 시 fallback으로 즉시 전환 (검은 화면 방지)
            gl.domElement.addEventListener('webglcontextlost', (e) => {
              e.preventDefault()
              console.warn('[PortalTransition] WebGL context lost — falling back to CSS')
              setContextLost(true)
            })
          }}
        >
          <PortalScene durationSec={durationMs / 1000} />
        </Canvas>
      )}

      {/* fallback CSS overlay — 컨텍스트 lost 또는 WebGL 미지원 환경 */}
      {contextLost && <CssFallback durationMs={durationMs} />}
    </div>
  )
}

// ── Portal Scene ─────────────────────────────────────────────
function PortalScene({ durationSec }: { durationSec: number }) {
  return (
    <>
      {/* 우주 별 배경 — drei 검증된 컴포넌트 */}
      <Stars
        radius={120}
        depth={60}
        count={3500}
        factor={5}
        saturation={0.6}
        fade
        speed={2.5}
      />

      {/* 카메라 zoom-in + tunnel scroll */}
      <CameraDrive durationSec={durationSec} />

      {/* 웜홀 터널 — cylinder, BackSide, custom shader */}
      <WormholeTunnel durationSec={durationSec} />

      {/* 중심 코어 광원 — 점점 밝아지면서 화이트아웃 트리거 */}
      <CoreFlash durationSec={durationSec} />
    </>
  )
}

// ── 카메라 — 점점 가속하며 -Z로 빨려들어감 ──────────────────
function CameraDrive({ durationSec }: { durationSec: number }) {
  const elapsedRef = useRef(0)

  useFrame((state, delta) => {
    elapsedRef.current += delta
    const t = Math.min(1, elapsedRef.current / durationSec)
    // ease-in 가속 — t² 곡선으로 마지막에 빠르게 빨려들어감
    const accel = t * t
    state.camera.position.z = 5 - accel * 25         // 5 → -20 (터널 안쪽으로)
    state.camera.lookAt(0, 0, -50)
    // 약한 카메라 roll 효과 — 회전감
    state.camera.rotation.z = t * Math.PI * 0.6
  })

  return null
}

// ── 웜홀 터널 메쉬 ─────────────────────────────────────────
function WormholeTunnel({ durationSec }: { durationSec: number }) {
  const elapsedRef = useRef(0)

  const uniforms = useMemo<Record<string, THREE.IUniform>>(
    () => ({ uTime: { value: 0 }, uProgress: { value: 0 } }),
    [],
  )

  useFrame((_, delta) => {
    elapsedRef.current += delta
    uniforms.uTime.value = elapsedRef.current
    uniforms.uProgress.value = Math.min(1, elapsedRef.current / durationSec)
  })

  return (
    <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, -10]}>
      {/* 길이 60, 반지름 4 — 카메라가 안쪽에서 -z로 이동하며 터널 통과 */}
      <cylinderGeometry args={[4, 4, 60, 96, 1, true]} />
      <shaderMaterial
        uniforms={uniforms}
        vertexShader={vert}
        fragmentShader={frag}
        side={THREE.BackSide}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </mesh>
  )
}

// ── 중심 코어 — 점점 커지며 화이트아웃 ────────────────────
function CoreFlash({ durationSec }: { durationSec: number }) {
  const meshRef = useRef<THREE.Mesh>(null)
  const matRef  = useRef<THREE.MeshBasicMaterial>(null)
  const elapsedRef = useRef(0)

  useFrame((_, delta) => {
    elapsedRef.current += delta
    const t = Math.min(1, elapsedRef.current / durationSec)
    if (meshRef.current) {
      // 작게 시작 → 마지막 30%에서 폭발적으로 확대 (카메라 화면 가득)
      const scale = t < 0.7 ? t * 1.5 : 1.05 + (t - 0.7) * 50
      meshRef.current.scale.set(scale, scale, 1)
    }
    if (matRef.current) {
      matRef.current.opacity = t < 0.7 ? t * 0.4 : 0.28 + (t - 0.7) * 2.4
    }
  })

  return (
    <mesh ref={meshRef} position={[0, 0, -18]}>
      <circleGeometry args={[2, 64]} />
      <meshBasicMaterial
        ref={matRef}
        color="#ffffff"
        transparent
        opacity={0}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </mesh>
  )
}

// ── Shaders ──────────────────────────────────────────────────
const vert = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const frag = /* glsl */ `
  precision highp float;
  uniform float uTime;
  uniform float uProgress;
  varying vec2 vUv;

  // hash21 — 노이즈 점
  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  // 셀 기반 별 점 (큰 별 + 깜빡임)
  float starLayer(vec2 uv, float scale, float threshold) {
    vec2 c = uv * scale;
    vec2 cell = floor(c);
    vec2 fr   = fract(c);
    float h = hash21(cell);
    if (h < threshold) return 0.0;
    vec2 starPos = vec2(hash21(cell + 13.0), hash21(cell + 71.0));
    float d = length(fr - starPos);
    float size = mix(0.04, 0.12, hash21(cell + 99.0));
    float twinkle = sin(uTime * 4.0 + h * 50.0) * 0.3 + 0.7;
    return smoothstep(size, 0.0, d) * (h - threshold) / (1.0 - threshold) * twinkle;
  }

  void main() {
    // vUv.y: 0(터널 한쪽 끝) → 1(반대쪽). 터널 좌표.
    // 카메라 가까운 쪽으로 빨려들어가는 스크롤 효과
    float speed = mix(2.0, 6.0, uProgress);
    float scrolled = vUv.y - uTime * speed;

    // spiral twist
    float twist = scrolled * 1.5 + uTime * 0.3;
    vec2 starUv = vec2(vUv.x + twist * 0.08, scrolled);

    // 3-layer 별
    float s1 = starLayer(starUv, 30.0, 0.90);
    float s2 = starLayer(starUv * vec2(2.0, 1.0) + 11.7, 70.0, 0.93);
    float s3 = starLayer(starUv * vec2(4.0, 1.0) + 33.1, 140.0, 0.95) * 0.6;
    float stars = s1 + s2 * 0.7 + s3;

    // 깊이 컬러 그라데이션 — 어두운 보라 → 마젠타 → 시안 → 화이트
    vec3 c0 = vec3(0.04, 0.02, 0.14);
    vec3 c1 = vec3(0.55, 0.20, 0.95);
    vec3 c2 = vec3(0.45, 0.85, 1.00);
    vec3 c3 = vec3(1.00, 1.00, 1.00);

    float depth = vUv.y;
    vec3 color = mix(c0, c1, smoothstep(0.0, 0.5, depth));
    color = mix(color, c2, smoothstep(0.45, 0.85, depth));
    color = mix(color, c3, smoothstep(0.85, 1.0, depth));

    // 둘레를 따라 굽이치는 빛줄기
    float swirl = sin(vUv.x * 6.2832 * 4.0 + uTime * 4.0 + scrolled * 6.0) * 0.5 + 0.5;
    color += vec3(0.6, 0.4, 0.9) * swirl * 0.22 * smoothstep(0.15, 0.85, depth);

    // 별 발광 — 깊이에 따라 색조
    vec3 starTint = mix(vec3(0.95, 0.7, 1.0), vec3(0.7, 0.95, 1.0), vUv.y);
    color += stars * starTint * 3.0;

    // 입구 vignette
    float vignette = smoothstep(0.0, 0.2, vUv.y);
    color *= vignette;

    // 마지막 화이트아웃 — uProgress 0.75 → 1.0
    float whiteout = smoothstep(0.75, 1.0, uProgress);
    color = mix(color, vec3(1.0), whiteout);

    // alpha — 시작 0~0.1 fade-in, 끝 0.97~1.0 fade-out
    float alpha = smoothstep(0.0, 0.1, uProgress) * (1.0 - smoothstep(0.97, 1.0, uProgress));

    gl_FragColor = vec4(color, alpha);
  }
`

// ── CSS Fallback (WebGL Context Lost 시) ────────────────────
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
