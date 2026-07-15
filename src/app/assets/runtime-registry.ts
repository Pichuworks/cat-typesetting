export interface RuntimeAssetPreview {
  objectUrl: string;
  blob: Blob;
}

export interface ObjectUrlAdapter {
  createObjectURL(blob: Blob): string;
  revokeObjectURL(url: string): void;
}

const browserObjectUrls: ObjectUrlAdapter = {
  createObjectURL: (blob) => URL.createObjectURL(blob),
  revokeObjectURL: (url) => URL.revokeObjectURL(url),
};

/** Own runtime-only preview URLs without leaking them into ProjectDocument. */
export class RuntimeAssetRegistry {
  readonly #entries = new Map<string, RuntimeAssetPreview>();
  readonly #urls: ObjectUrlAdapter;

  constructor(urls: ObjectUrlAdapter = browserObjectUrls) {
    this.#urls = urls;
  }

  register(assetId: string, blob: Blob): RuntimeAssetPreview {
    this.release(assetId);
    const entry = { objectUrl: this.#urls.createObjectURL(blob), blob };
    this.#entries.set(assetId, entry);
    return entry;
  }

  get(assetId: string): RuntimeAssetPreview | undefined {
    return this.#entries.get(assetId);
  }

  release(assetId: string): void {
    const entry = this.#entries.get(assetId);
    if (entry === undefined) return;
    this.#urls.revokeObjectURL(entry.objectUrl);
    this.#entries.delete(assetId);
  }

  clear(): void {
    [...this.#entries.keys()].forEach((assetId) => this.release(assetId));
  }
}
