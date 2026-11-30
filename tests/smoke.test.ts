import { describe, expect, it } from 'vitest';

describe('socle', () => {
  it('expose la version de l’application', () => {
    expect(typeof __APP_VERSION__).toBe('string');
  });
});
