'use client';

import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { useTranslations } from 'next-intl';
import type { Language } from '@ft/shared';
import { pickVoice, SERVER_VOICE_RATE, SPEECH_RATE, spokenText } from '@/lib/speech/voice';
import {
  createServerVoice,
  createSpeechInfo,
  createSpeechWarmer,
  speechUrl,
} from '@/lib/speech/speech-client';

/*
 * Speech for the Listen buttons. The server's neural voice (GET /api/speech)
 * when it has one; the browser's speechSynthesis (#147) otherwise, and
 * whenever the server's audio fails. Nothing in a lesson needs a voice:
 * with neither, the Listen buttons are not rendered and the lesson plays on.
 */

const synth = () =>
  typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null;

function subscribe(onChange: () => void) {
  const s = synth();
  if (!s) return () => {};
  // Chromium fills the list late, and tells with voiceschanged.
  s.addEventListener('voiceschanged', onChange);
  return () => s.removeEventListener('voiceschanged', onChange);
}

/** The most natural voice of the language (lib/speech/voice), or null: none on the server, and none on many headless browsers. */
function voiceFor(lang: Language): SpeechSynthesisVoice | null {
  const voices = synth()?.getVoices() ?? [];
  return pickVoice(voices, lang);
}

// One of each per page: /api/speech/info is asked once, one audio plays at a time.
const serverInfo = createSpeechInfo();
const serverVoice = createServerVoice({
  createAudio: (src) => {
    const audio = new Audio(src);
    // Both: loading the source resets playbackRate to defaultPlaybackRate.
    audio.defaultPlaybackRate = SERVER_VOICE_RATE;
    audio.playbackRate = SERVER_VOICE_RATE;
    return audio;
  },
});
const warm = createSpeechWarmer({ usable: serverVoice.usable });

/** Stops what is being read aloud, if anything, by either voice. */
export function stopSpeech() {
  serverVoice.stop();
  synth()?.cancel();
}

/** Whether the server reads aloud: false on the server render and until /api/speech/info says yes. */
function useServerVoice(): boolean {
  const available = useSyncExternalStore(serverInfo.subscribe, serverInfo.available, () => false);
  useEffect(() => serverInfo.ensure(), []);
  return available;
}

/** Speaks a text of the course language; null while there is no voice for it. */
export function useSpeech(lang: Language): ((text: string) => void) | null {
  // A string snapshot: getVoices may hand out new objects on every call.
  const uri = useSyncExternalStore(
    subscribe,
    () => voiceFor(lang)?.voiceURI ?? null,
    () => null,
  );
  const server = useServerVoice();
  const speakHere = useCallback(
    (text: string) => {
      const s = synth();
      const voice = s?.getVoices().find((v) => v.voiceURI === uri);
      const said = spokenText(text);
      if (!s || !voice || !said) return;
      s.cancel();
      const utterance = new SpeechSynthesisUtterance(said);
      utterance.voice = voice;
      utterance.lang = voice.lang;
      utterance.rate = SPEECH_RATE;
      s.speak(utterance);
    },
    [uri],
  );
  const speak = useCallback(
    (text: string) => {
      const src = server ? speechUrl(lang, text) : null;
      stopSpeech();
      if (src) serverVoice.play(src, () => speakHere(text));
      else speakHere(text);
    },
    [server, lang, speakHere],
  );
  return uri || server ? speak : null;
}

/**
 * Speaks `text`; null while there is no voice for it. With the server's
 * voice, its audio is asked for once on mount, so the click plays at once.
 */
export function useListen(lang: Language, text: string): (() => void) | null {
  const speak = useSpeech(lang);
  const server = useServerVoice();
  useEffect(() => {
    const src = server ? speechUrl(lang, text) : null;
    if (src) warm(src);
  }, [server, lang, text]);
  return speak ? () => speak(text) : null;
}

/** The speaker button of the mockups: reads `text` aloud. Rendered only when a voice exists. */
export function ListenButton({
  text,
  lang,
  size = 'md',
}: {
  text: string;
  lang: Language;
  size?: 'sm' | 'md';
}) {
  const t = useTranslations('Lesson');
  const listen = useListen(lang, text);
  if (!listen) return null;
  return (
    <button
      type="button"
      aria-label={t('listenTo', { text })}
      onClick={(event) => {
        // A speaker inside a clickable card speaks, and does nothing else.
        event.stopPropagation();
        listen();
      }}
      className={`lesson-listen ${size === 'sm' ? 'is-small' : ''}`}
      data-listen
    >
      <svg aria-hidden="true" viewBox="0 0 20 20" fill="currentColor">
        <path d="M3 8v4h3l4 3.5v-11L6 8H3z" />
        <path
          d="M13 7.5a3.5 3.5 0 0 1 0 5M15 5.5a6.5 6.5 0 0 1 0 9"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
    </button>
  );
}
