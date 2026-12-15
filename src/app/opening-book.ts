import { parseBook, type BookJson } from '../core/openings';

/**
 * Loads `openings/book.json` at most once per visit (FR-44): only when the trainer is turned on or
 * a PGN is exported. A failed load is forgotten, so the next request retries.
 */
export class OpeningBookLoader {
  private loading: Promise<BookJson | null> | null = null;
  private loaded: BookJson | null = null;

  constructor(
    private readonly baseUrl: string,
    private readonly fetchJson: (url: string) => Promise<unknown> = async (url) => {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.json() as Promise<unknown>;
    },
  ) {}

  /** The book if it has finished loading; never starts a load. */
  get current(): BookJson | null {
    return this.loaded;
  }

  load(): Promise<BookJson | null> {
    if (this.loading) return this.loading;
    const attempt = this.fetchJson(`${this.baseUrl}openings/book.json`)
      .then((data) => parseBook(data))
      .catch((error: unknown) => {
        console.warn('The opening book could not be loaded.', error);
        return null;
      })
      .then((book) => {
        if (book) this.loaded = book;
        else if (this.loading === attempt) this.loading = null;
        return book;
      });
    this.loading = attempt;
    return attempt;
  }
}
