import { supabase } from './supabase';

type Listener = {
  onMessage: () => void;
  /** The connection is open (again): something may have been missed. */
  onConnected: () => void;
};

/** Finishes closing the last connection before the next one opens. */
let closed: Promise<unknown> = Promise.resolve();

/**
 * Listens to a private channel that the database announces changes on (see
 * backend/supabase, part 4). If the connection drops, Supabase's library
 * reconnects by itself. Returns a function that stops listening.
 */
export function listenToChannel(
  topic: string,
  event: string,
  { onMessage, onConnected }: Listener,
): () => void {
  let stopped = false;

  const opened = closed
    .then(async () => {
      // The channel is private, so it must know who is asking.
      await supabase.realtime.setAuth();
      if (stopped) {
        return;
      }
      supabase
        .channel(topic, { config: { private: true } })
        .on('broadcast', { event }, () => {
          if (!stopped) {
            onMessage();
          }
        })
        .subscribe(status => {
          if (status === 'SUBSCRIBED' && !stopped) {
            onConnected();
          }
        });
    })
    .catch(() => undefined); // The regular refresh still works.

  return () => {
    stopped = true;
    closed = opened
      .then(() => supabase.removeAllChannels())
      .catch(() => undefined);
  };
}
