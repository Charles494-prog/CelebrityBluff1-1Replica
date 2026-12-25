import { play } from './round-player.js';
import { createWarScene } from './round-2-scene.js';
import { WAR } from './round-2-time.js';

play(createWarScene, { front: WAR.burst.to + 0.5, back: WAR.flip.to + 1.2, flip: WAR.flip.from });
