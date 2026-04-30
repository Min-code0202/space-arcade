# Portal Transition Asset

차원이동 효과는 **3단계 fallback 체인** + **랜덤 풀**로 동작:

1. **`wormhole_*.mp4`** 풀 → 매 mount 시 랜덤 선택해 `<video>` 재생 (현재 3개)
2. **`wormhole.json`** → Lottie 벡터 애니메이션 (옵션)
3. 둘 다 없음 → CSS 화이트아웃

## 비디오 풀 추가/제거

[PortalTransition.tsx](../../src/components/PortalTransition.tsx)의 `VIDEO_POOL` 배열에 파일명 등록:

```ts
const VIDEO_POOL = [
  'wormhole_1.mp4',
  'wormhole_2.mp4',
  'wormhole_3.mp4',
  // 추가하려면 여기에 'wormhole_4.mp4' 등
]
```

비디오는 **사용자별로 다른 영상이 떠도 OK** — 게임 결과/시드와 무관한 단순 시각 전환이라 셔플 의도적.

## 무료 다운로드 사이트

| 사이트 | 라이선스 | 검색 URL |
|---|---|---|
| **Mixkit** | Mixkit License (free) | https://mixkit.co/free-stock-video/space/ |
| **Pexels** | CC0 | https://www.pexels.com/search/videos/space%20tunnel/ |
| **Pixabay** | Pixabay License (free) | https://pixabay.com/videos/search/wormhole/ |

### 추천 검색어
`space tunnel`, `wormhole`, `hyperspace`, `galaxy zoom`, `star travel`, `dimension portal`

### 권장 사양
- 길이: 3초 안팎 (재생속도 자동 조정 0.25x~4x)
- 코덱: **mp4 (H.264)** — 모든 브라우저 호환
- 비율: 16:9 (objectFit: cover로 화면 가득)

### 저장 경로
```
fe/public/portal_assets/wormhole_<N>.mp4
```
+ `VIDEO_POOL` 배열에 파일명 추가
