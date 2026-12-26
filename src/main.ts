import { initialScreen, initPwa } from './pwa';
import { initTvLink } from './tv/link';
import { onVictory } from './ui/game';
import { navigate } from './ui/router';
import { showVictory, showX01Victory } from './ui/victory';
import { onX01Victory } from './ui/x01-game';

onVictory(showVictory);
onX01Victory(showX01Victory);
initPwa();
initTvLink();
navigate(initialScreen());
