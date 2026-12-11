/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * RIDING.ao — Voz de Boas-Vindas de 4 Segundos (Confiança Humana com Custo Zero)
 */

import React, { useEffect, useRef, useState } from 'react';
import { uploadDriverWelcomeAudio } from '../../services/onboardingMediaService';
import { Check, Mic, Play, RotateCcw, Square } from 'lucide-react';

interface DriverVoiceRecorderPillProps {
  uid: string;
  initialAudioUrl?: string;
  onAudioSaved: (url: string) => void;
}

const MAX_DURATION_MS = 4000;

export const DriverVoiceRecorderPill: React.FC<DriverVoiceRecorderPillProps> = ({
  uid,
  initialAudioUrl,
  onAudioSaved
}) => {
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [isUploading, setIsUploading] = useState(false);
  const [savedUrl, setSavedUrl] = useState<string | undefined>(initialAudioUrl);
  const [isPlaying, setIsPlaying] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const autoStopRef = useRef<number | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    setSavedUrl(initialAudioUrl);
  }, [initialAudioUrl]);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (autoStopRef.current) window.clearTimeout(autoStopRef.current);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (audioElRef.current) {
        audioElRef.current.pause();
      }
    };
  }, []);

  const stopRecording = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (autoStopRef.current) {
      window.clearTimeout(autoStopRef.current);
      autoStopRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state === 'recording') {
      recorderRef.current.stop();
    }
    setIsRecording(false);
  };

  const startRecording = async () => {
    setErrorMsg(null);

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setErrorMsg('Gravação de áudio não suportada neste dispositivo.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/mp4')
        ? 'audio/mp4'
        : '';

      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      recorderRef.current = recorder;
      chunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;

        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size < 200) {
          setErrorMsg('Áudio muito curto. Fale durante 2 a 4 segundos.');
          return;
        }

        setIsUploading(true);
        try {
          const url = await uploadDriverWelcomeAudio(uid, blob);
          setSavedUrl(url);
          onAudioSaved(url);
        } catch (err) {
          setErrorMsg(err instanceof Error ? err.message : 'Erro ao guardar áudio.');
        } finally {
          setIsUploading(false);
        }
      };

      recorder.start();
      setIsRecording(true);
      setElapsedMs(0);

      const startedAt = Date.now();
      timerRef.current = window.setInterval(() => {
        setElapsedMs(Math.min(MAX_DURATION_MS, Date.now() - startedAt));
      }, 100);

      autoStopRef.current = window.setTimeout(() => {
        stopRecording();
      }, MAX_DURATION_MS);
    } catch {
      setErrorMsg('Permita acesso ao microfone para gravar a saudação.');
    }
  };

  const togglePlayback = () => {
    if (!savedUrl) return;
    if (isPlaying && audioElRef.current) {
      audioElRef.current.pause();
      audioElRef.current.currentTime = 0;
      setIsPlaying(false);
      return;
    }

    const audio = new Audio(savedUrl);
    audioElRef.current = audio;
    audio.onended = () => setIsPlaying(false);
    audio.onerror = () => {
      setIsPlaying(false);
      setErrorMsg('Não foi possível reproduzir este áudio.');
    };
    setIsPlaying(true);
    void audio.play().catch(() => {
      setIsPlaying(false);
      setErrorMsg('Toque novamente para reproduzir o áudio.');
    });
  };

  const progressPct = Math.min(100, Math.round((elapsedMs / MAX_DURATION_MS) * 100));

  return (
    <div className="rounded-2xl bg-[#070B11] border border-white/10 p-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs font-semibold text-white">Voz de boas-vindas (4s)</div>
          <div className="text-[11px] text-neutral-400">
            Ex: &ldquo;Olá, sou o Manuel, já estou a chegar!&rdquo;
          </div>
        </div>
        {savedUrl && !isRecording && (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400 shrink-0">
            <Check className="w-3.5 h-3.5" />
            Pronta
          </span>
        )}
      </div>

      {isRecording ? (
        <div className="space-y-2">
          <div className="h-2 rounded-full bg-neutral-800 overflow-hidden">
            <div
              className="h-full bg-[#FFC107] transition-all duration-100"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <button
            type="button"
            onClick={stopRecording}
            className="w-full py-2 px-3 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold flex items-center justify-center gap-2"
          >
            <Square className="w-3.5 h-3.5 fill-current" />
            <span>Parar ({(elapsedMs / 1000).toFixed(1)}s / 4.0s)</span>
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={isUploading}
            onClick={() => void startRecording()}
            className="flex-1 py-2 px-3 rounded-xl bg-[#005A2B]/80 hover:bg-[#005A2B] border border-emerald-500/40 text-white text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50 transition-colors"
          >
            {isUploading ? (
              <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            ) : savedUrl ? (
              <RotateCcw className="w-3.5 h-3.5 text-[#FFC107]" />
            ) : (
              <Mic className="w-3.5 h-3.5 text-[#FFC107]" />
            )}
            <span>{isUploading ? 'A guardar...' : savedUrl ? 'Regravar (4s)' : 'Gravar voz (4s)'}</span>
          </button>

          {savedUrl && (
            <button
              type="button"
              onClick={togglePlayback}
              className="py-2 px-3 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-semibold flex items-center gap-1.5 shrink-0 transition-colors"
            >
              {isPlaying ? <Square className="w-3.5 h-3.5 text-[#FFC107]" /> : <Play className="w-3.5 h-3.5 text-[#FFC107]" />}
              <span>{isPlaying ? 'Parar' : 'Ouvir'}</span>
            </button>
          )}
        </div>
      )}

      {errorMsg && <p className="text-[11px] text-amber-300">{errorMsg}</p>}
    </div>
  );
};
