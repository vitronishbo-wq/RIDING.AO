/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * ABA 3: CAIXA (85/15 DINHEIRO) (MasterCashTab)
 * Controlo real de dívida de comissão (15% cash), limite máximo de bloqueio,
 * registo de liquidação/depósito recebido, reconciliação diária e histórico pesquisável.
 * ZERO MOCKS: Consome exclusivamente Firestore real.
 */

import React, { useMemo, useState } from 'react';
import {
  auditRecordCashSettlement,
  auditUpdateDriverCreditLimit,
  OpsAuditLogRecord,
  OpsCashSettlementRecord,
  OpsDriverRecord
} from '../../services/masterOpsService';
import { FirestoreRideDocument } from '../../services/realtimeRidesService';
import { useSystem } from '../../context/SystemContext';
import {
  Wallet,
  CheckCircle2,
  AlertTriangle,
  Search,
  RefreshCw,
  ArrowDownLeft,
  ShieldCheck,
  History,
  X
} from 'lucide-react';

interface MasterCashTabProps {
  drivers: OpsDriverRecord[];
  rides: FirestoreRideDocument[];
  settlements: OpsCashSettlementRecord[];
  auditLogs: OpsAuditLogRecord[];
  focusedDriverUid?: string | null;
  onSelectDriver: (driver: OpsDriverRecord) => void;
  onSelectRide: (ride: FirestoreRideDocument) => void;
}

export const MasterCashTab: React.FC<MasterCashTabProps> = ({
  drivers,
  rides,
  settlements,
  auditLogs,
  focusedDriverUid,
  onSelectDriver,
  onSelectRide
}) => {
  const { executeDailyCashReconciliation, cashReconciliationBatches } = useSystem();
  const [subTab, setSubTab] = useState<'DEBTORS' | 'RIDES' | 'SETTLEMENTS' | 'AUDIT'>('DEBTORS');
  const [searchQuery, setSearchQuery] = useState('');
  const [settleTarget, setSettleTarget] = useState<{
    driver: OpsDriverRecord;
    grossCashAOA: number;
    generatedFeeAOA: number;
    settledTotalAOA: number;
    openDebtAOA: number;
  } | null>(null);
  const [settleAmount, setSettleAmount] = useState('');
  const [settleNote, setSettleNote] = useState('');
  const [creditLimitInput, setCreditLimitInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Per-driver real 85/15 calculation from completed Firestore rides + settlements
  const cashRows = useMemo(() => {
    const completedCashByDriver = new Map<string, { gross: number; count: number }>();
    for (const r of rides) {
      if (r.status === 'completed' && (r.paymentMethod === 'CASH' || !r.paymentMethod) && r.driverId) {
        const prev = completedCashByDriver.get(r.driverId) || { gross: 0, count: 0 };
        prev.gross += Math.max(500, Math.round(r.estimatedPriceAOA || 500));
        prev.count += 1;
        completedCashByDriver.set(r.driverId, prev);
      }
    }

    const settledByDriver = new Map<string, number>();
    for (const s of settlements) {
      settledByDriver.set(s.driverId, (settledByDriver.get(s.driverId) || 0) + s.amountAOA);
    }

    return drivers
      .map((d) => {
        const cashStats = completedCashByDriver.get(d.uid) || { gross: 0, count: 0 };
        const generatedFeeAOA = Math.round(cashStats.gross * 0.15);
        const driverNetAOA = cashStats.gross - generatedFeeAOA;
        const settledTotalAOA = settledByDriver.get(d.uid) || 0;
        const computedOpenDebt = Math.max(0, generatedFeeAOA - settledTotalAOA);
        const openDebtAOA = d.commissionDebtAOA > 0 ? d.commissionDebtAOA : computedOpenDebt;
        const limitAOA = d.cashCreditLimitAOA || 15000;
        const ratio = limitAOA > 0 ? openDebtAOA / limitAOA : 0;

        return {
          driver: d,
          cashRidesCount: cashStats.count,
          grossCashAOA: cashStats.gross,
          driverNetAOA,
          generatedFeeAOA,
          settledTotalAOA,
          openDebtAOA,
          limitAOA,
          overLimit: openDebtAOA >= limitAOA,
          nearLimit: ratio >= 0.8 && openDebtAOA < limitAOA
        };
      })
      .sort((a, b) => {
        if (focusedDriverUid && a.driver.uid === focusedDriverUid) return -1;
        if (focusedDriverUid && b.driver.uid === focusedDriverUid) return 1;
        return b.openDebtAOA - a.openDebtAOA;
      });
  }, [drivers, rides, settlements, focusedDriverUid]);

  const totals = useMemo(() => {
    return cashRows.reduce(
      (acc, row) => {
        acc.grossCash += row.grossCashAOA;
        acc.openDebt += row.openDebtAOA;
        acc.settled += row.settledTotalAOA;
        if (row.overLimit) acc.overLimitCount += 1;
        return acc;
      },
      { grossCash: 0, openDebt: 0, settled: 0, overLimitCount: 0 }
    );
  }, [cashRows]);

  const q = searchQuery.trim().toLowerCase();

  const filteredCashRows = useMemo(() => {
    if (!q) return cashRows;
    return cashRows.filter(
      (r) =>
        r.driver.name.toLowerCase().includes(q) ||
        r.driver.vehiclePlate.toLowerCase().includes(q) ||
        r.driver.phone.toLowerCase().includes(q)
    );
  }, [cashRows, q]);

  const filteredRides = useMemo(() => {
    if (!q) return rides;
    return rides.filter(
      (r) =>
        r.id.toLowerCase().includes(q) ||
        r.originName.toLowerCase().includes(q) ||
        r.destinationName.toLowerCase().includes(q) ||
        r.passengerName.toLowerCase().includes(q) ||
        (r.driverName || '').toLowerCase().includes(q)
    );
  }, [rides, q]);

  const filteredSettlements = useMemo(() => {
    if (!q) return settlements;
    return settlements.filter(
      (s) =>
        s.driverName.toLowerCase().includes(q) ||
        s.referenceNote.toLowerCase().includes(q) ||
        s.id.toLowerCase().includes(q)
    );
  }, [settlements, q]);

  const openSettleModal = (row: (typeof cashRows)[number]) => {
    setSettleTarget({
      driver: row.driver,
      grossCashAOA: row.grossCashAOA,
      generatedFeeAOA: row.generatedFeeAOA,
      settledTotalAOA: row.settledTotalAOA,
      openDebtAOA: row.openDebtAOA
    });
    setSettleAmount(String(row.openDebtAOA > 0 ? row.openDebtAOA : 500));
    setSettleNote('Depósito Caixa Luanda');
    setCreditLimitInput(String(row.limitAOA));
    setFeedback(null);
  };

  const handleRecordSettlement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settleTarget) return;
    setBusy(true);
    setFeedback(null);
    try {
      const amount = Number(settleAmount);
      const record = await auditRecordCashSettlement({
        driverUid: settleTarget.driver.uid,
        driverName: settleTarget.driver.name,
        amountAOA: amount,
        computedTotalCommissionAOA: settleTarget.generatedFeeAOA,
        settledPreviouslyAOA: settleTarget.settledTotalAOA,
        referenceNote: settleNote
      });
      setFeedback({
        type: 'ok',
        text: `Liquidação ${record.id} (${record.amountAOA.toLocaleString('pt-AO')} Kz) registada e auditada.`
      });
      setSettleTarget(null);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao registar liquidação.'
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveCreditLimit = async () => {
    if (!settleTarget) return;
    setBusy(true);
    setFeedback(null);
    try {
      await auditUpdateDriverCreditLimit(
        settleTarget.driver.uid,
        settleTarget.driver.name,
        Number(creditLimitInput)
      );
      setFeedback({
        type: 'ok',
        text: `Limite de dívida de ${settleTarget.driver.name} atualizado e auditado.`
      });
      setSettleTarget(null);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao atualizar limite.'
      });
    } finally {
      setBusy(false);
    }
  };

  const handleRunDailyRecon = () => {
    const batch = executeDailyCashReconciliation();
    setFeedback({
      type: 'ok',
      text: `Lote de reconciliação diária ${batch.batchId} registado (${batch.totalTripsCount} viagens).`
    });
  };

  return (
    <div className="space-y-3 animate-in fade-in duration-150">
      {feedback && (
        <div
          className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
            feedback.type === 'ok'
              ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-200'
              : 'bg-red-950/60 border-red-500/40 text-red-200'
          }`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-[#181818] border border-neutral-800 rounded-xl p-3">
          <span className="text-[11px] font-mono uppercase text-neutral-400">Bruto Dinheiro (Concluídas)</span>
          <p className="text-xl font-bold font-mono text-white mt-1">
            {totals.grossCash.toLocaleString('pt-AO')} Kz
          </p>
        </div>

        <div className="bg-[#181818] border border-neutral-800 rounded-xl p-3">
          <span className="text-[11px] font-mono uppercase text-neutral-400">Dívida 15% Em Aberto</span>
          <p className="text-xl font-bold font-mono text-[#FFC107] mt-1">
            {totals.openDebt.toLocaleString('pt-AO')} Kz
          </p>
        </div>

        <div className="bg-[#181818] border border-neutral-800 rounded-xl p-3">
          <span className="text-[11px] font-mono uppercase text-neutral-400">Liquidado / Recebido</span>
          <p className="text-xl font-bold font-mono text-emerald-400 mt-1">
            {totals.settled.toLocaleString('pt-AO')} Kz
          </p>
        </div>

        <div className="bg-[#181818] border border-neutral-800 rounded-xl p-3 flex items-center justify-between gap-2">
          <div>
            <span className="text-[11px] font-mono uppercase text-neutral-400">Reconciliação</span>
            <p className="text-xs text-neutral-300 mt-1 font-mono">
              {cashReconciliationBatches.length} lote(s) • {totals.overLimitCount} acima limite
            </p>
          </div>
          <button
            onClick={handleRunDailyRecon}
            className="px-3 py-2 rounded-xl bg-[#005A2B] hover:bg-emerald-700 text-white text-[11px] font-bold flex items-center gap-1.5 shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Fechar Lote</span>
          </button>
        </div>
      </div>

      {/* Sub-navigation + Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 bg-[#181818] border border-neutral-800 p-1 rounded-xl text-xs">
          {(
            [
              { id: 'DEBTORS', label: 'Caixa 85/15 Motoristas' },
              { id: 'RIDES', label: `Histórico Corridas (${rides.length})` },
              { id: 'SETTLEMENTS', label: `Liquidações (${settlements.length})` },
              { id: 'AUDIT', label: `Auditoria RBAC (${auditLogs.length})` }
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              onClick={() => setSubTab(t.id)}
              className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
                subTab === t.id ? 'bg-[#005A2B] text-white font-bold' : 'text-neutral-400 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Pesquisar motorista, corrida ou depósito..."
            className="w-full bg-[#181818] border border-neutral-800 rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-emerald-500"
          />
        </div>
      </div>

      {/* SubTab 1: Cash 85/15 Debt Table */}
      {subTab === 'DEBTORS' && (
        <div className="bg-[#181818] border border-neutral-800 rounded-2xl overflow-hidden">
          {filteredCashRows.length === 0 ? (
            <div className="p-8 text-center text-xs text-neutral-500">
              Sem motoristas reais carregados do Firestore para cálculo de Caixa 85/15.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-neutral-800 bg-[#141414] text-[10px] font-mono uppercase text-neutral-400">
                    <th className="py-3 px-4">Motorista</th>
                    <th className="py-3 px-4 text-right">Bruto Cash</th>
                    <th className="py-3 px-4 text-right">Parte Mot. (85%)</th>
                    <th className="py-3 px-4 text-right">Comissão (15%)</th>
                    <th className="py-3 px-4 text-right">Dívida Aberta / Limite</th>
                    <th className="py-3 px-4 text-right">Ação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-800/70">
                  {filteredCashRows.map((row) => (
                    <tr key={row.driver.uid} className="hover:bg-neutral-800/40">
                      <td className="py-3 px-4">
                        <button
                          onClick={() => onSelectDriver(row.driver)}
                          className="text-left hover:underline font-semibold text-white block"
                        >
                          {row.driver.name}
                        </button>
                        <span className="text-[11px] font-mono text-neutral-400">
                          {row.driver.vehiclePlate || 'Sem matrícula'} • {row.cashRidesCount} corridas cash
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-neutral-200">
                        {row.grossCashAOA.toLocaleString('pt-AO')} Kz
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-emerald-400">
                        {row.driverNetAOA.toLocaleString('pt-AO')} Kz
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-neutral-300">
                        {row.generatedFeeAOA.toLocaleString('pt-AO')} Kz
                      </td>
                      <td className="py-3 px-4 text-right font-mono">
                        <span
                          className={`font-bold ${
                            row.overLimit
                              ? 'text-red-400'
                              : row.nearLimit
                              ? 'text-amber-400'
                              : 'text-white'
                          }`}
                        >
                          {row.openDebtAOA.toLocaleString('pt-AO')} Kz
                        </span>
                        <span className="text-neutral-500 text-[10px] block">
                          Limite: {row.limitAOA.toLocaleString('pt-AO')} Kz
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          onClick={() => openSettleModal(row)}
                          className="px-3 py-1.5 rounded-lg bg-[#005A2B] hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center gap-1"
                        >
                          <ArrowDownLeft className="w-3 h-3 text-[#FFC107]" />
                          <span>Liquidar / Limite</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* SubTab 2: Searchable Ride History */}
      {subTab === 'RIDES' && (
        <div className="bg-[#181818] border border-neutral-800 rounded-2xl overflow-hidden">
          {filteredRides.length === 0 ? (
            <div className="p-8 text-center text-xs text-neutral-500">
              Nenhuma corrida registada no Firestore.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-neutral-800 bg-[#141414] text-[10px] font-mono uppercase text-neutral-400">
                    <th className="py-3 px-4">Corrida</th>
                    <th className="py-3 px-4">Passageiro / Motorista</th>
                    <th className="py-3 px-4">Estado</th>
                    <th className="py-3 px-4 text-right">Valor (85/15)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-800/70">
                  {filteredRides.map((r) => {
                    const fee = Math.round((r.estimatedPriceAOA || 500) * 0.15);
                    return (
                      <tr
                        key={r.id}
                        onClick={() => onSelectRide(r)}
                        className="hover:bg-neutral-800/40 cursor-pointer"
                      >
                        <td className="py-3 px-4">
                          <p className="font-semibold text-white">
                            {r.originName} → {r.destinationName}
                          </p>
                          <p className="text-[10px] font-mono text-neutral-500">{r.id}</p>
                        </td>
                        <td className="py-3 px-4 text-neutral-300">
                          <p>{r.passengerName}</p>
                          <p className="text-[11px] text-neutral-500">{r.driverName || 'Sem motorista'}</p>
                        </td>
                        <td className="py-3 px-4">
                          <span className="px-2 py-0.5 rounded bg-neutral-900 border border-neutral-700 font-mono text-[10px] uppercase text-amber-300">
                            {r.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-mono">
                          <span className="text-white font-bold">
                            {r.estimatedPriceAOA.toLocaleString('pt-AO')} Kz
                          </span>
                          <span className="text-[10px] text-emerald-400 block">
                            15%: {fee.toLocaleString('pt-AO')} Kz
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* SubTab 3: Cash Settlements */}
      {subTab === 'SETTLEMENTS' && (
        <div className="bg-[#181818] border border-neutral-800 rounded-2xl overflow-hidden">
          {filteredSettlements.length === 0 ? (
            <div className="p-8 text-center text-xs text-neutral-500">
              Nenhuma liquidação de caixa registada ainda em `settlements`.
            </div>
          ) : (
            <div className="divide-y divide-neutral-800/70">
              {filteredSettlements.map((s) => (
                <div key={s.id} className="p-4 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <p className="font-semibold text-white">
                      {s.driverName} • <span className="font-mono text-emerald-400">+{s.amountAOA.toLocaleString('pt-AO')} Kz</span>
                    </p>
                    <p className="text-[11px] text-neutral-400 mt-0.5">
                      {s.referenceNote} • Dívida restante: {s.remainingDebtAOA.toLocaleString('pt-AO')} Kz
                    </p>
                  </div>
                  <div className="text-right font-mono text-[10px] text-neutral-500">
                    <p>{s.actorEmail}</p>
                    <p>{new Date(s.createdAt).toLocaleString('pt-AO')}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SubTab 4: Immutable RBAC Audit Log */}
      {subTab === 'AUDIT' && (
        <div className="bg-[#181818] border border-neutral-800 rounded-2xl overflow-hidden">
          {auditLogs.length === 0 ? (
            <div className="p-8 text-center text-xs text-neutral-500">
              Sem registos em `audit_logs` até ao momento.
            </div>
          ) : (
            <div className="divide-y divide-neutral-800/70">
              {auditLogs.map((log) => (
                <div key={log.id} className="p-3.5 flex items-start justify-between gap-3 text-xs">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <ShieldCheck className="w-4 h-4 text-[#FFC107] shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="font-semibold text-white">{log.summary}</p>
                      <p className="text-[10px] font-mono text-neutral-400">
                        {log.action} • {log.targetType}:{log.targetId}
                      </p>
                    </div>
                  </div>
                  <div className="text-right text-[10px] font-mono text-neutral-500 shrink-0">
                    <p>{log.actorEmail}</p>
                    <p>{new Date(log.createdAt).toLocaleString('pt-AO')}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Settlement / Credit Limit Modal */}
      {settleTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
          <div className="w-full max-w-md bg-[#181818] border border-neutral-700 rounded-2xl p-4 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Wallet className="w-4 h-4 text-emerald-400" />
                  <span>Caixa 85/15 — {settleTarget.driver.name}</span>
                </h3>
                <p className="text-[11px] font-mono text-neutral-400">
                  Dívida em aberto: {settleTarget.openDebtAOA.toLocaleString('pt-AO')} Kz
                </p>
              </div>
              <button
                onClick={() => setSettleTarget(null)}
                className="text-neutral-400 hover:text-white"
                title="Fechar modal"
                aria-label="Fechar modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleRecordSettlement} className="space-y-3 text-xs">
              <div>
                <label className="block text-neutral-400 mb-1">Valor Recebido / Liquidado (Kz)</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={settleAmount}
                  onChange={(e) => setSettleAmount(e.target.value)}
                  className="w-full bg-[#121212] border border-neutral-800 rounded-xl px-3 py-2.5 text-white font-mono"
                />
              </div>
              <div>
                <label className="block text-neutral-400 mb-1">Referência / Comprovativo</label>
                <input
                  type="text"
                  required
                  value={settleNote}
                  onChange={(e) => setSettleNote(e.target.value)}
                  placeholder="Ex: Multicaixa Express / Depósito BAI #123"
                  className="w-full bg-[#121212] border border-neutral-800 rounded-xl px-3 py-2.5 text-white"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 rounded-xl bg-[#005A2B] hover:bg-emerald-700 disabled:opacity-50 text-white font-bold"
              >
                {busy ? 'A registar...' : 'Registar Liquidação / Depósito Recebido'}
              </button>
            </form>

            <div className="pt-3 border-t border-neutral-800 space-y-2 text-xs">
              <label className="block text-neutral-400">Limite Máximo de Dívida p/ Bloqueio (Kz)</label>
              <div className="flex gap-2">
                <input
                  type="number"
                  min={1000}
                  step={500}
                  value={creditLimitInput}
                  onChange={(e) => setCreditLimitInput(e.target.value)}
                  className="flex-1 bg-[#121212] border border-neutral-800 rounded-xl px-3 py-2 text-white font-mono"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleSaveCreditLimit}
                  className="px-3.5 py-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-white font-semibold"
                >
                  Guardar Limite
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
