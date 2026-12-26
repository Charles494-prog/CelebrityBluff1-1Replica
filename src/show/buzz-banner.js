export function bannerFor(buzzer, isShown) {
  if (!isShown || buzzer?.mode !== 'phones' || !buzzer.up) return null;
  const nameOf = (id) => buzzer.teams.find((team) => team.id === id)?.name ?? '';
  if (buzzer.phase === 'answer') return { kind: 'first', name: nameOf(buzzer.first), text: 'buzzed first!' };
  if (buzzer.phase !== 'open') return null;
  const locked = buzzer.teams.filter((team) => team.locked);
  if (!locked.length) return { kind: 'open', name: '', text: 'Buzz now!' };
  const free = buzzer.teams.filter((team) => !team.locked).map(({ name }) => name);
  return { kind: 'next', name: free.join(' and '), text: 'can buzz now!' };
}

export function createBanner({ node, buzzer, isShown }) {
  const [name, text, clock] = ['strong', 'span', 'b'].map((tag) => node.querySelector(tag));
  let was = '';

  function draw() {
    const now = bannerFor(buzzer.state, isShown());
    const isFirst = now?.kind === 'first';
    const isLate = isFirst && (buzzer.state.late || buzzer.left <= 0);
    const count = !isFirst ? '' : isLate ? '0' : String(Math.ceil(buzzer.left / 1_000));
    const words = isLate ? 'Time is up!' : now?.text ?? '';
    const next = JSON.stringify([now?.kind, now?.name, words, count]);
    if (next === was) return;
    was = next;
    node.hidden = !now;
    if (!now) return;
    node.className = isLate ? `${now.kind} late` : now.kind;
    name.textContent = now.name;
    name.hidden = !now.name;
    text.textContent = words;
    clock.textContent = count;
    clock.hidden = !isFirst;
  }

  setInterval(draw, 80);
  return { draw };
}
