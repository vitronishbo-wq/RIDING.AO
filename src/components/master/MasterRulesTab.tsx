/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * ABA 4: REGRAS (MasterRulesTab)
 * Edição limpa de tarifa mínima (500 Kz), preço/km, comissão 85/15 e dinâmica
 * persistida no Firestore (`settings/global`) com validação RBAC e log em `audit_logs`.
 */

import React, { useEffect, useState } from 'react';
import {
  auditUpdateGlobalRules,
  DEFAULT_GLOBAL_RULES,
  OpsAuditLogRecord,
  OpsGlobalRulesRecord
} from '../../services/masterOpsService';
import { useSystem } from '../../context/SystemContext';
import { Sliders, CheckCircle2, AlertTriangle, ShieldCheck, Save } from 'lucide-react';

interface MasterRulesTabProps {
  globalRules: OpsGlobalRulesRecord | null;
  auditLogs: OpsAuditLogRecord[];
}

export const MasterRulesTab: React.FC<MasterRulesTabProps> = ({ globalRules, auditLogs }) => {
  const { pricingConfig, updatePricingConfig, updateCommercialPolicy } = useSystem();

  const [minRideFloorAOA, setMinRideFloorAOA] = useState<number>(
    globalRules?.minRideFloorAOA ?? Math.max(500, pricingConfig.minFareAOA)
  );
  const [baseFareAOA, setBaseFareAOA] = useState<number>(
    globalRules?.baseFareAOA ?? pricingConfig.baseFareAOA
  );
  const [perKmFareAOA, setPerKmFareAOA] = useState<number>(
    globalRules?.perKmFareAOA ?? pricingConfig.perKmFareAOA
  );
  const [perMinuteFareAOA, setPerMinuteFareAOA] = useState<number>(
    globalRules?.perMinuteFareAOA ?? pricingConfig.perMinuteFareAOA
  );
  const [driverSharePercentage, setDriverSharePercentage] = useState<number>(
    globalRules?.driverSharePercentage ?? 85
  );
  const [dynamicMultiplier, setDynamicMultiplier] = useState<number>(
    globalRules?.dynamicMultiplier ?? pricingConfig.dynamicMultiplier
  );
  const [defaultCashCreditLimitAOA, setDefaultCashCreditLimitAOA] = useState<number>(
    globalRules?.defaultCashCreditLimitAOA ?? DEFAULT_GLOBAL_RULES.defaultCashCreditLimitAOA
  );

  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (!globalRules) return;
    setMinRideFloorAOA(Math.max(500, globalRules.minRideFloorAOA));
    setBaseFareAOA(globalRules.baseFareAOA);
    setPerKmFareAOA(globalRules.perKmFareAOA);
    setPerMinuteFareAOA(globalRules.perMinuteFareAOA);
    setDriverSharePercentage(globalRules.driverSharePercentage);
    setDynamicMultiplier(globalRules.dynamicMultiplier);
    setDefaultCashCreditLimitAOA(globalRules.defaultCashCreditLimitAOA);
  }, [globalRules]);

  const platformSharePercentage = 100 - driverSharePercentage;
  const sampleDistanceKm = 5;
  const sampleDurationMin = 14;
  const samplePrice = Math.max(
    Math.max(500, minRideFloorAOA),
    Math.round(
      (baseFareAOA + sampleDistanceKm * perKmFareAOA + sampleDurationMin * perMinuteFareAOA) * dynamicMultiplier
    )
  );

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const saved = await auditUpdateGlobalRules({
        minRideFloorAOA,
        baseFareAOA,
        perKmFareAOA,
        perMinuteFareAOA,
        dynamicMultiplier,
        defaultCashCreditLimitAOA,
        driverSharePercentage,
        commissionPercentage: platformSharePercentage
      });

      updatePricingConfig({
        minFareAOA: saved.minRideFloorAOA,
        baseFareAOA: saved.baseFareAOA,
        perKmFareAOA: saved.perKmFareAOA,
        perMinuteFareAOA: saved.perMinuteFareAOA,
        dynamicMultiplier: saved.dynamicMultiplier
      });
      updateCommercialPolicy({
        minRideFloorAOA: saved.minRideFloorAOA,
        commissionPercentage: Number((saved.commissionPercentage / 100).toFixed(2))
      });

      setFeedback({
        type: 'ok',
        text: `Regras persistidas em settings/global e registadas no log de auditoria.`
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Não foi possível guardar as regras.'
      });
    } finally {
      setSaving(false);
    }
  };

  const rulesLogs = auditLogs.filter((l) => l.targetType === 'RULES').slice(0, 6);

  return (
    <div className="space-y-3 animate-in fade-in duration-150">
      <div className="bg-[#181818] border border-neutral-800 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-sm font-bold text-white flex items-center gap-2">
          <Sliders className="w-4 h-4 text-[#FFC107]" />
          <span>Regras Tarifárias, Split 85/15 & Dinâmica (settings/global)</span>
        </h2>
        {globalRules?.updatedAt && (
          <span className="text-[11px] font-mono text-neutral-400">
            Última gravação: {new Date(globalRules.updatedAt).toLocaleString('pt-AO')}
          </span>
        )}
      </div>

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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        <form
          onSubmit={handleSave}
          className="lg:col-span-7 bg-[#181818] border border-neutral-800 rounded-2xl p-4 space-y-3 text-xs"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-neutral-400 mb-1.5 font-medium">
                Tarifa Mínima Soberana (Kz, min 500)
              </label>
              <input
                type="number"
                min={500}
                step={50}
                value={minRideFloorAOA}
                onChange={(e) => setMinRideFloorAOA(Math.max(500, Number(e.target.value)))}
                className="w-full bg-[#121212] border border-neutral-800 rounded-xl px-3 py-2.5 text-white font-mono"
              />
            </div>

            <div>
              <label className="block text-neutral-400 mb-1.5 font-medium">
                Tarifa Base de Arranque (Kz)
              </label>
              <input
                type="number"
                min={100}
                step={50}
                value={baseFareAOA}
                onChange={(e) => setBaseFareAOA(Number(e.target.value))}
                className="w-full bg-[#121212] border border-neutral-800 rounded-xl px-3 py-2.5 text-white font-mono"
              />
            </div>

            <div>
              <label className="block text-neutral-400 mb-1.5 font-medium">
                Preço por Quilómetro (Kz/km)
              </label>
              <input
                type="number"
                min={50}
                step={10}
                value={perKmFareAOA}
                onChange={(e) => setPerKmFareAOA(Number(e.target.value))}
                className="w-full bg-[#121212] border border-neutral-800 rounded-xl px-3 py-2.5 text-white font-mono"
              />
            </div>

            <div>
              <label className="block text-neutral-400 mb-1.5 font-medium">
                Preço por Minuto (Kz/min)
              </label>
              <input
                type="number"
                min={0}
                step={5}
                value={perMinuteFareAOA}
                onChange={(e) => setPerMinuteFareAOA(Number(e.target.value))}
                className="w-full bg-[#121212] border border-neutral-800 rounded-xl px-3 py-2.5 text-white font-mono"
              />
            </div>

            <div>
              <label className="block text-neutral-400 mb-1.5 font-medium">
                Split Motorista / Plataforma ({driverSharePercentage}% / {platformSharePercentage}%)
              </label>
              <input
                type="range"
                min={70}
                max={95}
                value={driverSharePercentage}
                onChange={(e) => setDriverSharePercentage(Number(e.target.value))}
                className="w-full accent-emerald-500 mt-2"
              />
            </div>

            <div>
              <label className="block text-neutral-400 mb-1.5 font-medium">
                Multiplicador Dinâmico ({dynamicMultiplier.toFixed(2)}x)
              </label>
              <input
                type="range"
                min={1}
                max={2.5}
                step={0.05}
                value={dynamicMultiplier}
                onChange={(e) => setDynamicMultiplier(Number(e.target.value))}
                className="w-full accent-[#FFC107] mt-2"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-neutral-400 mb-1.5 font-medium">
                Limite Padrão de Dívida em Dinheiro p/ Bloqueio (Kz)
              </label>
              <input
                type="number"
                min={1000}
                step={500}
                value={defaultCashCreditLimitAOA}
                onChange={(e) => setDefaultCashCreditLimitAOA(Number(e.target.value))}
                className="w-full bg-[#121212] border border-neutral-800 rounded-xl px-3 py-2.5 text-white font-mono"
              />
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-xl bg-[#005A2B] hover:bg-emerald-700 disabled:opacity-50 text-white font-bold flex items-center gap-2 transition-colors"
            >
              <Save className="w-4 h-4 text-[#FFC107]" />
              <span>{saving ? 'A gravar...' : 'Guardar Regras Auditadas'}</span>
            </button>
          </div>
        </form>

        {/* Live Quote Preview & Rules Audit */}
        <div className="lg:col-span-5 space-y-3">
          <div className="bg-[#181818] border border-neutral-800 rounded-2xl p-3.5 space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-300">
              Pré-visualização (Corrida Exemplo: 5 km • 14 min)
            </h3>
            <div className="p-3 rounded-xl bg-[#121212] border border-neutral-800 space-y-1.5 text-xs font-mono">
              <div className="flex justify-between">
                <span className="text-neutral-400">Preço Passageiro:</span>
                <span className="text-lg font-bold text-white">{samplePrice.toLocaleString('pt-AO')} Kz</span>
              </div>
              <div className="flex justify-between text-emerald-400">
                <span>Motorista ({driverSharePercentage}%):</span>
                <span>{Math.round(samplePrice * (driverSharePercentage / 100)).toLocaleString('pt-AO')} Kz</span>
              </div>
              <div className="flex justify-between text-[#FFC107]">
                <span>Plataforma ({platformSharePercentage}%):</span>
                <span>{Math.round(samplePrice * (platformSharePercentage / 100)).toLocaleString('pt-AO')} Kz</span>
              </div>
            </div>
          </div>

          <div className="bg-[#181818] border border-neutral-800 rounded-2xl p-3.5 space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-300 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              Histórico de Alterações (audit_logs)
            </h3>
            {rulesLogs.length === 0 ? (
              <p className="text-xs text-neutral-500">Nenhuma alteração gravada recentemente.</p>
            ) : (
              <div className="space-y-2">
                {rulesLogs.map((l) => (
                  <div key={l.id} className="p-2.5 rounded-xl bg-[#121212] border border-neutral-800 text-[11px]">
                    <p className="text-white font-medium">{l.summary}</p>
                    <p className="text-neutral-500 font-mono mt-0.5">
                      {l.actorEmail} • {new Date(l.createdAt).toLocaleString('pt-AO')}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
