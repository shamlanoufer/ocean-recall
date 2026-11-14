/**
 * @fileoverview Visual-Novel Narrative Conversation Component.
 * Renders story and result conversations using transparent character cutouts,
 * warm cream speech cards with floating speaker/role badges, Back/Next/Skip controls,
 * and browser-native Web Speech API (`window.speechSynthesis`) voice narration.
 */
import { ChevronLeft, ChevronRight, Volume2, VolumeX } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { oceanAudio } from '../audio/oceanAudio';

/** Single dialogue line entry loaded from `src/data/dialogue.json`. */
export interface DialogueLine {
  speaker: string;
  avatar: string;
  text: string;
}

interface DialogueBoxProps {
  lines: DialogueLine[];
  onComplete: () => void;
  /** `'story'` renders the full underwater visual-novel stage; `'docked'` docks compactly at bottom. */
  variant?: 'story' | 'docked';
  /** Leading white portion of the chapter banner in `'story'` mode (e.g. `"The Great"`). */
  title?: string;
  /** Highlighted gold portion of the chapter banner in `'story'` mode (e.g. `"Forgetting"`). */
  titleHighlight?: string;
}

const SPEAKER_ROLES: Record<string, string> = {
  ELARA: 'Ocean Guardian',
  KAI: 'Island Explorer',
  NORI: 'Ocean Guide',
  NARRATOR: 'Ocean Chronicle',
};

const SPEAKER_PROSODY: Record<string, { pitch: number; rate: number }> = {
  ELARA: { pitch: 0.96, rate: 0.96 },
  KAI: { pitch: 1.14, rate: 1.02 },
  NORI: { pitch: 1.24, rate: 1.04 },
  NARRATOR: { pitch: 1.0, rate: 0.96 },
};

/**
 * Renders an Ocean Recall character conversation in either a full visual-novel stage
 * or a bottom-docked conversation card with automatic and toggleable Web Speech API narration.
 */
export function DialogueBox({
  lines,
  onComplete,
  variant = 'story',
  title,
  titleHighlight,
}: DialogueBoxProps) {
  const [index, setIndex] = useState(0);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(() => !oceanAudio.isMuted());

  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const speakTimerRef = useRef<number | null>(null);

  const cancelSpeech = useCallback(() => {
    if (speakTimerRef.current !== null) {
      window.clearTimeout(speakTimerRef.current);
      speakTimerRef.current = null;
    }
    utteranceRef.current = null;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }, []);

  const speakLine = useCallback((text: string, speaker: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const synth = window.speechSynthesis;

    if (speakTimerRef.current !== null) {
      window.clearTimeout(speakTimerRef.current);
      speakTimerRef.current = null;
    }

    const startSpeaking = () => {
      try {
        synth.resume();
      } catch {
        // Ignore resume errors on browsers without paused state.
      }

      const utterance = new SpeechSynthesisUtterance(text);
      const voices = synth.getVoices();
      if (voices.length > 0) {
        const preferredVoice =
          voices.find((v) => v.lang.toLowerCase().startsWith('en') && v.localService) ??
          voices.find((v) => v.lang.toLowerCase().startsWith('en')) ??
          voices[0];
        if (preferredVoice) {
          utterance.voice = preferredVoice;
        }
      }

      const prosody = SPEAKER_PROSODY[speaker.toUpperCase()] ?? { pitch: 1.0, rate: 1.0 };
      utterance.pitch = prosody.pitch;
      utterance.rate = prosody.rate;
      utterance.volume = 1;

      utterance.onstart = () => setIsSpeaking(true);
      utterance.onend = () => {
        if (utteranceRef.current === utterance) {
          utteranceRef.current = null;
        }
        setIsSpeaking(false);
      };
      utterance.onerror = (event) => {
        if (utteranceRef.current === utterance) {
          utteranceRef.current = null;
        }
        setIsSpeaking(false);
        if (event?.error === 'not-allowed') {
          setAutoSpeak(false);
        }
      };

      // Hold a strong reference until completion so Chromium GC does not cut speech mid-sentence.
      utteranceRef.current = utterance;
      setIsSpeaking(true);
      synth.speak(utterance);
    };

    if (synth.speaking || synth.pending) {
      synth.cancel();
      // Defer speak slightly after cancel() to avoid Chromium dropping the replacement utterance.
      speakTimerRef.current = window.setTimeout(() => {
        speakTimerRef.current = null;
        startSpeaking();
      }, 50);
    } else {
      startSpeaking();
    }
  }, []);

  // Reset line index whenever a new dialogue sequence loads.
  useEffect(() => {
    setIndex(0);
  }, [lines]);

  // Automatically read the current line aloud whenever the active line changes and autoSpeak is enabled.
  useEffect(() => {
    if (!lines || lines.length === 0) return;
    const safeIdx = Math.min(index, lines.length - 1);
    const active = lines[safeIdx];

    if (autoSpeak) {
      speakLine(active.text, active.speaker);
    } else {
      cancelSpeech();
    }
  }, [lines, index, autoSpeak, speakLine, cancelSpeech]);

  // Cancel any active speech synthesis when unmounting to prevent lingering audio.
  useEffect(() => {
    return () => {
      cancelSpeech();
    };
  }, [cancelSpeech]);

  if (!lines || lines.length === 0) {
    return null;
  }

  const safeIndex = Math.min(index, lines.length - 1);
  const current = lines[safeIndex];
  const isFirst = safeIndex === 0;
  const isLast = safeIndex >= lines.length - 1;
  const speakerKey = current.speaker.toUpperCase();
  const roleLabel = SPEAKER_ROLES[speakerKey] ?? 'Ocean Explorer';

  const handleToggleSpeech = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;

    if (isSpeaking) {
      setAutoSpeak(false);
      cancelSpeech();
      return;
    }

    setAutoSpeak(true);
    speakLine(current.text, current.speaker);
  };

  const handleSkip = () => {
    cancelSpeech();
    oceanAudio.playClick();
    onComplete();
  };

  const handleBack = () => {
    if (isFirst) return;
    cancelSpeech();
    oceanAudio.playClick();
    setIndex((prev) => Math.max(0, prev - 1));
  };

  const handleNext = () => {
    cancelSpeech();
    oceanAudio.playClick();
    if (isLast) {
      onComplete();
    } else {
      setIndex((prev) => prev + 1);
    }
  };

  const utilityBar = (
    <div className="flex items-center justify-end gap-3 mb-4">
      <button
        type="button"
        onClick={handleSkip}
        className="text-sm font-semibold text-cyan-100 hover:text-white underline underline-offset-4 transition-colors drop-shadow"
      >
        Skip story
      </button>
      <span className="h-5 w-px bg-cyan-200/35" aria-hidden="true" />
      <button
        type="button"
        onClick={handleToggleSpeech}
        className={`w-10 h-10 rounded-full border flex items-center justify-center shadow-md transition-colors ${
          isSpeaking || autoSpeak
            ? 'bg-[#0E7490] border-[#FCE18D] text-[#FCE18D]'
            : 'bg-[#063451]/85 hover:bg-[#0A4870] border-cyan-200/50 text-white'
        }`}
        title={isSpeaking ? 'Stop voice narration' : 'Read line aloud'}
        aria-label={isSpeaking ? 'Stop voice narration' : 'Read line aloud'}
        aria-pressed={isSpeaking}
      >
        {isSpeaking ? <Volume2 className="w-4 h-4 animate-pulse" /> : autoSpeak ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
      </button>
    </div>
  );

  const renderCard = (compact: boolean) => (
    <div
      className={`relative bg-[#FDFBF0] border-2 border-[#7DE2EE] shadow-[0_22px_50px_rgba(2,20,38,0.55)] ${
        compact ? 'rounded-[24px] pt-8 pb-4 px-5 sm:px-7' : 'rounded-[28px] pt-9 pb-5 px-6 sm:px-9'
      }`}
    >
      {/* Floating Speaker & Role Pill overlapping the top border */}
      <div className="absolute -top-7 left-5 sm:left-8 inline-flex flex-col px-6 py-2 rounded-full bg-gradient-to-b from-[#0A4163] to-[#062940] border-2 border-[#7DE2EE] shadow-lg">
        <span className="text-white font-extrabold tracking-wider uppercase text-sm sm:text-base leading-tight">
          {current.speaker}
        </span>
        <span className="text-[#67E8F9] text-xs font-semibold tracking-wide leading-tight">
          {roleLabel}
        </span>
      </div>

      {/* Main Dialogue Copy */}
      <p
        className={`text-[#0A2540] font-bold leading-snug tracking-tight ${
          compact ? 'text-base sm:text-lg min-h-[3.25rem]' : 'text-lg sm:text-2xl min-h-[4.75rem]'
        }`}
      >
        {current.text}
      </p>

      {/* Turquoise Divider */}
      <div className={compact ? 'my-3.5 border-t border-[#8CE7F0]/75' : 'my-5 border-t border-[#8CE7F0]/75'} />

      {/* Card Footer Navigation */}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={handleBack}
          disabled={isFirst}
          className="h-10 px-4 sm:px-5 rounded-full border-2 border-[#0E7490] text-[#0E7490] font-bold text-sm hover:bg-cyan-50 disabled:opacity-35 disabled:cursor-not-allowed transition-colors inline-flex items-center gap-1"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>Back</span>
        </button>

        <span className="text-sm font-bold text-[#0A2540] tabular-nums">
          {safeIndex + 1} / {lines.length}
        </span>

        <button
          type="button"
          onClick={handleNext}
          className="h-10 px-6 sm:px-7 rounded-full bg-gradient-to-b from-[#FCE18D] to-[#E9B034] text-[#2A1D02] font-extrabold text-sm sm:text-base border border-[#FFF4C8] shadow-[0_6px_16px_rgba(233,176,52,0.4)] hover:brightness-105 active:translate-y-0.5 transition inline-flex items-center gap-1"
        >
          <span>{isLast ? 'Finish' : 'Next'}</span>
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );

  if (variant === 'docked') {
    return (
      <div
        className="fixed bottom-4 left-1/2 -translate-x-1/2 w-[94%] max-w-4xl z-50"
        role="dialog"
        aria-label="Story dialogue"
      >
        <div className="flex items-end gap-3 sm:gap-5">
          {/* Character Cutout beside docked card */}
          <img
            src={current.avatar}
            alt={current.speaker}
            className="hidden sm:block w-28 md:w-36 h-36 md:h-44 object-contain object-bottom drop-shadow-[0_14px_24px_rgba(2,18,32,0.75)] select-none pointer-events-none shrink-0"
          />

          <div className="flex-1 min-w-0">
            {utilityBar}
            {renderCard(true)}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-40 pt-20 pb-6 px-4 sm:px-8 flex flex-col bg-gradient-to-b from-[#0E5D88]/90 via-[#083B5C]/94 to-[#031B2E]/96 backdrop-blur-md overflow-y-auto"
      role="dialog"
      aria-label="Story dialogue"
    >
      {/* Subtle Underwater Light Rays */}
      <div
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_top,rgba(125,211,252,0.22),transparent_60%)]"
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-6xl mx-auto flex-1 flex flex-col justify-between gap-4">
        {/* Chapter / Region Banner matching mockup */}
        {(title || titleHighlight) && (
          <div className="flex items-center justify-center gap-4 pt-2 sm:pt-4">
            <span
              className="h-px w-10 sm:w-28 bg-gradient-to-r from-transparent to-[#FCE18D]/75"
              aria-hidden="true"
            />
            <h2 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-white text-center drop-shadow">
              {title && <span>{title} </span>}
              {titleHighlight && <span className="text-[#FCE18D]">{titleHighlight}</span>}
            </h2>
            <span
              className="h-px w-10 sm:w-28 bg-gradient-to-l from-transparent to-[#FCE18D]/75"
              aria-hidden="true"
            />
          </div>
        )}

        {/* Character + Cream Dialogue Card Stage */}
        <div className="flex-1 flex flex-col md:flex-row items-center md:items-end justify-center gap-6 md:gap-10 py-2">
          {/* Left Character Artwork */}
          <div className="flex items-end justify-center shrink-0">
            <img
              src={current.avatar}
              alt={current.speaker}
              className="h-56 sm:h-72 md:h-[430px] w-auto max-w-[340px] object-contain object-bottom drop-shadow-[0_18px_36px_rgba(2,18,32,0.7)] select-none pointer-events-none"
            />
          </div>

          {/* Right Utility Row + Cream Dialogue Card */}
          <div className="w-full max-w-2xl md:self-center">
            {utilityBar}
            {renderCard(false)}
          </div>
        </div>
      </div>
    </div>
  );
}
