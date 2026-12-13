/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * RIDING.ao — Cockpit Real do Motorista (Modo Condução Zero-Leitura)
 * Filosofia:
 * - Mapa em ecrã inteiro (85%+) + Ganhos legíveis + 1 único botão na zona do polegar
 * - Voz guiada gratuita (Web SpeechSynthesis), vibração tátil (Vibration API) e ecrã desperto (Wake Lock API)
 * - Zero ruído de engenharia (SQLCipher, GPS Simulator, Época Token rodam em segundo plano)
 */

import React, { useEffect, useRef, useState } from 'react';
import { useSystem } from '../../context/SystemContext';
import { formatAOA } from '../../utils/geohashUtils';
import {
  checkAndSyncEmailVerification,
  completeDriverBasicProfile,
  resendCurrentVerificationEmail,
  submitDriverVerificationDocs,
  updateDriverWelcomeAudioUrl
} from '../../services/authService';
import { uploadDriverVerificationDocument } from '../../services/onboardingMediaService';
import { DriverVoiceRecorderPill } from './DriverVoiceRecorderPill';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  FileCheck2,
  LogOut,
  Mail,
  MapPin,
  Navigation,
  Phone,
  Power,
  RefreshCw,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Upload,
  Volume2,
  VolumeX,
  Wallet,
  WifiOff,
  X
} from 'lucide-react';

interface CompletedCashReceipt {
  amountAOA: number;
  driverShareAOA: number;
  passengerName: string;
}

export const DriverProductionCockpit: React.FC = () => {
  const {
    drivers,
    authenticatedDriverProfile,
    authenticatedDriverRides,
    resolvedAuthRole,
    refreshAuthenticatedDriverProfile,
    activeTrip,
    driverInviteActive,
    driverInviteCountdown,
    acceptTripAsDriver,
    driverArrivedAtPickup,
    startTripProgression,
    submitDriverTripStopDeclaration,
    toggleDriverOnline,
    isGpsSignalLost,
    returnToPublicView,
    setShellMode,
    logoutAccount,
    cancelTrip
  } = useSystem();

  const currentDriver =
    resolvedAuthRole === 'DRIVER' && authenticatedDriverProfile
      ? {
          id: authenticatedDriverProfile.uid,
          name: authenticatedDriverProfile.name,
          status: authenticatedDriverProfile.status,
          walletBalanceAOA: authenticatedDriverProfile.walletBalanceAOA,
          lat: authenticatedDriverProfile.lat,
          lng: authenticatedDriverProfile.lng
        }
      : drivers[0];

  const isOnline = currentDriver.status !== 'offline';

  const [voiceEnabled, setVoiceEnabled] = useState<boolean>(true);
  const [walletDrawerOpen, setWalletDrawerOpen] = useState<boolean>(false);
  const [isNetworkOnline, setIsNetworkOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [completedCashReceipt, setCompletedCashReceipt] = useState<CompletedCashReceipt | null>(null);

  // Progressive Onboarding States (Passos 2, 3 e 4)
  const isIsolatedDriver = resolvedAuthRole === 'DRIVER' && Boolean(authenticatedDriverProfile);
  const needsEmailConfirmation = isIsolatedDriver && authenticatedDriverProfile?.emailVerified === false;
  const needsBasicProfile =
    isIsolatedDriver &&
    authenticatedDriverProfile?.emailVerified === true &&
    authenticatedDriverProfile.onboardingStep === 2;
  const needsDocsReminder =
    isIsolatedDriver &&
    authenticatedDriverProfile?.emailVerified === true &&
    (authenticatedDriverProfile?.onboardingStep ?? 2) >= 3 &&
    !authenticatedDriverProfile?.verified &&
    !authenticatedDriverProfile?.docsSubmitted &&
    (authenticatedDriverProfile?.completedTrips ?? 0) >= 2;

  const [checkingEmail, setCheckingEmail] = useState<boolean>(false);
  const [resendingEmail, setResendingEmail] = useState<boolean>(false);
  const [emailStatusMsg, setEmailStatusMsg] = useState<string | null>(null);

  const [step3BannerDismissed, setStep3BannerDismissed] = useState<boolean>(false);
  const [step3ModalOpen, setStep3ModalOpen] = useState<boolean>(false);
  const [vehicleModelInput, setVehicleModelInput] = useState<string>(authenticatedDriverProfile?.vehicleModel || '');
  const [plateNumberInput, setPlateNumberInput] = useState<string>(authenticatedDriverProfile?.vehiclePlate || '');
  const [licenseNumberInput, setLicenseNumberInput] = useState<string>(authenticatedDriverProfile?.licenseNumber || '');
  const [addressInput, setAddressInput] = useState<string>(authenticatedDriverProfile?.address || '');
  const [welcomeAudioUrlInput, setWelcomeAudioUrlInput] = useState<string | undefined>(
    authenticatedDriverProfile?.welcomeAudioUrl
  );
  const [savingStep3, setSavingStep3] = useState<boolean>(false);
  const [step3Error, setStep3Error] = useState<string | null>(null);

  const [step4BannerDismissed, setStep4BannerDismissed] = useState<boolean>(false);
  const [step4ModalOpen, setStep4ModalOpen] = useState<boolean>(false);
  const [confirmPhoneInput, setConfirmPhoneInput] = useState<string>(authenticatedDriverProfile?.phone || '+244 ');
  const [livreteFile, setLivreteFile] = useState<File | null>(null);
  const [biFile, setBiFile] = useState<File | null>(null);
  const [cartaFile, setCartaFile] = useState<File | null>(null);
  const [uploadingDocs, setUploadingDocs] = useState<boolean>(false);
  const [step4Error, setStep4Error] = useState<string | null>(null);
  const [toastNotice, setToastNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!authenticatedDriverProfile) return;
    if (authenticatedDriverProfile.vehicleModel && !vehicleModelInput) {
      setVehicleModelInput(authenticatedDriverProfile.vehicleModel);
    }
    if (authenticatedDriverProfile.vehiclePlate && !plateNumberInput) {
      setPlateNumberInput(authenticatedDriverProfile.vehiclePlate);
    }
    if (authenticatedDriverProfile.licenseNumber && !licenseNumberInput) {
      setLicenseNumberInput(authenticatedDriverProfile.licenseNumber);
    }
    if (authenticatedDriverProfile.address && !addressInput) {
      setAddressInput(authenticatedDriverProfile.address);
    }
    if (authenticatedDriverProfile.phone && confirmPhoneInput === '+244 ') {
      setConfirmPhoneInput(authenticatedDriverProfile.phone);
    }
    if (authenticatedDriverProfile.welcomeAudioUrl && !welcomeAudioUrlInput) {
      setWelcomeAudioUrlInput(authenticatedDriverProfile.welcomeAudioUrl);
    }
  }, [authenticatedDriverProfile?.uid, authenticatedDriverProfile?.welcomeAudioUrl]);

  // Passo 2: Automatic email verification reload() listener/poller
  useEffect(() => {
    if (!needsEmailConfirmation) return;

    let active = true;
    const poll = async () => {
      if (!active) return;
      try {
        const verifiedNow = await checkAndSyncEmailVerification();
        if (verifiedNow && active) {
          await refreshAuthenticatedDriverProfile();
        }
      } catch {
        // Ignore transient network errors while polling
      }
    };

    const intervalId = window.setInterval(() => void poll(), 3500);
    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        void poll();
      }
    };

    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);

    return () => {
      active = false;
      window.clearInterval(intervalId);
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
    };
  }, [needsEmailConfirmation, refreshAuthenticatedDriverProfile]);

  // Slide-to-finish gesture state (prevents accidental tap while driving)
  const [slideProgress, setSlideProgress] = useState<number>(0);
  const [isSliding, setIsSliding] = useState<boolean>(false);
  const slideTrackRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const lastSpokenKeyRef = useRef<string>('');
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);

  // Free native audio cue (Web Speech API)
  const speakCue = (text: string, dedupeKey?: string) => {
    if (!voiceEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (dedupeKey && lastSpokenKeyRef.current === dedupeKey) return;
    if (dedupeKey) lastSpokenKeyRef.current = dedupeKey;

    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'pt-PT';
      utterance.rate = 0.98;
      utterance.pitch = 1.0;
      window.speechSynthesis.speak(utterance);
    } catch {
      // Ignore browser speech restriction if user hasn't interacted yet
    }
  };

  // Free native haptic feedback (Vibration API)
  const triggerHaptic = (pattern: number | number[]) => {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(pattern);
      } catch {
        // Ignore unsupported devices
      }
    }
  };

  // Network online/offline listener
  useEffect(() => {
    const onOnline = () => setIsNetworkOnline(true);
    const onOffline = () => setIsNetworkOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Screen Wake Lock API (keeps driving screen awake without dimming)
  useEffect(() => {
    let active = true;
    const nav = navigator as Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
    };

    const syncWakeLock = async () => {
      if (!nav.wakeLock) return;
      if (isOnline || activeTrip) {
        try {
          if (!wakeLockRef.current && active) {
            wakeLockRef.current = await nav.wakeLock.request('screen');
          }
        } catch {
          // Ignore battery-saver or permission restrictions
        }
      } else if (wakeLockRef.current) {
        try {
          await wakeLockRef.current.release();
        } catch {
          // Ignore
        }
        wakeLockRef.current = null;
      }
    };

    void syncWakeLock();

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void syncWakeLock();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      active = false;
      document.removeEventListener('visibilitychange', handleVisibility);
      if (wakeLockRef.current) {
        wakeLockRef.current.release().catch(() => {});
        wakeLockRef.current = null;
      }
    };
  }, [isOnline, activeTrip]);

  // Automatic voice & vibration cues on ride lifecycle transitions
  useEffect(() => {
    if (driverInviteActive && activeTrip) {
      triggerHaptic([180, 90, 220]);
      const share = Math.round(activeTrip.priceAOA * 0.85);
      speakCue(
        `Nova corrida! Embarque em ${activeTrip.origin.name}. Destino ${activeTrip.destination.name}. Ganha ${share} Kwanzas. Toque no botão verde para aceitar.`,
        `invite_${activeTrip.id}`
      );
      return;
    }

    if (!activeTrip) return;

    if (activeTrip.status === 'driver_en_route') {
      speakCue(`Corrida aceite. Siga para ${activeTrip.origin.name}.`, `enroute_${activeTrip.id}`);
    } else if (activeTrip.status === 'driver_arrived') {
      speakCue('Chegou ao local de embarque. Aguarde o passageiro.', `arrived_${activeTrip.id}`);
    } else if (activeTrip.status === 'in_progress') {
      speakCue(`Viagem iniciada para ${activeTrip.destination.name}.`, `progress_${activeTrip.id}`);
    }
  }, [driverInviteActive, activeTrip?.id, activeTrip?.status, voiceEnabled]);

  // Reset slider when trip leaves in_progress
  useEffect(() => {
    if (activeTrip?.status !== 'in_progress') {
      setSlideProgress(0);
      setIsSliding(false);
    }
  }, [activeTrip?.status]);

  // Full-screen automotive dark navigation map canvas (Luanda)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let animId = 0;
    let pulse = 0;

    const activePoints: [number, number][] = [
      [currentDriver.lat, currentDriver.lng],
      ...(activeTrip && activeTrip.status !== 'completed'
        ? [
            [activeTrip.origin.lat, activeTrip.origin.lng] as [number, number],
            [activeTrip.destination.lat, activeTrip.destination.lng] as [number, number]
          ]
        : [])
    ];
    const rawMinLat = Math.min(...activePoints.map((p) => p[0]));
    const rawMaxLat = Math.max(...activePoints.map((p) => p[0]));
    const rawMinLng = Math.min(...activePoints.map((p) => p[1]));
    const rawMaxLng = Math.max(...activePoints.map((p) => p[1]));
    const padLat = Math.max(0.025, (rawMaxLat - rawMinLat) * 0.35);
    const padLng = Math.max(0.025, (rawMaxLng - rawMinLng) * 0.35);

    const minLat = rawMinLat - padLat;
    const maxLat = rawMaxLat + padLat;
    const minLng = rawMinLng - padLng;
    const maxLng = rawMaxLng + padLng;

    const showLuandaOverlay =
      maxLat >= -9.12 && minLat <= -8.70 && maxLng >= 13.08 && minLng <= 13.45;

    const project = (lat: number, lng: number, w: number, h: number) => ({
      x: ((lng - minLng) / Math.max(0.0001, maxLng - minLng)) * w,
      y: ((maxLat - lat) / Math.max(0.0001, maxLat - minLat)) * h
    });

    const render = () => {
      pulse = prefersReducedMotion ? 0 : (pulse + 0.045) % (Math.PI * 2);
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.max(320, Math.round(rect.width * dpr));
      const targetH = Math.max(480, Math.round(rect.height * dpr));

      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const w = canvas.width;
      const h = canvas.height;

      // Automotive obsidian night surface
      ctx.fillStyle = '#070B11';
      ctx.fillRect(0, 0, w, h);

      if (showLuandaOverlay) {
        // Luanda Atlantic coastline
        ctx.fillStyle = '#0B1B30';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(w * 0.42, 0);
        ctx.quadraticCurveTo(w * 0.32, h * 0.28, w * 0.22, h * 0.54);
        ctx.quadraticCurveTo(w * 0.12, h * 0.78, w * 0.03, h);
        ctx.lineTo(0, h);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = 'rgba(16, 185, 129, 0.25)';
        ctx.lineWidth = 2 * dpr;
        ctx.stroke();

        // Subtle urban arterial roads
        const pMarginal = project(-8.8095, 13.2384, w, h);
        const pMutamba = project(-8.8142, 13.2335, w, h);
        const pAirport = project(-8.8584, 13.2312, w, h);
        const pTalatona = project(-8.9182, 13.1802, w, h);
        const pKilamba = project(-8.995, 13.256, w, h);
        const pViana = project(-8.905, 13.372, w, h);

        ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
        ctx.lineWidth = 4 * dpr;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(pMarginal.x, pMarginal.y);
        ctx.lineTo(pMutamba.x, pMutamba.y);
        ctx.lineTo(pAirport.x, pAirport.y);
        ctx.lineTo(pTalatona.x, pTalatona.y);
        ctx.lineTo(pKilamba.x, pKilamba.y);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(pAirport.x, pAirport.y);
        ctx.lineTo(pViana.x, pViana.y);
        ctx.stroke();
      }

      // Secondary neighborhood grid
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.035)';
      ctx.lineWidth = 1 * dpr;
      for (let i = 1; i < 6; i++) {
        ctx.beginPath();
        ctx.moveTo((w / 6) * i, 0);
        ctx.lineTo((w / 6) * i, h);
        ctx.stroke();
      }
      for (let j = 1; j < 8; j++) {
        ctx.beginPath();
        ctx.moveTo(0, (h / 8) * j);
        ctx.lineTo(w, (h / 8) * j);
        ctx.stroke();
      }

      // Active route navigation polyline
      if (activeTrip && activeTrip.status !== 'completed') {
        const pOrig = project(activeTrip.origin.lat, activeTrip.origin.lng, w, h);
        const pDest = project(activeTrip.destination.lat, activeTrip.destination.lng, w, h);

        // Route glow
        ctx.strokeStyle = 'rgba(16, 185, 129, 0.28)';
        ctx.lineWidth = 10 * dpr;
        ctx.beginPath();
        ctx.moveTo(pOrig.x, pOrig.y);
        ctx.lineTo(pDest.x, pDest.y);
        ctx.stroke();

        // Route core
        ctx.strokeStyle = '#10B981';
        ctx.lineWidth = 4 * dpr;
        ctx.beginPath();
        ctx.moveTo(pOrig.x, pOrig.y);
        ctx.lineTo(pDest.x, pDest.y);
        ctx.stroke();

        // Pickup beacon (emerald)
        ctx.fillStyle = '#10B981';
        ctx.beginPath();
        ctx.arc(pOrig.x, pOrig.y, 8 * dpr, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2 * dpr;
        ctx.stroke();

        // Destination beacon (red)
        ctx.fillStyle = '#EF4444';
        ctx.beginPath();
        ctx.arc(pDest.x, pDest.y, 8 * dpr, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2 * dpr;
        ctx.stroke();
      }

      // Driver vehicle beacon (centered / live position)
      const drvPt = project(currentDriver.lat, currentDriver.lng, w, h);

      // Online radar ring
      if (isOnline) {
        ctx.fillStyle = 'rgba(16, 185, 129, 0.12)';
        ctx.beginPath();
        ctx.arc(drvPt.x, drvPt.y, (26 + Math.sin(pulse) * 6) * dpr, 0, Math.PI * 2);
        ctx.fill();
      }

      // Vehicle navigation arrow
      ctx.save();
      ctx.translate(drvPt.x, drvPt.y);
      ctx.fillStyle = isOnline ? '#FFC107' : '#64748B';
      ctx.beginPath();
      ctx.moveTo(0, -13 * dpr);
      ctx.lineTo(10 * dpr, 10 * dpr);
      ctx.lineTo(0, 5 * dpr);
      ctx.lineTo(-10 * dpr, 10 * dpr);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#070B11';
      ctx.lineWidth = 2 * dpr;
      ctx.stroke();
      ctx.restore();

      if (!prefersReducedMotion) {
        animId = requestAnimationFrame(render);
      }
    };

    animId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animId);
  }, [activeTrip, currentDriver.lat, currentDriver.lng, isOnline]);

  // Handlers
  const showToast = (msg: string) => {
    setToastNotice(msg);
    window.setTimeout(() => setToastNotice(null), 4000);
  };

  const handleManualEmailCheck = async () => {
    if (checkingEmail) return;
    setCheckingEmail(true);
    setEmailStatusMsg(null);
    try {
      const ok = await checkAndSyncEmailVerification();
      if (ok) {
        await refreshAuthenticatedDriverProfile();
        showToast('E-mail confirmado! Cockpit desbloqueado.');
      } else {
        setEmailStatusMsg('Ainda não confirmou o link no seu e-mail.');
      }
    } catch {
      setEmailStatusMsg('Verifique a ligação e tente novamente.');
    } finally {
      setCheckingEmail(false);
    }
  };

  const handleResendVerification = async () => {
    if (resendingEmail) return;
    setResendingEmail(true);
    setEmailStatusMsg(null);
    try {
      await resendCurrentVerificationEmail();
      setEmailStatusMsg('Novo link enviado! Verifique a caixa de entrada ou spam.');
    } catch (err) {
      setEmailStatusMsg(err instanceof Error ? err.message : 'Não foi possível reenviar o link.');
    } finally {
      setResendingEmail(false);
    }
  };

  const handleSaveBasicProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authenticatedDriverProfile || savingStep3) return;
    if (
      vehicleModelInput.trim().length < 2 ||
      plateNumberInput.trim().length < 4 ||
      licenseNumberInput.trim().length < 4 ||
      addressInput.trim().length < 3
    ) {
      setStep3Error('Preencha todos os dados da viatura, licença e morada.');
      return;
    }

    setStep3Error(null);
    setSavingStep3(true);
    try {
      await completeDriverBasicProfile(authenticatedDriverProfile.uid, {
        vehicleModel: vehicleModelInput,
        plateNumber: plateNumberInput,
        licenseNumber: licenseNumberInput,
        address: addressInput,
        welcomeAudioUrl: welcomeAudioUrlInput
      });
      await refreshAuthenticatedDriverProfile();
      setStep3ModalOpen(false);
      showToast('Cadastro básico concluído! Já pode ficar Online.');
    } catch (err) {
      setStep3Error(err instanceof Error ? err.message : 'Erro ao guardar cadastro.');
    } finally {
      setSavingStep3(false);
    }
  };

  const handleSubmitDocs = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authenticatedDriverProfile || uploadingDocs) return;

    if (!livreteFile || !biFile || !cartaFile) {
      setStep4Error('Anexe os 3 documentos: Livrete, BI e Carta de Condução.');
      return;
    }
    if (confirmPhoneInput.replace(/\D/g, '').length < 9) {
      setStep4Error('Confirme um número de telemóvel válido.');
      return;
    }

    setStep4Error(null);
    setUploadingDocs(true);
    try {
      const uid = authenticatedDriverProfile.uid;
      const [livreteUrl, biUrl, cartaUrl] = await Promise.all([
        uploadDriverVerificationDocument(uid, 'livrete', livreteFile),
        uploadDriverVerificationDocument(uid, 'bi', biFile),
        uploadDriverVerificationDocument(uid, 'carta', cartaFile)
      ]);

      await submitDriverVerificationDocs(uid, {
        phone: confirmPhoneInput,
        docUrls: {
          livrete: livreteUrl,
          bi: biUrl,
          carta: cartaUrl
        },
        welcomeAudioUrl: welcomeAudioUrlInput
      });
      await refreshAuthenticatedDriverProfile();
      setStep4ModalOpen(false);
      showToast('Documentos enviados! A equipa vai validar em breve.');
    } catch (err) {
      setStep4Error(err instanceof Error ? err.message : 'Falha ao enviar documentos.');
    } finally {
      setUploadingDocs(false);
    }
  };

  const handleToggleOnline = () => {
    if (needsEmailConfirmation) return;
    if (needsBasicProfile) {
      setStep3ModalOpen(true);
      return;
    }
    triggerHaptic(55);
    const nextOnline = !isOnline;
    toggleDriverOnline(currentDriver.id);
    if (nextOnline) {
      speakCue('Você está online. A aguardar corridas perto de si.');
    } else {
      speakCue('Você ficou offline.');
    }
  };

  const handleAcceptTrip = () => {
    triggerHaptic([60, 40, 80]);
    acceptTripAsDriver();
  };

  const handleArrived = () => {
    triggerHaptic(55);
    driverArrivedAtPickup();
  };

  const handleStartTrip = () => {
    triggerHaptic([60, 40, 80]);
    startTripProgression();
  };

  const completeTripWithCashPrompt = () => {
    if (!activeTrip) return;
    triggerHaptic([80, 50, 120]);
    const officialPrice = Math.max(500, activeTrip.priceAOA);
    const driverShare = Math.round(officialPrice * 0.85);
    const passengerName = activeTrip.passengerName;

    submitDriverTripStopDeclaration();
    setCompletedCashReceipt({
      amountAOA: officialPrice,
      driverShareAOA: driverShare,
      passengerName
    });
    speakCue(`Corrida concluída. Cobre ${officialPrice} Kwanzas em dinheiro.`);
  };

  const handleConfirmCashCollected = () => {
    triggerHaptic(55);
    setCompletedCashReceipt(null);
    speakCue('Pagamento confirmado. Pronto para a próxima corrida.');
  };

  // Slide-to-finish pointer math
  const updateSlideFromClientX = (clientX: number) => {
    const track = slideTrackRef.current;
    if (!track) return;
    const rect = track.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left - 28) / Math.max(1, rect.width - 56)));
    setSlideProgress(ratio);
    if (ratio >= 0.86) {
      setIsSliding(false);
      setSlideProgress(1);
      completeTripWithCashPrompt();
    }
  };

  const hasActiveTrip =
    activeTrip && ['driver_en_route', 'driver_arrived', 'in_progress'].includes(activeTrip.status);

  return (
    <div className="relative w-full h-full bg-[#070B11] text-white overflow-hidden select-none flex flex-col">
      {/* 1. FULL-SCREEN AUTOMOTIVE NIGHT MAP (85%+ Viewport) */}
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full block"
        aria-label="Mapa de condução em Luanda"
      />

      {/* 2. TOP MINIMAL OVERLAY BAR (Back to Passenger + Isolated Driver Wallet + Voice + Logout) */}
      <div className="relative z-20 px-3 pt-3 pb-2 flex items-center justify-between gap-2 bg-gradient-to-b from-[#070B11]/90 via-[#070B11]/60 to-transparent">
        {/* Return to Commercial Public Passenger Screen (+ Quick Admin switch for Super Admin / DEV) */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={returnToPublicView}
            className="min-h-[44px] px-3 rounded-xl bg-[#0D131D]/90 hover:bg-[#172130] border border-white/15 text-neutral-100 text-xs font-semibold flex items-center gap-1.5 backdrop-blur-md transition-colors whitespace-nowrap shrink-0"
            aria-label="Voltar ao painel público do passageiro"
          >
            <ArrowLeft className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>Passageiro</span>
          </button>

          {resolvedAuthRole === 'SUPER_ADMIN' && (
            <button
              type="button"
              onClick={() => setShellMode('master_ecosystem')}
              className="sm:hidden min-h-[44px] w-11 rounded-xl bg-[#005A2B]/90 hover:bg-[#005A2B] border border-emerald-400/35 text-[#FFC107] flex items-center justify-center backdrop-blur-md transition-colors shrink-0"
              aria-label="Abrir Painel Admin"
              title="Abrir Painel Admin"
            >
              <Shield className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Discreet Isolated Wallet & Own Trips Trigger */}
        <button
          type="button"
          onClick={() => setWalletDrawerOpen((prev) => !prev)}
          className="min-h-[44px] px-3.5 rounded-xl bg-[#0D131D]/90 hover:bg-[#172130] border border-white/15 backdrop-blur-md flex items-center justify-center gap-2 transition-colors"
          aria-label="Ver minha carteira e corridas"
        >
          <Wallet className="w-4 h-4 text-[#FFC107] shrink-0" />
          <span className="font-mono tabular-nums font-extrabold text-base sm:text-lg text-white tracking-tight whitespace-nowrap">
            {formatAOA(currentDriver.walletBalanceAOA)}
          </span>
        </button>

        {/* Voice Guidance + Discreet Offline Alert + Logout */}
        <div className="flex items-center gap-1.5 shrink-0">
          {(!isNetworkOnline || isGpsSignalLost) && (
            <div
              className="w-11 h-11 rounded-xl bg-amber-500/20 border border-amber-400/50 flex items-center justify-center text-amber-300"
              title={!isNetworkOnline ? 'Sem internet — modo offline ativo' : 'Sinal GPS fraco'}
            >
              <WifiOff className="w-4 h-4" />
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              const next = !voiceEnabled;
              setVoiceEnabled(next);
              if (!next && typeof window !== 'undefined' && 'speechSynthesis' in window) {
                window.speechSynthesis.cancel();
              }
            }}
            aria-label={voiceEnabled ? 'Silenciar voz guia' : 'Ativar voz guia'}
            className={`w-11 h-11 rounded-xl border backdrop-blur-md flex items-center justify-center transition-colors ${
              voiceEnabled
                ? 'bg-[#005A2B]/85 border-emerald-400/50 text-white'
                : 'bg-[#0D131D]/90 border-white/15 text-neutral-400'
            }`}
          >
            {voiceEnabled ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
          </button>

          <button
            type="button"
            onClick={() => void logoutAccount()}
            aria-label="Terminar sessão do motorista"
            title="Terminar sessão"
            className="w-11 h-11 rounded-xl bg-[#0D131D]/90 hover:bg-red-950/80 border border-white/15 hover:border-red-500/50 text-neutral-300 hover:text-red-200 backdrop-blur-md flex items-center justify-center transition-colors"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Passo 3: Discreet Top Bar for Basic Vehicle/License/Address */}
      {needsBasicProfile && !step3BannerDismissed && !step3ModalOpen && (
        <div className="relative z-20 mx-3 mt-1 rounded-2xl bg-[#0D131D]/95 border border-amber-400/40 px-3.5 py-2.5 flex items-center justify-between gap-2 backdrop-blur-md shadow-xl">
          <p className="text-xs text-neutral-100 leading-snug">
            <strong className="text-[#FFC107]">Terminar cadastro:</strong> adicione dados da Viatura, nº da Licença de Condução e Morada.
          </p>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setStep3ModalOpen(true)}
              className="px-2.5 py-1.5 rounded-xl bg-[#005A2B] hover:bg-[#047038] text-white text-[11px] font-bold"
            >
              Preencher
            </button>
            <button
              type="button"
              onClick={() => setStep3BannerDismissed(true)}
              className="p-1.5 rounded-lg text-neutral-400 hover:text-white"
              aria-label="Mais tarde"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Passo 4: Non-Invasive Top Banner after 2+ Completed Rides */}
      {needsDocsReminder && !step4BannerDismissed && !step4ModalOpen && (
        <div className="relative z-20 mx-3 mt-1 rounded-2xl bg-[#0D131D]/95 border border-emerald-500/40 px-3.5 py-2.5 flex items-center justify-between gap-2 backdrop-blur-md shadow-xl">
          <p className="text-xs text-neutral-100 leading-snug">
            Para mais entregas e credibilidade, anexe <strong className="text-emerald-300">Livrete, BI, Carta</strong> e valide o nº de telemóvel.
          </p>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setStep4ModalOpen(true)}
              className="px-2.5 py-1.5 rounded-xl bg-[#005A2B] hover:bg-[#047038] text-white text-[11px] font-bold"
            >
              Anexar
            </button>
            <button
              type="button"
              onClick={() => setStep4BannerDismissed(true)}
              className="p-1.5 rounded-lg text-neutral-400 hover:text-white"
              aria-label="Mais tarde"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {toastNotice && (
        <div className="relative z-30 mx-3 mt-1 rounded-2xl bg-emerald-950/90 border border-emerald-500/50 px-3.5 py-2 text-xs text-emerald-200 flex items-center gap-2 shadow-lg">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastNotice}</span>
        </div>
      )}

      {/* Isolated Driver Wallet & Own Trips Drawer */}
      {walletDrawerOpen && (
        <div className="relative z-30 mx-3 mt-1 bg-[#0D131D]/95 border border-white/15 rounded-2xl p-4 shadow-2xl backdrop-blur-md space-y-3 animate-in fade-in duration-150 max-h-[72vh] overflow-y-auto">
          <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-semibold text-white truncate">{currentDriver.name}</span>
                {authenticatedDriverProfile && (
                  authenticatedDriverProfile.verified ? (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                      <ShieldCheck className="w-3 h-3" />
                      Verificado
                    </span>
                  ) : authenticatedDriverProfile.docsSubmitted ? (
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                      <FileCheck2 className="w-3 h-3" />
                      Docs em análise
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white/10 text-neutral-300 border border-white/15">
                      <ShieldAlert className="w-3 h-3 text-amber-300" />
                      Não verificado
                    </span>
                  )
                )}
              </div>
              <div className="text-[11px] text-neutral-400 truncate">
                {authenticatedDriverProfile && authenticatedDriverProfile.vehicleModel
                  ? `${authenticatedDriverProfile.vehicleModel} · ${authenticatedDriverProfile.vehiclePlate}`
                  : 'Conta Isolada de Motorista'}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setWalletDrawerOpen(false)}
              className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-white/10"
              aria-label="Fechar resumo da carteira"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-xl bg-[#070B11] border border-white/10 p-2.5">
              <span className="text-[11px] text-neutral-400 block">Minha Carteira</span>
              <strong className="font-mono text-base text-[#FFC107]">
                {formatAOA(currentDriver.walletBalanceAOA)}
              </strong>
            </div>
            <div className="rounded-xl bg-[#070B11] border border-white/10 p-2.5">
              <span className="text-[11px] text-neutral-400 block">Minhas Corridas</span>
              <strong className="font-mono text-base text-emerald-400">
                {authenticatedDriverRides.length > 0
                  ? authenticatedDriverRides.length
                  : authenticatedDriverProfile?.completedTrips ?? 0}
              </strong>
            </div>
          </div>

          {authenticatedDriverProfile?.emailVerified && (
            <>
              <DriverVoiceRecorderPill
                uid={authenticatedDriverProfile.uid}
                initialAudioUrl={authenticatedDriverProfile.welcomeAudioUrl}
                onAudioSaved={(url) => {
                  setWelcomeAudioUrlInput(url);
                  void updateDriverWelcomeAudioUrl(authenticatedDriverProfile.uid, url).then(() =>
                    refreshAuthenticatedDriverProfile()
                  );
                }}
              />

              {!authenticatedDriverProfile.verified && !authenticatedDriverProfile.docsSubmitted && (
                <button
                  type="button"
                  onClick={() => {
                    setWalletDrawerOpen(false);
                    if (authenticatedDriverProfile.onboardingStep === 2) {
                      setStep3ModalOpen(true);
                    } else {
                      setStep4ModalOpen(true);
                    }
                  }}
                  className="w-full py-2 px-3 rounded-xl bg-white/[0.06] hover:bg-white/10 border border-white/10 text-xs font-semibold text-neutral-200 flex items-center justify-center gap-2"
                >
                  <Upload className="w-3.5 h-3.5 text-[#FFC107]" />
                  <span>
                    {authenticatedDriverProfile.onboardingStep === 2
                      ? 'Completar dados da viatura'
                      : 'Enviar documentos para Selo Verificado'}
                  </span>
                </button>
              )}
            </>
          )}

          <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
            {authenticatedDriverRides.length === 0 ? (
              <p className="text-xs text-neutral-400 text-center py-2">
                Ainda sem corridas registadas nesta conta.
              </p>
            ) : (
              authenticatedDriverRides.map((ride) => (
                <div
                  key={ride.id}
                  className="flex items-center justify-between gap-2 rounded-xl bg-[#070B11] border border-white/10 px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-white truncate">
                      {ride.originName} → {ride.destinationName}
                    </div>
                    <div className="text-[11px] text-neutral-400">{ride.status}</div>
                  </div>
                  <span className="font-mono font-bold text-emerald-400 shrink-0">
                    {formatAOA(ride.driverShareAOA)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Passo 2: Lightweight Center Card Over Map Until Email Verified */}
      {needsEmailConfirmation ? (
        <div className="relative z-20 flex-1 flex items-center justify-center p-4">
          <div className="w-full max-w-[350px] bg-[#0D131D]/95 border border-white/15 rounded-3xl p-5 shadow-2xl backdrop-blur-md text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-[#005A2B]/80 border border-emerald-400/40 flex items-center justify-center mx-auto">
              <Mail className="w-6 h-6 text-[#FFC107]" />
            </div>

            <div className="space-y-1.5">
              <h2 className="text-base font-bold text-white">Confirmar o link enviado no e-mail</h2>
              <p className="text-xs text-neutral-300 leading-relaxed">
                Enviámos um link para <strong className="text-[#FFC107]">{authenticatedDriverProfile?.email}</strong>. Assim que clicar, o Cockpit abre automaticamente.
              </p>
            </div>

            {emailStatusMsg && (
              <div className="p-2.5 rounded-xl bg-amber-950/50 border border-amber-500/40 text-amber-200 text-xs">
                {emailStatusMsg}
              </div>
            )}

            <div className="space-y-2">
              <button
                type="button"
                disabled={checkingEmail}
                onClick={() => void handleManualEmailCheck()}
                className="w-full min-h-[48px] rounded-2xl bg-[#005A2B] hover:bg-[#047038] text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors"
              >
                <RefreshCw className={`w-4 h-4 text-[#FFC107] ${checkingEmail ? 'animate-spin' : ''}`} />
                <span>{checkingEmail ? 'A verificar...' : 'Já confirmei'}</span>
              </button>

              <button
                type="button"
                disabled={resendingEmail}
                onClick={() => void handleResendVerification()}
                className="w-full py-2.5 rounded-2xl bg-white/[0.06] hover:bg-white/10 border border-white/10 text-xs font-semibold text-neutral-200 transition-colors"
              >
                {resendingEmail ? 'A reenviar...' : 'Reenviar link'}
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* Center Map Breathing Space */
        <div className="flex-1 pointer-events-none" />
      )}

      {/* 3. BOTTOM THUMB-ZONE ACTION DOCK (Single Primary Action per State) */}
      <div className="relative z-20 p-3.5 pb-4 bg-gradient-to-t from-[#070B11] via-[#070B11]/95 to-transparent">
        {/* STATE E: ANTI-ERROR VISUAL KWANZA CASH CONFIRMATION */}
        {completedCashReceipt ? (
          <div className="bg-[#0D131D] border border-emerald-500/50 rounded-3xl p-4 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                {/* Visual Banknote Icon Graphic (Illiterate-friendly cue) */}
                <div className="w-12 h-9 rounded-lg bg-[#005A2B] border border-[#FFC107]/70 flex items-center justify-center relative shadow-inner shrink-0">
                  <span className="font-mono font-black text-xs text-[#FFC107]">KZ</span>
                </div>
                <div>
                  <div className="text-xs text-neutral-300 font-medium">Cobrar em dinheiro</div>
                  <div className="text-xs text-neutral-400 truncate max-w-[160px]">
                    {completedCashReceipt.passengerName}
                  </div>
                </div>
              </div>

              <div className="text-right font-mono tabular-nums font-black text-2xl text-[#FFC107]">
                {formatAOA(completedCashReceipt.amountAOA)}
              </div>
            </div>

            <button
              type="button"
              onClick={handleConfirmCashCollected}
              className="w-full min-h-[60px] rounded-2xl bg-[#005A2B] hover:bg-[#047038] active:scale-[0.98] text-white font-bold text-base flex items-center justify-center gap-2.5 shadow-lg transition-all"
            >
              <CheckCircle2 className="w-6 h-6 text-[#FFC107]" />
              <span>DINHEIRO RECEBIDO</span>
            </button>
          </div>
        ) : driverInviteActive && activeTrip ? (
          /* STATE C: INCOMING RIDE OFFER (ZERO-READING VISUAL CARD) */
          <div className="bg-[#0D131D] border-2 border-[#FFC107] rounded-3xl p-4 space-y-3.5 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-xs text-amber-300 font-semibold">Nova corrida</div>
                <div className="font-mono tabular-nums font-black text-3xl text-[#FFC107] leading-tight">
                  {formatAOA(Math.round(activeTrip.priceAOA * 0.85))}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <div className="w-12 h-12 rounded-full bg-[#141C28] border-2 border-[#FFC107] flex items-center justify-center font-mono tabular-nums font-black text-base text-[#FFC107]">
                  {driverInviteCountdown}s
                </div>
                <button
                  type="button"
                  onClick={cancelTrip}
                  aria-label="Ignorar corrida"
                  className="w-11 h-11 rounded-full bg-white/[0.06] hover:bg-white/10 border border-white/10 flex items-center justify-center text-neutral-300"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Color-coded Visual Route (Green = Pickup -> Red = Dropoff) */}
            <div className="bg-[#070B11] rounded-2xl p-3 space-y-2 border border-white/10">
              <div className="flex items-center gap-2.5">
                <span className="w-3 h-3 rounded-full bg-emerald-500 shrink-0" />
                <span className="text-sm font-semibold text-white truncate">
                  {activeTrip.origin.name}
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="w-3 h-3 rounded-full bg-red-500 shrink-0" />
                <span className="text-sm font-semibold text-neutral-200 truncate">
                  {activeTrip.destination.name}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleAcceptTrip}
              className="w-full min-h-[60px] rounded-2xl bg-[#005A2B] hover:bg-[#047038] active:scale-[0.98] text-white font-black text-base flex items-center justify-center gap-2.5 shadow-lg transition-all"
            >
              <Check className="w-6 h-6 text-[#FFC107]" />
              <span>ACEITAR CORRIDA</span>
            </button>
          </div>
        ) : hasActiveTrip && activeTrip ? (
          /* STATE D: ACTIVE TRIP PROGRESSION (COLOR-CODED ONE-HAND CONTROLS) */
          <div className="bg-[#0D131D] border border-white/15 rounded-3xl p-4 space-y-3.5 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span
                    className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                      activeTrip.status === 'driver_en_route'
                        ? 'bg-amber-400'
                        : activeTrip.status === 'driver_arrived'
                        ? 'bg-emerald-400'
                        : 'bg-sky-400'
                    }`}
                  />
                  <span className="text-xs font-semibold text-neutral-300 truncate">
                    {activeTrip.status === 'driver_en_route'
                      ? `Ir até ${activeTrip.origin.name}`
                      : activeTrip.status === 'driver_arrived'
                      ? `À espera de ${activeTrip.passengerName}`
                      : `Destino: ${activeTrip.destination.name}`}
                  </span>
                </div>
                <div className="font-mono tabular-nums font-bold text-lg text-[#FFC107] mt-0.5">
                  {formatAOA(activeTrip.priceAOA)}
                </div>
              </div>

              {/* 1-Tap Phone Call Button */}
              <a
                href={`tel:${activeTrip.passengerPhone}`}
                aria-label="Ligar para o passageiro"
                className="w-12 h-12 rounded-2xl bg-[#005A2B] hover:bg-[#047038] border border-emerald-400/40 flex items-center justify-center text-white shrink-0 transition-colors"
              >
                <Phone className="w-5 h-5 text-[#FFC107]" />
              </a>
            </div>

            {activeTrip.status === 'driver_en_route' && (
              <button
                type="button"
                onClick={handleArrived}
                className="w-full min-h-[60px] rounded-2xl bg-[#FFC107] hover:bg-amber-400 active:scale-[0.98] text-neutral-950 font-black text-base flex items-center justify-center gap-2.5 transition-all"
              >
                <MapPin className="w-5 h-5" />
                <span>CHEGUEI AO EMBARQUE</span>
              </button>
            )}

            {activeTrip.status === 'driver_arrived' && (
              <button
                type="button"
                onClick={handleStartTrip}
                className="w-full min-h-[60px] rounded-2xl bg-[#005A2B] hover:bg-[#047038] active:scale-[0.98] text-white font-black text-base flex items-center justify-center gap-2.5 transition-all"
              >
                <Navigation className="w-5 h-5 text-[#FFC107]" />
                <span>INICIAR VIAGEM</span>
              </button>
            )}

            {activeTrip.status === 'in_progress' && (
              /* Anti-Accidental-Tap Slide-to-Finish Control */
              <div className="space-y-2">
                <div
                  ref={slideTrackRef}
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    setIsSliding(true);
                    updateSlideFromClientX(e.clientX);
                  }}
                  onPointerMove={(e) => {
                    if (isSliding) updateSlideFromClientX(e.clientX);
                  }}
                  onPointerUp={() => {
                    setIsSliding(false);
                    if (slideProgress < 0.86) setSlideProgress(0);
                  }}
                  onPointerCancel={() => {
                    setIsSliding(false);
                    setSlideProgress(0);
                  }}
                  className="relative h-[60px] rounded-2xl bg-red-950/70 border border-red-500/50 flex items-center justify-center overflow-hidden touch-none cursor-grab active:cursor-grabbing"
                >
                  <div
                    className="absolute inset-y-0 left-0 bg-red-600/35 pointer-events-none"
                    style={{ width: `${Math.round(slideProgress * 100)}%` }}
                  />
                  <span className="text-sm font-bold text-red-100 pointer-events-none select-none">
                    Deslize para terminar
                  </span>
                  <div
                    className="absolute left-1.5 top-1.5 bottom-1.5 w-12 rounded-xl bg-red-600 text-white flex items-center justify-center shadow-lg pointer-events-none"
                    style={{
                      transform: `translateX(${Math.round(
                        slideProgress * Math.max(0, (slideTrackRef.current?.clientWidth || 300) - 60)
                      )}px)`
                    }}
                  >
                    <ArrowRight className="w-5 h-5" />
                  </div>
                </div>

                {/* Keyboard / Tap fallback */}
                <button
                  type="button"
                  onClick={completeTripWithCashPrompt}
                  className="sr-only focus:not-sr-only w-full py-2 rounded-xl bg-red-700 text-white text-xs font-bold"
                >
                  Concluir corrida
                </button>
              </div>
            )}
          </div>
        ) : !needsEmailConfirmation ? (
          /* STATE A & B: OFFLINE / ONLINE SINGLE THUMB ACTION */
          <div className="space-y-2.5">
            {isOnline && (
              <div className="flex items-center justify-center gap-2 text-xs font-medium text-emerald-300">
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
                <span>Online · A aguardar corrida</span>
              </div>
            )}

            <button
              type="button"
              onClick={handleToggleOnline}
              className={`w-full min-h-[60px] rounded-2xl font-black text-base flex items-center justify-center gap-2.5 shadow-2xl active:scale-[0.98] transition-all ${
                isOnline
                  ? 'bg-[#131B26] hover:bg-[#1B2636] border border-white/15 text-neutral-200'
                  : 'bg-[#005A2B] hover:bg-[#047038] text-white border border-emerald-400/40'
              }`}
            >
              <Power className={`w-5 h-5 ${isOnline ? 'text-red-400' : 'text-[#FFC107]'}`} />
              <span>{isOnline ? 'FICAR OFFLINE' : 'FICAR ONLINE'}</span>
            </button>
          </div>
        ) : null}
      </div>

      {/* Passo 3 Modal: Basic Vehicle, License & Address + Optional 4s Voice */}
      {step3ModalOpen && authenticatedDriverProfile && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Terminar cadastro básico"
        >
          <div className="w-full max-w-[390px] max-h-[90vh] overflow-y-auto bg-[#0D131D] border border-white/15 rounded-3xl p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-white">Terminar cadastro</h3>
                <p className="text-xs text-neutral-400">Dados rápidos para ficar Online</p>
              </div>
              <button
                type="button"
                onClick={() => setStep3ModalOpen(false)}
                className="p-2 rounded-xl text-neutral-400 hover:text-white hover:bg-white/10"
                aria-label="Fechar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {step3Error && (
              <div className="p-2.5 rounded-xl bg-red-950/60 border border-red-500/40 text-red-200 text-xs">
                {step3Error}
              </div>
            )}

            <form onSubmit={(e) => void handleSaveBasicProfile(e)} className="space-y-3 text-xs">
              <div className="space-y-1">
                <label className="text-neutral-300 font-medium block">Dados da Viatura (Modelo e Cor)</label>
                <input
                  type="text"
                  required
                  value={vehicleModelInput}
                  onChange={(e) => setVehicleModelInput(e.target.value)}
                  placeholder="Ex: Hyundai i10 Branco"
                  className="w-full bg-[#070B11] border border-white/10 focus:border-emerald-500 rounded-2xl px-3.5 py-2.5 text-sm text-white focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label className="text-neutral-300 font-medium block">Matrícula</label>
                  <input
                    type="text"
                    required
                    value={plateNumberInput}
                    onChange={(e) => setPlateNumberInput(e.target.value)}
                    placeholder="LD-42-89-HZ"
                    className="w-full bg-[#070B11] border border-white/10 focus:border-emerald-500 rounded-2xl px-3.5 py-2.5 text-sm text-white font-mono uppercase focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-neutral-300 font-medium block">Nº Licença Condução</label>
                  <input
                    type="text"
                    required
                    value={licenseNumberInput}
                    onChange={(e) => setLicenseNumberInput(e.target.value)}
                    placeholder="AO-123456"
                    className="w-full bg-[#070B11] border border-white/10 focus:border-emerald-500 rounded-2xl px-3.5 py-2.5 text-sm text-white font-mono uppercase focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-neutral-300 font-medium block">Morada / Bairro</label>
                <input
                  type="text"
                  required
                  value={addressInput}
                  onChange={(e) => setAddressInput(e.target.value)}
                  placeholder="Ex: Maianga, Luanda"
                  className="w-full bg-[#070B11] border border-white/10 focus:border-emerald-500 rounded-2xl px-3.5 py-2.5 text-sm text-white focus:outline-none"
                />
              </div>

              <DriverVoiceRecorderPill
                uid={authenticatedDriverProfile.uid}
                initialAudioUrl={welcomeAudioUrlInput}
                onAudioSaved={(url) => setWelcomeAudioUrlInput(url)}
              />

              <button
                type="submit"
                disabled={savingStep3}
                className="w-full min-h-[48px] rounded-2xl bg-[#005A2B] hover:bg-[#047038] disabled:opacity-50 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors"
              >
                {savingStep3 ? (
                  <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-[#FFC107]" />
                )}
                <span>Guardar e desbloquear</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Passo 4 Modal: Compressed Document Upload (Livrete, BI, Carta) & Phone Validation */}
      {step4ModalOpen && authenticatedDriverProfile && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Anexar documentos para verificação"
        >
          <div className="w-full max-w-[390px] max-h-[90vh] overflow-y-auto bg-[#0D131D] border border-white/15 rounded-3xl p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-white">Selo Motorista Verificado</h3>
                <p className="text-xs text-neutral-400">Compressão leve automática para 3G/4G</p>
              </div>
              <button
                type="button"
                onClick={() => setStep4ModalOpen(false)}
                className="p-2 rounded-xl text-neutral-400 hover:text-white hover:bg-white/10"
                aria-label="Fechar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {step4Error && (
              <div className="p-2.5 rounded-xl bg-red-950/60 border border-red-500/40 text-red-200 text-xs">
                {step4Error}
              </div>
            )}

            <form onSubmit={(e) => void handleSubmitDocs(e)} className="space-y-3 text-xs">
              <div className="space-y-1">
                <label className="text-neutral-300 font-medium block">Confirmar nº de telemóvel</label>
                <input
                  type="tel"
                  required
                  value={confirmPhoneInput}
                  onChange={(e) => setConfirmPhoneInput(e.target.value)}
                  className="w-full bg-[#070B11] border border-white/10 focus:border-emerald-500 rounded-2xl px-3.5 py-2.5 text-sm text-white focus:outline-none"
                />
              </div>

              {[
                { label: 'Livrete da Viatura', file: livreteFile, setter: setLivreteFile },
                { label: 'Bilhete de Identidade (BI)', file: biFile, setter: setBiFile },
                { label: 'Carta de Condução', file: cartaFile, setter: setCartaFile }
              ].map((item) => (
                <label
                  key={item.label}
                  className="flex items-center justify-between gap-2 rounded-2xl bg-[#070B11] border border-white/10 hover:border-emerald-500/50 px-3.5 py-2.5 cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-white">{item.label}</div>
                    <div className="text-[11px] text-neutral-400 truncate">
                      {item.file ? item.file.name : 'Toque para anexar foto ou PDF'}
                    </div>
                  </div>
                  <span className={`px-2.5 py-1 rounded-xl text-[11px] font-bold shrink-0 ${
                    item.file ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/10 text-neutral-200'
                  }`}>
                    {item.file ? 'Pronto' : 'Escolher'}
                  </span>
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    className="sr-only"
                    onChange={(e) => item.setter(e.target.files?.[0] || null)}
                  />
                </label>
              ))}

              <DriverVoiceRecorderPill
                uid={authenticatedDriverProfile.uid}
                initialAudioUrl={welcomeAudioUrlInput}
                onAudioSaved={(url) => setWelcomeAudioUrlInput(url)}
              />

              <button
                type="submit"
                disabled={uploadingDocs}
                className="w-full min-h-[48px] rounded-2xl bg-[#005A2B] hover:bg-[#047038] disabled:opacity-50 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors"
              >
                {uploadingDocs ? (
                  <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <Upload className="w-4 h-4 text-[#FFC107]" />
                )}
                <span>{uploadingDocs ? 'A comprimir e enviar...' : 'Enviar documentos'}</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
