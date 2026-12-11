import { useCallback, useEffect, useRef, useState } from 'react';
import { gameState } from '../GameState';
import useGameStore from '../stores/gameStore';
import { executeVoiceCommand, isIncompleteInterimCommand } from '../utils/voiceCommandParser';

export default function useVoiceControls() {
  const voiceEnabled = useGameStore((s) => s.voiceEnabled);
  const recognitionRef = useRef(null);
  const listeningWantedRef = useRef(false);
  const interimTimerRef = useRef(null);
  const lastProcessedRef = useRef({ resultIndex: -1, intent: '', text: '', ts: 0 });
  const [isListening, setIsListening] = useState(false);

  const isSupported = typeof window !== 'undefined' &&
    Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);

  const clearInterimTimer = useCallback(() => {
    if (interimTimerRef.current) {
      clearTimeout(interimTimerRef.current);
      interimTimerRef.current = null;
    }
  }, []);

  const stopListening = useCallback(() => {
    listeningWantedRef.current = false;
    clearInterimTimer();
    gameState.voice.listening = false;
    gameState.voice.status = 'idle';
    setIsListening(false);
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore stop errors
      }
    }
  }, [clearInterimTimer]);

  const runAlternatives = useCallback((result, isFinal) => {
    const primary = result[0]?.transcript?.trim() || '';
    if (!primary) return null;

    let matched = executeVoiceCommand(primary, { showUnrecognized: false });
    if (!matched && result.length > 1) {
      for (let alt = 1; alt < result.length; alt++) {
        const altText = result[alt]?.transcript?.trim();
        if (altText) {
          matched = executeVoiceCommand(altText, { showUnrecognized: false });
          if (matched) break;
        }
      }
    }
    if (!matched && isFinal) {
      executeVoiceCommand(primary, { showUnrecognized: true });
    }
    return matched;
  }, []);

  const startListening = useCallback(() => {
    if (!isSupported || !voiceEnabled) return;
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!recognitionRef.current) {
      const rec = new SpeechRec();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = 'en-US';
      rec.maxAlternatives = 4;

      rec.onstart = () => {
        gameState.voice.status = 'listening';
        gameState.voice.error = '';
      };

      rec.onresult = (event) => {
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          const transcript = result[0]?.transcript?.trim();
          if (!transcript) continue;

          gameState.voice.lastTranscript = transcript;
          gameState.voice.error = '';
          const now = performance.now();

          if (result.isFinal) {
            clearInterimTimer();
            // Skip duplicate execution only if the exact same final intent fired moments ago for this resultIndex
            if (
              lastProcessedRef.current.resultIndex === i &&
              lastProcessedRef.current.text.toLowerCase() === transcript.toLowerCase() &&
              now - lastProcessedRef.current.ts < 800
            ) {
              continue;
            }
            const matched = runAlternatives(result, true);
            if (matched) {
              lastProcessedRef.current = { resultIndex: i, intent: matched, text: transcript, ts: now };
            }
          } else {
            // Debounce interim phrases and wait if only a bare verb was heard ("pass", "shoot", "dive")
            clearInterimTimer();
            if (isIncompleteInterimCommand(transcript)) {
              continue;
            }
            const capturedResult = result;
            const capturedIdx = i;
            interimTimerRef.current = setTimeout(() => {
              const tNow = performance.now();
              if (
                lastProcessedRef.current.resultIndex === capturedIdx &&
                lastProcessedRef.current.text.toLowerCase() === transcript.toLowerCase()
              ) {
                return;
              }
              const matched = runAlternatives(capturedResult, false);
              if (matched) {
                lastProcessedRef.current = { resultIndex: capturedIdx, intent: matched, text: transcript, ts: tNow };
              }
            }, 190);
          }
        }
      };

      rec.onerror = (event) => {
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          listeningWantedRef.current = false;
          gameState.voice.listening = false;
          gameState.voice.status = 'error';
          gameState.voice.error = 'Mic blocked — allow microphone or type below';
          setIsListening(false);
        } else if (event.error === 'audio-capture') {
          listeningWantedRef.current = false;
          gameState.voice.listening = false;
          gameState.voice.status = 'error';
          gameState.voice.error = 'No microphone detected';
          setIsListening(false);
        } else if (event.error === 'no-speech') {
          gameState.voice.error = 'Listening... speak a command';
        } else if (event.error === 'network') {
          gameState.voice.error = 'Speech service offline — use quick buttons or type command';
        }
      };

      rec.onend = () => {
        if (listeningWantedRef.current) {
          setTimeout(() => {
            if (!listeningWantedRef.current) return;
            try {
              rec.start();
            } catch {
              // Ignore rapid restart race
            }
          }, 120);
        } else {
          gameState.voice.listening = false;
          gameState.voice.status = 'idle';
          setIsListening(false);
        }
      };

      recognitionRef.current = rec;
    }

    listeningWantedRef.current = true;
    gameState.voice.listening = true;
    gameState.voice.status = 'listening';
    gameState.voice.error = '';
    setIsListening(true);
    try {
      recognitionRef.current.start();
    } catch {
      // Already started
    }
  }, [clearInterimTimer, isSupported, runAlternatives, voiceEnabled]);

  const toggleListening = useCallback(() => {
    if (listeningWantedRef.current) {
      stopListening();
    } else {
      startListening();
    }
  }, [startListening, stopListening]);

  const executeTextCommand = useCallback((rawText) => {
    return executeVoiceCommand(rawText, { showUnrecognized: true });
  }, []);

  useEffect(() => {
    const onToggle = () => toggleListening();
    window.addEventListener('fc-toggle-voice', onToggle);
    return () => {
      window.removeEventListener('fc-toggle-voice', onToggle);
      stopListening();
    };
  }, [toggleListening, stopListening]);

  return {
    isSupported,
    isListening,
    toggleListening,
    executeTextCommand,
  };
}
