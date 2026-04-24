import { useEffect, useRef } from 'react';

/**
 * 에셋 프리로드가 끝나면 onReady를 정확히 한 번 호출한다.
 *
 * [왜 별도 훅인가]
 *   - 마운트 직후 즉시 onReady() 호출하면 배경 이미지가 아직 안 떴을 수 있음
 *   - Shell은 onReady를 "이 게임 화면에 보여줘도 되는 시점"으로 해석함
 *   - 이미지가 캐시에 있는 경우와 첫 로드인 경우 모두 안전 처리
 *
 * [에러 시에도 onReady는 발화]
 *   배경이 없어도 게임은 동작 가능하므로 영구 hang을 막기 위해 onError에서도 ready 신호.
 */
export function useAssetPreload(assetUrl: string, onReady: () => void) {
  const firedRef = useRef(false);

  useEffect(() => {
    if (firedRef.current) return;

    const fire = () => {
      if (firedRef.current) return;
      firedRef.current = true;
      onReady();
    };

    const img = new Image();
    img.onload = fire;
    img.onerror = fire;
    img.src = assetUrl;

    // 브라우저 캐시에 있으면 src 할당 즉시 complete=true가 됨
    if (img.complete) {
      fire();
    }
  }, [assetUrl, onReady]);
}
