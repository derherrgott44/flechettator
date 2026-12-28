import type { Scenes } from '../killer-show';
import { dart } from './attacks';
import { versus } from './duels';
import { dizzy, shatter, slotMachine, stamp } from './moments';

/**
 * Toutes les animations du Killer. Point d'entrée du fichier que la télé charge
 * à part (`loadScenes`, src/tv/killer-show.ts) : ne l'importer nulle part ailleurs.
 */
export const scenes: Scenes = { slotMachine, stamp, dart, dizzy, shatter, versus };
