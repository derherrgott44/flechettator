import { applyNoel, isNoelOn } from './noel';
import { vibrateOnTap } from './platform';
import { initialScreen, initPwa } from './pwa';
import { initTvLink } from './tv/link';
import { onVictory } from './ui/game';
import { onKillerVictory } from './ui/killer-game';
import { navigate, onNavigate } from './ui/router';
import { showKillerVictory, showVictory, showX01Victory } from './ui/victory';
import { onX01Victory } from './ui/x01-game';

onVictory(showVictory);
onX01Victory(showX01Victory);
onKillerVictory(showKillerVictory);
// La période peut commencer ou finir entre deux écrans.
onNavigate(() => applyNoel(isNoelOn()));
vibrateOnTap(document);
initPwa();
initTvLink();
navigate(initialScreen());
