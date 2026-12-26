import { keepTvAwake } from './awake';
import { startTvHost } from './host';
import { createTvScreen } from './screens';

const root = document.querySelector<HTMLElement>('#tv')!;
keepTvAwake(root);
startTvHost(createTvScreen(root));
