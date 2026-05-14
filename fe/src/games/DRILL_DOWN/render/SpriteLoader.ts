/**
 * 이미지 에셋 로딩 매니저 (BulletDodge AssetLoader 패턴).
 *
 * 사용:
 *   const loader = new SpriteLoader(SPRITE_ASSETS);
 *   await loader.loadAll();
 *   const img = loader.get('playerIdle');  // null이면 fallback 렌더
 *
 * 에러 정책:
 *   load 실패 시 null 저장 + 콘솔 warn. 게임 진행은 계속 — CanvasRenderer가 fallback(색 사각형)으로 그림.
 */
export class SpriteLoader<K extends string> {
  private readonly registry: Readonly<Record<K, string>>;
  private readonly loaded = new Map<K, HTMLImageElement | null>();
  private loadPromise: Promise<void> | null = null;

  constructor(registry: Record<K, string>) {
    this.registry = registry;
  }

  loadAll(): Promise<void> {
    if (this.loadPromise) return this.loadPromise;
    const entries = Object.entries(this.registry) as Array<[K, string]>;
    const tasks = entries.map(([key, url]) => this.loadOne(key, url));
    this.loadPromise = Promise.all(tasks).then(() => undefined);
    return this.loadPromise;
  }

  get(key: K): HTMLImageElement | null {
    return this.loaded.get(key) ?? null;
  }

  isAllReady(): boolean {
    const keys = Object.keys(this.registry) as K[];
    return keys.every((k) => this.loaded.get(k) instanceof HTMLImageElement);
  }

  private loadOne(key: K, url: string): Promise<void> {
    return new Promise((resolve) => {
      const img = new Image();
      // crossOrigin은 설정하지 않음 — canvas drawImage만 쓰고 readPixels/getImageData를 안 하므로
      // CORS가 필요 없음. CDN(CloudFront)이 캐시한 ACAO 헤더가 다른 origin이어도 영향 없이 로드됨.
      img.onload = () => {
        this.loaded.set(key, img);
        resolve();
      };
      img.onerror = () => {
        console.warn(`[SpriteLoader] load 실패: ${key} (${url})`);
        this.loaded.set(key, null);
        resolve();
      };
      img.src = url;
    });
  }
}
