import { useEffect, useRef, useState } from 'react';
import { Play, Square } from 'lucide-react';

// MP3 copy of voice.m4a, bundled so playback needs no separate media request.
import recordingUrl from '../voice.mp3?inline';

let activePlayback;

export default function PronunciationButton({ entry, messages, onPlay }) {
  const term = entry.editable.term;
  const playbackRef = useRef(null);
  const [status, setStatus] = useState('idle');

  useEffect(() => () => {
    const playback = playbackRef.current;
    if (playback && activePlayback === playback) {
      activePlayback = undefined;
      playback.audio.pause();
    }
    playbackRef.current = null;
  }, [term]);

  if (entry.category !== '成语') return null;

  function togglePlayback() {
    const previous = activePlayback;
    if (previous) {
      previous.audio.pause();
      previous.finish('idle');
      if (previous === playbackRef.current) return;
    }

    const audio = new Audio(recordingUrl);
    const playback = {
      audio,
      finish(nextStatus) {
        if (activePlayback !== playback) return;
        activePlayback = undefined;
        setStatus(nextStatus);
      },
    };
    audio.onended = () => playback.finish('idle');
    audio.onerror = () => playback.finish('unavailable');

    playbackRef.current = playback;
    activePlayback = playback;
    audio.onplaying = () => {
      audio.onplaying = null;
      if (activePlayback === playback) {
        setStatus('playing');
        onPlay?.();
      }
    };
    try {
      audio.play().catch(() => playback.finish('unavailable'));
    } catch {
      playback.finish('unavailable');
    }
  }

  const playing = status === 'playing';
  const Icon = playing ? Square : Play;
  return (
    <span className="inline-flex max-w-full flex-wrap items-center gap-2">
      <button
        type="button"
        className="inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-full border border-line bg-paper px-3 text-sm font-medium text-ink transition-colors hover:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent dark:border-line-dark dark:bg-panel dark:text-moon dark:hover:border-accent-soft dark:focus-visible:outline-accent-soft"
        aria-label={playing ? messages.stopPronunciation(term) : messages.playPronunciation(term)}
        onClick={togglePlayback}
      >
        <Icon size={15} fill="currentColor" aria-hidden="true" />
        {playing ? messages.pronunciationStopLabel : messages.pronunciationPlayLabel}
      </button>
      {status === 'unavailable' && (
        <span role="status" className="text-xs text-muted dark:text-muted-dark">
          {messages.pronunciationUnavailable}
        </span>
      )}
    </span>
  );
}
