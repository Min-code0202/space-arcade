// 이미지 에셋 비동기 로딩 매니저. (BULLET_DODGE 패턴 동일)
//
// new Image() + img.src는 비동기라 로드 전 drawImage하면 빈 칸이 그려진다.
// loadAll()로 한 번에 대기 후 동기적으로 get(key)로 꺼내 쓴다.
// 로딩 실패 시 null 저장 — 렌더러는 fallback(원/사각형)으로 그린다.

export class AssetLoader<K extends string> {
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
      img.onload = () => {
        this.loaded.set(key, img);
        resolve();
      };
      img.onerror = () => {
        console.warn(`[FROG_HOP AssetLoader] Failed to load: ${key} (${url})`);
        this.loaded.set(key, null);
        resolve();
      };
      img.src = url;
    });
  }
}
