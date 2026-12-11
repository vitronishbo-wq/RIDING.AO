/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * RIDING.ao — "Viaja Comigo" (Página Pública Minimalista de Partilha ao Vivo via WhatsApp)
 */

import React, { useEffect, useRef, useState } from 'react';
import { useSystem } from '../../context/SystemContext';
import { LiveTripSharePayload, subscribeToLiveTripShare } from '../../services/onboardingMediaService';
import { formatAOA } from '../../utils/geohashUtils';
import { ArrowRight, CheckCircle2, Play, ShieldAlert, ShieldCheck, Square } from 'lucide-react';

interface LiveTripShareViewProps {
  shareId: string;
}

export const LiveTripShareView: React.FC<LiveTripShareViewProps> = ({ shareId }) => {
  const { setActiveLiveShareId, navigateSpaRoute } = useSystem();
  const [tripData, setTripData] = useState<LiveTripSharePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [isPlayingVoice, setIsPlayingVoice] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    setLoading(true);
    const unsub = subscribeToLiveTripShare(shareId, (data) => {
      setTripData(data);
      setLoading(false);
    });
    const timer = window.setTimeout(() => setLoading(false), 1800);
    return () => {
      unsub();
      window.clearTimeout(timer);
      if (audioRef.current) {
        audioRef.current.pause();
      }
    };
  }, [shareId]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const minLat = -9.04;
    const maxLat = -8.76;
    const minLng = 13.15;
    const maxLng = 13.40;

    const project = (lat: number, lng: number, w: number, h: number) => ({
      x: ((lng - minLng) / (maxLng - minLng)) * w,
      y: ((maxLat - lat) / (maxLat - minLat)) * h
    });

    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(320, Math.round(rect.width * dpr));
    canvas.height = Math.max(480, Math.round(rect.height * dpr));
    const w = canvas.width;
    const h = canvas.height;

    ctx.fillStyle = '#070B11';
    ctx.fillRect(0, 0, w, h);

    // Luanda coastline
    ctx.fillStyle = '#0B1B30';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(w * 0.44, 0);
    ctx.quadraticCurveTo(w * 0.34, h * 0.28, w * 0.24, h * 0.54);
    ctx.quadraticCurveTo(w * 0.14, h * 0.78, w * 0.04, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    // Subtle roads
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = 3 * dpr;
    const p1 = project(-8.8095, 13.2384, w, h);
    const p2 = project(-8.8584, 13.2312, w, h);
    const p3 = project(-8.9182, 13.1802, w, h);
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.lineTo(p3.x, p3.y);
    ctx.stroke();

    if (tripData) {
      const drvPt = project(tripData.lat, tripData.lng, w, h);
      ctx.fillStyle = 'rgba(16, 185, 129, 0.2)';
      ctx.beginPath();
      ctx.arc(drvPt.x, drvPt.y, 24 * dpr, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#FFC107';
      ctx.beginPath();
      ctx.arc(drvPt.x, drvPt.y, 9 * dpr, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#070B11';
      ctx.lineWidth = 2.5 * dpr;
      ctx.stroke();
    }
  }, [tripData]);

  const handleRequestSamePlatform = () => {
    setActiveLiveShareId(null);
    navigateSpaRoute('/');
  };

  const toggleVoice = () => {
    if (!tripData?.driverVoiceUrl) return;
    if (isPlayingVoice && audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      setIsPlayingVoice(false);
      return;
    }

    const audio = new Audio(tripData.driverVoiceUrl);
    audioRef.current = audio;
    audio.onended = () => setIsPlayingVoice(false);
    audio.onerror = () => setIsPlayingVoice(false);
    setIsPlayingVoice(true);
    void audio.play().catch(() => setIsPlayingVoice(false));
  };

  const statusText =
    tripData?.status === 'driver_en_route'
      ? 'Motorista a caminho'
      : tripData?.status === 'driver_arrived'
      ? 'No local de embarque'
      : tripData?.status === 'in_progress'
      ? 'Viagem em curso'
      : 'Partilha ao vivo ativa';

  return (
    <div className="min-h-screen w-full bg-[#070B11] text-white flex items-center justify-center p-0 sm:p-4">
      <div className="relative w-full max-w-[430px] h-[100dvh] sm:h-[820px] sm:rounded-[36px] sm:border sm:border-white/15 overflow-hidden bg-[#070B11] flex flex-col shadow-2xl">
        <canvas ref={canvasRef} className="absolute inset-0 w-full h-full block" />

        {/* Top Bar */}
        <div className="relative z-20 p-4 flex items-center justify-between gap-2 bg-gradient-to-b from-[#070B11]/95 to-transparent">
          <div className="flex items-center gap-2 bg-[#0D131D]/90 border border-white/15 px-3 py-1.5 rounded-full">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-xs font-black tracking-wider text-white">RIDING · AO VIVO</span>
          </div>

          <button
            type="button"
            onClick={handleRequestSamePlatform}
            className="px-3.5 py-1.5 rounded-full bg-[#005A2B] hover:bg-[#047038] text-white text-xs font-bold flex items-center gap-1.5 shadow-lg transition-colors"
          >
            <span>Pedir também</span>
            <ArrowRight className="w-3.5 h-3.5 text-[#FFC107]" />
          </button>
        </div>

        <div className="flex-1" />

        {/* Bottom Live Trip Card */}
        <div className="relative z-20 p-4 bg-gradient-to-t from-[#070B11] via-[#070B11]/95 to-transparent">
          {loading ? (
            <div className="bg-[#0D131D] border border-white/15 rounded-3xl p-5 text-center space-y-2">
              <div className="w-6 h-6 border-2 border-emerald-500/30 border-t-emerald-500 rounded-full animate-spin mx-auto" />
              <p className="text-xs text-neutral-400">A carregar viagem ao vivo...</p>
            </div>
          ) : !tripData ? (
            <div className="bg-[#0D131D] border border-white/15 rounded-3xl p-5 text-center space-y-3">
              <p className="text-sm font-bold text-white">Partilha encerrada ou indisponível</p>
              <p className="text-xs text-neutral-400">
                Esta corrida já terminou ou o link expirou.
              </p>
              <button
                type="button"
                onClick={handleRequestSamePlatform}
                className="w-full py-3 rounded-2xl bg-[#005A2B] hover:bg-[#047038] text-white font-bold text-sm"
              >
                Abrir RIDING.ao
              </button>
            </div>
          ) : (
            <div className="bg-[#0D131D] border border-white/15 rounded-3xl p-4 space-y-3.5 shadow-2xl">
              <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/10">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span className="text-xs font-semibold text-emerald-300">{statusText}</span>
                </div>
                <span className="font-mono font-bold text-sm text-[#FFC107]">
                  {formatAOA(tripData.fareAOA)}
                </span>
              </div>

              <div className="space-y-1.5 text-xs">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0" />
                  <span className="text-neutral-200 font-medium truncate">{tripData.originName}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-red-500 shrink-0" />
                  <span className="text-white font-semibold truncate">{tripData.destinationName}</span>
                </div>
              </div>

              <div className="rounded-2xl bg-[#070B11] border border-white/10 p-3 flex items-center justify-between gap-2">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-bold text-white truncate">{tripData.driverName}</span>
                    {tripData.driverVerified ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                        <ShieldCheck className="w-3 h-3" />
                        Verificado
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                        <ShieldAlert className="w-3 h-3" />
                        Motorista não verificado
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-neutral-400 truncate">
                    <span className="font-mono font-bold text-[#FFC107]">{tripData.plateNumber}</span>
                    <span> · {tripData.vehicleModel}</span>
                  </div>
                </div>

                {tripData.driverVoiceUrl && (
                  <button
                    type="button"
                    onClick={toggleVoice}
                    className="px-3 py-2 rounded-xl bg-[#005A2B] hover:bg-[#047038] text-white text-xs font-bold flex items-center gap-1.5 shrink-0"
                  >
                    {isPlayingVoice ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 text-[#FFC107]" />}
                    <span>{isPlayingVoice ? 'Parar' : 'Voz (4s)'}</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
