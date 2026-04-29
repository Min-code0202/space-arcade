// 슬롯 reveal → 게임 시작 사이의 "우주 웜홀 차원이동" 전환 효과.
// react-three-fiber + GLSL custom shader 기반 (Interstellar 영화 톤).
//
// 렌더 구조:
//   - 카메라가 inverted cylinder(터널) 안쪽에 위치 (BackSide 렌더)
//   - 터널 표면에 스크롤하는 별 점들 + 보라/시안 깊이 그라데이션
//   - uProgress 0→1 진행에 따라 가속 + 마지막 화이트아웃
//
// 모바일 GPU 부담을 줄이기 위해 raymarching 안 쓰고 단순 cylinder + 텍스처/노이즈만.
import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import * as THREE from 'three'

interface PortalTransitionProps {
  durationMs?: number          // 기본 3000ms
  onComplete?: () => void
}

export default function PortalTransition({
  durationMs = 3000,
  onComplete,
}: PortalTransitionProps) {
  useEffect(() => {
    if (!onComplete) return
    const t = setTimeout(onComplete, durationMs)
    return () => clearTimeout(t)
  }, [onComplete, durationMs])

  return (
    <div
      className="absolute inset-0 z-50 pointer-events-none"
      style={{ background: '#02010a' }}
    >
      <Canvas
        camera={{ position: [0, 0, 0], fov: 75, near: 0.01, far: 50 }}
        gl={{ antialias: false, alpha: true, powerPreference: 'high-performance' }}
        // dpr 1로 고정 — 모바일 retina에서 GPU 부담 방지 (효과상 차이 미미)
        dpr={1}
      >
        <Wormhole durationSec={durationMs / 1000} />
      </Canvas>
    </div>
  )
}

// ── Wormhole ─────────────────────────────────────────────────
function Wormhole({ durationSec }: { durationSec: number }) {
  const matRef = useRef<THREE.ShaderMaterial>(null)
  const elapsedRef = useRef(0)

  // uniforms를 한 번만 만들어 useFrame에서 직접 갱신
  const uniforms = useMemo<Record<string, THREE.IUniform>>(
    () => ({
      uTime:     { value: 0 },
      uProgress: { value: 0 },
    }),
    [],
  )

  useFrame((_, delta) => {
    elapsedRef.current += delta
    uniforms.uTime.value     = elapsedRef.current
    uniforms.uProgress.value = Math.min(1, elapsedRef.current / durationSec)
  })

  return (
    // 카메라가 안쪽에서 보도록 BackSide. cylinder를 -Z 방향으로 길게 늘려 "터널" 느낌.
    // 카메라(0,0,0)를 둘러싸도록 회전: cylinderGeometry는 기본적으로 Y축이 length라
    // X축 90deg 회전해서 Z축이 길이가 되도록.
    <mesh rotation={[Math.PI / 2, 0, 0]}>
      <cylinderGeometry args={[1.2, 1.2, 30, 96, 1, true]} />
      <shaderMaterial
        ref={matRef}
        uniforms={uniforms}
        vertexShader={vert}
        fragmentShader={frag}
        side={THREE.BackSide}
        transparent
        depthWrite={false}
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

  // 빠른 hash — 별/점 노이즈
  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  // 셀(grid) 기반 별 점 — 셀당 하나의 별 위치/크기 랜덤
  float starLayer(vec2 uv, float scale, float threshold) {
    vec2 c = uv * scale;
    vec2 cell = floor(c);
    vec2 fr   = fract(c);
    float h = hash21(cell);
    if (h < threshold) return 0.0;
    // 셀 내부 임의 위치
    vec2 starPos = vec2(hash21(cell + 13.0), hash21(cell + 71.0));
    float d = length(fr - starPos);
    float size = mix(0.05, 0.15, hash21(cell + 99.0));
    return smoothstep(size, 0.0, d) * (h - threshold) / (1.0 - threshold);
  }

  void main() {
    // vUv.y: 0(카메라 끝) → 1(터널 안쪽). 카메라 쪽으로 빨려들어가도록 스크롤.
    // 진행도(uProgress)에 따라 가속 — 끝에 갈수록 빠름
    float speed = mix(0.6, 2.4, uProgress);
    float scrolled = vUv.y - uTime * speed;

    // 약간의 spiral twist — uv.x를 깊이에 따라 회전
    float twist = scrolled * 1.2;
    vec2 starUv = vec2(vUv.x + twist * 0.05, scrolled);

    // 3-layer parallax stars (가까운 큰별 + 중간 + 먼 작은별)
    float s1 = starLayer(starUv, vec2(40.0, 16.0).x * 1.0, 0.92) * 1.0;
    float s2 = starLayer(starUv * vec2(2.2, 1.0) + 11.7, 80.0, 0.94) * 0.7;
    float s3 = starLayer(starUv * vec2(4.6, 1.0) + 33.1, 160.0, 0.96) * 0.45;
    float stars = s1 + s2 + s3;

    // 깊이 기반 컬러 그라데이션 — 카메라 가까이는 어두운 보라, 안쪽은 마젠타→시안→흰색
    vec3 c0 = vec3(0.06, 0.03, 0.18);   // 입구 어두운 보라
    vec3 c1 = vec3(0.42, 0.18, 0.85);   // 중간 보라/마젠타
    vec3 c2 = vec3(0.40, 0.75, 1.00);   // 깊은 곳 시안
    vec3 c3 = vec3(1.00, 0.95, 1.00);   // 코어 화이트

    float depth = vUv.y;
    vec3 color = mix(c0, c1, smoothstep(0.0, 0.55, depth));
    color = mix(color, c2, smoothstep(0.45, 0.85, depth));
    color = mix(color, c3, smoothstep(0.85, 1.0, depth));

    // 터널 둘레 따라 뱀처럼 굽이치는 빛줄기 (uTime 기반 sine)
    float swirl = sin(vUv.x * 6.2832 * 4.0 + uTime * 3.0 + scrolled * 8.0) * 0.5 + 0.5;
    color += vec3(0.5, 0.3, 0.8) * swirl * 0.18 * smoothstep(0.2, 0.9, depth);

    // 별 발광 — 깊이에 따라 색 다름
    vec3 starTint = mix(vec3(0.9, 0.7, 1.0), vec3(0.7, 0.95, 1.0), vUv.y);
    color += stars * starTint * 2.5;

    // 입구 vignette — 카메라 바로 앞은 어둡게 (터널 안으로 빨려들어가는 느낌)
    float vignette = smoothstep(0.0, 0.25, vUv.y);
    color *= vignette;

    // 마지막 화이트아웃 — uProgress 0.7 → 1.0
    float whiteout = smoothstep(0.7, 1.0, uProgress);
    color = mix(color, vec3(1.0), whiteout);

    // 알파 페이드 — 시작 0.15까지 fade-in, 끝 0.95-1.0 fade-out
    float alpha = smoothstep(0.0, 0.15, uProgress) * (1.0 - smoothstep(0.95, 1.0, uProgress));

    gl_FragColor = vec4(color, alpha);
  }
`
