import { useState, useRef, useCallback, useEffect } from 'react';
import { isNativeAndroid, startNativeVoice } from '../native/phoneUsage.js';

export function useVoiceInput({ lang = 'en-IN', onTranscript } = {}) {
  const [listening, setListening] = useState(false);
  const [supported, setSupported] = useState(false);
  const [error, setError] = useState('');
  const recognitionRef = useRef(null);

  useEffect(() => {
    if (isNativeAndroid()) {
      setSupported(true);
      return;
    }
    const SpeechRecognition =
      typeof window !== 'undefined' &&
      (window.SpeechRecognition || window.webkitSpeechRecognition);
    setSupported(Boolean(SpeechRecognition));
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {}
      }
    };
  }, []);

  const stop = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {}
    }
    setListening(false);
  }, []);

  const start = useCallback(async () => {
    setError('');

    if (isNativeAndroid()) {
      setListening(true);
      try {
        const text = await startNativeVoice(lang);
        if (text && onTranscript) {
          onTranscript(text, true);
        }
      } catch (err) {
        setError(err?.message || 'Microphone permission denied or voice unavailable.');
      } finally {
        setListening(false);
      }
      return;
    }

    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setError('Voice typing requires Chrome on Android/Desktop over HTTPS or the Android APK.');
      return;
    }

    if (listening) {
      stop();
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = lang;
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      setListening(true);
    };

    recognition.onresult = (event) => {
      let finalText = '';
      let interimText = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const transcript = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          finalText += transcript;
        } else {
          interimText += transcript;
        }
      }
      const text = (finalText || interimText).trim();
      if (text && onTranscript) {
        onTranscript(text, Boolean(finalText));
      }
    };

    recognition.onerror = (event) => {
      if (event.error === 'not-allowed') {
        setError('Microphone permission denied. Allow mic access in browser settings.');
      } else if (event.error !== 'no-speech' && event.error !== 'aborted') {
        setError(`Voice error: ${event.error}`);
      }
      setListening(false);
    };

    recognition.onend = () => {
      setListening(false);
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      setListening(false);
    }
  }, [lang, listening, onTranscript, stop]);

  return { listening, supported, error, start, stop };
}
