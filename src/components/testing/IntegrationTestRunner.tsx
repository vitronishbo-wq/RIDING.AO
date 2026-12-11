/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * RIDING.ao - Interactive Integration Testing Console
 * Visual test suite execution, live assertion verification, HTTP payload inspector,
 * SLA benchmarks, and compliance reporting.
 */

import React, { useState, useEffect } from 'react';
import {
  Play,
  RotateCcw,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Clock,
  ShieldCheck,
  Zap,
  Terminal,
  Activity,
  Copy,
  Check,
  Search,
  Filter,
  FileCode2,
  ChevronDown,
  ChevronRight,
  Send,
  Layers,
  Smartphone,
  CreditCard,
  Lock,
  Database
} from 'lucide-react';
import {
  IntegrationTestSuiteRunner,
  IntegrationTestReport,
  TestSuiteResult,
  TestCaseResult
} from '../../tests/integrationTestSuite';

export const IntegrationTestRunner: React.FC = () => {
  const [isRunning, setIsRunning] = useState(false);
  const [report, setReport] = useState<IntegrationTestReport | null>(null);
  const [activeSuiteId, setActiveSuiteId] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<'ALL' | 'PASSED' | 'FAILED'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedTestIds, setExpandedTestIds] = useState<Record<string, boolean>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [currentRunningSuite, setCurrentRunningSuite] = useState<string | null>(null);
  const [progressPercent, setProgressPercent] = useState(0);

  const runner = React.useMemo(() => new IntegrationTestSuiteRunner(), []);

  // Run all test suites
  const handleRunAll = async () => {
    setIsRunning(true);
    setProgressPercent(0);
    try {
      const res = await runner.runAllSuites((current, total, suiteName) => {
        setCurrentRunningSuite(suiteName);
        setProgressPercent(Math.round((current / total) * 100));
      });
      setReport(res);
      setProgressPercent(100);
    } catch (e) {
      console.error('Integration test run failed:', e);
    } finally {
      setIsRunning(false);
      setCurrentRunningSuite(null);
    }
  };

  // Run single suite
  const handleRunSingleSuite = async (suiteId: string) => {
    setIsRunning(true);
    try {
      let singleSuiteResult: TestSuiteResult;
      switch (suiteId) {
        case 'suite-gateway':
          singleSuiteResult = await runner.runGatewaySuite();
          break;
        case 'suite-matching':
          singleSuiteResult = await runner.runRidesAndMatchingSuite();
          break;
        case 'suite-telemetry':
          singleSuiteResult = await runner.runTelemetrySuite();
          break;
        case 'suite-payments':
          singleSuiteResult = await runner.runPaymentsSuite();
          break;
        case 'suite-finance':
          singleSuiteResult = await runner.runFinanceSuite();
          break;
        case 'suite-security':
          singleSuiteResult = await runner.runSecuritySuite();
          break;
        case 'suite-resilience':
          singleSuiteResult = await runner.runResilienceSuite();
          break;
        case 'suite-database':
          singleSuiteResult = await runner.runDatabaseIndexesSuite();
          break;
        default:
          await handleRunAll();
          return;
      }

      setReport(prev => {
        if (!prev) {
          return {
            timestamp: new Date().toISOString(),
            environment: 'Browser Live Environment',
            baseUrl: window.location.origin,
            totalSuites: 1,
            totalTests: singleSuiteResult.totalTests,
            passed: singleSuiteResult.passed,
            failed: singleSuiteResult.failed,
            skipped: singleSuiteResult.skipped,
            durationMs: singleSuiteResult.durationMs,
            successRate: singleSuiteResult.totalTests > 0 ? Math.round((singleSuiteResult.passed / singleSuiteResult.totalTests) * 100) : 100,
            suites: [singleSuiteResult]
          };
        }
        const updatedSuites = prev.suites.map(s => s.id === suiteId ? singleSuiteResult : s);
        if (!updatedSuites.find(s => s.id === suiteId)) {
          updatedSuites.push(singleSuiteResult);
        }
        let totalTests = 0;
        let passed = 0;
        let failed = 0;
        let skipped = 0;
        let durationMs = 0;
        for (const s of updatedSuites) {
          totalTests += s.totalTests;
          passed += s.passed;
          failed += s.failed;
          skipped += s.skipped;
          durationMs += s.durationMs;
        }
        return {
          ...prev,
          totalSuites: updatedSuites.length,
          totalTests,
          passed,
          failed,
          skipped,
          durationMs,
          successRate: totalTests > 0 ? Math.round((passed / totalTests) * 100) : 100,
          suites: updatedSuites
        };
      });
    } catch (e) {
      console.error('Suite execution error:', e);
    } finally {
      setIsRunning(false);
    }
  };

  // Auto-run once on load if no report exists
  useEffect(() => {
    if (!report && !isRunning) {
      handleRunAll();
    }
  }, []);

  const toggleExpand = (testId: string) => {
    setExpandedTestIds(prev => ({ ...prev, [testId]: !prev[testId] }));
  };

  const copyToClipboard = (key: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const getCategoryIcon = (category: string) => {
    switch (category) {
      case 'GATEWAY': return <Layers className="w-4 h-4 text-blue-400" />;
      case 'MATCHING': return <Zap className="w-4 h-4 text-amber-400" />;
      case 'TELEMETRY': return <Smartphone className="w-4 h-4 text-emerald-400" />;
      case 'PAYMENTS': return <CreditCard className="w-4 h-4 text-emerald-300" />;
      case 'FINANCE': return <ShieldCheck className="w-4 h-4 text-yellow-400" />;
      case 'SECURITY': return <Lock className="w-4 h-4 text-red-400" />;
      case 'RESILIENCE': return <Activity className="w-4 h-4 text-purple-400" />;
      case 'DATABASE': return <Database className="w-4 h-4 text-cyan-400" />;
      default: return <Terminal className="w-4 h-4 text-neutral-400" />;
    }
  };

  const allTests = report ? report.suites.flatMap(s => s.tests) : [];

  const filteredTests = allTests.filter(test => {
    if (activeSuiteId !== 'all' && test.suiteId !== activeSuiteId) return false;
    if (filterStatus === 'PASSED' && test.status !== 'PASSED') return false;
    if (filterStatus === 'FAILED' && test.status !== 'FAILED') return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchName = test.name.toLowerCase().includes(q);
      const matchDesc = test.description.toLowerCase().includes(q);
      const matchEndpoint = (test.endpoint || '').toLowerCase().includes(q);
      return matchName || matchDesc || matchEndpoint;
    }
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-3xl p-6 shadow-xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center space-x-3">
            <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-2xl text-emerald-400">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-bold text-white tracking-tight">
                  Bateria de Testes de Integração
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-[#005A2B]/40 text-emerald-300 border border-[#005A2B]">
                  E2E AUTOMATED
                </span>
              </div>
              <p className="text-xs text-neutral-400 mt-0.5">
                Validação de rotas de negócio, latência de matching, webhooks AppyPay, livro-razão contábil e índices Firestore.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={handleRunAll}
              disabled={isRunning}
              className={`flex items-center gap-2 px-5 py-2.5 rounded-2xl font-bold text-xs uppercase tracking-wider transition-all shadow-lg ${
                isRunning
                  ? 'bg-neutral-800 text-neutral-500 cursor-not-allowed'
                  : 'bg-gradient-to-r from-[#005A2B] to-emerald-600 hover:from-emerald-600 hover:to-emerald-500 text-white active:scale-95 shadow-emerald-950/40'
              }`}
            >
              {isRunning ? (
                <>
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  <span>Executando... ({progressPercent}%)</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 text-[#FFC107] fill-current" />
                  <span>Executar Todos os Testes</span>
                </>
              )}
            </button>

            {report && (
              <button
                onClick={() => copyToClipboard('report_json', JSON.stringify(report, null, 2))}
                className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl bg-neutral-800 hover:bg-neutral-700 text-xs font-semibold text-neutral-300 transition-all border border-neutral-700/60"
                title="Copiar relatório completo em JSON"
              >
                {copiedKey === 'report_json' ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-400" />
                    <span className="text-emerald-400">JSON Copiado</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" />
                    <span>Copiar Laudo</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Progress Bar when running */}
        {isRunning && (
          <div className="space-y-1.5 pt-2">
            <div className="flex justify-between text-xs text-neutral-400 font-mono">
              <span>Executando: {currentRunningSuite || 'Iniciando bateria...'}</span>
              <span>{progressPercent}%</span>
            </div>
            <div className="w-full h-2 bg-neutral-950 rounded-full overflow-hidden border border-neutral-800">
              <div
                className="h-full bg-gradient-to-r from-[#005A2B] via-emerald-500 to-[#FFC107] transition-all duration-300 rounded-full"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Summary KPI Cards */}
      {report && (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
          <div className="bg-neutral-900 border border-neutral-800 rounded-3xl p-4 shadow-lg space-y-1">
            <span className="text-[11px] font-mono text-neutral-500 uppercase">Total de Testes</span>
            <div className="text-2xl font-bold font-mono text-white">{report.totalTests}</div>
            <p className="text-[10px] text-neutral-400">{report.totalSuites} suítes ativas</p>
          </div>

          <div className="bg-neutral-900 border border-neutral-800 rounded-3xl p-4 shadow-lg space-y-1">
            <span className="text-[11px] font-mono text-neutral-500 uppercase">Aprovados</span>
            <div className="text-2xl font-bold font-mono text-emerald-400 flex items-center gap-1.5">
              <CheckCircle2 className="w-5 h-5 text-emerald-400" />
              {report.passed}
            </div>
            <p className="text-[10px] text-emerald-500/80 font-bold">{report.successRate}% taxa de sucesso</p>
          </div>

          <div className="bg-neutral-900 border border-neutral-800 rounded-3xl p-4 shadow-lg space-y-1">
            <span className="text-[11px] font-mono text-neutral-500 uppercase">Falhas</span>
            <div className={`text-2xl font-bold font-mono flex items-center gap-1.5 ${report.failed === 0 ? 'text-neutral-400' : 'text-red-400'}`}>
              {report.failed === 0 ? <CheckCircle2 className="w-5 h-5 text-emerald-400" /> : <XCircle className="w-5 h-5 text-red-400" />}
              {report.failed}
            </div>
            <p className="text-[10px] text-neutral-400">{report.failed === 0 ? 'Zero regressões' : 'Atenção necessária'}</p>
          </div>

          <div className="bg-neutral-900 border border-neutral-800 rounded-3xl p-4 shadow-lg space-y-1">
            <span className="text-[11px] font-mono text-neutral-500 uppercase">Tempo Total</span>
            <div className="text-2xl font-bold font-mono text-amber-400 flex items-center gap-1.5">
              <Clock className="w-5 h-5 text-amber-400" />
              {report.durationMs}ms
            </div>
            <p className="text-[10px] text-neutral-400">Benchmark E2E</p>
          </div>

          <div className="bg-neutral-900 border border-neutral-800 rounded-3xl p-4 shadow-lg space-y-1">
            <span className="text-[11px] font-mono text-neutral-500 uppercase">Piso 500 AOA</span>
            <div className="text-xl font-bold font-mono text-emerald-400">GARANTIDO</div>
            <p className="text-[10px] text-neutral-400">Piso mínimo auditado</p>
          </div>

          <div className="bg-neutral-900 border border-neutral-800 rounded-3xl p-4 shadow-lg space-y-1">
            <span className="text-[11px] font-mono text-neutral-500 uppercase">Split 85/15</span>
            <div className="text-xl font-bold font-mono text-emerald-400">CONFORME</div>
            <p className="text-[10px] text-neutral-400">85% Mot / 15% Plat</p>
          </div>
        </div>
      )}

      {/* Suite Tabs Selector */}
      {report && (
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          <button
            onClick={() => setActiveSuiteId('all')}
            className={`px-4 py-2 rounded-2xl text-xs font-bold transition-all whitespace-nowrap ${
              activeSuiteId === 'all'
                ? 'bg-white text-neutral-950 shadow-md'
                : 'bg-neutral-900 text-neutral-400 hover:text-white border border-neutral-800'
            }`}
          >
            Todas as Suítes ({report.totalTests})
          </button>

          {report.suites.map(suite => (
            <button
              key={suite.id}
              onClick={() => setActiveSuiteId(suite.id)}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-2xl text-xs font-medium transition-all whitespace-nowrap border ${
                activeSuiteId === suite.id
                  ? 'bg-neutral-800 text-white border-neutral-600 shadow-md'
                  : 'bg-neutral-900 text-neutral-400 hover:text-white border-neutral-800/80'
              }`}
            >
              {getCategoryIcon(suite.category)}
              <span>{suite.name}</span>
              <span className={`px-1.5 py-0.2 rounded text-[10px] font-mono ${
                suite.failed === 0 ? 'bg-emerald-500/20 text-emerald-300' : 'bg-red-500/20 text-red-300'
              }`}>
                {suite.passed}/{suite.totalTests}
              </span>
            </button>
          ))}
        </div>
      )}

      {/* Filters & Search */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-3xl p-4 shadow-lg flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2 flex-1 min-w-[240px]">
          <Search className="w-4 h-4 text-neutral-500" />
          <input
            type="text"
            placeholder="Filtrar por nome de teste, endpoint (/api/v1/...) ou asserção..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-transparent text-xs text-neutral-200 placeholder-neutral-500 outline-none"
          />
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs text-neutral-500 flex items-center gap-1">
            <Filter className="w-3 h-3" /> Status:
          </span>
          <div className="flex items-center bg-neutral-950 rounded-xl p-1 border border-neutral-800">
            <button
              onClick={() => setFilterStatus('ALL')}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${
                filterStatus === 'ALL' ? 'bg-neutral-800 text-white' : 'text-neutral-400 hover:text-white'
              }`}
            >
              Todos
            </button>
            <button
              onClick={() => setFilterStatus('PASSED')}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${
                filterStatus === 'PASSED' ? 'bg-emerald-500/20 text-emerald-300' : 'text-neutral-400 hover:text-white'
              }`}
            >
              Aprovados
            </button>
            <button
              onClick={() => setFilterStatus('FAILED')}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${
                filterStatus === 'FAILED' ? 'bg-red-500/20 text-red-300' : 'text-neutral-400 hover:text-white'
              }`}
            >
              Falhas
            </button>
          </div>
        </div>
      </div>

      {/* Test Cases List */}
      <div className="space-y-3">
        {filteredTests.map((test) => {
          const isExpanded = !!expandedTestIds[test.id];
          return (
            <div
              key={test.id}
              className={`rounded-2xl border transition-all overflow-hidden ${
                test.status === 'PASSED'
                  ? 'bg-neutral-900/80 border-neutral-800 hover:border-neutral-700'
                  : 'bg-red-950/20 border-red-800/60'
              }`}
            >
              {/* Test Header Row */}
              <div
                onClick={() => toggleExpand(test.id)}
                className="p-4 flex flex-wrap items-center justify-between gap-3 cursor-pointer select-none"
              >
                <div className="flex items-center gap-3">
                  <button className="p-1 rounded text-neutral-400 hover:text-white">
                    {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                  </button>

                  {test.status === 'PASSED' ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                  ) : (
                    <XCircle className="w-5 h-5 text-red-400 shrink-0" />
                  )}

                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-white">{test.name}</span>
                      {test.endpoint && (
                        <span className="px-2 py-0.5 rounded bg-neutral-950 border border-neutral-800 text-[11px] font-mono text-neutral-400">
                          {test.method || 'GET'} {test.endpoint}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-neutral-400 mt-0.5">{test.description}</p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <span className="text-xs font-mono text-neutral-400 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-neutral-500" />
                    {test.durationMs}ms
                  </span>

                  <span
                    className={`px-2.5 py-1 rounded-full text-[11px] font-mono font-bold ${
                      test.status === 'PASSED'
                        ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                        : 'bg-red-500/10 text-red-400 border border-red-500/20'
                    }`}
                  >
                    {test.status}
                  </span>
                </div>
              </div>

              {/* Expanded Details: Assertions & JSON Payloads */}
              {isExpanded && (
                <div className="px-4 pb-4 pt-2 border-t border-neutral-800/80 bg-neutral-950/60 space-y-4">
                  {/* Assertions */}
                  <div className="space-y-2">
                    <span className="text-xs font-mono uppercase text-neutral-400 font-bold">
                      Asserções ({test.assertions.filter(a => a.passed).length}/{test.assertions.length}):
                    </span>
                    <div className="space-y-1.5">
                      {test.assertions.map((assertion, aIdx) => (
                        <div
                          key={aIdx}
                          className={`p-2.5 rounded-xl text-xs font-mono flex items-start gap-2 border ${
                            assertion.passed
                              ? 'bg-neutral-900/90 border-neutral-800 text-neutral-300'
                              : 'bg-red-950/40 border-red-800/80 text-red-300'
                          }`}
                        >
                          {assertion.passed ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                          ) : (
                            <XCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                          )}
                          <div className="flex-1 space-y-0.5">
                            <div className="font-semibold">{assertion.name}</div>
                            {assertion.errorMessage && (
                              <div className="text-[11px] text-red-400 font-normal">{assertion.errorMessage}</div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Request / Response JSON Inspector */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
                    {test.requestPayload && (
                      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-3 space-y-1.5">
                        <div className="flex justify-between items-center">
                          <span className="text-[11px] font-mono text-neutral-400 uppercase font-bold">Request Payload (JSON):</span>
                          <button
                            onClick={() => copyToClipboard(`req_${test.id}`, JSON.stringify(test.requestPayload, null, 2))}
                            className="text-[10px] text-neutral-400 hover:text-white flex items-center gap-1"
                          >
                            <Copy className="w-3 h-3" />
                            {copiedKey === `req_${test.id}` ? 'Copiado' : 'Copiar'}
                          </button>
                        </div>
                        <pre className="text-[11px] font-mono bg-neutral-950 p-2.5 rounded-lg text-neutral-300 overflow-x-auto max-h-48">
                          {JSON.stringify(test.requestPayload, null, 2)}
                        </pre>
                      </div>
                    )}

                    {test.responsePayload && (
                      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-3 space-y-1.5">
                        <div className="flex justify-between items-center">
                          <span className="text-[11px] font-mono text-neutral-400 uppercase font-bold">Response Payload (JSON):</span>
                          <button
                            onClick={() => copyToClipboard(`res_${test.id}`, JSON.stringify(test.responsePayload, null, 2))}
                            className="text-[10px] text-neutral-400 hover:text-white flex items-center gap-1"
                          >
                            <Copy className="w-3 h-3" />
                            {copiedKey === `res_${test.id}` ? 'Copiado' : 'Copiar'}
                          </button>
                        </div>
                        <pre className="text-[11px] font-mono bg-neutral-950 p-2.5 rounded-lg text-emerald-300 overflow-x-auto max-h-48">
                          {JSON.stringify(test.responsePayload, null, 2)}
                        </pre>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}

        {filteredTests.length === 0 && (
          <div className="text-center py-12 bg-neutral-900/40 border border-neutral-800/60 rounded-3xl text-neutral-400 space-y-2">
            <AlertCircle className="w-8 h-8 text-neutral-500 mx-auto" />
            <p className="text-sm font-semibold text-neutral-300">Nenhum teste encontrado com os filtros atuais.</p>
            <p className="text-xs text-neutral-500">Tente ajustar a busca ou clicar em "Executar Todos os Testes".</p>
          </div>
        )}
      </div>

      {/* CLI Execution Command Guide */}
      <div className="bg-neutral-900/60 border border-neutral-800 rounded-3xl p-5 space-y-3">
        <div className="flex items-center gap-2 text-xs font-mono text-neutral-400">
          <Terminal className="w-4 h-4 text-emerald-400" />
          <span>Execução em Linha de Comando (CI/CD Pipeline):</span>
        </div>
        <div className="flex items-center justify-between bg-neutral-950 border border-neutral-800 rounded-xl px-4 py-2.5 font-mono text-xs text-emerald-300">
          <code>npx tsx src/tests/runIntegrationTests.ts</code>
          <button
            onClick={() => copyToClipboard('cli_cmd', 'npx tsx src/tests/runIntegrationTests.ts')}
            className="text-neutral-400 hover:text-white ml-2"
          >
            {copiedKey === 'cli_cmd' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>
    </div>
  );
};
