import { createCrowdScene } from './matira-scene.js';
import { CROWD } from './matira-time.js';
import { play } from './round-player.js';

play(createCrowdScene, { front: CROWD.burst.to + 0.4, back: CROWD.flip.to + 1.2, flip: CROWD.flip.from });
