import { applyNoel, isNoelOn } from './noel';
import { initialScreen, initPwa } from './pwa';
import { initTvLink } from './tv/link';
import { onVictory } from './ui/game';
import { navigate, onNavigate } from './ui/router';
import { showVictory, showX01Victory } from './ui/victory';
import { onX01Victory } from './ui/x01-game';

onVictory(showVictory);
onX01Victory(showX01Victory);
// La période peut commencer ou finir entre deux écrans.
onNavigate(() => applyNoel(isNoelOn()));
initPwa();
initTvLink();
navigate(initialScreen());
