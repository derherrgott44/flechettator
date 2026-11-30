import { initialScreen, initPwa } from './pwa';
import { onVictory } from './ui/game';
import { navigate } from './ui/router';
import { showVictory } from './ui/victory';

onVictory(showVictory);
initPwa();
navigate(initialScreen());
