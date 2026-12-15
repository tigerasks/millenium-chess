import { describe, expect, it, vi } from 'vitest';
import { OpeningBookLoader } from '../../../src/app/opening-book';

const BOOK = { version: 1, names: [], families: {}, notes: [], positions: {} };

describe('OpeningBookLoader', () => {
  it('loads once and caches the book', async () => {
    const fetchJson = vi.fn(() => Promise.resolve(BOOK as unknown));
    const loader = new OpeningBookLoader('/base/', fetchJson);
    expect(loader.current).toBeNull();
    await Promise.all([loader.load(), loader.load()]);
    expect(await loader.load()).toEqual(BOOK);
    expect(loader.current).toEqual(BOOK);
    expect(fetchJson).toHaveBeenCalledOnce();
    expect(fetchJson).toHaveBeenCalledWith('/base/openings/book.json');
  });

  it('retries after a failed load', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const fetchJson = vi
      .fn<(url: string) => Promise<unknown>>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({ version: 2 })
      .mockResolvedValueOnce(BOOK);
    const loader = new OpeningBookLoader('/', fetchJson);
    expect(await loader.load()).toBeNull();
    expect(await loader.load()).toBeNull();
    expect(await loader.load()).toEqual(BOOK);
    expect(fetchJson).toHaveBeenCalledTimes(3);
  });
});
