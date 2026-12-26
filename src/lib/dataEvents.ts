type Listener = () => void;

const listeners = new Set<Listener>();

/** Fires after any entry is written, so reminders can catch up with it. */
export function onDataChanged(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function notifyDataChanged(): void {
  for (const listener of listeners) listener();
}
