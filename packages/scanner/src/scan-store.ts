import { randomUUID } from 'node:crypto';
import type { Report } from '@ceoka/geo-core';
import { FetchError, type CrawlProgress } from '@ceoka/geo-crawler';
import { scanUrl, type ScanOptions } from './api.js';

export interface ScanJob {
  id: string;
  url: string;
  state: 'running' | 'done' | 'failed' | 'cancelled';
  progress: CrawlProgress | null;
  report: Report | null;
  error: { code: string; message: string } | null;
}

export class TooManyScansError extends Error {
  constructor(limit: number) {
    super(`At most ${limit} scans can run at the same time`);
    this.name = 'TooManyScansError';
  }
}

export interface ScanStoreOptions {
  maxRunning?: number;
  maxStored?: number;
  scan?: typeof scanUrl;
}

/** Runs scans and keeps the latest results in memory. Nothing is written to disk. */
export class ScanStore {
  readonly #jobs = new Map<string, { job: ScanJob; controller: AbortController; finished: Promise<void> }>();
  readonly #maxRunning: number;
  readonly #maxStored: number;
  readonly #scan: typeof scanUrl;

  constructor(options: ScanStoreOptions = {}) {
    this.#maxRunning = options.maxRunning ?? 2;
    this.#maxStored = options.maxStored ?? 20;
    this.#scan = options.scan ?? scanUrl;
  }

  start(url: string, options: ScanOptions = {}): ScanJob {
    const running = [...this.#jobs.values()].filter(({ job }) => job.state === 'running').length;
    if (running >= this.#maxRunning) throw new TooManyScansError(this.#maxRunning);
    for (const [id, { job }] of this.#jobs) {
      if (this.#jobs.size < this.#maxStored) break;
      if (job.state !== 'running') this.#jobs.delete(id);
    }

    const job: ScanJob = { id: randomUUID(), url, state: 'running', progress: null, report: null, error: null };
    const controller = new AbortController();
    const finished = this.#scan(url, {
      ...options,
      signal: options.signal ? AbortSignal.any([options.signal, controller.signal]) : controller.signal,
      onProgress: (progress) => {
        job.progress = progress;
        options.onProgress?.(progress);
      },
    }).then(
      (report) => {
        job.report = report;
        job.state = 'done';
      },
      (error: unknown) => {
        const code = error instanceof FetchError ? error.code : error instanceof RangeError ? 'INVALID_OPTION' : 'INTERNAL_ERROR';
        job.state = code === 'ABORTED' ? 'cancelled' : 'failed';
        job.error = { code, message: error instanceof Error ? error.message : String(error) };
      },
    );
    this.#jobs.set(job.id, { job, controller, finished });
    return job;
  }

  get(id: string): ScanJob | null {
    return this.#jobs.get(id)?.job ?? null;
  }

  /** Resolves when the scan has ended in any way. */
  async wait(id: string): Promise<ScanJob | null> {
    const entry = this.#jobs.get(id);
    await entry?.finished;
    return entry?.job ?? null;
  }

  cancel(id: string): boolean {
    const entry = this.#jobs.get(id);
    if (entry?.job.state !== 'running') return false;
    entry.controller.abort();
    return true;
  }

  cancelAll(): void {
    for (const id of this.#jobs.keys()) this.cancel(id);
  }
}
