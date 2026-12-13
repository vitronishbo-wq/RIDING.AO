import { LuandaLocation } from '../types/architecture';
import {
  DynamicPricingConfig,
  HabitRoutine,
  KnownEntity,
  MulticaixaReferenceData,
  OperationalTripPlan,
  UrbanAnchor
} from '../types/intentTypes';
import {
  HABIT_ROUTINES,
  HUAMBO_HABIT_ROUTINES,
  HUAMBO_URBAN_ANCHORS,
  REGISTERED_ENTITIES,
  URBAN_ANCHORS,
  anchorToLocation
} from '../data/urbanAnchorsData';
import {
  calculateHaversineDistanceKm,
  HUAMBO_DEFAULT_LAT,
  HUAMBO_DEFAULT_LNG
} from './geohashUtils';
import { costOptimizer } from './costOptimizer';

export interface ProgressiveResolution {
  query: string;
  step: 'STATE_1_REST' | 'STATE_2_INPUT' | 'STATE_3_CLARIFICATION' | 'STATE_4_REGION_CONFIRM' | 'STATE_5_READY';
  plan: OperationalTripPlan | null;
  needsClarification: boolean;
  clarificationQuestion?: string;
  clarificationOptions?: {
    id: string;
    label: string;
    sublabel?: string;
    anchor?: UrbanAnchor;
    entity?: KnownEntity;
  }[];
  regionToConfirm?: UrbanAnchor;
}

export function isNearLuanda(lat: number, lng: number): boolean {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  return calculateHaversineDistanceKm(lat, lng, -8.838, 13.234) <= 85;
}

// Find matched anchor in text query (defaults to local Huambo/regional anchors when passenger is not in Luanda)
export function matchAnchorFromText(
  text: string,
  nearLat: number = HUAMBO_DEFAULT_LAT,
  nearLng: number = HUAMBO_DEFAULT_LNG
): UrbanAnchor | null {
  const norm = text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const inLuanda = isNearLuanda(nearLat, nearLng);

  // Explicit Huambo landmarks always match Huambo regardless of GPS
  if (norm.includes('cidade alta') || norm.includes('huambo')) {
    return HUAMBO_URBAN_ANCHORS.cidade_alta_centro;
  }
  if (norm.includes('albano machado')) {
    return HUAMBO_URBAN_ANCHORS.aeroporto_albano_machado;
  }
  if (norm.includes('alemanha') || norm.includes('chiva')) {
    return HUAMBO_URBAN_ANCHORS.mercado_alemanha;
  }
  if (norm.includes('sao pedro')) {
    return HUAMBO_URBAN_ANCHORS.sao_pedro_huambo;
  }
  if (norm.includes('lossambo') || norm.includes('bailundo')) {
    return HUAMBO_URBAN_ANCHORS.lossambo_huambo;
  }
  if (norm.includes('cacilhas')) {
    return HUAMBO_URBAN_ANCHORS.cacilhas_huambo;
  }
  if (norm.includes('kalundo') || (norm.includes('benfica') && !inLuanda)) {
    return HUAMBO_URBAN_ANCHORS.benfica_huambo;
  }
  if (norm.includes('comandante bula') || norm.includes('liceu')) {
    return HUAMBO_URBAN_ANCHORS.escola_huambo;
  }

  // When passenger is NOT in Luanda (e.g. Huambo), generic terms resolve locally instead of 518 km away
  if (!inLuanda) {
    if (norm.includes('aeroporto')) {
      return HUAMBO_URBAN_ANCHORS.aeroporto_albano_machado;
    }
    if (norm.includes('hospital')) {
      return HUAMBO_URBAN_ANCHORS.hospital_central_huambo;
    }
    if (norm.includes('mercado')) {
      return HUAMBO_URBAN_ANCHORS.mercado_alemanha;
    }
    if (norm.includes('casa') || norm.includes('residencia')) {
      return HUAMBO_URBAN_ANCHORS.cacilhas_huambo;
    }
    if (norm.includes('trabalho') || norm.includes('servico') || norm.includes('escritorio') || norm.includes('centro')) {
      return HUAMBO_URBAN_ANCHORS.trabalho_huambo;
    }
    if (norm.includes('escola') || norm.includes('colegio')) {
      return HUAMBO_URBAN_ANCHORS.escola_huambo;
    }
  }

  if (norm.includes('quilamba') || norm.includes('kilamba')) {
    return URBAN_ANCHORS.mercado_quilamba;
  }
  if (norm.includes('mutamba')) {
    return URBAN_ANCHORS.mutamba;
  }
  if (norm.includes('maria pia') || norm.includes('josina')) {
    return URBAN_ANCHORS.hospital_maria_pia;
  }
  if (norm.includes('girassol') || norm.includes('militar')) {
    return URBAN_ANCHORS.hospital_militar_girassol;
  }
  if (norm.includes('sao francisco') || (norm.includes('escola') && norm.includes('francisco'))) {
    return URBAN_ANCHORS.escola_sao_francisco;
  }
  if (norm.includes('escola portuguesa') || norm.includes('portuguesa')) {
    return URBAN_ANCHORS.escola_portuguesa;
  }
  if (norm.includes('lis') || (norm.includes('escola') && norm.includes('talatona'))) {
    return URBAN_ANCHORS.escola_lis_talatona;
  }
  if (norm.includes('sao paulo') || norm.includes('mercado sao paulo')) {
    return URBAN_ANCHORS.mercado_sao_paulo;
  }
  if (norm.includes('mercado do 30') || norm.includes('mercado 30') || norm.includes('viana 30')) {
    return URBAN_ANCHORS.mercado_30;
  }
  if (norm.includes('pumangol') || norm.includes('bomba')) {
    return URBAN_ANCHORS.bomba_pumangol_talatona;
  }
  if (norm.includes('casa') || norm.includes('residencia') || norm.includes('nova vida')) {
    return URBAN_ANCHORS.casa_novavida;
  }
  if (norm.includes('trabalho') || norm.includes('metropolis') || norm.includes('servico') || norm.includes('escritorio')) {
    return URBAN_ANCHORS.trabalho_talatona;
  }
  if (norm.includes('marginal') || norm.includes('baia')) {
    return URBAN_ANCHORS.marginal_baia;
  }
  if (norm.includes('aeroporto') || norm.includes('fevereiro')) {
    return URBAN_ANCHORS.aeroporto_fevereiro;
  }
  if (norm.includes('kikolo') || norm.includes('quicolo')) {
    return URBAN_ANCHORS.mercado_kikolo;
  }
  if (norm.includes('cacuaco')) {
    return URBAN_ANCHORS.cacuaco_centro;
  }
  if (norm.includes('benfica')) {
    return URBAN_ANCHORS.benfica_mercado;
  }

  return null;
}

// Find matched entity from text query
export function matchEntityFromText(text: string): KnownEntity | null {
  const norm = text.toLowerCase();
  if (norm.includes('filha') || norm.includes('maria')) {
    return REGISTERED_ENTITIES[0]; // Maria
  }
  if (norm.includes('filho') || norm.includes('tiago')) {
    return REGISTERED_ENTITIES[1]; // Tiago
  }
  if (norm.includes('mae') || norm.includes('mãe') || norm.includes('rosa')) {
    return REGISTERED_ENTITIES[2]; // Dona Rosa
  }
  if (norm.includes('encomenda') || norm.includes('pacote') || norm.includes('documento')) {
    return REGISTERED_ENTITIES[3]; // Encomenda
  }
  return null;
}

// Progressive Intent Engine
export function parseProgressiveIntent(
  query: string,
  passengerGps: LuandaLocation,
  pricingConfig: DynamicPricingConfig
): ProgressiveResolution {
  const raw = query.trim();
  if (!raw) {
    return {
      query: '',
      step: 'STATE_1_REST',
      plan: null,
      needsClarification: false
    };
  }

  // Cost Optimization Guard: Local mathematical intent resolution eliminates paid Places & Geocoding APIs
  costOptimizer.recordLocalComputeSaved('geocoding');

  const norm = raw.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const inLuanda = isNearLuanda(passengerGps.lat, passengerGps.lng);
  const entity = matchEntityFromText(norm);
  const anchor = matchAnchorFromText(norm, passengerGps.lat, passengerGps.lng);

  // SCENARIO A: Natural Person Intention (e.g. "Buscar minha filha", "Leva meu filho")
  if (entity) {
    const isPickupAction = norm.includes('busca') || norm.includes('pega') || norm.includes('apanha') || norm.includes('ir buscar');
    const isDeliveryAction = norm.includes('leva') || norm.includes('entrega') || norm.includes('levar');

    const mentionsSpecificSchool =
      norm.includes('francisco') ||
      norm.includes('portuguesa') ||
      norm.includes('lis') ||
      norm.includes('hospital') ||
      norm.includes('liceu');

    const currentGpsAnchor: UrbanAnchor = {
      id: 'anc_passenger_current_gps',
      name: passengerGps.name,
      type: 'PARAGEM_ROTUNDA',
      municipio: passengerGps.neighborhood || 'Huambo',
      bairro: passengerGps.neighborhood || 'GPS Atual',
      popularReference: passengerGps.description || 'Localização atual',
      lat: passengerGps.lat,
      lng: passengerGps.lng,
      radiusMeters: 150,
      isRegionOnly: false
    };

    if (!mentionsSpecificSchool && (entity.relation === 'filha' || entity.relation === 'filho')) {
      const localSchoolAnchor = inLuanda
        ? entity.defaultAnchor || URBAN_ANCHORS.escola_sao_francisco
        : HUAMBO_URBAN_ANCHORS.escola_huambo;
      const altAnchor = inLuanda ? URBAN_ANCHORS.escola_portuguesa : HUAMBO_URBAN_ANCHORS.cidade_alta_centro;

      return {
        query: raw,
        step: 'STATE_3_CLARIFICATION',
        plan: null,
        needsClarification: true,
        clarificationQuestion: `Onde está a ${entity.name.split('(')[0].trim()}?`,
        clarificationOptions: [
          {
            id: 'opt_school',
            label: localSchoolAnchor.name,
            sublabel: 'Escola cadastrada',
            anchor: localSchoolAnchor
          },
          {
            id: 'opt_current_gps',
            label: 'Localização Atual do Passageiro',
            sublabel: passengerGps.name,
            anchor: currentGpsAnchor
          },
          {
            id: 'opt_alt_school',
            label: altAnchor.name,
            sublabel: altAnchor.bairro,
            anchor: altAnchor
          }
        ]
      };
    }

    const defaultSchool = inLuanda ? URBAN_ANCHORS.escola_sao_francisco : HUAMBO_URBAN_ANCHORS.escola_huambo;
    const defaultHome = inLuanda ? URBAN_ANCHORS.casa_novavida : HUAMBO_URBAN_ANCHORS.cacilhas_huambo;

    const pickupAnchor = isPickupAction ? (anchor || defaultSchool) : defaultHome;
    const dropoffAnchor = isPickupAction ? defaultHome : (anchor || defaultSchool);

    const pickupLoc = anchorToLocation(pickupAnchor);
    const dropoffLoc = anchorToLocation(dropoffAnchor);

    const distKm = Number(calculateHaversineDistanceKm(pickupLoc.lat, pickupLoc.lng, dropoffLoc.lat, dropoffLoc.lng).toFixed(1));
    const duration = Math.max(8, Math.round(distKm * 2.8 + 4));

    const calculatedPrice = Math.max(
      pricingConfig.minFareAOA,
      Math.round(
        (pricingConfig.baseFareAOA + distKm * pricingConfig.perKmFareAOA + duration * pricingConfig.perMinuteFareAOA) *
          pricingConfig.dynamicMultiplier
      )
    );

    const plan: OperationalTripPlan = {
      actionType: isPickupAction ? 'BUSCAR_TERCEIRO' : isDeliveryAction ? 'LEVAR_TERCEIRO' : 'ENTREGAR_ENCOMENDA',
      actionTitle: `${isPickupAction ? 'Buscar' : 'Levar'} ${entity.name.split('(')[0].trim()}`,
      entity,
      passengerGpsLocation: passengerGps,
      pickupLocation: pickupLoc,
      dropoffLocation: dropoffLoc,
      isDestinoVivo: false,
      distanceKm: distKm,
      durationMins: duration,
      calculatedPriceAOA: calculatedPrice,
      formulaBreakdown: `${distKm} km x ${pricingConfig.perKmFareAOA} Kz + Base ${pricingConfig.baseFareAOA} Kz`
    };

    return {
      query: raw,
      step: 'STATE_5_READY',
      plan,
      needsClarification: false
    };
  }

  // SCENARIO B: Broad Region / Urban Anchor
  if (anchor) {
    const isRegion = anchor.isRegionOnly;
    const pickupLoc = passengerGps;
    const dropoffLoc = anchorToLocation(anchor);

    const distKm = Number(calculateHaversineDistanceKm(pickupLoc.lat, pickupLoc.lng, dropoffLoc.lat, dropoffLoc.lng).toFixed(1));
    const duration = Math.max(6, Math.round(distKm * 2.6 + 3));

    const calculatedPrice = Math.max(
      pricingConfig.minFareAOA,
      Math.round(
        (pricingConfig.baseFareAOA + distKm * pricingConfig.perKmFareAOA + duration * pricingConfig.perMinuteFareAOA) *
          pricingConfig.dynamicMultiplier
      )
    );

    const plan: OperationalTripPlan = {
      actionType: isRegion ? 'DESTINO_EM_ABERTO' : 'DESLOCACAO_PROPRIA',
      actionTitle: anchor.name,
      entity: null,
      passengerGpsLocation: passengerGps,
      pickupLocation: pickupLoc,
      dropoffLocation: dropoffLoc,
      isDestinoVivo: !!isRegion,
      distanceKm: distKm,
      durationMins: duration,
      calculatedPriceAOA: calculatedPrice,
      formulaBreakdown: `${distKm} km x ${pricingConfig.perKmFareAOA} Kz`
    };

    if (isRegion) {
      return {
        query: raw,
        step: 'STATE_4_REGION_CONFIRM',
        plan,
        needsClarification: false,
        regionToConfirm: anchor
      };
    }

    return {
      query: raw,
      step: 'STATE_5_READY',
      plan,
      needsClarification: false
    };
  }

  // SCENARIO C: Local dynamic destination near passenger GPS (NEVER cross-province fallback)
  const localFallbackAnchor: UrbanAnchor = {
    id: `anc_local_custom_${Date.now()}`,
    name: raw,
    type: 'PARAGEM_ROTUNDA',
    municipio: passengerGps.neighborhood || 'Huambo',
    bairro: raw,
    popularReference: `Destino local: ${raw}`,
    lat: passengerGps.lat + 0.011,
    lng: passengerGps.lng + 0.011,
    radiusMeters: 300,
    isRegionOnly: true
  };
  const pickupLoc = passengerGps;
  const dropoffLoc = anchorToLocation(localFallbackAnchor);
  const distKm = Math.max(
    0.8,
    Number(calculateHaversineDistanceKm(pickupLoc.lat, pickupLoc.lng, dropoffLoc.lat, dropoffLoc.lng).toFixed(1))
  );
  const duration = Math.max(6, Math.round(distKm * 2.6 + 3));
  const calculatedPrice = Math.max(
    pricingConfig.minFareAOA,
    Math.round((pricingConfig.baseFareAOA + distKm * pricingConfig.perKmFareAOA) * pricingConfig.dynamicMultiplier)
  );

  return {
    query: raw,
    step: 'STATE_5_READY',
    plan: {
      actionType: 'DESTINO_EM_ABERTO',
      actionTitle: raw,
      entity: null,
      passengerGpsLocation: passengerGps,
      pickupLocation: pickupLoc,
      dropoffLocation: dropoffLoc,
      isDestinoVivo: true,
      distanceKm: distKm,
      durationMins: duration,
      calculatedPriceAOA: calculatedPrice,
      formulaBreakdown: 'Estimativa local por região'
    },
    needsClarification: false
  };
}

// Habit Routine Suggester (Context Engine)
export function getActiveHabitSuggestion(
  simulatedHour: number = 8,
  dayOfWeek: number = 1,
  passengerGps?: LuandaLocation
): HabitRoutine {
  const routines =
    passengerGps && isNearLuanda(passengerGps.lat, passengerGps.lng)
      ? HABIT_ROUTINES
      : HUAMBO_HABIT_ROUTINES;

  if (simulatedHour >= 6 && simulatedHour < 12) {
    return routines[0];
  }
  if (simulatedHour >= 16 && simulatedHour < 19) {
    return routines[1];
  }
  if (dayOfWeek === 6) {
    return routines[2];
  }
  return routines[3];
}

// Generate Level 2 Multicaixa Reference
export function generateMulticaixaReference(
  tripId: string,
  priceAOA: number,
  driverPhone: string = '+244 923 456 789',
  driverName: string = 'Manuel Sebastião'
): MulticaixaReferenceData {
  const phoneClean = driverPhone.replace(/\D/g, '').slice(-4);
  const tripNum = tripId.replace(/\D/g, '').slice(-5) || '10293';
  const refNum = `${phoneClean}${tripNum}`.padEnd(9, '7');

  return {
    entidade: '00123',
    referencia: `${refNum.slice(0, 3)} ${refNum.slice(3, 6)} ${refNum.slice(6, 9)}`,
    valorAOA: priceAOA,
    expiraEmMinutos: 4320,
    expiraEmHorasGateway: 72,
    driverPhone,
    driverName
  };
}
