/**
 * Backend FILE (docs/MODULE_DESKTOP.md §3): sul guscio desktop i salvataggi sono
 * file su disco (per Steam Cloud), scritti in modo atomico dal processo principale.
 * Stesso contratto `SaveStore` di IndexedDB e del cloud: la UI non cambia.
 */

import { type SaveFile, saveFromText, saveToText } from '../../../src/persistence/codec';
import type { SaveStore, SaveSummary } from './store';

/** L'API esposta dal preload del guscio (assente nel browser). */
export interface BenchDesktop {
  platform: string;
  saves: {
    list(): Promise<SaveSummary[]>;
    read(id: string): Promise<string>;
    write(id: string, text: string, summaryJson: string): Promise<void>;
    remove(id: string): Promise<void>;
    dir(): Promise<string>;
  };
}

declare global {
  interface Window {
    benchDesktop?: BenchDesktop;
  }
}

/** Il guscio desktop, se l'app gira dentro Electron. */
export function desktopApi(): BenchDesktop | null {
  return typeof window !== 'undefined' ? (window.benchDesktop ?? null) : null;
}

export class FileSaveStore implements SaveStore {
  readonly kind = 'local' as const;

  constructor(private readonly api: BenchDesktop) {}

  async list(): Promise<SaveSummary[]> {
    const rows = await this.api.saves.list();
    return rows.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
  }

  async load(id: string): Promise<SaveFile> {
    return saveFromText(await this.api.saves.read(id));
  }

  async put(id: string, file: SaveFile): Promise<void> {
    const text = saveToText(file);
    const summary: SaveSummary = {
      id,
      meta: file.meta,
      updatedAt: file.meta.savedAt,
      bytes: text.length,
    };
    await this.api.saves.write(id, text, JSON.stringify(summary));
  }

  async remove(id: string): Promise<void> {
    await this.api.saves.remove(id);
  }
}
