import { LuandaLocation } from '../types/architecture';
import {
  DynamicPricingConfig,
  HabitRoutine,
  KnownEntity,
  ManagedUserCredential,
  UrbanAnchor
} from '../types/intentTypes';
import {
  encodeGeohash,
  HUAMBO_DEFAULT_LAT,
  HUAMBO_DEFAULT_LNG
} from '../utils/geohashUtils';

// Âncoras Urbanas Oficiais de Luanda (Marcos de Referência Reais)
export const URBAN_ANCHORS: Record<string, UrbanAnchor> = {
  mercado_quilamba: {
    id: 'anc_mercado_quilamba',
    name: 'Mercado do Quilamba',
    type: 'MERCADO',
    municipio: 'Belas',
    bairro: 'Centralidade do Kilamba',
    popularReference: 'Bloco Q • Zona das Frutas e Frescos',
    lat: -8.995,
    lng: 13.256,
    radiusMeters: 600,
    isRegionOnly: true
  },
  mutamba: {
    id: 'anc_mutamba',
    name: 'Mutamba (Centro)',
    type: 'PARAGEM_ROTUNDA',
    municipio: 'Luanda',
    bairro: 'Ingombota / Mutamba',
    popularReference: 'Largo da Mutamba • Próximo ao BNA e Correios',
    lat: -8.8147,
    lng: 13.2355,
    radiusMeters: 500,
    isRegionOnly: true
  },
  hospital_maria_pia: {
    id: 'anc_hospital_maria_pia',
    name: 'Hospital Maria Pia (Josina Machel)',
    type: 'HOSPITAL',
    municipio: 'Luanda',
    bairro: 'Maianga / Bairro Azul',
    popularReference: 'Portão Principal de Urgências • Av. 1º Congresso',
    lat: -8.8252,
    lng: 13.2338,
    radiusMeters: 200,
    isRegionOnly: false
  },
  hospital_militar_girassol: {
    id: 'anc_hospital_militar_girassol',
    name: 'Hospital Militar / Girassol',
    type: 'HOSPITAL',
    municipio: 'Luanda',
    bairro: 'Maianga',
    popularReference: 'Entrada de Consultas Externas',
    lat: -8.828,
    lng: 13.241,
    radiusMeters: 150,
    isRegionOnly: false
  },
  escola_sao_francisco: {
    id: 'anc_escola_sao_francisco',
    name: 'Colégio São Francisco de Assis',
    type: 'ESCOLA',
    municipio: 'Luanda',
    bairro: 'Maianga',
    popularReference: 'Portão 2 de Alunos • Rua Comandante Gika',
    lat: -8.831,
    lng: 13.232,
    radiusMeters: 100,
    isRegionOnly: false
  },
  escola_portuguesa: {
    id: 'anc_escola_portuguesa',
    name: 'Escola Portuguesa de Luanda',
    type: 'ESCOLA',
    municipio: 'Luanda',
    bairro: 'Alvalade',
    popularReference: 'Entrada B - Secundário',
    lat: -8.841,
    lng: 13.239,
    radiusMeters: 150,
    isRegionOnly: false
  },
  escola_lis_talatona: {
    id: 'anc_escola_lis_talatona',
    name: 'Luanda International School (LIS)',
    type: 'ESCOLA',
    municipio: 'Talatona',
    bairro: 'Talatona Sul',
    popularReference: 'Campus Talatona Sul',
    lat: -8.932,
    lng: 13.175,
    radiusMeters: 200,
    isRegionOnly: false
  },
  mercado_sao_paulo: {
    id: 'anc_mercado_sao_paulo',
    name: 'Mercado de São Paulo',
    type: 'MERCADO',
    municipio: 'Luanda',
    bairro: 'Sambizanga / Rangel',
    popularReference: 'Largo de São Paulo • Próximo à Igreja',
    lat: -8.809,
    lng: 13.255,
    radiusMeters: 450,
    isRegionOnly: true
  },
  mercado_30: {
    id: 'anc_mercado_30',
    name: 'Mercado do 30 (Viana)',
    type: 'MERCADO',
    municipio: 'Viana',
    bairro: 'Viana Centro / KM 30',
    popularReference: 'Entrada da Estrada de Catete',
    lat: -8.905,
    lng: 13.375,
    radiusMeters: 800,
    isRegionOnly: true
  },
  bomba_pumangol_talatona: {
    id: 'anc_bomba_pumangol_talatona',
    name: 'Bomba Pumangol Talatona',
    type: 'BOMBA',
    municipio: 'Talatona',
    bairro: 'Talatona',
    popularReference: 'Ao lado do Centro de Convenções',
    lat: -8.915,
    lng: 13.185,
    radiusMeters: 80,
    isRegionOnly: false
  },
  casa_novavida: {
    id: 'anc_casa_novavida',
    name: 'Casa (Projecto Nova Vida)',
    type: 'CONDOMINIO',
    municipio: 'Kilamba Kiaxi',
    bairro: 'Nova Vida',
    popularReference: 'Rua 12 • Residência',
    lat: -8.882,
    lng: 13.228,
    radiusMeters: 100,
    isRegionOnly: false
  },
  trabalho_talatona: {
    id: 'anc_trabalho_talatona',
    name: 'Trabalho (Edifício Metrópolis)',
    type: 'BANCO',
    municipio: 'Talatona',
    bairro: 'Talatona Centro Financeiro',
    popularReference: '4º Andar • Centro Financeiro',
    lat: -8.9182,
    lng: 13.1802,
    radiusMeters: 100,
    isRegionOnly: false
  },
  marginal_baia: {
    id: 'anc_marginal_baia',
    name: 'Marginal de Luanda (Baía)',
    type: 'PARAGEM_ROTUNDA',
    municipio: 'Luanda',
    bairro: 'Ingombota',
    popularReference: 'Avenida 4 de Fevereiro • Porto de Luanda',
    lat: -8.8095,
    lng: 13.2384,
    radiusMeters: 500,
    isRegionOnly: true
  },
  aeroporto_fevereiro: {
    id: 'anc_aeroporto_fevereiro',
    name: 'Aeroporto 4 de Fevereiro',
    type: 'PARAGEM_ROTUNDA',
    municipio: 'Luanda',
    bairro: 'Maianga',
    popularReference: 'Terminal de Partidas',
    lat: -8.8584,
    lng: 13.2312,
    radiusMeters: 300,
    isRegionOnly: false
  },
  mercado_kikolo: {
    id: 'anc_mercado_kikolo',
    name: 'Mercado do Kikolo (Cacuaco)',
    type: 'MERCADO',
    municipio: 'Cacuaco',
    bairro: 'Kikolo',
    popularReference: 'Rotunda do Kikolo • Estrada de Cacuaco',
    lat: -8.765,
    lng: 13.298,
    radiusMeters: 750,
    isRegionOnly: true
  },
  cacuaco_centro: {
    id: 'anc_cacuaco_centro',
    name: 'Vila de Cacuaco',
    type: 'PARAGEM_ROTUNDA',
    municipio: 'Cacuaco',
    bairro: 'Cacuaco Centro',
    popularReference: 'Desvio da Comarca • Baía de Cacuaco',
    lat: -8.782,
    lng: 13.355,
    radiusMeters: 600,
    isRegionOnly: true
  },
  benfica_mercado: {
    id: 'anc_benfica_mercado',
    name: 'Mercado de Benfica',
    type: 'MERCADO',
    municipio: 'Belas',
    bairro: 'Benfica',
    popularReference: 'Estrada do Samba • Zona do Artesanato',
    lat: -8.956,
    lng: 13.158,
    radiusMeters: 500,
    isRegionOnly: true
  }
};

// Âncoras Urbanas do Huambo (Padrão / Fallback Angola)
export const HUAMBO_URBAN_ANCHORS: Record<string, UrbanAnchor> = {
  cidade_alta_centro: {
    id: 'anc_huambo_cidade_alta',
    name: 'Cidade Alta (Centro do Huambo)',
    type: 'PARAGEM_ROTUNDA',
    municipio: 'Huambo',
    bairro: 'Cidade Alta',
    popularReference: 'Avenida da República • Bairro de Fátima / Cidade Alta',
    lat: -12.7782325,
    lng: 15.7351927,
    radiusMeters: 500,
    isRegionOnly: true
  },
  aeroporto_albano_machado: {
    id: 'anc_huambo_aeroporto',
    name: 'Aeroporto Albano Machado',
    type: 'PARAGEM_ROTUNDA',
    municipio: 'Huambo',
    bairro: 'Aeroporto',
    popularReference: 'Avenida Governador Geral Horácio Rebelo • Huambo',
    lat: -12.8074989,
    lng: 15.7573422,
    radiusMeters: 300,
    isRegionOnly: false
  },
  hospital_central_huambo: {
    id: 'anc_huambo_hospital_central',
    name: 'Hospital Central do Huambo',
    type: 'HOSPITAL',
    municipio: 'Huambo',
    bairro: 'Cidade Baixa',
    popularReference: 'Entrada Principal de Urgências',
    lat: -12.7718,
    lng: 15.7352,
    radiusMeters: 200,
    isRegionOnly: false
  },
  mercado_alemanha: {
    id: 'anc_huambo_mercado_alemanha',
    name: 'Mercado da Alemanha / Chiva',
    type: 'MERCADO',
    municipio: 'Huambo',
    bairro: 'São João / Chiva',
    popularReference: 'Zona Comercial Central do Huambo',
    lat: -12.7824,
    lng: 15.7438,
    radiusMeters: 450,
    isRegionOnly: true
  },
  sao_pedro_huambo: {
    id: 'anc_huambo_sao_pedro',
    name: 'Bairro São Pedro (Huambo)',
    type: 'CONDOMINIO',
    municipio: 'Huambo',
    bairro: 'São Pedro',
    popularReference: 'Rotunda de São Pedro',
    lat: -12.762,
    lng: 15.724,
    radiusMeters: 400,
    isRegionOnly: true
  },
  lossambo_huambo: {
    id: 'anc_huambo_lossambo',
    name: 'Lossambo (Huambo)',
    type: 'PARAGEM_ROTUNDA',
    municipio: 'Huambo',
    bairro: 'Lossambo',
    popularReference: 'Lossambo • Huambo, Angola',
    lat: -12.8443928,
    lng: 15.7637800,
    radiusMeters: 500,
    isRegionOnly: true
  },
  benfica_huambo: {
    id: 'anc_huambo_benfica',
    name: 'Benfica / Kalundo (Huambo)',
    type: 'MERCADO',
    municipio: 'Huambo',
    bairro: 'Benfica',
    popularReference: 'Mercado e Paragem do Benfica',
    lat: -12.793,
    lng: 15.748,
    radiusMeters: 400,
    isRegionOnly: true
  },
  cacilhas_huambo: {
    id: 'anc_huambo_cacilhas',
    name: 'Bairro Cacilhas (Huambo)',
    type: 'CONDOMINIO',
    municipio: 'Huambo',
    bairro: 'Cacilhas',
    popularReference: 'Zona Residencial de Cacilhas',
    lat: -12.7685,
    lng: 15.751,
    radiusMeters: 350,
    isRegionOnly: true
  },
  escola_huambo: {
    id: 'anc_huambo_escola',
    name: 'Liceu Comandante Bula (Huambo)',
    type: 'ESCOLA',
    municipio: 'Huambo',
    bairro: 'Cidade Alta',
    popularReference: 'Portão Principal',
    lat: -12.774,
    lng: 15.736,
    radiusMeters: 150,
    isRegionOnly: false
  },
  trabalho_huambo: {
    id: 'anc_huambo_trabalho',
    name: 'Trabalho (Cidade Alta)',
    type: 'BANCO',
    municipio: 'Huambo',
    bairro: 'Cidade Alta',
    popularReference: 'Centro Administrativo do Huambo',
    lat: -12.7755,
    lng: 15.7385,
    radiusMeters: 150,
    isRegionOnly: false
  }
};

export const HUAMBO_HABIT_ROUTINES: HabitRoutine[] = [
  {
    id: 'hab_huambo_morning_work',
    dayOfWeek: [1, 2, 3, 4, 5],
    timeWindowStart: '06:30',
    timeWindowEnd: '09:30',
    greeting: 'Bom dia.',
    promptText: 'Ir para o trabalho na Cidade Alta?',
    targetAnchor: HUAMBO_URBAN_ANCHORS.trabalho_huambo,
    actionType: 'DESLOCACAO_PROPRIA'
  },
  {
    id: 'hab_huambo_afternoon_school',
    dayOfWeek: [1, 2, 3, 4, 5],
    timeWindowStart: '16:30',
    timeWindowEnd: '18:15',
    greeting: 'Boa tarde.',
    promptText: 'Buscar Maria no Liceu (Cidade Alta)?',
    targetAnchor: HUAMBO_URBAN_ANCHORS.escola_huambo,
    entityName: 'Maria',
    actionType: 'BUSCAR_TERCEIRO'
  },
  {
    id: 'hab_huambo_saturday_market',
    dayOfWeek: [6],
    timeWindowStart: '08:00',
    timeWindowEnd: '13:00',
    greeting: 'Bom sábado.',
    promptText: 'Fazer compras no Mercado da Alemanha?',
    targetAnchor: HUAMBO_URBAN_ANCHORS.mercado_alemanha,
    actionType: 'DESLOCACAO_PROPRIA'
  },
  {
    id: 'hab_huambo_evening_home',
    dayOfWeek: [1, 2, 3, 4, 5],
    timeWindowStart: '18:15',
    timeWindowEnd: '22:00',
    greeting: 'Boa noite.',
    promptText: 'Ir para o Lossambo?',
    targetAnchor: HUAMBO_URBAN_ANCHORS.lossambo_huambo,
    actionType: 'DESLOCACAO_PROPRIA'
  }
];

// Rotinas Habitualizadas (Memória de Hábitos por Dia e Horário)
export const HABIT_ROUTINES: HabitRoutine[] = [
  {
    id: 'hab_morning_work',
    dayOfWeek: [1, 2, 3, 4, 5], // Seg a Sex
    timeWindowStart: '06:30',
    timeWindowEnd: '09:30',
    greeting: 'Bom dia.',
    promptText: 'Vai para o trabalho no Metrópolis?',
    targetAnchor: URBAN_ANCHORS.trabalho_talatona,
    actionType: 'DESLOCACAO_PROPRIA'
  },
  {
    id: 'hab_afternoon_pickup_maria',
    dayOfWeek: [1, 2, 3, 4, 5], // Seg a Sex
    timeWindowStart: '16:30',
    timeWindowEnd: '18:15',
    greeting: 'Boa tarde.',
    promptText: 'Buscar Maria no Colégio São Francisco?',
    targetAnchor: URBAN_ANCHORS.escola_sao_francisco,
    entityName: 'Maria',
    actionType: 'BUSCAR_TERCEIRO'
  },
  {
    id: 'hab_saturday_market',
    dayOfWeek: [6], // Sábado
    timeWindowStart: '08:00',
    timeWindowEnd: '13:00',
    greeting: 'Bom sábado.',
    promptText: 'Fazer compras no Mercado do Quilamba?',
    targetAnchor: URBAN_ANCHORS.mercado_quilamba,
    actionType: 'DESLOCACAO_PROPRIA'
  },
  {
    id: 'hab_evening_home',
    dayOfWeek: [1, 2, 3, 4, 5], // Seg a Sex
    timeWindowStart: '18:15',
    timeWindowEnd: '22:00',
    greeting: 'Boa noite.',
    promptText: 'Regressar a casa no Nova Vida?',
    targetAnchor: URBAN_ANCHORS.casa_novavida,
    actionType: 'DESLOCACAO_PROPRIA'
  }
];

export const REGISTERED_ENTITIES: KnownEntity[] = [
  {
    id: 'ent_maria',
    name: 'Maria (Filha)',
    relation: 'filha',
    defaultAnchor: URBAN_ANCHORS.escola_sao_francisco,
    registeredAnchors: [
      URBAN_ANCHORS.escola_sao_francisco,
      URBAN_ANCHORS.escola_lis_talatona
    ],
    phone: '+244 923 111 222',
    notes: 'Portão 2 de Alunos'
  },
  {
    id: 'ent_tiago',
    name: 'Tiago (Filho)',
    relation: 'filho',
    defaultAnchor: URBAN_ANCHORS.escola_portuguesa,
    registeredAnchors: [
      URBAN_ANCHORS.escola_portuguesa,
      URBAN_ANCHORS.escola_sao_francisco
    ],
    phone: '+244 923 333 444',
    notes: 'Entrada B'
  },
  {
    id: 'ent_mae_rosa',
    name: 'Dona Rosa (Mãe)',
    relation: 'mae',
    defaultAnchor: URBAN_ANCHORS.hospital_militar_girassol,
    phone: '+244 912 555 666',
    notes: 'Consultas externas'
  },
  {
    id: 'ent_encomenda',
    name: 'Encomenda / Pacote',
    relation: 'encomenda',
    defaultAnchor: URBAN_ANCHORS.mercado_quilamba,
    notes: 'Código com remetente'
  }
];

export function anchorToLocation(anchor: UrbanAnchor): LuandaLocation {
  return {
    id: anchor.id,
    name: anchor.name,
    neighborhood: anchor.bairro,
    lat: anchor.lat,
    lng: anchor.lng,
    geohash: encodeGeohash(anchor.lat, anchor.lng, 6),
    description: anchor.popularReference
  };
}

export const DEFAULT_DYNAMIC_PRICING: DynamicPricingConfig = {
  minFareAOA: 500, // Non-hardcoded minimum floor
  baseFareAOA: 400,
  perKmFareAOA: 220,
  perMinuteFareAOA: 20,
  dynamicMultiplier: 1.0
};

export const INITIAL_MANAGED_CREDENTIALS: ManagedUserCredential[] = [
  {
    id: 'drv_manuel_01',
    name: 'Manuel Sebastião',
    role: 'DRIVER',
    pin: '135790',
    phone: '+244 923 456 789',
    status: 'active',
    vehiclePlate: 'LD-42-89-HZ',
    updatedAt: '2026-08-20 10:30'
  },
  {
    id: 'drv_antonio_02',
    name: 'António Kiala',
    role: 'DRIVER',
    pin: '246800',
    phone: '+244 923 888 111',
    status: 'active',
    vehiclePlate: 'LD-19-44-AB',
    updatedAt: '2026-08-20 09:15'
  },
  {
    id: 'drv_esmeralda_03',
    name: 'Esmeralda Luísa',
    role: 'DRIVER',
    pin: '554433',
    phone: '+244 923 777 333',
    status: 'active',
    vehiclePlate: 'LD-77-31-XP',
    updatedAt: '2026-08-19 18:00'
  },
  {
    id: 'adm_kizua_01',
    name: 'Kizua Muanza (Superadmin)',
    role: 'OPS_ADMIN',
    pin: '852456',
    phone: '+244 912 000 001',
    status: 'active',
    updatedAt: '2026-08-20 08:00'
  }
];
