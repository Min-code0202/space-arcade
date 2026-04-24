/**
 * 이미지 에셋 로딩 매니저.
 *
 * [왜 필요한가]
 * new Image() + img.src = '...' 는 비동기 로딩이다.
 * 로드 완료 전에 ctx.drawImage(img, ...)를 호출하면 아무것도 안 그려진다.
 * 게임 시작 전에 "필요한 에셋이 전부 로드됐는지" 보장해야 한다.
 *
 * [사용 흐름]
 *   const loader = new AssetLoader({
 *     player: playerImgUrl,
 *     bullet: bulletImgUrl,
 *   });
 *   await loader.loadAll();          // 전부 로드될 때까지 대기
 *   const img = loader.get('player'); // 이후 동기적으로 꺼내 쓸 수 있음
 *
 * [에러 처리 철학]
 * - 로딩 실패해도 예외를 던지지 않고 null을 저장.
 * - 렌더러는 이미지가 null이면 fallback(원 그리기)으로 동작.
 * - 에셋 하나 깨졌다고 게임 전체가 멈추는 걸 방지.
 * - 콘솔 warn으로 로딩 실패 사실은 남겨둠(디버깅용).
 */
export class AssetLoader<K extends string> {
  private readonly registry: Readonly<Record<K, string>>;
  private readonly loaded = new Map<K, HTMLImageElement | null>();
  private loadPromise: Promise<void> | null = null;

  /**
   * @param registry { 에셋키: URL } 형태의 사전. Vite import 결과를 그대로 넣으면 된다.
   */
  constructor(registry: Record<K, string>) {
    this.registry = registry;
  }

  /**
   * 모든 에셋 로딩을 시작하고 완료를 기다림.
   * 멱등(여러 번 호출해도 로딩은 1회만 수행).
   */
  loadAll(): Promise<void> {
    if (this.loadPromise) return this.loadPromise;

    const entries = Object.entries(this.registry) as Array<[K, string]>;
    const tasks = entries.map(([key, url]) => this.loadOne(key, url));

    this.loadPromise = Promise.all(tasks).then(() => undefined);
    return this.loadPromise;
  }

  /**
   * 로드된 이미지를 동기적으로 꺼냄.
   * loadAll() 완료 전에 호출하면 undefined/null.
   * 로드 실패 시에도 null.
   */
  get(key: K): HTMLImageElement | null {
    return this.loaded.get(key) ?? null;
  }

  /** 모든 에셋이 성공적으로 로드됐는지. 하나라도 실패면 false. */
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
        console.warn(`[AssetLoader] Failed to load: ${key} (${url})`);
        this.loaded.set(key, null);
        resolve(); // reject하지 않음 — fallback으로 동작 계속
      };
      img.src = url;
    });
  }
}