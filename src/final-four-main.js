import { play } from './round-player.js';
import { createArenaScene } from './final-four-scene.js';
import { ARENA } from './final-four-time.js';

play(createArenaScene, { front: ARENA.burst.to + 0.4, back: ARENA.flip.to + 1.2, flip: ARENA.flip.from });
