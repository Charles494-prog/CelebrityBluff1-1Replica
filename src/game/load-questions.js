export async function loadQuestions(name, content, now) {
  try {
    const answer = await fetch(`/api/questions/${name}`, { signal: AbortSignal.timeout(2_500) });
    return answer.ok ? content.clean((await answer.json()).items, { isOld: true }) ?? now : now;
  } catch {
    return now;
  }
}

export const inTime = (work) => Promise.race([work.catch(() => {}), new Promise((done) => setTimeout(done, 1_500))]);
