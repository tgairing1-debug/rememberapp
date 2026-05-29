import { getTodayString, buildThumbnailUrl } from '../syncTask';

describe('syncTask helpers', () => {
  describe('getTodayString', () => {
    it('returns YYYY-MM-DD format', () => {
      const result = getTodayString();
      expect(result).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    });

    it('matches current date', () => {
      const now = new Date();
      const expected = now.toISOString().split('T')[0];
      expect(getTodayString()).toBe(expected);
    });
  });

  describe('buildThumbnailUrl', () => {
    it('appends Google Photos size parameter', () => {
      expect(buildThumbnailUrl('https://lh3.googleusercontent.com/abc'))
        .toBe('https://lh3.googleusercontent.com/abc=w400-h400');
    });
  });
});
