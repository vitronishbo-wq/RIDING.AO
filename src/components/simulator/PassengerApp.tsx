import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useSystem } from '../../context/SystemContext';
import { DeviceViewportWrapper } from '../shell/DeviceViewportWrapper';
import { RidingDarkMap } from '../maps/RidingDarkMap';
import { formatAOA, calculateHaversineDistanceKm } from '../../utils/geohashUtils';
import { usePerformanceProfile } from '../../utils/performanceOptimizer';
import {
  parseProgressiveIntent,
  getActiveHabitSuggestion,
  generateMulticaixaReference,
  matchAnchorFromText,
  isNearLuanda,
  ProgressiveResolution
} from '../../utils/intentEngine';
import {
  Mic,
  MicOff,
  Navigation,
  Sparkles,
  ArrowRight,
  ArrowDown,
  CheckCircle2,
  Phone,
  Shield,
  Star,
  UserCheck,
  RotateCcw,
  Compass,
  Building2,
  HeartHandshake,
  CreditCard,
  Wallet,
  Copy,
  Check,
  Sliders,
  MapPin,
  Car,
  Move,
  Zap,
  Wifi,
  Share2,
  Volume2,
  Square,
  ShieldAlert,
  ShieldCheck,
  ExternalLink,
  MessageCircle
} from 'lucide-react';
import { anchorToLocation } from '../../data/urbanAnchorsData';
import { UrbanAnchor, OperationalTripPlan } from '../../types/intentTypes';
import { LuandaLocation } from '../../types/architecture';
import {
  getNearbyDriversByCoordinates,
  NearbyOnlineDriverProjection
} from '../../services/firestoreQueries';
import { buildNativeContactLinks, isValidAngolaPhone } from '../../utils/angolaPhone';

export const PassengerApp: React.FC = () => {
  const {
    passengerGpsLocation,
    pricingConfig,
    activeTrip,
    passengerWalletAOA,
    authUser,
    authReady,
    resolvedAuthRole,
    passengerProfile,
    passengerPhone,
    savePassengerPhone,
    loginPassengerWithGoogle,
    logoutAccount,
    requestIntentTrip,
    updateLiveDestination,
    cancelTrip,
    rateTrip,
    setTriggerDialpadOpen,
    setDriverSignupOpen,
    shareActiveTripLive,
    navigateSpaRoute
  } = useSystem();

  // Performance & Network optimization profile
  const { enableBlurEffects } = usePerformanceProfile();

  // Progressive UI States
  // state 1: Map + Clean Question Capsule + Habit Pill
  // state 2: Intent Input Active (Text / Voice / Anchor Chips)
  // state 3: Clarification / Region Confirmation / Ready
  const [isInputExpanded, setIsInputExpanded] = useState<boolean>(false);
  const [searchPhase, setSearchPhase] = useState<'DESTINATION' | 'ORIGIN' | 'CONFIRMATION'>('DESTINATION');
  const [intentInput, setIntentInput] = useState<string>('');
  const [originInput, setOriginInput] = useState<string>('');
  const [chosenDestination, setChosenDestination] = useState<UrbanAnchor | null>(null);
  const [chosenOrigin, setChosenOrigin] = useState<LuandaLocation | UrbanAnchor | null>(null);
  const [isListeningMic, setIsListeningMic] = useState<boolean>(false);
  const [copiedRef, setCopiedRef] = useState<boolean>(false);
  const [liveShareInfo, setLiveShareInfo] = useState<{ shareId: string; url: string; whatsappHref: string } | null>(null);
  const [sharingLive, setSharingLive] = useState<boolean>(false);
  const [isPlayingDriverVoice, setIsPlayingDriverVoice] = useState<boolean>(false);
  const driverVoiceAudioRef = useRef<HTMLAudioElement | null>(null);
  const [googleSyncing, setGoogleSyncing] = useState<boolean>(false);
  const [googleError, setGoogleError] = useState<string | null>(null);
  const [geocodeError, setGeocodeError] = useState<string | null>(null);
  const [isGeocoding, setIsGeocoding] = useState<boolean>(false);
  const osmGeocodeCacheRef = useRef<Map<string, { lat: number; lng: number; displayName: string }>>(new Map());
  const [nearbyDrivers, setNearbyDrivers] = useState<NearbyOnlineDriverProjection[]>([]);
  const lastNearbyCellRef = useRef<string>('');
  const [phoneInput, setPhoneInput] = useState<string>(passengerPhone || '');
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [googlePromptDismissed, setGooglePromptDismissed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem('riding_google_prompt_dismissed') === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (passengerPhone) {
      setPhoneInput(passengerPhone);
      setPhoneError(null);
    }
  }, [passengerPhone]);

  useEffect(() => {
    if (!authReady || !authUser || activeTrip) {
      return;
    }
    const cellKey = `${passengerGpsLocation.geohash || ''}_${passengerGpsLocation.lat.toFixed(3)}_${passengerGpsLocation.lng.toFixed(3)}`;
    if (lastNearbyCellRef.current === cellKey) {
      return;
    }
    lastNearbyCellRef.current = cellKey;

    let active = true;
    void getNearbyDriversByCoordinates(passengerGpsLocation.lat, passengerGpsLocation.lng, 5000, 20)
      .then((list) => {
        if (active) setNearbyDrivers(list);
      })
      .catch(() => {
        if (active) setNearbyDrivers([]);
      });

    return () => {
      active = false;
    };
  }, [
    authReady,
    authUser,
    passengerGpsLocation.lat,
    passengerGpsLocation.lng,
    passengerGpsLocation.geohash,
    activeTrip
  ]);

  const handleGoogleContinue = async () => {
    if (googleSyncing) return;
    setGoogleSyncing(true);
    setGoogleError(null);
    try {
      await loginPassengerWithGoogle();
    } catch (err) {
      setGoogleError(err instanceof Error ? err.message : 'Não foi possível ligar com o Google.');
    } finally {
      setGoogleSyncing(false);
    }
  };

  const handleDismissGooglePrompt = () => {
    setGooglePromptDismissed(true);
    try {
      window.localStorage.setItem('riding_google_prompt_dismissed', '1');
    } catch {
      // Ignore storage failures
    }
  };

  // Progressive resolution state
  const [resolution, setResolution] = useState<ProgressiveResolution>(() =>
    parseProgressiveIntent('', passengerGpsLocation, pricingConfig)
  );

  // 3-Tier Payment selection
  const [selectedPaymentTier, setSelectedPaymentTier] = useState<
    'TIER_1_INVISIBLE' | 'TIER_2_REFERENCE' | 'TIER_3_MANUAL'
  >('TIER_1_INVISIBLE');

  // Destino Vivo Pin adjustment state
  const [isAdjustingLivePin, setIsAdjustingLivePin] = useState<boolean>(false);
  const [pinOffsetMeters, setPinOffsetMeters] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  // Rating State
  const [ratingStars, setRatingStars] = useState<number>(5);
  const [ratingComment, setRatingComment] = useState<string>('');
  const [ratingSubmitted, setRatingSubmitted] = useState<boolean>(false);

  // Current Habit routine suggestion based on time of day & passenger region
  const currentHabit = getActiveHabitSuggestion(new Date().getHours(), new Date().getDay(), passengerGpsLocation);
  const inLuandaZone = isNearLuanda(passengerGpsLocation.lat, passengerGpsLocation.lng);

  // Recompute intent resolution when input changes
  useEffect(() => {
    if (intentInput.trim()) {
      const res = parseProgressiveIntent(intentInput, passengerGpsLocation, pricingConfig);
      setResolution(res);
    } else {
      setResolution({
        query: '',
        step: 'STATE_1_REST',
        plan: null,
        needsClarification: false
      });
    }
  }, [intentInput, passengerGpsLocation, pricingConfig]);

  const passengerMapData = useMemo(() => {
    const routePoints: [number, number][] = activeTrip
      ? activeTrip.routeCoordinates
      : resolution.plan
      ? [
          [resolution.plan.pickupLocation.lat, resolution.plan.pickupLocation.lng],
          [resolution.plan.dropoffLocation.lat, resolution.plan.dropoffLocation.lng]
        ]
      : [];

    const originPoint =
      routePoints.length >= 2
        ? { lat: routePoints[0][0], lng: routePoints[0][1] }
        : null;
    const destinationPoint =
      routePoints.length >= 2
        ? { lat: routePoints[routePoints.length - 1][0], lng: routePoints[routePoints.length - 1][1] }
        : null;

    const matchedDriver = activeTrip?.driver
      ? {
          lat: activeTrip.driver.lat,
          lng: activeTrip.driver.lng,
          online: true,
          heading: activeTrip.driver.heading
        }
      : null;

    const nearbyFleet = nearbyDrivers
      .filter((d) => !(activeTrip?.driver && d.id === activeTrip.driver.id))
      .map((d) => ({
        id: d.id,
        lat: d.lat,
        lng: d.lng,
        state: 'online' as const,
        compact: true
      }));

    const nearbyDriverCards = nearbyDrivers
      .filter((d) => !(activeTrip?.driver && d.id === activeTrip.driver.id))
      .map((d) => ({
        id: d.id,
        name: d.name,
        verified: d.verified,
        vehicleModel: d.vehicleModel || 'Viatura RIDING',
        plateNumber: d.plateNumber || 'Sem matrícula',
        distanceMeters: d.distanceMeters,
        distanceLabel:
          d.distanceMeters < 1000
            ? `${Math.round(d.distanceMeters)} m`
            : `${(d.distanceMeters / 1000).toFixed(1)} km`
      }));

    const autoFitPoints: [number, number][] = [
      [passengerGpsLocation.lat, passengerGpsLocation.lng],
      ...routePoints,
      ...(matchedDriver ? [[matchedDriver.lat, matchedDriver.lng] as [number, number]] : [])
    ];

    return {
      routePoints,
      originPoint,
      destinationPoint,
      matchedDriver,
      nearbyFleet,
      nearbyDriverCards,
      autoFitPoints
    };
  }, [activeTrip, resolution.plan, passengerGpsLocation, nearbyDrivers]);

  // Voice Simulation Mic Toggle
  const handleToggleMic = () => {
    if (!isListeningMic) {
      setIsListeningMic(true);
      setIsInputExpanded(true);
      // Simulate recognized voice command
      setTimeout(() => {
        if (searchPhase === 'DESTINATION') {
          handleSelectDestinationText(inLuandaZone ? 'Kikolo' : 'Cidade Alta');
        } else {
          handleSelectOriginGps();
        }
        setIsListeningMic(false);
      }, 1400);
    } else {
      setIsListeningMic(false);
    }
  };

  const geocodeOsmPlace = async (
    query: string,
    preferLuanda: boolean
  ): Promise<{ lat: number; lng: number; displayName: string } | null> => {
    const clean = query.trim();
    if (!clean) return null;
    const regionSuffix = preferLuanda ? 'Luanda, Angola' : 'Huambo, Angola';
    const fullQuery = /angola|huambo|luanda/i.test(clean) ? clean : `${clean}, ${regionSuffix}`;
    const cacheKey = fullQuery.toLowerCase();
    const cached = osmGeocodeCacheRef.current.get(cacheKey);
    if (cached) return cached;

    try {
      const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=ao&limit=1&q=${encodeURIComponent(fullQuery)}`;
      const res = await fetch(url, { headers: { Accept: 'application/json' } });
      if (!res.ok) return null;
      const results = (await res.json()) as Array<{ lat?: string; lon?: string; display_name?: string }>;
      const top = results?.[0];
      const lat = top?.lat ? Number.parseFloat(top.lat) : NaN;
      const lng = top?.lon ? Number.parseFloat(top.lon) : NaN;
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

      const resolved = {
        lat,
        lng,
        displayName: top.display_name || clean
      };
      osmGeocodeCacheRef.current.set(cacheKey, resolved);
      return resolved;
    } catch {
      return null;
    }
  };

  // Select destination by text/chip (backed by real OSM Nominatim geocoder)
  const handleSelectDestinationText = async (destText: string) => {
    setGeocodeError(null);
    const matched = matchAnchorFromText(destText, passengerGpsLocation.lat, passengerGpsLocation.lng);

    if (matched) {
      setChosenDestination(matched);
      setIntentInput(matched.name);
      setSearchPhase('ORIGIN');
      setIsInputExpanded(true);

      const osmResult = await geocodeOsmPlace(destText, inLuandaZone);
      if (osmResult) {
        setChosenDestination((prev) =>
          prev && prev.id === matched.id
            ? {
                ...prev,
                lat: osmResult.lat,
                lng: osmResult.lng,
                popularReference: osmResult.displayName
              }
            : prev
        );
      }
      return;
    }

    setIsGeocoding(true);
    const osmResult = await geocodeOsmPlace(destText, inLuandaZone);
    setIsGeocoding(false);

    if (!osmResult) {
      setGeocodeError('Local não encontrado no mapa. Selecione Cidade Alta, Aeroporto Albano Machado ou Lossambo.');
      return;
    }

    const destAnchor: UrbanAnchor = {
      id: `anc_osm_${Date.now()}`,
      name: destText,
      type: 'PARAGEM_ROTUNDA',
      municipio: passengerGpsLocation.neighborhood || 'Huambo',
      bairro: destText,
      popularReference: osmResult.displayName,
      lat: osmResult.lat,
      lng: osmResult.lng,
      radiusMeters: 300,
      isRegionOnly: false
    };

    setChosenDestination(destAnchor);
    setIntentInput(destAnchor.name);
    setSearchPhase('ORIGIN');
    setIsInputExpanded(true);
  };

  // Select GPS as Origin (Default 1-Touch)
  const handleSelectOriginGps = () => {
    if (!chosenDestination) return;
    setGeocodeError(null);
    const originLoc: LuandaLocation = {
      ...passengerGpsLocation
    };
    setChosenOrigin(originLoc);
    finalizeTripPlan(originLoc, chosenDestination);
  };

  // Select Custom Origin (backed by real OSM Nominatim geocoder)
  const handleSelectOriginText = async (origText: string) => {
    if (!chosenDestination) return;
    setGeocodeError(null);
    const matched = matchAnchorFromText(origText, passengerGpsLocation.lat, passengerGpsLocation.lng);

    if (matched) {
      const osmResult = await geocodeOsmPlace(origText, inLuandaZone);
      const enrichedAnchor: UrbanAnchor = osmResult
        ? {
            ...matched,
            lat: osmResult.lat,
            lng: osmResult.lng,
            popularReference: osmResult.displayName
          }
        : matched;
      const origLoc = anchorToLocation(enrichedAnchor);
      setChosenOrigin(origLoc);
      finalizeTripPlan(origLoc, chosenDestination);
      return;
    }

    setIsGeocoding(true);
    const osmResult = await geocodeOsmPlace(origText, inLuandaZone);
    setIsGeocoding(false);

    if (!osmResult) {
      setGeocodeError('Ponto de partida não encontrado no mapa. Use o GPS ou um ponto do Huambo.');
      return;
    }

    const origLoc: LuandaLocation = {
      id: `loc_osm_orig_${Date.now()}`,
      name: origText,
      neighborhood: origText,
      lat: osmResult.lat,
      lng: osmResult.lng,
      geohash: passengerGpsLocation.geohash,
      description: osmResult.displayName
    };
    setChosenOrigin(origLoc);
    finalizeTripPlan(origLoc, chosenDestination);
  };

  // Build final trip plan and move to confirmation
  const finalizeTripPlan = (origin: LuandaLocation, destination: UrbanAnchor) => {
    const destLoc = anchorToLocation(destination);
    const distKm = Math.max(0.5, calculateHaversineDistanceKm(origin.lat, origin.lng, destLoc.lat, destLoc.lng));
    const durationMin = Math.max(6, Math.round(distKm * 2.6 + 3));

    const priceAOA = Math.max(
      pricingConfig.minFareAOA,
      Math.round(
        (pricingConfig.baseFareAOA + distKm * pricingConfig.perKmFareAOA + durationMin * pricingConfig.perMinuteFareAOA) *
          pricingConfig.dynamicMultiplier
      )
    );

    const plan: OperationalTripPlan = {
      actionTitle: `Corrida para ${destination.name}`,
      actionType: 'DESLOCACAO_PROPRIA',
      passengerGpsLocation,
      pickupLocation: origin,
      dropoffLocation: destLoc,
      isDestinoVivo: !!destination.isRegionOnly,
      distanceKm: parseFloat(distKm.toFixed(2)),
      durationMins: durationMin,
      calculatedPriceAOA: priceAOA,
      formulaBreakdown: `Base ${pricingConfig.baseFareAOA} Kz + (${distKm.toFixed(1)} km * ${pricingConfig.perKmFareAOA} Kz/km)`
    };

    setResolution({
      query: `${origin.name} -> ${destination.name}`,
      step: 'STATE_5_READY',
      plan,
      needsClarification: false
    });
    setSearchPhase('CONFIRMATION');
  };

  // Reset search back to step 1
  const handleResetSearch = () => {
    setSearchPhase('DESTINATION');
    setChosenDestination(null);
    setChosenOrigin(null);
    setIntentInput('');
    setOriginInput('');
    setResolution({
      query: '',
      step: 'STATE_1_REST',
      plan: null,
      needsClarification: false
    });
    setIsInputExpanded(false);
  };

  // Habit quick 1-touch trigger
  const handleSelectHabit = () => {
    handleSelectDestinationText(currentHabit.targetAnchor.name);
  };

  // Clarification selection click
  const handleClarificationOption = (opt: { anchor?: UrbanAnchor; entity?: any }) => {
    if (opt.anchor) {
      handleSelectDestinationText(opt.anchor.name);
    }
  };

  // Confirm Region (Destino em aberto)
  const handleConfirmRegion = () => {
    if (resolution.plan) {
      setResolution((prev) => ({
        ...prev,
        step: 'STATE_5_READY'
      }));
    }
  };

  // Confirm and launch trip request
  const handleConfirmOrder = async () => {
    if (!resolution.plan) return;

    if (!isValidAngolaPhone(passengerPhone)) {
      if (!isValidAngolaPhone(phoneInput)) {
        setPhoneError('Introduza um telemóvel válido (+244 9XX XXX XXX).');
        return;
      }
      try {
        await savePassengerPhone(phoneInput);
        setPhoneError(null);
      } catch (err) {
        setPhoneError(err instanceof Error ? err.message : 'Telemóvel inválido.');
        return;
      }
    }

    const paymentMethod =
      selectedPaymentTier === 'TIER_1_INVISIBLE'
        ? 'WALLET'
        : selectedPaymentTier === 'TIER_2_REFERENCE'
        ? 'MULTICAIXA_EXPRESS'
        : 'CASH';

    requestIntentTrip(resolution.plan, paymentMethod, selectedPaymentTier);
    setIsInputExpanded(false);
  };

  // Handle Dragging Pin in Destino Vivo (Live Dynamic Destination)
  const handleLivePinAdjust = (deltaLat: number, deltaLng: number) => {
    if (!activeTrip) return;
    const newCoord = {
      lat: activeTrip.destination.lat + deltaLat,
      lng: activeTrip.destination.lng + deltaLng
    };
    updateLiveDestination(newCoord, `${activeTrip.destination.name.split('(')[0].trim()} (Pino Refinado)`);
    setIsAdjustingLivePin(false);
  };

  // Copy Multicaixa Reference Code
  const handleCopyReference = (ref: string) => {
    navigator.clipboard?.writeText(ref.replace(/\s/g, ''));
    setCopiedRef(true);
    setTimeout(() => setCopiedRef(false), 2000);
  };

  useEffect(() => {
    setLiveShareInfo(null);
    setIsPlayingDriverVoice(false);
    if (driverVoiceAudioRef.current) {
      driverVoiceAudioRef.current.pause();
      driverVoiceAudioRef.current = null;
    }
  }, [activeTrip?.id]);

  const handleToggleDriverVoice = (audioUrl: string) => {
    if (isPlayingDriverVoice && driverVoiceAudioRef.current) {
      driverVoiceAudioRef.current.pause();
      driverVoiceAudioRef.current.currentTime = 0;
      setIsPlayingDriverVoice(false);
      return;
    }

    const audio = new Audio(audioUrl);
    driverVoiceAudioRef.current = audio;
    audio.onended = () => setIsPlayingDriverVoice(false);
    audio.onerror = () => setIsPlayingDriverVoice(false);
    setIsPlayingDriverVoice(true);
    void audio.play().catch(() => setIsPlayingDriverVoice(false));
  };

  const handleViajaComigo = async () => {
    if (!activeTrip || sharingLive) return;
    setSharingLive(true);
    try {
      const res = await shareActiveTripLive();
      if (!res) return;

      const msg = `Viaja Comigo na RIDING.ao! Acompanha a minha corrida ao vivo (${activeTrip.origin.name} -> ${activeTrip.destination.name}): ${res.url}`;
      const whatsappHref = `https://wa.me/?text=${encodeURIComponent(msg)}`;
      navigator.clipboard?.writeText(res.url).catch(() => {});

      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        try {
          await navigator.share({
            title: 'Viaja Comigo · RIDING.ao',
            text: `Acompanha a minha viagem ao vivo de ${activeTrip.origin.name} para ${activeTrip.destination.name}`,
            url: res.url
          });
        } catch {
          // User dismissed native share sheet; inline WhatsApp button remains available
        }
      }

      setLiveShareInfo({
        shareId: res.shareId,
        url: res.url,
        whatsappHref
      });
    } finally {
      setSharingLive(false);
    }
  };

  return (
    <DeviceViewportWrapper
      policy="MOBILE_ONLY"
      appName="Passenger"
      borderAccentColor="border-neutral-700/90"
    >
      {/* 1. Mobile Top Notch & Status Bar */}
      <div className={`absolute top-0 inset-x-0 z-30 px-5 py-2 flex items-center justify-between text-[11px] font-mono text-neutral-300 border-b border-white/5 ${
        enableBlurEffects ? 'bg-neutral-950/85 backdrop-blur-md' : 'bg-neutral-950'
      }`}>
        <span className="font-bold">09:41</span>
        <div className="w-16 h-3 bg-neutral-900 rounded-full mx-auto" />
        <div className="flex items-center gap-2 text-[10px]">
          {/* Disguised trigger dot */}
          <button
            onClick={() => setTriggerDialpadOpen(true)}
            className="w-2.5 h-2.5 rounded-full bg-neutral-700/60 hover:bg-neutral-400 transition-colors cursor-pointer"
            aria-label="Status indicator"
            title="System Trigger"
          />
          <span>🔋</span>
        </div>
      </div>

      {/* 2. Top Brand Title Bar (Artistic Minimalist Floating Pill) */}
      <div className="absolute top-10 inset-x-0 z-20 px-4 flex items-center justify-between pointer-events-none">
        <div className="bg-neutral-950/85 backdrop-blur-md border border-emerald-500/20 px-3.5 py-1.5 rounded-full flex items-center gap-2 pointer-events-auto shadow-lg shadow-black/40 hover:border-emerald-500/40 transition-all">
          {/* Artistic Custom Monogram Icon */}
          <div className="relative w-5 h-5 rounded-lg bg-gradient-to-br from-[#005A2B] via-emerald-600 to-[#00381B] border border-[#FFC107]/40 flex items-center justify-center shadow-inner overflow-hidden">
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,_var(--tw-gradient-stops))] from-amber-400/20 via-transparent to-transparent" />
            <span className="relative text-[10px] font-black italic tracking-tighter text-[#FFC107] font-mono select-none drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]">
              R
            </span>
          </div>
          {/* Artistic Display Typography for RIDING */}
          <div className="flex items-baseline gap-0.5">
            <span className="text-[13px] font-black italic tracking-[0.22em] bg-gradient-to-r from-white via-neutral-100 to-[#FFC107] bg-clip-text text-transparent drop-shadow-[0_1px_1px_rgba(0,0,0,0.8)]">
              RIDING
            </span>
            <span className="w-1.5 h-1.5 rounded-full bg-[#FFC107] shadow-[0_0_6px_#FFC107] inline-block ml-0.5 animate-pulse" />
          </div>
        </div>

        <div className="flex items-center gap-1.5 pointer-events-auto">
          {resolvedAuthRole === 'PASSENGER' && passengerProfile ? (
            <button
              type="button"
              onClick={() => void logoutAccount()}
              title={`${passengerProfile.name} (${passengerProfile.email}) — Toque para terminar sessão`}
              className="bg-neutral-950/85 hover:bg-neutral-900 backdrop-blur-md border border-emerald-500/35 px-2 py-1 rounded-full flex items-center gap-1.5 text-[10px] font-semibold text-white transition-colors shadow-lg max-w-[115px]"
            >
              {passengerProfile.photoUrl ? (
                <img
                  src={passengerProfile.photoUrl}
                  alt={passengerProfile.name}
                  className="w-4 h-4 rounded-full object-cover shrink-0"
                />
              ) : (
                <span className="w-4 h-4 rounded-full bg-[#005A2B] text-[#FFC107] flex items-center justify-center text-[9px] font-black shrink-0">
                  {passengerProfile.name.charAt(0).toUpperCase()}
                </span>
              )}
              <span className="truncate">{passengerProfile.name.split(' ')[0]}</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={googleSyncing}
              onClick={() => void handleGoogleContinue()}
              title="Entrar num toque com a sua conta Google"
              className="bg-neutral-950/85 hover:bg-neutral-900 backdrop-blur-md border border-white/15 hover:border-white/30 px-2 py-1 rounded-full flex items-center gap-1 text-[10px] font-semibold text-neutral-100 transition-colors shadow-lg"
            >
              <svg viewBox="0 0 24 24" className="w-3 h-3 shrink-0" aria-hidden="true">
                <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
                <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
                <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
                <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
              </svg>
              <span>{googleSyncing ? '...' : 'Entrar'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setDriverSignupOpen(true)}
            className="bg-neutral-950/85 hover:bg-[#005A2B]/90 backdrop-blur-md border border-white/15 hover:border-emerald-400/50 px-2.5 py-1 rounded-full flex items-center gap-1 text-[10px] font-semibold text-neutral-100 transition-colors shadow-lg"
            title="Registo rápido para conduzir"
          >
            <Car className="w-3 h-3 text-[#FFC107]" />
            <span>Dirigir</span>
          </button>

          <div className="bg-neutral-950/80 backdrop-blur-md border border-white/10 px-2 py-1 rounded-full flex items-center gap-1 text-[10px] font-mono text-[#FFC107]">
            <Wallet className="w-3 h-3" />
            <span>{formatAOA(passengerWalletAOA)}</span>
          </div>
        </div>
      </div>

      {/* 3. OPENSTREETMAP DARK FILTER MAP OCCUPYING FULL SCREEN (85%+) */}
      <div className="absolute inset-0 z-0">
        <RidingDarkMap
          center={[passengerGpsLocation.lat, passengerGpsLocation.lng]}
          zoom={14}
          fitPaddingBottom={250}
          passengerPoint={{ lat: passengerGpsLocation.lat, lng: passengerGpsLocation.lng }}
          driverPoint={passengerMapData.matchedDriver}
          originPoint={passengerMapData.originPoint}
          destinationPoint={passengerMapData.destinationPoint}
          routePoints={passengerMapData.routePoints}
          routeDashed={!activeTrip || activeTrip.status === 'requesting'}
          fleetMarkers={passengerMapData.nearbyFleet}
          autoFitPoints={passengerMapData.autoFitPoints}
        />
      </div>

      {/* 4. PASSENGER INTERACTIVE OVERLAYS */}

      {/* ========================================================================= */}
      {/* ESTADO 1 & 2: NO ACTIVE TRIP -> PROGRESSIVE FLOATING NAVIGATION BOTTOM SHEET */}
      {/* ========================================================================= */}
      {!activeTrip && (
        <div className="absolute bottom-0 inset-x-0 z-30 p-3.5 space-y-2.5 flex flex-col justify-end pointer-events-none">
          {/* ULTRA-MINIMALIST CHATGPT-STYLE GOOGLE SYNC CARD (1-Tap, Zero Forms) */}
          {!isInputExpanded && resolvedAuthRole === 'PUBLIC' && !googlePromptDismissed && (
            <div className="pointer-events-auto bg-neutral-950/92 backdrop-blur-xl border border-white/12 rounded-2xl p-2.5 shadow-2xl space-y-2 animate-in fade-in slide-in-from-bottom-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-neutral-200">
                  Sincronizar a sua conta em 1 toque
                </span>
                <button
                  type="button"
                  onClick={handleDismissGooglePrompt}
                  className="text-[10px] text-neutral-400 hover:text-white transition-colors"
                >
                  Agora não
                </button>
              </div>
              {googleError && (
                <p className="text-[10px] text-red-300 leading-snug">{googleError}</p>
              )}
              <button
                type="button"
                disabled={googleSyncing}
                onClick={() => void handleGoogleContinue()}
                className="w-full py-2 px-3 rounded-xl bg-white hover:bg-neutral-100 active:scale-[0.98] text-neutral-950 font-bold text-xs flex items-center justify-center gap-2 transition-all shadow"
              >
                <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 shrink-0" aria-hidden="true">
                  <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
                  <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
                  <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
                  <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
                </svg>
                <span>{googleSyncing ? 'A sincronizar...' : 'Continuar com Google'}</span>
              </button>
            </div>
          )}

          {/* COMPACT NEARBY ONLINE DRIVERS CAROUSEL (Single geoRadar Read on drivers_online) */}
          {!isInputExpanded && passengerMapData.nearbyDriverCards.length > 0 && (
            <div className="pointer-events-auto flex gap-2 overflow-x-auto pb-0.5">
              {passengerMapData.nearbyDriverCards.map((d) => (
                <div
                  key={d.id}
                  className="shrink-0 w-[166px] bg-neutral-950/92 backdrop-blur-md border border-white/12 rounded-2xl px-2.5 py-2 shadow-lg space-y-1"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-bold text-white truncate">{d.vehicleModel}</span>
                    {d.verified ? (
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-label="Verificado" />
                    ) : (
                      <ShieldAlert className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-label="Não verificado" />
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-1 text-[10px]">
                    <span className="font-mono font-bold text-[#FFC107] truncate">{d.plateNumber}</span>
                    <span className="font-mono text-emerald-300 shrink-0">{d.distanceLabel}</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* HABIT ROUTINE DISCREET SUGGESTION PILL (1-Touch Habit Action) */}
          {!isInputExpanded && (
            <button
              onClick={handleSelectHabit}
              className="pointer-events-auto self-start bg-neutral-950/90 hover:bg-neutral-900 backdrop-blur-md border border-emerald-500/40 px-3.5 py-2 rounded-2xl flex items-center gap-2 text-xs shadow-xl transition-all active:scale-95 text-left animate-in fade-in slide-in-from-bottom-2"
            >
              <div className="w-6 h-6 rounded-xl bg-[#005A2B] text-[#FFC107] flex items-center justify-center shrink-0">
                <Sparkles className="w-3.5 h-3.5" />
              </div>
              <div>
                <span className="text-[10px] text-emerald-300 font-semibold block">{currentHabit.greeting}</span>
                <span className="text-white font-bold text-[11px] leading-tight">{currentHabit.promptText}</span>
              </div>
            </button>
          )}

          {/* MAIN FLOATING CAPSULE / INPUT EXPANSION */}
          <div className="pointer-events-auto bg-neutral-950/95 backdrop-blur-xl border border-white/10 rounded-[28px] p-3.5 shadow-2xl space-y-3 transition-all">
            
            {/* ETAPA 1: "Pra onde vamos?" (Destino) */}
            {searchPhase === 'DESTINATION' && (
              <>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (intentInput.trim()) {
                      handleSelectDestinationText(intentInput.trim());
                    }
                  }}
                  className="flex items-center gap-2"
                >
                  <div
                    onClick={() => setIsInputExpanded(true)}
                    className="flex-1 flex items-center bg-neutral-900/90 border border-neutral-700/80 rounded-2xl px-3 py-2.5 cursor-pointer focus-within:border-[#005A2B] transition-colors"
                  >
                    <input
                      type="text"
                      value={intentInput}
                      onFocus={() => setIsInputExpanded(true)}
                      onChange={(e) => setIntentInput(e.target.value)}
                      placeholder="Pra onde vamos?"
                      className="w-full bg-transparent text-xs text-white placeholder-neutral-400 focus:outline-none font-medium"
                    />
                  </div>

                  {intentInput.trim() ? (
                    <button
                      type="submit"
                      className="py-2.5 px-3 rounded-2xl bg-[#005A2B] hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1 shadow-lg transition-all active:scale-95 shrink-0"
                    >
                      <span>Enviar</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleToggleMic}
                      className={`p-2.5 rounded-2xl border transition-all shrink-0 ${
                        isListeningMic
                          ? 'bg-red-600 text-white border-red-500 animate-pulse'
                          : 'bg-neutral-900 border-neutral-700 text-[#FFC107] hover:border-neutral-500'
                      }`}
                      title="Comando por voz"
                    >
                      {isListeningMic ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                    </button>
                  )}
                </form>

                {geocodeError && (
                  <p className="text-[10px] text-amber-300 px-1">{geocodeError}</p>
                )}

                {/* Quick Destination Chips */}
                {isInputExpanded && (
                  <div className="space-y-1.5 animate-in fade-in duration-150">
                    <div className="text-[10px] text-neutral-400 uppercase font-bold tracking-wider">
                      {isGeocoding ? 'A localizar no mapa...' : 'Sugestões & Destinos Frequentes:'}
                    </div>
                    <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                      {(inLuandaZone
                        ? [
                            'Kikolo',
                            'Mercado do Quilamba',
                            'Mutamba',
                            'Hospital Maria Pia',
                            'Vila de Cacuaco',
                            'Mercado de Benfica',
                            'Casa',
                            'Colégio São Francisco',
                            'Pumangol Talatona'
                          ]
                        : [
                            'Cidade Alta',
                            'Aeroporto Albano Machado',
                            'Lossambo'
                          ]
                      ).map((chip, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => void handleSelectDestinationText(chip)}
                          className="px-2.5 py-1.5 rounded-xl text-[10px] font-semibold bg-neutral-900 border border-neutral-700 text-neutral-200 hover:border-emerald-500 hover:text-white transition-colors text-left"
                        >
                          {chip}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}

            {/* ETAPA 2: "Ponto de partida?" (Origem) */}
            {searchPhase === 'ORIGIN' && (
              <div className="space-y-2.5 animate-in fade-in duration-200">
                {/* Destination Badge */}
                <div className="flex items-center justify-between bg-neutral-900/90 px-3 py-1.5 rounded-xl border border-neutral-800 text-[11px]">
                  <div className="flex items-center gap-1.5 truncate">
                    <span className="text-red-400 font-bold text-[10px]">DESTINO:</span>
                    <span className="text-white font-semibold truncate">{chosenDestination?.name}</span>
                  </div>
                  <button
                    onClick={handleResetSearch}
                    className="text-[10px] text-neutral-400 hover:text-white underline ml-2 shrink-0"
                  >
                    Alterar
                  </button>
                </div>

                {/* Form Ponto de Partida */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (originInput.trim()) {
                      handleSelectOriginText(originInput.trim());
                    } else {
                      handleSelectOriginGps();
                    }
                  }}
                  className="flex items-center gap-2"
                >
                  <div className="flex-1 flex items-center bg-neutral-900/90 border border-emerald-500/50 rounded-2xl px-3 py-2.5 transition-colors focus-within:border-emerald-400">
                    <input
                      type="text"
                      value={originInput}
                      onChange={(e) => setOriginInput(e.target.value)}
                      placeholder="Ponto de partida?"
                      autoFocus
                      className="w-full bg-transparent text-xs text-white placeholder-neutral-400 focus:outline-none font-medium"
                    />
                  </div>

                  <button
                    type="submit"
                    className="py-2.5 px-3 rounded-2xl bg-[#005A2B] hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1 shadow-lg transition-all active:scale-95 shrink-0"
                  >
                    <span>Confirmar</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </form>

                {/* Default 1-Tap Option: GPS Location */}
                <button
                  type="button"
                  onClick={handleSelectOriginGps}
                  className="w-full p-2.5 rounded-2xl bg-emerald-950/40 hover:bg-emerald-900/50 border border-emerald-500/40 text-left flex items-center justify-between text-xs transition-colors"
                >
                  <div className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded-xl bg-[#005A2B] text-emerald-300 flex items-center justify-center font-bold">
                      <MapPin className="w-3.5 h-3.5" />
                    </div>
                    <div>
                      <div className="font-bold text-white text-[11px]">Usar minha localização atual (GPS)</div>
                      <div className="text-[10px] text-neutral-400">{passengerGpsLocation.name}</div>
                    </div>
                  </div>
                  <span className="text-[10px] font-mono text-emerald-400 font-semibold px-2 py-0.5 rounded-full bg-emerald-950 border border-emerald-800">
                    PADRÃO
                  </span>
                </button>

                {geocodeError && (
                  <p className="text-[10px] text-amber-300 px-1">{geocodeError}</p>
                )}

                {/* Quick Origin Anchors */}
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {(inLuandaZone
                    ? ['Mutamba', 'Talatona Metrópolis', 'Aeroporto', 'Casa (Nova Vida)']
                    : ['Cidade Alta', 'Aeroporto Albano Machado', 'Lossambo']
                  ).map((anchor, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => void handleSelectOriginText(anchor)}
                      className="px-2 py-1 rounded-xl text-[10px] bg-neutral-900 border border-neutral-700 text-neutral-300 hover:border-emerald-500 hover:text-white"
                    >
                      {anchor}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* ETAPA 3: CONFIRMAÇÃO & AJUSTE OPCIONAL */}
            {searchPhase === 'CONFIRMATION' && resolution.plan && (
              <div className="space-y-2.5 animate-in fade-in duration-200">
                {/* Route Summary Pill */}
                <div className="bg-neutral-900 border border-neutral-700 rounded-2xl p-3 space-y-2">
                  <div className="flex items-center justify-between text-xs pb-1.5 border-b border-neutral-800">
                    <span className="font-bold text-white">{resolution.plan.actionTitle}</span>
                    <span className="font-mono font-bold text-emerald-400">
                      {formatAOA(resolution.plan.calculatedPriceAOA)}
                    </span>
                  </div>

                  {/* De / Para concise view */}
                  <div className="text-[11px] space-y-1 text-neutral-300">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 truncate">
                        <span className="text-emerald-400 font-bold">DE:</span>
                        <span className="truncate">{resolution.plan.pickupLocation.name}</span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 truncate">
                        <span className="text-red-400 font-bold">PARA:</span>
                        <span className="truncate">{resolution.plan.dropoffLocation.name}</span>
                      </div>
                    </div>
                  </div>

                  {/* Opcional: Ajuste de Pino no GPS */}
                  <div className="pt-1 flex items-center justify-between text-[10px] text-neutral-400 border-t border-neutral-800/80">
                    <span>Ajuste da seta do GPS:</span>
                    <button
                      type="button"
                      onClick={() => {
                        // Optional micro-refine
                        if (chosenDestination) {
                          const currentOrig: LuandaLocation = chosenOrigin
                            ? 'neighborhood' in chosenOrigin
                              ? (chosenOrigin as LuandaLocation)
                              : anchorToLocation(chosenOrigin as UrbanAnchor)
                            : passengerGpsLocation;

                          finalizeTripPlan(currentOrig, {
                            ...chosenDestination,
                            lat: chosenDestination.lat + 0.002,
                            lng: chosenDestination.lng + 0.002,
                            name: `${chosenDestination.name} (Ponto Refinado)`
                          });
                        }
                      }}
                      className="px-2 py-0.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-300 border border-neutral-600 transition-colors"
                    >
                      Ajustar no mapa (Opcional)
                    </button>
                  </div>
                </div>

                {/* 3-Tier Payment Selector */}
                <div className="bg-neutral-900/90 border border-neutral-800 p-2.5 rounded-2xl space-y-1.5">
                  <div className="text-[10px] text-neutral-400 uppercase font-bold">Forma de Pagamento:</div>
                  <div className="grid grid-cols-3 gap-1.5 text-[10px] font-semibold">
                    <button
                      type="button"
                      onClick={() => setSelectedPaymentTier('TIER_1_INVISIBLE')}
                      className={`p-1.5 rounded-xl border text-center transition-colors ${
                        selectedPaymentTier === 'TIER_1_INVISIBLE'
                          ? 'bg-[#005A2B] border-emerald-500 text-white'
                          : 'bg-neutral-950 border-neutral-800 text-neutral-400'
                      }`}
                    >
                      Carteira/Express
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedPaymentTier('TIER_2_REFERENCE')}
                      className={`p-1.5 rounded-xl border text-center transition-colors ${
                        selectedPaymentTier === 'TIER_2_REFERENCE'
                          ? 'bg-[#005A2B] border-emerald-500 text-white'
                          : 'bg-neutral-950 border-neutral-800 text-neutral-400'
                      }`}
                    >
                      Referência
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedPaymentTier('TIER_3_MANUAL')}
                      className={`p-1.5 rounded-xl border text-center transition-colors ${
                        selectedPaymentTier === 'TIER_3_MANUAL'
                          ? 'bg-[#005A2B] border-emerald-500 text-white'
                          : 'bg-neutral-950 border-neutral-800 text-neutral-400'
                      }`}
                    >
                      Dinheiro
                    </button>
                  </div>
                </div>

                {/* Quick 1-line Angola Phone Input if missing on passenger profile */}
                {!isValidAngolaPhone(passengerPhone) && (
                  <div className="space-y-1">
                    <input
                      type="tel"
                      value={phoneInput}
                      onChange={(e) => {
                        setPhoneInput(e.target.value);
                        if (phoneError) setPhoneError(null);
                      }}
                      placeholder="Telemóvel (+244 9XX XXX XXX)"
                      className="w-full bg-neutral-900 border border-emerald-500/40 focus:border-emerald-400 rounded-2xl px-3 py-2 text-xs text-white placeholder-neutral-400 focus:outline-none font-mono"
                    />
                    {phoneError && <p className="text-[10px] text-red-300 px-1">{phoneError}</p>}
                  </div>
                )}

                {/* Confirmation Action Button */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleResetSearch}
                    className="p-3 rounded-2xl bg-neutral-900 hover:bg-neutral-800 text-neutral-400 hover:text-white border border-neutral-700 transition-all active:scale-95"
                    title="Recomeçar"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleConfirmOrder()}
                    className="flex-1 py-3 rounded-2xl bg-[#005A2B] text-white font-bold text-xs hover:bg-[#004822] shadow-lg shadow-emerald-950/60 transition-all flex items-center justify-center gap-2 active:scale-98"
                  >
                    <span>Pedir RIDING.ao</span>
                    <span className="text-[#FFC107] font-mono font-bold">
                      • {formatAOA(resolution.plan.calculatedPriceAOA)}
                    </span>
                    <ArrowRight className="w-4 h-4 ml-auto" />
                  </button>
                </div>
              </div>
            )}

            {/* PROGRESSIVE RESOLVER: ONDE ELA ESTÁ? (Clarification without forms) */}
            {resolution.needsClarification && resolution.clarificationOptions && searchPhase === 'DESTINATION' && (
              <div className="bg-amber-950/30 border border-amber-500/40 rounded-2xl p-3 space-y-2">
                <div className="text-amber-300 font-bold text-[11px] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#FFC107]" />
                  <span>{resolution.clarificationQuestion}</span>
                </div>

                <div className="space-y-1.5">
                  {resolution.clarificationOptions.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleClarificationOption(opt)}
                      className="w-full p-2.5 rounded-xl bg-neutral-900 border border-neutral-700 hover:border-[#005A2B] text-left flex items-center justify-between text-xs transition-colors"
                    >
                      <div>
                        <div className="font-semibold text-white">{opt.label}</div>
                        {opt.sublabel && <div className="text-[10px] text-neutral-400">{opt.sublabel}</div>}
                      </div>
                      <ArrowRight className="w-3.5 h-3.5 text-neutral-400" />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* ESTADO 3: ACTIVE TRIP IN PROGRESS (MATCHED / EN ROUTE / IN FLIGHT) */}
      {/* ========================================================================= */}
      {activeTrip && activeTrip.status !== 'completed' && (
        <div className="absolute bottom-0 inset-x-0 z-30 p-3.5 space-y-2 flex flex-col justify-end">
          {/* DESTINO VIVO PIN ADJUSTER FLOATING BUTTON */}
          {activeTrip.isDestinoVivo && ['driver_en_route', 'in_progress'].includes(activeTrip.status) && (
            <div className="bg-neutral-950/90 backdrop-blur-md border border-[#FFC107]/40 rounded-2xl p-2.5 flex items-center justify-between text-xs shadow-xl animate-in fade-in">
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-lg bg-[#FFC107] text-neutral-950 flex items-center justify-center font-bold">
                  <Move className="w-3.5 h-3.5" />
                </div>
                <div>
                  <div className="font-bold text-white text-[11px]">Destino Vivo Ativo</div>
                  <div className="text-[10px] text-amber-300/90">Ajuste o pino a qualquer momento</div>
                </div>
              </div>

              <div className="flex gap-1">
                <button
                  onClick={() => handleLivePinAdjust(0.002, 0.002)}
                  className="px-2 py-1 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-[10px] font-bold border border-neutral-700 text-neutral-200"
                  title="Refinar localização no mapa"
                >
                  Mover Pino
                </button>
              </div>
            </div>
          )}

          {/* MAIN ACTIVE TRIP STATUS CARD */}
          <div className="bg-neutral-950/95 backdrop-blur-xl border border-neutral-800 rounded-[28px] p-3.5 shadow-2xl space-y-3">
            {/* Status Header */}
            <div className="flex items-center justify-between pb-2 border-b border-neutral-800">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-xl bg-[#005A2B] text-[#FFC107] flex items-center justify-center font-bold">
                  <Car className="w-4 h-4" />
                </div>
                <div>
                  <div className="font-bold text-xs text-white">
                    {activeTrip.status === 'requesting' && 'Despachando Veículo...'}
                    {activeTrip.status === 'driver_en_route' && 'Motorista a Caminho'}
                    {activeTrip.status === 'driver_arrived' && 'Motorista no Local de Recolha'}
                    {activeTrip.status === 'in_progress' && 'Viagem em Andamento'}
                  </div>
                  <div className="text-[10px] text-emerald-400 font-mono">
                    {activeTrip.isDestinoVivo ? 'Destino Aberto (Ao Vivo)' : 'Rota Fixada'}
                  </div>
                </div>
              </div>

              <span className="font-mono font-bold text-[#FFC107] text-xs">
                {formatAOA(activeTrip.priceAOA)}
              </span>
            </div>

            {/* Driver Profile (When matched) */}
            {activeTrip.driver && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <img
                      src={activeTrip.driver.photoUrl}
                      alt={activeTrip.driver.name}
                      className="w-10 h-10 rounded-xl object-cover border border-[#FFC107] shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <h4 className="font-bold text-xs text-white truncate">{activeTrip.driver.name}</h4>
                        {activeTrip.driver.verified ? (
                          <span className="inline-flex items-center gap-0.5 text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 shrink-0">
                            <ShieldCheck className="w-2.5 h-2.5" />
                            Verificado
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-0.5 text-[9px] font-semibold px-1.5 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 shrink-0">
                            <ShieldAlert className="w-2.5 h-2.5" />
                            Motorista não verificado
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 text-[10px] text-neutral-400 truncate">
                        <span className="font-mono text-[#FFC107] font-bold">{activeTrip.driver.vehiclePlate}</span>
                        <span className="truncate">• {activeTrip.driver.vehicleModel}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {activeTrip.driver.welcomeAudioUrl && (
                      <button
                        type="button"
                        onClick={() => handleToggleDriverVoice(activeTrip.driver!.welcomeAudioUrl!)}
                        className="px-2 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-emerald-500/40 text-emerald-300 text-[10px] font-bold flex items-center gap-1 transition-colors"
                        title="Ouvir saudação do motorista (4s)"
                      >
                        {isPlayingDriverVoice ? (
                          <Square className="w-3.5 h-3.5 text-[#FFC107]" />
                        ) : (
                          <Volume2 className="w-3.5 h-3.5 text-[#FFC107]" />
                        )}
                        <span>4s</span>
                      </button>
                    )}

                    {(() => {
                      const driverContactLinks = ['driver_en_route', 'driver_arrived', 'in_progress'].includes(activeTrip.status)
                        ? buildNativeContactLinks(
                            activeTrip.driver?.phone,
                            `Olá ${activeTrip.driver?.name || ''}, estou em ${activeTrip.origin.name} (RIDING.ao).`
                          )
                        : null;
                      if (!driverContactLinks) return null;
                      return (
                        <>
                          <a
                            href={driverContactLinks.whatsappHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-2.5 rounded-xl bg-emerald-600 text-white hover:bg-emerald-500 transition-colors"
                            aria-label="WhatsApp do motorista"
                            title="WhatsApp"
                          >
                            <MessageCircle className="w-4 h-4" />
                          </a>
                          <a
                            href={driverContactLinks.telHref}
                            className="p-2.5 rounded-xl bg-[#005A2B] text-white hover:bg-emerald-700 transition-colors"
                            aria-label="Ligar para o motorista"
                            title="Ligar"
                          >
                            <Phone className="w-4 h-4" />
                          </a>
                        </>
                      );
                    })()}
                  </div>
                </div>

                {/* "Viaja Comigo" 1-Tap Live Share via WhatsApp */}
                {['driver_en_route', 'driver_arrived', 'in_progress'].includes(activeTrip.status) && (
                  <div className="space-y-1.5">
                    <button
                      type="button"
                      disabled={sharingLive}
                      onClick={() => void handleViajaComigo()}
                      className="w-full py-2 px-3 rounded-xl bg-emerald-950/50 hover:bg-[#005A2B]/60 border border-emerald-500/30 text-emerald-200 text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Share2 className="w-3.5 h-3.5 text-[#FFC107]" />
                      <span>{sharingLive ? 'A gerar link ao vivo...' : 'Viaja Comigo · Partilhar no WhatsApp'}</span>
                    </button>

                    {liveShareInfo && (
                      <div className="flex items-center justify-between gap-2 rounded-xl bg-neutral-900 border border-white/10 px-2.5 py-1.5 text-[10px]">
                        <span className="text-emerald-300 font-medium truncate">Link copiado!</span>
                        <div className="flex items-center gap-2 shrink-0">
                          <a
                            href={liveShareInfo.whatsappHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2 py-0.5 rounded-lg bg-[#005A2B] text-white font-bold inline-flex items-center gap-1"
                          >
                            <span>WhatsApp</span>
                            <ExternalLink className="w-2.5 h-2.5" />
                          </a>
                          <button
                            type="button"
                            onClick={() => navigateSpaRoute(`/live/${liveShareInfo.shareId}`)}
                            className="px-2 py-0.5 rounded-lg bg-white/10 text-neutral-200 font-semibold"
                          >
                            Ver ao vivo
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* LEVEL 2 MULTICAIXA REFERENCE GENERATION (If Tier 2) */}
            {activeTrip.multicaixaRef && activeTrip.paymentTier === 'TIER_2_REFERENCE' && (
              <div className="bg-neutral-900 p-2.5 rounded-xl border border-neutral-700 space-y-1.5 text-[11px]">
                <div className="flex justify-between items-center text-neutral-400 text-[10px]">
                  <span>PAGAMENTO POR REFERÊNCIA MULTICAIXA</span>
                  <span className="text-emerald-400 font-bold">EMIS</span>
                </div>
                <div className="flex justify-between font-mono">
                  <span className="text-neutral-400">Entidade:</span>
                  <span className="font-bold text-white">{activeTrip.multicaixaRef.entidade}</span>
                </div>
                <div className="flex justify-between font-mono">
                  <span className="text-neutral-400">Referência:</span>
                  <div className="flex items-center gap-1">
                    <span className="font-bold text-[#FFC107]">{activeTrip.multicaixaRef.referencia}</span>
                    <button
                      onClick={() => handleCopyReference(activeTrip.multicaixaRef!.referencia)}
                      className="p-0.5 text-neutral-400 hover:text-white"
                      title="Copiar Referência"
                    >
                      {copiedRef ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Cancel Action */}
            {activeTrip.status === 'requesting' && (
              <button
                onClick={cancelTrip}
                className="w-full py-2 rounded-xl bg-neutral-900 border border-neutral-700 text-neutral-300 text-xs font-semibold hover:bg-neutral-800 transition-colors"
              >
                Cancelar Pedido
              </button>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* ESTADO 4: TRIP COMPLETED & RECEIPT */}
      {/* ========================================================================= */}
      {activeTrip && activeTrip.status === 'completed' && (
        <div className="absolute inset-x-0 bottom-0 z-30 p-3.5 space-y-3 bg-neutral-950/95 backdrop-blur-xl border-t border-neutral-800 rounded-t-[32px] animate-in slide-in-from-bottom-4">
          <div className="text-center space-y-1">
            <div className="w-10 h-10 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto mb-1">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-bold text-white">Chegada ao Destino</h3>
            <p className="text-[11px] text-neutral-400">Viagem liquidada com sucesso</p>
          </div>

          <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-3 space-y-1.5 text-xs font-mono">
            <div className="flex justify-between text-neutral-400 text-[10px]">
              <span>TOTAL LIQUIDADO (CENTRAL LEDGER)</span>
              <span className="text-emerald-400 font-bold">
                {activeTrip.settlementStatus === 'SETTLED_CENTRAL' ? 'CONFIRMADO' : 'PENDENTE RECONCILIAÇÃO'}
              </span>
            </div>
            <div className="flex items-baseline justify-between">
              <span className="text-base font-black text-[#FFC107]">{formatAOA(activeTrip.priceAOA)}</span>
              <span className="text-[10px] text-neutral-400">{activeTrip.distanceKm} km • Piso 500 Kz</span>
            </div>
            <div className="text-[10px] text-neutral-400 pt-1 border-t border-neutral-800 flex justify-between">
              <span>Motorista Líquido (85%): <strong className="text-white">{formatAOA(Math.round(activeTrip.priceAOA * 0.85))}</strong></span>
              <span>RIDING.ao (15%): <strong className="text-emerald-400">{formatAOA(Math.round(activeTrip.priceAOA * 0.15))}</strong></span>
            </div>
          </div>

          {/* Rating */}
          {!ratingSubmitted ? (
            <div className="space-y-2 text-center">
              <div className="flex justify-center gap-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button key={star} onClick={() => setRatingStars(star)} className="p-1">
                    <Star
                      className={`w-5 h-5 ${
                        star <= ratingStars ? 'text-[#FFC107] fill-[#FFC107]' : 'text-neutral-700'
                      }`}
                    />
                  </button>
                ))}
              </div>
              <button
                onClick={() => {
                  rateTrip(ratingStars, ratingComment);
                  setRatingSubmitted(true);
                }}
                className="w-full py-2.5 rounded-xl bg-[#005A2B] text-white font-bold text-xs hover:bg-emerald-700 transition-colors"
              >
                Confirmar Avaliação
              </button>
            </div>
          ) : (
            <button
              onClick={cancelTrip}
              className="w-full py-2.5 rounded-xl bg-neutral-900 text-white font-bold text-xs hover:bg-neutral-800 transition-colors flex items-center justify-center gap-2 border border-neutral-800"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Nova Viagem</span>
            </button>
          )}
        </div>
      )}
    </DeviceViewportWrapper>
  );
};
