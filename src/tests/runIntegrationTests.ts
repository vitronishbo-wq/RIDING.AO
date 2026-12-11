/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * RIDING.ao - Integration Test Runner (CLI / CI Pipeline)
 * Usage:
 *   npx tsx src/tests/runIntegrationTests.ts
 *   npm test
 */

import { IntegrationTestSuiteRunner } from './integrationTestSuite.js';
import { handleServerRequest } from '../../server.js';

async function main() {
  const targetPort = process.env.PORT || 3000;
  const baseUrl = process.env.TEST_BASE_URL || `http://127.0.0.1:${targetPort}`;

  console.log('\n======================================================');
  console.log('🚀 RIDING.ao - BATERIA DE TESTES DE INTEGRAÇÃO OFICIAL');
  console.log(`🌐 Alvo: ${baseUrl} (Direct Pipeline Invocation)`);
  console.log(`⏱️  Início: ${new Date().toISOString()}`);
  console.log('======================================================\n');

  const runner = new IntegrationTestSuiteRunner(baseUrl, handleServerRequest);

  const report = await runner.runAllSuites((current, total, suiteName) => {
    process.stdout.write(`\r⏳ Executando [${current}/${total}]: ${suiteName}...`);
  });

  console.log('\r' + ' '.repeat(60) + '\r'); // Limpa linha de progresso

  for (const suite of report.suites) {
    const icon = suite.failed === 0 ? '✅' : '❌';
    console.log(`\n${icon} [${suite.category}] ${suite.name} (${suite.durationMs}ms)`);
    console.log(`   ${suite.description}`);
    console.log(`   Resultados: ${suite.passed}/${suite.totalTests} testes passaram.`);

    for (const test of suite.tests) {
      const testIcon = test.status === 'PASSED' ? '  ✓' : '  ✗';
      console.log(`   ${testIcon} ${test.name} (${test.durationMs}ms) - ${test.endpoint || 'Internal'}`);
      if (test.status === 'FAILED') {
        for (const assertion of test.assertions) {
          if (!assertion.passed) {
            console.log(`       ⚠️  ${assertion.errorMessage || assertion.name}`);
          }
        }
      }
    }
  }

  console.log('\n======================================================');
  console.log('📊 RESUMO DA EXECUÇÃO DE TESTES DE INTEGRAÇÃO');
  console.log('======================================================');
  console.log(`Total de Suítes:   ${report.totalSuites}`);
  console.log(`Total de Testes:   ${report.totalTests}`);
  console.log(`Testes Aprovados:  ${report.passed} (${report.successRate}%)`);
  console.log(`Testes Falhados:   ${report.failed}`);
  console.log(`Duração Total:     ${report.durationMs}ms`);
  console.log('======================================================');

  if (report.failed > 0) {
    console.error(`\n❌ Falha na bateria de integração: ${report.failed} teste(s) não passaram.\n`);
    process.exit(1);
  } else {
    console.log(`\n🎉 SUCESSO: Todos os testes de integração do ecossistema RIDING.ao foram aprovados!\n`);
    process.exit(0);
  }
}

main().catch((err) => {
  console.error('Erro fatal durante execução dos testes:', err);
  process.exit(1);
});
