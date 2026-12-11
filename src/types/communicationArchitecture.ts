/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * RIDING.ao - End-to-End Communication Architecture
 * 
 * Defines all communication channels and protocols between:
 * 1. FRONTEND -> BACKEND (Render REST/JSON Gateway)
 * 2. BACKEND -> FIREBASE (Admin SDK / Firestore gRPC)
 * 3. FRONTEND -> FIREBASE (Firestore Realtime Client / Auth SDK)
 */

export type CommunicationVector = 'FRONTEND_TO_BACKEND' | 'BACKEND_TO_FIREBASE' | 'FRONTEND_TO_FIREBASE';

export interface CommunicationContract {
  id: string;
  vector: CommunicationVector;
  name: string;
  protocol: 'HTTPS REST (JSON)' | 'gRPC (Firebase Admin SDK)' | 'WebSocket / Long-Polling (Firestore SDK)' | 'HTTPS Webhook HMAC';
  source: string;
  target: string;
  endpointOrPath: string;
  methodOrEventType: string;
  authMechanism: 'Bearer Token (JWT)' | 'Service Account (GCP/Firebase)' | 'Public / Client Token' | 'HMAC SHA-256';
  payloadSummary: string;
  slaTargetMs: number;
  securityGuarantee: string;
  fallbackBehavior: string;
}

export const COMMUNICATION_CONTRACTS: CommunicationContract[] = [
  // =========================================================================
  // VECTOR 1: FRONTEND -> BACKEND (Render API Gateway)
  // =========================================================================
  {
    id: 'comm-f2b-01',
    vector: 'FRONTEND_TO_BACKEND',
    name: 'Cálculo de Estimativa de Tarifa (Quote)',
    protocol: 'HTTPS REST (JSON)',
    source: 'Frontend (Passageiro Web / Flutter)',
    target: 'Render Gateway (/api/v1/rides/quote)',
    endpointOrPath: '/api/v1/rides/quote',
    methodOrEventType: 'POST',
    authMechanism: 'Public / Client Token',
    payloadSummary: '{ origin: {lat, lng}, destination: {lat, lng}, category, surgeMultiplier }',
    slaTargetMs: 80,
    securityGuarantee: 'Cálculo determinístico com matriz tarifária Luanda e garantia do piso 500 AOA.',
    fallbackBehavior: 'Cálculo local estático via Haversine se rede indisponível.'
  },
  {
    id: 'comm-f2b-02',
    vector: 'FRONTEND_TO_BACKEND',
    name: 'Solicitação e Criação de Corrida',
    protocol: 'HTTPS REST (JSON)',
    source: 'Frontend (Passageiro)',
    target: 'Render Gateway (/api/v1/rides/request)',
    endpointOrPath: '/api/v1/rides/request',
    methodOrEventType: 'POST',
    authMechanism: 'Bearer Token (JWT)',
    payloadSummary: '{ passengerId, origin, destination, quotedPriceAOA, paymentMethod, category }',
    slaTargetMs: 150,
    securityGuarantee: 'Enfileiramento central com chave de idempotência e validação antifraude.',
    fallbackBehavior: 'Retry com backoff exponencial (3 tentativas).'
  },
  {
    id: 'comm-f2b-03',
    vector: 'FRONTEND_TO_BACKEND',
    name: 'Ingestão de Telemetria GPS em Lote',
    protocol: 'HTTPS REST (JSON)',
    source: 'Frontend (Motorista App)',
    target: 'Render Gateway (/api/v1/drivers/telemetry)',
    endpointOrPath: '/api/v1/drivers/telemetry',
    methodOrEventType: 'POST',
    authMechanism: 'Bearer Token (JWT)',
    payloadSummary: '{ driverId, lat, lng, speedKmH, heading, timestamp, status }',
    slaTargetMs: 60,
    securityGuarantee: 'Validação de velocidade física (< 160 km/h) e cálculo de Geohash-7.',
    fallbackBehavior: 'Buffer local no SQLite do app e envio em lote posterior.'
  },
  {
    id: 'comm-f2b-04',
    vector: 'FRONTEND_TO_BACKEND',
    name: 'Criação de Intenção de Pagamento EMIS / Multicaixa',
    protocol: 'HTTPS REST (JSON)',
    source: 'Frontend (Checkout Passageiro)',
    target: 'Render Gateway (/api/v1/payments/intent)',
    endpointOrPath: '/api/v1/payments/intent',
    methodOrEventType: 'POST',
    authMechanism: 'Bearer Token (JWT)',
    payloadSummary: '{ amountAOA, passengerId, rideId, provider: "APPYPAY_GPO" | "APPYPAY_REF" }',
    slaTargetMs: 200,
    securityGuarantee: 'Assinatura criptográfica SHA-256 e gravação imediata na camada transacional ACID.',
    fallbackBehavior: 'Reversão atômica sem débito no usuário.'
  },
  {
    id: 'comm-f2b-05',
    vector: 'FRONTEND_TO_BACKEND',
    name: 'Disparo de Cobrança Push Multicaixa Express (GPO)',
    protocol: 'HTTPS REST (JSON)',
    source: 'Frontend (Checkout Passageiro)',
    target: 'Render Gateway (/api/v1/payments/charge/gpo)',
    endpointOrPath: '/api/v1/payments/charge/gpo',
    methodOrEventType: 'POST',
    authMechanism: 'Bearer Token (JWT)',
    payloadSummary: '{ paymentIntentId, phoneNumber: "+2449...", amountAOA }',
    slaTargetMs: 400,
    securityGuarantee: 'Janela estrita de confirmação de 90 segundos com polling de status.',
    fallbackBehavior: 'Opção de fallback instantâneo para Referência Multicaixa ou Dinheiro.'
  },
  {
    id: 'comm-f2b-06',
    vector: 'FRONTEND_TO_BACKEND',
    name: 'Validação de Quórum Shamir Breakglass',
    protocol: 'HTTPS REST (JSON)',
    source: 'Master Security Console (Frontend)',
    target: 'Render Gateway (/api/v1/master/breakglass/validate)',
    endpointOrPath: '/api/v1/master/breakglass/validate',
    methodOrEventType: 'POST',
    authMechanism: 'Bearer Token (JWT)',
    payloadSummary: '{ shares: [string, string, string], targetOperation }',
    slaTargetMs: 250,
    securityGuarantee: 'Reconstituição criptográfica de segredo 3-de-5 em ambiente de memória isolada.',
    fallbackBehavior: 'Rejeição imediata e bloqueio de IP se quórum inválido.'
  },

  // =========================================================================
  // VECTOR 2: BACKEND -> FIREBASE (Admin SDK / Sovereign Storage)
  // =========================================================================
  {
    id: 'comm-b2f-01',
    vector: 'BACKEND_TO_FIREBASE',
    name: 'Persistência de Ciclo de Vida de Corridas',
    protocol: 'gRPC (Firebase Admin SDK)',
    source: 'Render Backend Cluster',
    target: 'Firestore /rides/{rideId}',
    endpointOrPath: 'firestore.collection("rides").doc(rideId)',
    methodOrEventType: 'set(rideDoc, { merge: true })',
    authMechanism: 'Service Account (GCP/Firebase)',
    payloadSummary: 'Documento completo da corrida, geohash, preço auditado e status da máquina de estados.',
    slaTargetMs: 50,
    securityGuarantee: 'Executado com credencial de Service Account; bypass seguro de regras de cliente com integridade garantida.',
    fallbackBehavior: 'Cache em memória local e retry automático via pool gRPC.'
  },
  {
    id: 'comm-b2f-02',
    vector: 'BACKEND_TO_FIREBASE',
    name: 'Gravação Imutável de Transação Financeira & Ledger',
    protocol: 'gRPC (Firebase Admin SDK)',
    source: 'Render Backend Cluster',
    target: 'Firestore /transactions & /riding_ledger_entries',
    endpointOrPath: 'firestore.collection("transactions").doc(txId)',
    methodOrEventType: 'runTransaction()',
    authMechanism: 'Service Account (GCP/Firebase)',
    payloadSummary: 'Entrada de partida dobrada: Débito passageiro, Crédito 85% motorista, Crédito 15% plataforma.',
    slaTargetMs: 60,
    securityGuarantee: 'Transação atômica ACID. Impossível haver crédito sem débito correspondente.',
    fallbackBehavior: 'Rollback completo e geração de alerta de conciliação.'
  },
  {
    id: 'comm-b2f-03',
    vector: 'BACKEND_TO_FIREBASE',
    name: 'Sincronização de Telemetria e Posicionamento Geográfico',
    protocol: 'gRPC (Firebase Admin SDK)',
    source: 'Render Ingestion Worker',
    target: 'Firestore /driver_locations/{driverId}',
    endpointOrPath: 'firestore.collection("driver_locations").doc(driverId)',
    methodOrEventType: 'set({ lat, lng, speed, heading, updatedAt })',
    authMechanism: 'Service Account (GCP/Firebase)',
    payloadSummary: 'Coordenadas atualizadas para indexação em tempo real e matching geoespacial.',
    slaTargetMs: 40,
    securityGuarantee: 'Purga automática pós-viagem; zero exposição de dados financeiros na coleção de telemetria.',
    fallbackBehavior: 'Descarte de coordenadas defasadas em favor do timestamp mais recente.'
  },
  {
    id: 'comm-b2f-04',
    vector: 'BACKEND_TO_FIREBASE',
    name: 'Heartbeat de Nós de Cluster & Uptime',
    protocol: 'gRPC (Firebase Admin SDK)',
    source: 'Render Backend Instance',
    target: 'Firestore /cluster_nodes/{instanceId}',
    endpointOrPath: 'firestore.collection("cluster_nodes").doc(instanceId)',
    methodOrEventType: 'set({ instanceId, cpu, memory, activeConnections, ping })',
    authMechanism: 'Service Account (GCP/Firebase)',
    payloadSummary: 'Telemetria do nó backend, métricas de concorrência e status de saúde do cluster.',
    slaTargetMs: 30,
    securityGuarantee: 'Isolamento de nós com auto-remoção após 60s de inatividade.',
    fallbackBehavior: 'Ignorado se nó estiver em processo de drenagem/shutdown.'
  },

  // =========================================================================
  // VECTOR 3: FRONTEND -> FIREBASE (Realtime Client SDK & Rules)
  // =========================================================================
  {
    id: 'comm-f2f-01',
    vector: 'FRONTEND_TO_FIREBASE',
    name: 'Assinatura em Tempo Real de Motoristas Online',
    protocol: 'WebSocket / Long-Polling (Firestore SDK)',
    source: 'Frontend (Passageiro Map View)',
    target: 'Firestore /drivers_online',
    endpointOrPath: 'onSnapshot(collection(db, "drivers_online"))',
    methodOrEventType: 'onSnapshot() Stream',
    authMechanism: 'Bearer Token (JWT)',
    payloadSummary: 'Lista reativa de motoristas livres no quadrante de Luanda (Geohash).',
    slaTargetMs: 100,
    securityGuarantee: 'Regra firestore.rules permite leitura apenas de motoristas ativos; sem dados pessoais.',
    fallbackBehavior: 'Reconexão automática com backoff gerenciado pelo Firebase SDK.'
  },
  {
    id: 'comm-f2f-02',
    vector: 'FRONTEND_TO_FIREBASE',
    name: 'Acompanhamento em Tempo Real da Corrida Ativa',
    protocol: 'WebSocket / Long-Polling (Firestore SDK)',
    source: 'Frontend (Passageiro & Motorista)',
    target: 'Firestore /rides/{rideId}',
    endpointOrPath: 'onSnapshot(doc(db, "rides", rideId))',
    methodOrEventType: 'onSnapshot() Stream',
    authMechanism: 'Bearer Token (JWT)',
    payloadSummary: 'Atualizações de status (ACCEPTED, ARRIVED, IN_PROGRESS, COMPLETED) e localização do motorista.',
    slaTargetMs: 80,
    securityGuarantee: 'firestore.rules restringe leitura unicamente ao passageiro titular e ao motorista atribuído.',
    fallbackBehavior: 'Polling periódico a cada 3s via Gateway Render (/api/v1/rides/:id/status).'
  },
  {
    id: 'comm-f2f-03',
    vector: 'FRONTEND_TO_FIREBASE',
    name: 'Consulta Pública de Tarifas e Âncoras Geográficas',
    protocol: 'WebSocket / Long-Polling (Firestore SDK)',
    source: 'Frontend (Público / Não Autenticado)',
    target: 'Firestore /public_tariffs & /locations',
    endpointOrPath: 'getDocs(collection(db, "public_tariffs"))',
    methodOrEventType: 'getDocs() Read-Heavy',
    authMechanism: 'Public / Client Token',
    payloadSummary: 'Matriz oficial de tarifas em Kwanza e paragens de Luanda.',
    slaTargetMs: 60,
    securityGuarantee: 'Leitura pública irrestrita (allow read: if true); Escrita 100% bloqueada a clientes.',
    fallbackBehavior: 'Carregamento instantâneo a partir do bundle local / cache CDN.'
  },
  {
    id: 'comm-f2f-04',
    vector: 'FRONTEND_TO_FIREBASE',
    name: 'Autenticação & Emissão de Sessão Soberana',
    protocol: 'WebSocket / Long-Polling (Firestore SDK)',
    source: 'Frontend (Login Screen)',
    target: 'Firebase Auth (Identity Platform)',
    endpointOrPath: 'signInWithCustomToken() / signInWithPhoneNumber()',
    methodOrEventType: 'Auth Handshake',
    authMechanism: 'Bearer Token (JWT)',
    payloadSummary: 'Verificação OTP SMS para números de Angola (+244) e emissão de ID Token com custom claims (roles).',
    slaTargetMs: 300,
    securityGuarantee: 'Tokens JWT assinados com expiração de 1 hora e refresh automático.',
    fallbackBehavior: 'Bloqueio de acesso a recursos protegidos.'
  }
];

export interface CommunicationProbeResult {
  probeId: string;
  timestamp: string;
  step1_frontendToBackend: {
    endpoint: string;
    method: string;
    status: number;
    latencyMs: number;
    requestId: string;
    verified: boolean;
  };
  step2_backendToFirebase: {
    collection: string;
    docId: string;
    operation: string;
    latencyMs: number;
    serviceAccountAuth: boolean;
    verified: boolean;
  };
  step3_firebaseToFrontend: {
    realtimeChannel: string;
    snapshotReceived: boolean;
    latencyMs: number;
    verified: boolean;
  };
  totalRoundtripLatencyMs: number;
  overallStatus: 'OPTIMAL' | 'DEGRADED' | 'FAILED';
}
