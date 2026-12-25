import { play } from './round-player.js';
import { createTowerScene } from './top-10-scene.js';
import { TOWER } from './top-10-time.js';

play(createTowerScene, { front: TOWER.burst.to + 0.4, back: TOWER.flip.to + 1.2, flip: TOWER.flip.from });
