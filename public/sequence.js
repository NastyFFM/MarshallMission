// Runs a zone's actions in order. A failing or missing handler skips to the next action.
// messageTimeoutMs is handed to phoneMessage as { openTimeoutMs }: it limits only the wait for the phone to
// open the message, not a film playing afterwards, so the handler applies it.
export async function runSequence(actions, handlers, { signal, messageTimeoutMs = 60000 } = {}) {
  for (const a of actions) {
    if (signal?.aborted) return 'cancelled';
    if (a.type === 'win') return 'win';
    const h = handlers[a.type];
    if (!h) continue;
    try {
      await h(a, signal, { openTimeoutMs: messageTimeoutMs });
    } catch { /* skip */ }
  }
  return signal?.aborted ? 'cancelled' : 'done';
}
