import { describe, expect, it } from 'vitest';

describe('socle', () => {
  it('expose la version de l’application : date du commit et identifiant court', () => {
    // Les tests tournent avec le serveur de développement, d'où le suffixe « -dev ».
    expect(__APP_VERSION__).toMatch(/^\d{4}\.\d{2}\.\d{2}-[0-9a-f]{7,}-dev$/);
  });
});
