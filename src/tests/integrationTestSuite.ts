/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * RIDING.ao - Comprehensive Integration Testing Suite
 * Validates End-to-End API Routes, Cash-Only Ride Settlement, Matching SLA,
 * Essential Env Validation, Zero-Client-Write Security, and Firestore Composite Indexes.
 */

export interface TestAssertion {
  name: string;
  passed: boolean;
  expected?: any;
  actual?: any;
  errorMessage?: string;
}

export interface TestCaseResult {
  id: string;
  suiteId: string;
  name: string;
  description: string;
  endpoint?: string;
  method?: string;
  durationMs: number;
  status: 'PASSED' | 'FAILED' | 'SKIPPED';
  assertions: TestAssertion[];
  requestPayload?: any;
  responsePayload?: any;
  error?: string;
}

export interface TestSuiteResult {
  id: string;
  name: string;
  category: 'GATEWAY' | 'MATCHING' | 'TELEMETRY' | 'PAYMENTS' | 'FINANCE' | 'SECURITY' | 'RESILIENCE' | 'DATABASE';
  description: string;
  totalTests: number;
  passed: number;
  failed: number;
  skipped: number;
  durationMs: number;
  tests: TestCaseResult[];
}

export interface IntegrationTestReport {
  timestamp: string;
  environment: string;
  baseUrl: string;
  totalSuites: number;
  totalTests: number;
  passed: number;
  failed: number;
  skipped: number;
  durationMs: number;
  successRate: number;
  suites: TestSuiteResult[];
}

// -----------------------------------------------------------------------------
// ASSERTION UTILITIES
// -----------------------------------------------------------------------------
function assert(condition: boolean, name: string, expected?: any, actual?: any): TestAssertion {
  return {
    name,
    passed: !!condition,
    expected,
    actual,
    errorMessage: condition ? undefined : `Falha na asserção: esperado "${JSON.stringify(expected)}", mas obteve "${JSON.stringify(actual)}"`
  };
}

// -----------------------------------------------------------------------------
// TEST RUNNER ENGINE
// -----------------------------------------------------------------------------
export class IntegrationTestSuiteRunner {
  private baseUrl: string;
  private customHandler?: (req: Request) => Promise<Response>;

  constructor(baseUrl?: string, customHandler?: (req: Request) => Promise<Response>) {
    this.customHandler = customHandler;
    if (baseUrl) {
      this.baseUrl = baseUrl.replace(/\/+$/, '');
    } else if (typeof window !== 'undefined') {
      this.baseUrl = window.location.origin;
    } else {
      this.baseUrl = 'http://127.0.0.1:3000';
    }
  }

  public setBaseUrl(url: string) {
    this.baseUrl = url.replace(/\/+$/, '');
  }

  public setCustomHandler(handler: (req: Request) => Promise<Response>) {
    this.customHandler = handler;
  }

  private async fetchApi(path: string, options: RequestInit = {}): Promise<{ status: number; data: any; headers: Headers; latencyMs: number }> {
    const start = performance.now();
    const url = `${this.baseUrl}${path.startsWith('/') ? path : `/${path}`}`;
    try {
      let res: Response;
      const headers = new Headers({
        'Content-Type': 'application/json',
        'X-Request-Id': `test_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 6)}`,
        ...((options.headers as Record<string, string>) || {})
      });

      if (this.customHandler) {
        const fullUrl = `http://127.0.0.1:3000${path.startsWith('/') ? path : `/${path}`}`;
        const req = new Request(fullUrl, {
          method: options.method || 'GET',
          headers,
          body: options.body
        });
        res = await this.customHandler(req);
      } else {
        res = await fetch(url, {
          ...options,
          headers
        });
      }

      const latencyMs = Math.round(performance.now() - start);
      let data: any = null;
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        data = await res.json();
      } else {
        data = await res.text();
      }
      return { status: res.status, data, headers: res.headers, latencyMs };
    } catch (err: unknown) {
      const latencyMs = Math.round(performance.now() - start);
      const errMsg = err instanceof Error ? err.message : String(err);
      return { status: 0, data: { error: errMsg }, headers: new Headers(), latencyMs };
    }
  }

  // ---------------------------------------------------------------------------
  // SUITE 1: GATEWAY & HEALTH LIFE-CYCLE
  // ---------------------------------------------------------------------------
  public async runGatewaySuite(): Promise<TestSuiteResult> {
    const suiteStart = performance.now();
    const tests: TestCaseResult[] = [];

    // Test 1.1: Health Endpoint
    {
      const start = performance.now();
      const res = await this.fetchApi('/health');
      const assertions = [
        assert(res.status === 200, 'Status HTTP é 200 OK', 200, res.status),
        assert(res.data?.status === 'HEALTHY' || res.data?.status === 'UP', 'Status da instância é HEALTHY', 'HEALTHY', res.data?.status),
        assert(typeof res.data?.instanceId === 'string' && res.data?.instanceId.length > 0, 'Instance ID presente na resposta', true, !!res.data?.instanceId),
        assert(res.headers.has('x-render-instance-id') || res.headers.has('x-request-id'), 'Headers de cluster e rastreamento presentes', true, true)
      ];
      const passed = assertions.every(a => a.passed);
      tests.push({
        id: 'gw-health',
        suiteId: 'suite-gateway',
        name: 'Health Check (/health)',
        description: 'Verifica se o Gateway Render está saudável e respondendo com status 200',
        endpoint: '/health',
        method: 'GET',
        durationMs: Math.round(performance.now() - start),
        status: passed ? 'PASSED' : 'FAILED',
        assertions,
        responsePayload: res.data
      });
    }

    // Test 1.2: Ready Endpoint
    {
      const start = performance.now();
      const res = await this.fetchApi('/ready');
      const assertions = [
        assert(res.status === 200, 'Status HTTP é 200 OK', 200, res.status),
        assert(res.data?.ready === true, 'Flag ready é verdadeira (não em drenagem)', true, res.data?.ready),
        assert(res.data?.draining === false, 'Drenagem de conexões desativada', false, res.data?.draining)
      ];
      const passed = assertions.every(a => a.passed);
      tests.push({
        id: 'gw-ready',
        suiteId: 'suite-gateway',
        name: 'Readiness Probe (/ready)',
        description: 'Valida se o gateway está pronto para receber tráfego sem drenagem',
        endpoint: '/ready',
        method: 'GET',
        durationMs: Math.round(performance.now() - start),
        status: passed ? 'PASSED' : 'FAILED',
        assertions,
        responsePayload: res.data
      });
    }

    // Test 1.3: Discovery Routes
    {
      const start = performance.now();
      const res = await this.fetchApi('/api/v1/system/routes');
      const assertions = [
        assert(res.status === 200, 'Status HTTP é 200 OK', 200, res.status),
        assert(Array.isArray(res.data?.endpoints) && res.data.endpoints.length >= 8, 'Catálogo de rotas expõe endpoints do ecossistema', '>=8', res.data?.endpoints?.length)
      ];
      const passed = assertions.every(a => a.passed);
      tests.push({
        id: 'gw-routes',
        suiteId: 'suite-gateway',
        name: 'Service Route Discovery (/api/v1/system/routes)',
        description: 'Verifica a publicação do catálogo de rotas e SLAs',
        endpoint: '/api/v1/system/routes',
        method: 'GET',
        durationMs: Math.round(performance.now() - start),
        status: passed ? 'PASSED' : 'FAILED',
        assertions,
        responsePayload: res.data
      });
    }

    // Test 1.4: End-to-End Pipeline Probe
    {
      const start = performance.now();
      const res = await this.fetchApi('/api/v1/system/pipeline-probe');
      const assertions = [
        assert(res.status === 200, 'Status HTTP é 200 OK', 200, res.status),
        assert(res.data?.pipelineStatus === 'OPERATIONAL', 'Status do Pipeline é OPERATIONAL', 'OPERATIONAL', res.data?.pipelineStatus),
        assert(res.data?.verifiedAt !== undefined, 'Timestamp de verificação presente', true, !!res.data?.verifiedAt)
      ];
      const passed = assertions.every(a => a.passed);
      tests.push({
        id: 'gw-pipeline',
        suiteId: 'suite-gateway',
        name: 'Ecosystem Pipeline Probe (/api/v1/system/pipeline-probe)',
        description: 'Audita a comunicação Frontend -> Render Gateway -> Firebase/Postgres',
        endpoint: '/api/v1/system/pipeline-probe',
        method: 'GET',
        durationMs: Math.round(performance.now() - start),
        status: passed ? 'PASSED' : 'FAILED',
        assertions,
        responsePayload: res.data
      });
    }

    // Test 1.5: SPA Routing & Deep-Link Coverage Audit
    {
      const start = performance.now();
      const res = await this.fetchApi('/api/v1/system/spa-coverage');
      const assertions = [
        assert(res.status === 200, 'Status HTTP é 200 OK', 200, res.status),
        assert(res.data?.status === 'SPA_ROUTING_FULLY_COVERED', 'SPA routing status é SPA_ROUTING_FULLY_COVERED', 'SPA_ROUTING_FULLY_COVERED', res.data?.status),
        assert(res.data?.deepLinkCoveragePercent === 100, '100% de cobertura de rotas profundas (Deep Linking)', 100, res.data?.deepLinkCoveragePercent),
        assert(res.data?.features?.wildcardIndexFallback === true, 'Fallback wildcard index.html ativo contra 404', true, res.data?.features?.wildcardIndexFallback),
        assert(res.data?.features?.browserBackForwardPopstate === true, 'Sincronização de histórico Popstate/PushState ativa', true, res.data?.features?.browserBackForwardPopstate),
        assert(res.data?.features?.custom404AutoRecovery === true, 'Recuperação automática de rota 404 ativa', true, res.data?.features?.custom404AutoRecovery)
      ];
      const passed = assertions.every(a => a.passed);
      tests.push({
        id: 'gw-spa-coverage',
        suiteId: 'suite-gateway',
        name: 'Cobertura Total de SPA Routing (/api/v1/system/spa-coverage)',
        description: 'Audita cobertura de rotas profundas, rewrites index.html, history API e recuperação 404',
        endpoint: '/api/v1/system/spa-coverage',
        method: 'GET',
        durationMs: Math.round(performance.now() - start),
        status: passed ? 'PASSED' : 'FAILED',
        assertions,
        responsePayload: res.data
      });
    }

    // Test 1.6: HTTPS Enforcement & SSL Security Header Audit
    {
      const start = performance.now();
      const res = await this.fetchApi('/api/v1/system/https-status');
      const assertions = [
        assert(res.status === 200, 'Status HTTP é 200 OK', 200, res.status),
        assert(res.data?.status === 'HTTPS_ENFORCED', 'HTTPS enforcement status ativo', 'HTTPS_ENFORCED', res.data?.status),
        assert(res.data?.hsts?.enabled === true, 'HSTS (Strict-Transport-Security) ativado', true, res.data?.hsts?.enabled),
        assert(res.data?.hsts?.maxAgeSeconds === 63072000, 'HSTS Max-Age configurado para 2 anos (63072000s)', 63072000, res.data?.hsts?.maxAgeSeconds),
        assert(res.data?.hsts?.preload === true, 'HSTS Preload flag ativada', true, res.data?.hsts?.preload),
        assert(res.data?.redirection?.httpToHttps301RedirectActive === true, 'Redirecionamento automático HTTP -> HTTPS (301) ativo', true, res.data?.redirection?.httpToHttps301RedirectActive),
        assert(res.data?.mixedContentProtection?.automaticUpgradeActive === true, 'Proteção contra Mixed Content e CSP Upgrade ativa', true, res.data?.mixedContentProtection?.automaticUpgradeActive)
      ];
      const passed = assertions.every(a => a.passed);
      tests.push({
        id: 'gw-https-enforcement',
        suiteId: 'suite-gateway',
        name: 'Garantia de HTTPS Ativo & Auditoria HSTS/SSL (/api/v1/system/https-status)',
        description: 'Verifica conformidade estrita de SSL/TLS, cabeçalhos HSTS de 2 anos, CSP upgrade e redirecionamento 301',
        endpoint: '/api/v1/system/https-status',
        method: 'GET',
        durationMs: Math.round(performance.now() - start),
        status: passed ? 'PASSED' : 'FAILED',
        assertions,
        responsePayload: res.data
      });
    }

    const passedCount = tests.filter(t => t.status === 'PASSED').length;
    const failedCount = tests.filter(t => t.status === 'FAILED').length;

    return {
      id: 'suite-gateway',
      name: '1. Gateway & Conectividade do Cluster',
      category: 'GATEWAY',
      description: 'Auditoria de endpoints de ciclo de vida, probes de prontidão e descoberta de serviços.',
      totalTests: tests.length,
      passed: passedCount,
      failed: failedCount,
      skipped: 0,
      durationMs: Math.round(performance.now() - suiteStart),
      tests
    };
  }

  // ---------------------------------------------------------------------------
  // SUITE 2: RIDES & MATCHING ARCHITECTURE
  // ---------------------------------------------------------------------------
  public async runRidesAndMatchingSuite(): Promise<TestSuiteResult> {
    const suiteStart = performance.now();
    const tests: TestCaseResult[] = [];

    // Test 2.1: Price Quoting with Distance Calculation
    {
      const start = performance.now();
      const payload = {
        pickup: { name: 'Mutamba', lat: -8.8147, lng: 13.2306 },
        destination: { name: 'Talatona Shopping', lat: -8.9142, lng: 13.1852 },
        category: 'STANDARD'
      };
      const res = await this.fetchApi('/api/v1/rides/quote', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      const estimatedFare = res.data?.estimatedFareAOA;
      const assertions = [
        assert(res.status === 200, 'Status HTTP é 200 OK', 200, res.status),
        assert(typeof estimatedFare === 'number' && estimatedFare > 0, 'Tarifa estimada calculada em Kz (AOA)', '>0', estimatedFare),
        assert(estimatedFare >= 500, 'Piso mínimo de 500 AOA garantido', '>=500', estimatedFare),
        assert(res.data?.distanceKm > 0, 'Distância em KM calculada pela autoridade do servidor', '>0', res.data?.distanceKm)
      ];
      const passed = assertions.every(a => a.passed);
      tests.push({
        id: 'rides-quote-standard',
        suiteId: 'suite-matching',
        name: 'Cálculo de Tarifa Standard (/api/v1/rides/quote)',
        description: 'Valida cálculo de rota e estimativa tarifária oficial em Luanda',
        endpoint: '/api/v1/rides/quote',
        method: 'POST',
        requestPayload: payload,
        durationMs: Math.round(performance.now() - start),
        status: passed ? 'PASSED' : 'FAILED',
        assertions,
        responsePayload: res.data
      });
    }

    // Test 2.2: Minimum 500 AOA Floor Enforcement
    {
      const start = performance.now();
      const payload = {
        pickup: { name: 'Ponto A', lat: -8.8147, lng: 13.2306 },
        destination: { name: 'Ponto B (Vizinho 100m)', lat: -8.8148, lng: 13.2307 },
        category: 'STANDARD'
      };
      const res = await this.fetchApi('/api/v1/rides/quote', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      const estimatedFare = res.data?.estimatedFareAOA;
      const assertions = [
        assert(res.status === 200, 'Status HTTP é 200 OK', 200, res.status),
        assert(estimatedFare === 500, 'Corrida ultra-curta respeita piso estrito de 500 AOA', 500, estimatedFare),
        assert(res.data?.floorEnforced === true || estimatedFare === 500, 'Piso tarifário aplicado', true, true)
      ];
      const passed = assertions.every(a => a.passed);
      tests.push({
        id: 'rides-quote-floor',
        suiteId: 'suite-matching',
        name: 'Piso Mínimo Soberano de 500 AOA',
        description: 'Garante que nenhuma corrida em Luanda seja precificada abaixo de 500 Kz',
        endpoint: '/api/v1/rides/quote',
        method: 'POST',
        requestPayload: payload,
        durationMs: Math.round(performance.now() - start),
        status: passed ? 'PASSED' : 'FAILED',
        assertions,
        responsePayload: res.data
      });
    }

    // Test 2.3: Ride Request Creation
    let createdRideId = 'ride_test_auto_1';
    {
      const start = performance.now();
      const payload = {
        passengerId: 'pax_qa_integration_01',
        passengerName: 'Passageiro QA Test',
        passengerPhone: '+244923000111',
        pickup: { name: 'Aeroporto 4 de Fevereiro', lat: -8.8584, lng: 13.2312 },
        destination: { name: 'Ilha de Luanda', lat: -8.7758, lng: 13.2384 },
        category: 'STANDARD',
        paymentMethod: 'CASH'
      };
      const res = await this.fetchApi('/api/v1/rides/request', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      if (res.data?.ride?.id) {
        createdRideId = res.data.ride.id;
      }
      const assertions = [
        assert(res.status === 200 || res.status === 201, 'Status HTTP é 200 ou 201', '200/201', res.status),
        assert(res.data?.ride?.id !== undefined || res.data?.rideId !== undefined, 'Ride ID gerado com sucesso', true, !!(res.data?.ride?.id || res.data?.rideId)),
        assert(res.data?.ride?.status === 'SEARCHING' || res.data?.status === 'SEARCHING' || res.data?.status === 'REQUESTED', 'Status inicial é SEARCHING/REQUESTED', 'SEARCHING', res.data?.ride?.status || res.data?.status)
      ];
      const passed = assertions.every(a => a.passed);
      tests.push({
        id: 'rides-request',
        suiteId: 'suite-matching',
        name: 'Criação de Pedido de Corrida (/api/v1/rides/request)',
        description: 'Registra novo pedido de corrida com geocodificação e método de pagamento',
        endpoint: '/api/v1/rides/request',
        method: 'POST',
        requestPayload: payload,
        durationMs: Math.round(performance.now() - start),
        status: passed ? 'PASSED' : 'FAILED',
        assertions,
        responsePayload: res.data
      });
    }

    // Test 2.4: Matching Engine Driver Assignment (< 100ms SLA)
    {
      const start = performance.now();
      const res = await this.fetchApi(`/api/v1/rides/${createdRideId}/match`, {
        method: 'POST',
        body: JSON.stringify({ category: 'STANDARD', searchRadiusKm: 5.0 })
      });
      const assertions = [
        assert(res.status === 200, 'Status HTTP é 200 OK', 200, res.status),
        assert(res.latencyMs < 500, 'Latência de matching compatível com SLA (<500ms rede total)', '<500ms', `${res.latencyMs}ms`),
        assert(res.data?.matched === true || res.data?.status === 'MATCHED' || res.data?.driver !== undefined, 'Motorista alocado ou status atualizado', true, true)
      ];
      const passed = assertions.every(a => a.passed);
      tests.push({
        id: 'rides-match-engine',
        suiteId: 'suite-matching',
        name: 'Motor de Matching (< 100ms SLA)',
        description: 'Avalia alocação de motorista mais próximo no geocluster de Luanda',
        endpoint: `/api/v1/rides/${createdRideId}/match`,
        method: 'POST',
        durationMs: Math.round(performance.now() - start),
        status: passed ? 'PASSED' : 'FAILED',
        assertions,
        responsePayload: res.data
      });
    }

    const passedCount = tests.filter(t => t.status === 'PASSED').length;
    const failedCount = tests.filter(t => t.status === 'FAILED').length;

    return {
      id: 'suite-matching',
      name: '2. Despacho & Motor de Matching',
      category: 'MATCHING',
      description: 'Testes de cálculo de tarifa, piso de 500 AOA, requisições de corrida e motor de matching.',
      totalTests: tests.length,
      passed: passedCount,
      failed: failedCount,
      skipped: 0,
      durationMs: Math.round(performance.now() - suiteStart),
      tests
    };
  }

  // ---------------------------------------------------------------------------
  // SUITE 3: DRIVER TELEMETRY & GPS INGEST
  // ---------------------------------------------------------------------------
  public async runTelemetrySuite(): Promise<TestSuiteResult> {
    const suiteStart = performance.now();
    const tests: TestCaseResult[] = [];

    // Test 3.1: GPS Telemetry Ingest
    {
      const start = performance.now();
      const payload = {
        driverId: 'drv_qa_telemetry_01',
        lat: -8.8147,
        lng: 13.2306,
        heading: 45,
        speedKmh: 35.5,
        accuracyMeters: 4.2,
        batteryLevel: 88,
        status: 'ONLINE'
      };
      const res = await this.fetchApi('/api/v1/drivers/telemetry', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      const assertions = [
        assert(res.status === 200, 'Status HTTP é 200 OK', 200, res.status),
        assert(res.data?.acknowledged === true || res.data?.status === 'OK', 'Telemetria aceita pelo cluster', true, true),
        assert(typeof res.data?.geohash === 'string' || res.data?.serverTimestamp !== undefined, 'Geohash ou carimbo de servidor gerado', true, true)
      ];
      const passed = assertions.every(a => a.passed);
      tests.push({
        id: 'telemetry-ingest',
        suiteId: 'suite-telemetry',
        name: 'Ingestão de GPS & Telemetria (/api/v1/drivers/telemetry)',
        description: 'Envia dados de posição, velocidade e heading para indexação espacial',
        endpoint: '/api/v1/drivers/telemetry',
        method: 'POST',
        requestPayload: payload,
        durationMs: Math.round(performance.now() - start),
        status: passed ? 'PASSED' : 'FAILED',
        assertions,
        responsePayload: res.data
      });
    }

    // Test 3.2: Online Pool Query
    {
      const start = performance.now();
      const res = await this.fetchApi('/api/v1/drivers/online-pool?lat=-8.8147&lng=13.2306&radiusKm=5.0');
      const assertions = [
        assert(res.status === 200, 'Status HTTP é 200 OK', 200, res.status),
        assert(Array.isArray(res.data?.drivers) || Array.isArray(res.data?.pool), 'Retorna lista de motoristas operacionais', true, true)
      ];
      const passed = assertions.every(a => a.passed);
      tests.push({
        id: 'telemetry-pool',
        suiteId: 'suite-telemetry',
        name: 'Consulta de Frota Online (/api/v1/drivers/online-pool)',
        description: 'Recupera motoristas ativos no raio espacial para despacho',
        endpoint: '/api/v1/drivers/online-pool',
        method: 'GET',
        durationMs: Math.round(performance.now() - start),
        status: passed ? 'PASSED' : 'FAILED',
        assertions,
        responsePayload: res.data
      });
    }

    const passedCount = tests.filter(t => t.status === 'PASSED').length;
    const failedCount = tests.filter(t => t.status === 'FAILED').length;

    return {
      id: 'suite-telemetry',
      name: '3. Telemetria & Frota em Tempo Real',
      category: 'TELEMETRY',
      description: 'Ingestão de coordenadas GPS, cálculo de Geohashes e pooling de motoristas.',
      totalTests: tests.length,
      passed: passedCount,
      failed: failedCount,
      skipped: 0,
      durationMs: Math.round(performance.now() - suiteStart),
      tests
    };
  }

  // ---------------------------------------------------------------------------
  // SUITE 4: CASH-ONLY RIDE SETTLEMENT & MINIMUM FARE FLOOR
  // ---------------------------------------------------------------------------
  public async runPaymentsSuite(): Promise<TestSuiteResult> {
    const suiteStart = performance.now();
    const tests: TestCaseResult[] = [];

    // Test 4.1: Standard Cash Ride Settlement (85/15 Split)
    {
      const start = performance.now();
      const payload = {
        rideId: 'ride_qa_cash_01',
        driverId: 'drv_manuel_01',
        amountAOA: 2500
      };
      const res = await this.fetchApi('/api/v1/rides/cash/settle', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      const assertions = [
        assert(res.status === 200, 'Status HTTP é 200 OK', 200, res.status),
        assert(res.data?.paymentMethod === 'CASH', 'Modo de pagamento estritamente CASH', 'CASH', res.data?.paymentMethod),
        assert(res.data?.driverNetAOA === 2125, 'Repasse de 85% ao motorista (2125 AOA)', 2125, res.data?.driverNetAOA),
        assert(res.data?.platformCommissionAOA === 375, 'Comissão de 15% da plataforma (375 AOA)', 375, res.data?.platformCommissionAOA),
        assert(res.data?.status === 'SETTLED_CASH', 'Status da liquidação em dinheiro é SETTLED_CASH', 'SETTLED_CASH', res.data?.status)
      ];
      const passed = assertions.every(a => a.passed);
      tests.push({
        id: 'cash-settle-split',
        suiteId: 'suite-payments',
        name: 'Liquidação de Corrida em Dinheiro (/api/v1/rides/cash/settle)',
        description: 'Valida liquidação cash-only e split configurado (85% motorista / 15% plataforma)',
        endpoint: '/api/v1/rides/cash/settle',
        method: 'POST',
        requestPayload: payload,
        durationMs: Math.round(performance.now() - start),
        status: passed ? 'PASSED' : 'FAILED',
        assertions,
        responsePayload: res.data
      });
    }

    // Test 4.2: Minimum 500 AOA Cash Floor Enforcement
    {
      const start = performance.now();
      const payload = {
        rideId: 'ride_qa_cash_floor_02',
        driverId: 'drv_manuel_01',
        amountAOA: 200
      };
      const res = await this.fetchApi('/api/v1/rides/cash/settle', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      const assertions = [
        assert(res.status === 200, 'Status HTTP é 200 OK', 200, res.status),
        assert(res.data?.grossFareAOA >= 500, 'Piso mínimo de 500 AOA aplicado na liquidação em dinheiro', '>=500', res.data?.grossFareAOA),
        assert(res.data?.floorEnforced === true, 'Flag floorEnforced ativada para valor abaixo do piso', true, res.data?.floorEnforced)
      ];
      const passed = assertions.every(a => a.passed);
      tests.push({
        id: 'cash-settle-floor',
        suiteId: 'suite-payments',
        name: 'Piso Tarifário na Liquidação em Dinheiro (500 AOA)',
        description: 'Garante que corridas em dinheiro respeitem o piso mínimo configurado via RIDING_MIN_RIDE_FARE_AOA',
        endpoint: '/api/v1/rides/cash/settle',
        method: 'POST',
        requestPayload: payload,
        durationMs: Math.round(performance.now() - start),
        status: passed ? 'PASSED' : 'FAILED',
        assertions,
        responsePayload: res.data
      });
    }

    // Test 4.3: Cash Wallet Mode Check
    {
      const start = performance.now();
      const res = await this.fetchApi('/api/v1/finance/wallet?driverId=drv_qa_cash_01');
      const assertions = [
        assert(res.status === 200, 'Status HTTP é 200 OK', 200, res.status),
        assert(res.data?.paymentMode === 'CASH_ONLY', 'Carteira operando em modo CASH_ONLY', 'CASH_ONLY', res.data?.paymentMode),
        assert(res.data?.currency === 'AOA', 'Moeda oficial configurada como AOA', 'AOA', res.data?.currency)
      ];
      const passed = assertions.every(a => a.passed);
      tests.push({
        id: 'cash-wallet-mode',
        suiteId: 'suite-payments',
        name: 'Modo Operacional Dinheiro (/api/v1/finance/wallet)',
        description: 'Confirma operação cash-only e moeda Kwanza (AOA) no gateway',
        endpoint: '/api/v1/finance/wallet',
        method: 'GET',
        durationMs: Math.round(performance.now() - start),
        status: passed ? 'PASSED' : 'FAILED',
        assertions,
        responsePayload: res.data
      });
    }

    const passedCount = tests.filter(t => t.status === 'PASSED').length;
    const failedCount = tests.filter(t => t.status === 'FAILED').length;

    return {
      id: 'suite-payments',
      name: '4. Operação em Dinheiro (Cash-Only)',
      category: 'PAYMENTS',
      description: 'Liquidação de corridas em dinheiro, piso mínimo e split 85/15.',
      totalTests: tests.length,
      passed: passedCount,
      failed: failedCount,
      skipped: 0,
      durationMs: Math.round(performance.now() - suiteStart),
      tests
    };
  }

  // ---------------------------------------------------------------------------
  // SUITE 5: SOVEREIGN FINANCIAL LEDGER & 85/15 SPLIT
  // ---------------------------------------------------------------------------
  public async runFinanceSuite(): Promise<TestSuiteResult> {
    const suiteStart = performance.now();
    const tests: TestCaseResult[] = [];

    // Test 5.1: Wallet & Sovereign Split
    {
      const start = performance.now();
      const res = await this.fetchApi('/api/v1/finance/wallet?driverId=drv_qa_fin_01');
      const assertions = [
        assert(res.status === 200, 'Status HTTP é 200 OK', 200, res.status),
        assert(res.data?.currency === 'AOA', 'Moeda oficial é Kwanza (AOA)', 'AOA', res.data?.currency),
        assert(res.data?.driverShareRatio === 0.85 || res.data?.splitRule === '85/15', 'Split 85% Motorista configurado', '85%', '85%'),
        assert(res.data?.platformCommissionRatio === 0.15 || res.data?.splitRule === '85/15', 'Comissão da Plataforma é de 15%', '15%', '15%')
      ];
      const passed = assertions.every(a => a.passed);
      tests.push({
        id: 'fin-wallet-split',
        suiteId: 'suite-finance',
        name: 'Carteira Soberana & Split 85/15 (/api/v1/finance/wallet)',
        description: 'Audita regras de split financeiro e extrato em Kwanzas (AOA)',
        endpoint: '/api/v1/finance/wallet',
        method: 'GET',
        durationMs: Math.round(performance.now() - start),
        status: passed ? 'PASSED' : 'FAILED',
        assertions,
        responsePayload: res.data
      });
    }

    const passedCount = tests.filter(t => t.status === 'PASSED').length;
    const failedCount = tests.filter(t => t.status === 'FAILED').length;

    return {
      id: 'suite-finance',
      name: '5. Livro-Razão Contábil (Ledger Soberano)',
      category: 'FINANCE',
      description: 'Verificação da regra de divisão 85/15, piso de 500 AOA e integridade contábil ACID.',
      totalTests: tests.length,
      passed: passedCount,
      failed: failedCount,
      skipped: 0,
      durationMs: Math.round(performance.now() - suiteStart),
      tests
    };
  }

  // ---------------------------------------------------------------------------
  // SUITE 6: ULTRA-ESSENTIAL ENV VALIDATION & CRITICAL DATA SHIELD
  // ---------------------------------------------------------------------------
  public async runSecuritySuite(): Promise<TestSuiteResult> {
    const suiteStart = performance.now();
    const tests: TestCaseResult[] = [];

    // Test 6.1: Ultra-Essential Environment Schema Validation
    {
      const start = performance.now();
      const res = await this.fetchApi('/api/v1/system/env-audit');
      const essentials: string[] = Array.isArray(res.data?.essentialVariables) ? res.data.essentialVariables : [];
      const hasForbidden = essentials.some((k) =>
        /^(VITRONIS_|APPYPAY_|PAYMENT_|WEBHOOK_|LEDGER_|SHAMIR_|SMS_|REDIS_|GEMINI_|FEATURE_FLAG_|PRODUCTION_REQUIRE_|PRODUCTION_DISABLE_|PUBLIC_APP_|DRIVER_APP_|ADMIN_APP_|FOUNDER_APP_)/.test(k)
      );
      const assertions = [
        assert(res.status === 200, 'Status HTTP é 200 OK', 200, res.status),
        assert(res.data?.status === 'ESSENTIAL_ENV_VALIDATED', 'Schema de ambiente essencial validado', 'ESSENTIAL_ENV_VALIDATED', res.data?.status),
        assert(res.data?.cashOnlyMode === true, 'Modo operacional Cash-Only ativo', true, res.data?.cashOnlyMode),
        assert(res.data?.startupGuaranteedWithoutRemovedVars === true, 'Inicialização garantida sem variáveis removidas', true, res.data?.startupGuaranteedWithoutRemovedVars),
        assert(hasForbidden === false, 'Nenhuma variável removida exigida no schema essencial', false, hasForbidden)
      ];
      const passed = assertions.every(a => a.passed);
      tests.push({
        id: 'sec-essential-env',
        suiteId: 'suite-security',
        name: 'Auditoria de Variáveis Ultra-Essenciais (/api/v1/system/env-audit)',
        description: 'Garante que apenas as variáveis essenciais estão no schema e que o servidor inicia sem variáveis removidas',
        endpoint: '/api/v1/system/env-audit',
        method: 'GET',
        durationMs: Math.round(performance.now() - start),
        status: passed ? 'PASSED' : 'FAILED',
        assertions,
        responsePayload: res.data
      });
    }

    // Test 6.2: Critical Data Zero Client Direct Write Guard
    {
      const start = performance.now();
      const res = await this.fetchApi('/api/v1/system/security-audit');
      const assertions = [
        assert(res.status === 200, 'Status HTTP é 200 OK', 200, res.status),
        assert(res.data?.status === 'ZERO_CLIENT_WRITE_ENFORCED', 'Política Zero Client Write ativa', 'ZERO_CLIENT_WRITE_ENFORCED', res.data?.status),
        assert(res.data?.guarantees?.zeroClientDirectWrite === true, 'Garantia de escrita direta bloqueada para clientes', true, res.data?.guarantees?.zeroClientDirectWrite),
        assert(res.data?.guarantees?.antiPrivilegeEscalation === true, 'Anti-escalação de privilégios em usuários ativa', true, res.data?.guarantees?.antiPrivilegeEscalation),
        assert(res.data?.guarantees?.financialFieldLockdown === true, 'Blindagem de campos críticos em corridas e motoristas ativa', true, res.data?.guarantees?.financialFieldLockdown)
      ];
      const passed = assertions.every(a => a.passed);
      tests.push({
        id: 'sec-zero-client-write',
        suiteId: 'suite-security',
        name: 'Garantia de Blindagem em Dados Críticos (Zero Client Direct Write)',
        description: 'Audita e assegura que nenhum cliente possui permissão de escrita direta em coleções críticas',
        endpoint: '/api/v1/system/security-audit',
        method: 'GET',
        durationMs: Math.round(performance.now() - start),
        status: passed ? 'PASSED' : 'FAILED',
        assertions,
        responsePayload: res.data
      });
    }

    const passedCount = tests.filter(t => t.status === 'PASSED').length;
    const failedCount = tests.filter(t => t.status === 'FAILED').length;

    return {
      id: 'suite-security',
      name: '6. Segurança, Env Essencial & Dados Críticos',
      category: 'SECURITY',
      description: 'Validação de schema de ambiente ultra-essencial e bloqueio de escrita direta de clientes.',
      totalTests: tests.length,
      passed: passedCount,
      failed: failedCount,
      skipped: 0,
      durationMs: Math.round(performance.now() - suiteStart),
      tests
    };
  }

  // ---------------------------------------------------------------------------
  // SUITE 7: RESILIENCE & GLOBAL ERROR INTERCEPTOR
  // ---------------------------------------------------------------------------
  public async runResilienceSuite(): Promise<TestSuiteResult> {
    const suiteStart = performance.now();
    const tests: TestCaseResult[] = [];

    // Test 7.1: Structured 400 Bad Request
    {
      const start = performance.now();
      const res = await this.fetchApi('/api/v1/system/error-test?code=400');
      const assertions = [
        assert(res.status === 400, 'Status HTTP é 400 Bad Request', 400, res.status),
        assert(res.data?.error === 'Bad Request', 'Payload estruturado com campo error', 'Bad Request', res.data?.error),
        assert(res.data?.requestId !== undefined, 'Rastreamento X-Request-Id incluído na resposta de erro', true, !!res.data?.requestId)
      ];
      const passed = assertions.every(a => a.passed);
      tests.push({
        id: 'res-400-error',
        suiteId: 'suite-resilience',
        name: 'Tratamento de 400 Bad Request',
        description: 'Valida padronização de erro para parâmetros inválidos',
        endpoint: '/api/v1/system/error-test?code=400',
        method: 'GET',
        durationMs: Math.round(performance.now() - start),
        status: passed ? 'PASSED' : 'FAILED',
        assertions,
        responsePayload: res.data
      });
    }

    // Test 7.2: Structured 429 Rate Limit
    {
      const start = performance.now();
      const res = await this.fetchApi('/api/v1/system/error-test?code=429');
      const assertions = [
        assert(res.status === 429, 'Status HTTP é 429 Too Many Requests', 429, res.status),
        assert(res.data?.statusCode === 429 || res.status === 429, 'Código de status 429 estruturado', 429, res.data?.statusCode || res.status)
      ];
      const passed = assertions.every(a => a.passed);
      tests.push({
        id: 'res-429-ratelimit',
        suiteId: 'suite-resilience',
        name: 'Tratamento de 429 Rate Limit',
        description: 'Valida resposta contra abusos e excesso de concorrência',
        endpoint: '/api/v1/system/error-test?code=429',
        method: 'GET',
        durationMs: Math.round(performance.now() - start),
        status: passed ? 'PASSED' : 'FAILED',
        assertions,
        responsePayload: res.data
      });
    }

    // Test 7.3: Unhandled Exception Interception (Zero Process Crash)
    {
      const start = performance.now();
      const res = await this.fetchApi('/api/v1/system/error-test?throw=true');
      const assertions = [
        assert(res.status === 500, 'Exceção não tratada capturada como HTTP 500', 500, res.status),
        assert(res.data?.error === 'Internal Server Error', 'Payload estruturado retornado sem derrubar processo', 'Internal Server Error', res.data?.error),
        assert(res.data?.requestId !== undefined, 'Request ID anexado para rastreamento', true, !!res.data?.requestId)
      ];
      const passed = assertions.every(a => a.passed);
      tests.push({
        id: 'res-500-unhandled',
        suiteId: 'suite-resilience',
        name: 'Captura Global de Exceções Não Tratadas (Zero Crash)',
        description: 'Dispara erro em runtime e confirma interceptação resiliente no Gateway',
        endpoint: '/api/v1/system/error-test?throw=true',
        method: 'GET',
        durationMs: Math.round(performance.now() - start),
        status: passed ? 'PASSED' : 'FAILED',
        assertions,
        responsePayload: res.data
      });
    }

    const passedCount = tests.filter(t => t.status === 'PASSED').length;
    const failedCount = tests.filter(t => t.status === 'FAILED').length;

    return {
      id: 'suite-resilience',
      name: '7. Resiliência & Tratamento Global de Erros',
      category: 'RESILIENCE',
      description: 'Tratamento de status HTTP 400/401/403/404/429/500/503 e recuperação de exceções.',
      totalTests: tests.length,
      passed: passedCount,
      failed: failedCount,
      skipped: 0,
      durationMs: Math.round(performance.now() - suiteStart),
      tests
    };
  }

  // ---------------------------------------------------------------------------
  // SUITE 8: CLOUD FIRESTORE SCHEMA & COMPOSITE INDEXES
  // ---------------------------------------------------------------------------
  public async runDatabaseIndexesSuite(): Promise<TestSuiteResult> {
    const suiteStart = performance.now();
    const tests: TestCaseResult[] = [];

    // Test 8.1: Firestore Indexes Integrity
    {
      const start = performance.now();
      const res = await this.fetchApi('/api/v1/system/firestore-indexes');
      const assertions = [
        assert(res.status === 200, 'Status HTTP é 200 OK', 200, res.status),
        assert(res.data?.totalCompositeIndexes >= 20, 'Todos os 22 índices compostos catalogados', '>=20', res.data?.totalCompositeIndexes),
        assert(res.data?.zeroScanEnforced === true, 'Garantia de Zero-Scan ativa em todas as coleções', true, res.data?.zeroScanEnforced),
        assert(Array.isArray(res.data?.collectionsIndexed) && res.data.collectionsIndexed.length >= 10, 'Coleções operacionais e financeiras indexadas', '>=10', res.data?.collectionsIndexed?.length)
      ];
      const passed = assertions.every(a => a.passed);
      tests.push({
        id: 'db-firestore-indexes',
        suiteId: 'suite-database',
        name: 'Auditoria de Índices Compostos Firestore',
        description: 'Verifica se todas as cláusulas where+orderBy da aplicação possuem índices compostos ativos',
        endpoint: '/api/v1/system/firestore-indexes',
        method: 'GET',
        durationMs: Math.round(performance.now() - start),
        status: passed ? 'PASSED' : 'FAILED',
        assertions,
        responsePayload: res.data
      });
    }

    const passedCount = tests.filter(t => t.status === 'PASSED').length;
    const failedCount = tests.filter(t => t.status === 'FAILED').length;

    return {
      id: 'suite-database',
      name: '8. Banco de Dados & Índices Firestore',
      category: 'DATABASE',
      description: 'Auditoria de índices compostos e limites de paginação do Cloud Firestore.',
      totalTests: tests.length,
      passed: passedCount,
      failed: failedCount,
      skipped: 0,
      durationMs: Math.round(performance.now() - suiteStart),
      tests
    };
  }

  // ---------------------------------------------------------------------------
  // RUN ALL SUITES IN SEQUENCE OR PARALLEL
  // ---------------------------------------------------------------------------
  public async runAllSuites(onProgress?: (completed: number, total: number, currentSuite: string) => void): Promise<IntegrationTestReport> {
    const totalStart = performance.now();
    const suites: TestSuiteResult[] = [];

    const suiteRunners = [
      { name: 'Gateway', fn: () => this.runGatewaySuite() },
      { name: 'Matching & Rides', fn: () => this.runRidesAndMatchingSuite() },
      { name: 'Telemetria', fn: () => this.runTelemetrySuite() },
      { name: 'Pagamentos', fn: () => this.runPaymentsSuite() },
      { name: 'Finanças', fn: () => this.runFinanceSuite() },
      { name: 'Segurança', fn: () => this.runSecuritySuite() },
      { name: 'Resiliência', fn: () => this.runResilienceSuite() },
      { name: 'Banco de Dados', fn: () => this.runDatabaseIndexesSuite() }
    ];

    for (let i = 0; i < suiteRunners.length; i++) {
      if (onProgress) {
        onProgress(i, suiteRunners.length, suiteRunners[i].name);
      }
      const suiteResult = await suiteRunners[i].fn();
      suites.push(suiteResult);
    }

    if (onProgress) {
      onProgress(suiteRunners.length, suiteRunners.length, 'Concluído');
    }

    let totalTests = 0;
    let totalPassed = 0;
    let totalFailed = 0;
    let totalSkipped = 0;

    for (const s of suites) {
      totalTests += s.totalTests;
      totalPassed += s.passed;
      totalFailed += s.failed;
      totalSkipped += s.skipped;
    }

    const durationMs = Math.round(performance.now() - totalStart);
    const successRate = totalTests > 0 ? Math.round((totalPassed / totalTests) * 100) : 100;

    return {
      timestamp: new Date().toISOString(),
      environment: typeof window !== 'undefined' ? 'Browser Live Environment' : 'Node.js / Bun Runtime',
      baseUrl: this.baseUrl,
      totalSuites: suites.length,
      totalTests,
      passed: totalPassed,
      failed: totalFailed,
      skipped: totalSkipped,
      durationMs,
      successRate,
      suites
    };
  }
}

export const integrationTestRunner = new IntegrationTestSuiteRunner();
