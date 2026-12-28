import type { Scenes } from '../killer-show';
import { blade, dart, laser, lightning, lockOn, missile, shuriken } from './attacks';
import { armWrestling, rams, versus } from './duels';
import { fight } from './fight';
import { haraKiri } from './hara-kiri';
import { knights } from './knights';
import { dizzy, katana, shatter, shortCircuit, slotMachine, stamp } from './moments';
import { scuttle } from './scuttle';
import { western } from './western';

/**
 * Toutes les animations du Killer. Point d'entrée du fichier que la télé charge
 * à part (`loadScenes`, src/tv/killer-show.ts) : ne l'importer nulle part ailleurs.
 */
export const scenes: Scenes = {
  slotMachine,
  stamp,
  dart,
  blade,
  lockOn,
  lightning,
  laser,
  shuriken,
  missile,
  dizzy,
  shortCircuit,
  haraKiri,
  scuttle,
  shatter,
  katana,
  versus,
  western,
  armWrestling,
  rams,
  fight,
  knights,
};
