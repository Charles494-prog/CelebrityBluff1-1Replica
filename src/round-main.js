import { play } from './round-player.js';
import { createRoundScene } from './round-scene.js';
import { ROUND } from './round-time.js';

play(createRoundScene, { front: ROUND.arrive.to, back: ROUND.flip.to + 1.2, flip: ROUND.flip.from });
