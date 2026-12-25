const OURS = 'celebrity-bluff:';
const KEPT = ['show', 'scoreboard', 'draft'];

export function forgetGames(storage) {
  Array.from({ length: storage.length }, (_, i) => storage.key(i))
    .filter((key) => key.startsWith(OURS) && !KEPT.includes(key.slice(OURS.length).split(':')[0]))
    .forEach((key) => storage.removeItem(key));
}
