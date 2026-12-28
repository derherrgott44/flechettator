import { loadScenes } from '../../src/tv/killer-show';

/** Une animation par moment du Killer ; attaque 1500 ms, élimination 4100 ms, duel 2500 ms. */
const KEPT = ['slotMachine', 'stamp', 'dart', 'dizzy', 'shatter', 'versus'];

/**
 * Charge les animations du Killer et n'en garde qu'une par moment, toujours la
 * même : les tests de l'écran comptent sur leur durée, que le tirage au hasard
 * ferait varier. Vaut pour tout le fichier de test. Chaque animation est testée
 * dans killer-scenes.test.ts.
 */
export async function loadFirstScenes(): Promise<void> {
  const scenes = (await loadScenes())!;
  for (const name of Object.keys(scenes)) if (!KEPT.includes(name)) delete scenes[name];
}
