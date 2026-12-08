import { useCallback, useEffect, useRef, useState } from 'react';
import { gameState } from '../GameState';
import useGameStore from '../stores/gameStore';
import { executeVoiceCommand, isIncompleteTargetPhrase } from '../utils/voiceCommandParser';

export default function useVoiceControls() {
  const voiceEnabled = useGameStore((s) => s.voiceEnabled);
  const recognitionRef = useRef(null);
  const listeningWantedRef = useRef(false);
  const lastProcessedRef = useRef({ intent: '', text: '', ts: 0 });
  const [isListening, setIsListening] = useState(false);

  const isSupported = typeof window !== 'undefined' &&
    Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);

  const stopListening = useCallback(() => {
    listeningWantedRef.current = false;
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
  }, []);

  const startListening = useCallback(() => {
    if (!isSupported || !voiceEnabled) return;
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!recognitionRef.current) {
      const rec = new SpeechRec();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = 'en-US';
      rec.maxAlternatives = 3;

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

          // On interim results, wait briefly if user just started saying "pass to..."
          if (!result.isFinal && isIncompleteTargetPhrase(transcript)) {
            continue;
          }

          if (result.isFinal || (transcript !== lastProcessedRef.current.text && now - lastProcessedRef.current.ts > 320)) {
            // Try primary transcript first, then speech alternatives if any
            let matched = executeVoiceCommand(transcript);
            if (!matched && result.length > 1) {
              for (let alt = 1; alt < result.length; alt++) {
                const altText = result[alt]?.transcript?.trim();
                if (altText) {
                  matched = executeVoiceCommand(altText);
                  if (matched) break;
                }
              }
            }
            if (matched) {
              lastProcessedRef.current = { intent: matched, text: transcript, ts: now };
            }
          }
        }
      };

      rec.onerror = (event) => {
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          listeningWantedRef.current = false;
          gameState.voice.listening = false;
          gameState.voice.status = 'error';
          gameState.voice.error = 'Mic blocked — allow microphone or use command box';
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
          gameState.voice.error = 'Speech network unavailable (use command box)';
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
  }, [isSupported, voiceEnabled]);

  const toggleListening = useCallback(() => {
    if (listeningWantedRef.current) {
      stopListening();
    } else {
      startListening();
    }
  }, [startListening, stopListening]);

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
    executeTextCommand: executeVoiceCommand,
  };
}
