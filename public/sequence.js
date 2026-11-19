// Runs a zone's actions in order. A failing or missing handler skips to the next action.
export async function runSequence(actions, handlers, { signal, messageTimeoutMs = 60000 } = {}) {
  for (const a of actions) {
    if (signal?.aborted) return 'cancelled';
    if (a.type === 'win') return 'win';
    const h = handlers[a.type];
    if (!h) continue;
    try {
      let p = Promise.resolve(h(a, signal));
      if (a.type === 'phoneMessage') {
        let t;
        p = Promise.race([p, new Promise((r) => { t = setTimeout(r, messageTimeoutMs); })]).finally(() => clearTimeout(t));
      }
      await p;
    } catch { /* skip */ }
  }
  return signal?.aborted ? 'cancelled' : 'done';
}
