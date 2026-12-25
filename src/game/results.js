const KEEP = 'celebrity-bluff:result:';
export const GAMES = ['four', 'ten'];

const nextId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

function load(game, storage) {
  try {
    const { right, final, id } = JSON.parse(storage.getItem(KEEP + game)) ?? {};
    return Number.isInteger(right) && right >= 0 ? { right, final: ['right', 'wrong'].includes(final) ? final : null, id: String(id ?? '') } : null;
  } catch {
    return null;
  }
}

export function saveResult(game, result, { isPlaying = true, storage = sessionStorage } = {}) {
  try {
    const old = load(game, storage);
    if (result) storage.setItem(KEEP + game, JSON.stringify({ ...result, id: old?.right === result.right && old.id ? old.id : nextId() }));
    else storage.removeItem(KEEP + game);
    if (result || isPlaying) storage.setItem(`${KEEP}last`, game);
  } catch {
    return;
  }
}

export function readResult(game, storage = sessionStorage) {
  const result = load(game, storage);
  return result && { right: result.right, final: result.final };
}

export function lastGame(storage = sessionStorage) {
  try {
    const game = storage.getItem(`${KEEP}last`);
    return GAMES.includes(game) ? game : null;
  } catch {
    return null;
  }
}

export function playerNow(storage = sessionStorage) {
  const game = lastGame(storage);
  return game ? `${game}:${load(game, storage)?.id ?? ''}` : '';
}
