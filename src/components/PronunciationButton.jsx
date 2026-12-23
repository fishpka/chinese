import { useEffect, useRef, useState } from 'react';
import { Play, Square } from 'lucide-react';

let activePlayback;

export default function PronunciationButton({ entry, messages, onPlay }) {
  const term = entry.editable.term;
  const playbackRef = useRef(null);
  const [status, setStatus] = useState('idle');

  useEffect(() => () => {
    const playback = playbackRef.current;
    if (playback && activePlayback === playback) {
      activePlayback = undefined;
      playback.synthesis.cancel();
    }
    playbackRef.current = null;
  }, [term]);

  if (entry.category !== '成语') return null;

  function togglePlayback() {
    const synthesis = window.speechSynthesis;
    if (!synthesis || !window.SpeechSynthesisUtterance) {
      setStatus('unavailable');
      return;
    }

    const previous = activePlayback;
    if (previous) {
      previous.finish('idle');
      previous.synthesis.cancel();
      if (previous === playbackRef.current) return;
    }

    const utterance = new window.SpeechSynthesisUtterance(term);
    const voices = synthesis.getVoices();
    const voice = voices.find(({ lang }) => /^zh(?:-hant)?-tw$/i.test(lang))
      || voices.find(({ lang }) => /^(?:zh(?:-(?:hans|hant))?(?:-(?:cn|sg))?|cmn(?:-.*)?)$/i.test(lang));
    utterance.lang = voice?.lang || 'zh-CN';
    if (voice) utterance.voice = voice;
    utterance.rate = 0.85;

    const playback = {
      synthesis,
      utterance,
      finish(nextStatus) {
        if (activePlayback !== playback) return;
        activePlayback = undefined;
        setStatus(nextStatus);
      },
    };
    utterance.onend = () => playback.finish('idle');
    utterance.onerror = ({ error }) => playback.finish(
      error === 'canceled' || error === 'interrupted' ? 'idle' : 'unavailable',
    );

    playbackRef.current = playback;
    activePlayback = playback;
    setStatus('playing');
    onPlay?.();
    try {
      synthesis.speak(utterance);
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
