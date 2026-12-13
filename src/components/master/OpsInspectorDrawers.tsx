/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * RIDING.ao — Contextual Slide-Over Drawers for Super Admin Speed UX
 * Displays Driver inspection (BI, Carta, Livrete, 4s voice greeting, RBAC actions)
 * and Ride inspection (Live status, Route, Viaja Comigo Emergency Link).
 */

import React, { useState } from 'react';
import {
  auditApproveDriver,
  auditCreateEmergencyLiveShare,
  auditRequestDriverCorrection,
  auditSetDriverAccountStatus,
  OpsDriverRecord
} from '../../services/masterOpsService';
import { FirestoreRideDocument } from '../../services/realtimeRidesService';
import { useSystem } from '../../context/SystemContext';
import {
  X,
  ShieldCheck,
  ShieldAlert,
  Phone,
  MessageCircle,
  Car,
  FileText,
  Volume2,
  CheckCircle2,
  AlertTriangle,
  Ban,
  RotateCcw,
  Navigation,
  Share2,
  Copy,
  Check,
  Eye,
  Clock,
  Wallet
} from 'lucide-react';

interface DriverDrawerProps {
  driver: OpsDriverRecord | null;
  rides: FirestoreRideDocument[];
  onClose: () => void;
  onJumpToCash?: (driverUid: string) => void;
  onSelectRide?: (ride: FirestoreRideDocument) => void;
}

export const DriverInspectionDrawer: React.FC<DriverDrawerProps> = ({
  driver,
  rides,
  onClose,
  onJumpToCash,
  onSelectRide
}) => {
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [correctionOpen, setCorrectionOpen] = useState(false);
  const [correctionNote, setCorrectionNote] = useState('');
  const [suspendReason, setSuspendReason] = useState('');
  const [docPreview, setDocPreview] = useState<{ label: string; url: string } | null>(null);

  if (!driver) return null;

  const driverRides = rides.filter((r) => r.driverId === driver.uid).slice(0, 6);
  const cleanPhone = driver.phone.replace(/[^\d+]/g, '');
  const waDigits = driver.phone.replace(/\D/g, '');
  const waHref = waDigits ? `https://wa.me/${waDigits.startsWith('244') ? waDigits : `244${waDigits}`}` : undefined;

  const runAction = async (key: string, fn: () => Promise<string>) => {
    setBusyAction(key);
    setFeedback(null);
    try {
      const msg = await fn();
      setFeedback({ type: 'ok', text: msg });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Falha ao executar ação auditada.'
      });
    } finally {
      setBusyAction(null);
    }
  };

  const docEntries: { key: 'bi' | 'carta' | 'livrete'; label: string; url?: string }[] = [
    { key: 'bi', label: 'Bilhete de Identidade (BI)', url: driver.docUrls?.bi },
    { key: 'carta', label: 'Carta de Condução', url: driver.docUrls?.carta },
    { key: 'livrete', label: 'Livrete da Viatura', url: driver.docUrls?.livrete }
  ];

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="flex-1" onClick={onClose} />
      <aside className="w-full max-w-xl bg-[#161616] border-l border-neutral-800 h-full overflow-y-auto shadow-2xl flex flex-col">
        {/* Header */}
        <div className="sticky top-0 z-10 bg-[#181818] border-b border-neutral-800 px-4 py-3 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-base font-bold text-white truncate">{driver.name}</h3>
              {driver.verified ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-950 border border-emerald-500/40 text-emerald-300 text-[10px] font-bold">
                  <ShieldCheck className="w-3 h-3" />
                  Selo Verificado
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-950 border border-amber-500/40 text-amber-300 text-[10px] font-bold">
                  <Clock className="w-3 h-3" />
                  Não Verificado
                </span>
              )}
              {driver.accountStatus === 'suspended' || driver.accountStatus === 'blocked' ? (
                <span className="px-2 py-0.5 rounded bg-red-950 border border-red-500/40 text-red-300 text-[10px] font-bold uppercase">
                  Suspenso
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded bg-neutral-800 border border-neutral-700 text-neutral-300 text-[10px] font-mono">
                  Passo {driver.onboardingStep}/4
                </span>
              )}
            </div>
            <p className="text-xs text-neutral-400 font-mono mt-0.5 truncate">
              {driver.email || 'Sem e-mail'} • UID: {driver.uid}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-400 hover:text-white transition-colors"
            title="Fechar gaveta"
            aria-label="Fechar gaveta"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 space-y-3 flex-1">
          {feedback && (
            <div
              className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
                feedback.type === 'ok'
                  ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-200'
                  : 'bg-red-950/60 border-red-500/40 text-red-200'
              }`}
            >
              {feedback.type === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          {/* Direct Call & WhatsApp */}
          <div className="grid grid-cols-2 gap-2.5">
            {cleanPhone ? (
              <a
                href={`tel:${cleanPhone}`}
                className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-xs font-semibold text-white transition-colors"
              >
                <Phone className="w-3.5 h-3.5 text-emerald-400" />
                <span>Ligar ({driver.phone})</span>
              </a>
            ) : (
              <div className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-neutral-900/50 border border-neutral-800 text-xs text-neutral-500">
                <Phone className="w-3.5 h-3.5" />
                <span>Sem telefone</span>
              </div>
            )}

            {waHref ? (
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-[#005A2B]/40 hover:bg-[#005A2B]/60 border border-emerald-500/40 text-xs font-semibold text-emerald-200 transition-colors"
              >
                <MessageCircle className="w-3.5 h-3.5 text-emerald-400" />
                <span>WhatsApp Direto</span>
              </a>
            ) : (
              <div className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-neutral-900/50 border border-neutral-800 text-xs text-neutral-500">
                <MessageCircle className="w-3.5 h-3.5" />
                <span>WhatsApp indisponível</span>
              </div>
            )}
          </div>

          {/* Vehicle & Cash Summary */}
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-[#1B1B1B] border border-neutral-800 rounded-xl p-3.5 space-y-1.5">
              <div className="flex items-center gap-1.5 text-[11px] font-mono uppercase text-neutral-400">
                <Car className="w-3.5 h-3.5 text-[#FFC107]" />
                <span>Viatura & Licença</span>
              </div>
              <p className="text-sm font-semibold text-white">
                {driver.vehicleModel || 'Viatura por preencher'}
              </p>
              <p className="text-xs font-mono text-amber-300">
                Matrícula: {driver.vehiclePlate || '---'}
              </p>
              <p className="text-[11px] text-neutral-400">
                Carta nº: {driver.licenseNumber || '---'} • {driver.address || 'Luanda'}
              </p>
            </div>

            <div className="bg-[#1B1B1B] border border-neutral-800 rounded-xl p-3.5 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-mono uppercase text-neutral-400">
                <span className="flex items-center gap-1.5">
                  <Wallet className="w-3.5 h-3.5 text-emerald-400" />
                  Caixa 85/15
                </span>
                {onJumpToCash && (
                  <button
                    onClick={() => onJumpToCash(driver.uid)}
                    className="text-[10px] text-[#FFC107] hover:underline font-semibold"
                  >
                    Abrir Caixa
                  </button>
                )}
              </div>
              <p className="text-sm font-bold text-white font-mono">
                Dívida 15%: {driver.commissionDebtAOA.toLocaleString('pt-AO')} Kz
              </p>
              <p className="text-[11px] text-neutral-400 font-mono">
                Limite bloqueio: {driver.cashCreditLimitAOA.toLocaleString('pt-AO')} Kz
              </p>
              <p className="text-[11px] text-neutral-400">
                Corridas: <strong className="text-white">{driver.completedTrips}</strong> • Rating:{' '}
                <strong className="text-amber-300">{driver.rating.toFixed(1)}★</strong>
              </p>
            </div>
          </div>

          {/* 4s Welcome Voice Greeting Player */}
          <div className="bg-[#1B1B1B] border border-neutral-800 rounded-xl p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-neutral-200">
                <Volume2 className="w-4 h-4 text-[#FFC107]" />
                Saudação de Voz (4 segundos)
              </span>
              <span className="text-[10px] font-mono text-neutral-500">
                {driver.welcomeAudioUrl ? 'Gravada' : 'Ainda sem gravação'}
              </span>
            </div>
            {driver.welcomeAudioUrl ? (
              <audio controls src={driver.welcomeAudioUrl} className="w-full h-9" />
            ) : (
              <p className="text-[11px] text-neutral-500">
                O motorista ainda não gravou a saudação de voz de 4 segundos.
              </p>
            )}
          </div>

          {/* Documents: BI, Carta, Livrete */}
          <div className="bg-[#1B1B1B] border border-neutral-800 rounded-xl p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-neutral-200">
                <FileText className="w-4 h-4 text-emerald-400" />
                Documentos Submetidos (BI, Carta, Livrete)
              </span>
              <span className="text-[10px] font-mono text-neutral-400">
                {driver.docsSubmitted ? 'Submetidos' : 'Pendentes'}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {docEntries.map((docItem) => (
                <div
                  key={docItem.key}
                  className="rounded-lg border border-neutral-800 bg-neutral-900/70 p-2.5 flex flex-col justify-between gap-2"
                >
                  <span className="text-[11px] font-medium text-neutral-300 leading-tight">
                    {docItem.label}
                  </span>
                  {docItem.url ? (
                    <button
                      onClick={() => setDocPreview({ label: docItem.label, url: docItem.url! })}
                      className="inline-flex items-center justify-center gap-1 py-1 px-2 rounded bg-[#005A2B]/50 hover:bg-[#005A2B] border border-emerald-500/30 text-[10px] font-semibold text-emerald-200 transition-colors"
                    >
                      <Eye className="w-3 h-3" />
                      <span>Inspecionar</span>
                    </button>
                  ) : (
                    <span className="text-[10px] font-mono text-neutral-500">Não enviado</span>
                  )}
                </div>
              ))}
            </div>

            {driver.correctionNote && (
              <div className="p-2.5 rounded-lg bg-amber-950/40 border border-amber-500/30 text-[11px] text-amber-200">
                <strong>Último pedido de correção:</strong> {driver.correctionNote}
              </div>
            )}
          </div>

          {/* Inline Document Lightbox Preview */}
          {docPreview && (
            <div className="bg-neutral-950 border border-neutral-700 rounded-xl p-3 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-white">{docPreview.label}</span>
                <button
                  onClick={() => setDocPreview(null)}
                  className="text-neutral-400 hover:text-white text-[11px]"
                >
                  Fechar
                </button>
              </div>
              {docPreview.url.toLowerCase().includes('pdf') ? (
                <iframe
                  src={docPreview.url}
                  title={docPreview.label}
                  className="w-full h-64 rounded border border-neutral-800 bg-white"
                />
              ) : (
                <img
                  src={docPreview.url}
                  alt={docPreview.label}
                  className="w-full max-h-72 object-contain rounded border border-neutral-800 bg-black"
                />
              )}
            </div>
          )}

          {/* Audited RBAC Actions */}
          <div className="bg-[#1B1B1B] border border-neutral-800 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-neutral-300">
                Ações Auditadas (RBAC Real)
              </span>
              <span className="text-[10px] font-mono text-neutral-500">Grava em audit_logs</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                disabled={busyAction !== null}
                onClick={() =>
                  runAction('approve', async () => {
                    await auditApproveDriver(driver.uid, driver.name);
                    return `Selo Verificado aprovado e auditado para ${driver.name}.`;
                  })
                }
                className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-[#005A2B] hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold transition-colors"
              >
                <ShieldCheck className="w-4 h-4 text-[#FFC107]" />
                <span>{busyAction === 'approve' ? 'A aprovar...' : 'Aprovar / Selo Verificado'}</span>
              </button>

              <button
                disabled={busyAction !== null}
                onClick={() => setCorrectionOpen((prev) => !prev)}
                className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-amber-950/60 hover:bg-amber-900/70 border border-amber-500/40 text-amber-200 text-xs font-bold transition-colors"
              >
                <AlertTriangle className="w-4 h-4" />
                <span>Pedir Correção</span>
              </button>
            </div>

            {correctionOpen && (
              <div className="p-3 rounded-xl bg-neutral-900 border border-neutral-700 space-y-2">
                <textarea
                  value={correctionNote}
                  onChange={(e) => setCorrectionNote(e.target.value)}
                  placeholder="Ex: Foto do Livrete ilegível ou Carta de Condução expirada..."
                  rows={2}
                  className="w-full bg-[#141414] border border-neutral-700 rounded-lg px-3 py-2 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-amber-400"
                />
                <div className="flex justify-end gap-2">
                  <button
                    onClick={() => setCorrectionOpen(false)}
                    className="px-3 py-1.5 rounded-lg text-xs text-neutral-400 hover:text-white"
                  >
                    Cancelar
                  </button>
                  <button
                    disabled={busyAction !== null || !correctionNote.trim()}
                    onClick={() =>
                      runAction('correction', async () => {
                        await auditRequestDriverCorrection(driver.uid, driver.name, correctionNote);
                        setCorrectionNote('');
                        setCorrectionOpen(false);
                        return `Pedido de correção registado e auditado para ${driver.name}.`;
                      })
                    }
                    className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-neutral-950 text-xs font-bold"
                  >
                    {busyAction === 'correction' ? 'A enviar...' : 'Confirmar Pedido'}
                  </button>
                </div>
              </div>
            )}

            <div className="pt-2 border-t border-neutral-800 space-y-2">
              {driver.accountStatus === 'suspended' || driver.accountStatus === 'blocked' ? (
                <button
                  disabled={busyAction !== null}
                  onClick={() =>
                    runAction('reactivate', async () => {
                      await auditSetDriverAccountStatus(driver.uid, driver.name, 'active', 'Reativado pelo Super Admin');
                      return `Conta de ${driver.name} reativada e auditada.`;
                    })
                  }
                  className="w-full flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-emerald-950/60 hover:bg-emerald-900/70 border border-emerald-500/40 text-emerald-200 text-xs font-bold transition-colors"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>{busyAction === 'reactivate' ? 'A reativar...' : 'Reativar Motorista'}</span>
                </button>
              ) : (
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={suspendReason}
                    onChange={(e) => setSuspendReason(e.target.value)}
                    placeholder="Motivo da suspensão (opcional)..."
                    className="flex-1 bg-[#141414] border border-neutral-700 rounded-xl px-3 py-2 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-red-500"
                  />
                  <button
                    disabled={busyAction !== null}
                    onClick={() =>
                      runAction('suspend', async () => {
                        await auditSetDriverAccountStatus(driver.uid, driver.name, 'suspended', suspendReason);
                        setSuspendReason('');
                        return `Motorista ${driver.name} suspenso (status offline forçado).`;
                      })
                    }
                    className="flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-red-950/70 hover:bg-red-700 border border-red-700/70 disabled:opacity-50 text-red-100 text-xs font-bold transition-colors shrink-0"
                  >
                    <Ban className="w-3.5 h-3.5" />
                    <span>{busyAction === 'suspend' ? '...' : 'Suspender'}</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Recent Rides by this driver */}
          <div className="space-y-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-400">
              Últimas Corridas ({driverRides.length})
            </h4>
            {driverRides.length === 0 ? (
              <p className="text-xs text-neutral-500 bg-[#1B1B1B] border border-neutral-800 rounded-xl p-3">
                Nenhuma corrida registada no Firestore para este motorista.
              </p>
            ) : (
              <div className="space-y-1.5">
                {driverRides.map((r) => (
                  <button
                    key={r.id}
                    onClick={() => onSelectRide?.(r)}
                    className="w-full text-left p-2.5 rounded-xl bg-[#1B1B1B] hover:bg-neutral-800/80 border border-neutral-800 flex items-center justify-between gap-2 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-white truncate">
                        {r.originName} → {r.destinationName}
                      </p>
                      <p className="text-[10px] font-mono text-neutral-400">
                        {r.status.toUpperCase()} • {r.paymentMethod || 'CASH'}
                      </p>
                    </div>
                    <span className="text-xs font-bold font-mono text-[#FFC107] shrink-0">
                      {r.estimatedPriceAOA.toLocaleString('pt-AO')} Kz
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
};

interface RideDrawerProps {
  ride: FirestoreRideDocument | null;
  driver?: OpsDriverRecord | null;
  onClose: () => void;
  onSelectDriver?: (driver: OpsDriverRecord) => void;
}

export const RideInspectionDrawer: React.FC<RideDrawerProps> = ({
  ride,
  driver,
  onClose,
  onSelectDriver
}) => {
  const { setActiveLiveShareId, navigateSpaRoute } = useSystem();
  const [sharing, setSharing] = useState(false);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [shareId, setShareId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!ride) return null;

  const gross = Math.max(500, Math.round(ride.estimatedPriceAOA || 500));
  const platformFee = Math.round(gross * 0.15);
  const driverShare = gross - platformFee;

  const handleEmergencyShare = async () => {
    setSharing(true);
    setErrorMsg(null);
    try {
      const res = await auditCreateEmergencyLiveShare(ride);
      setShareUrl(res.url);
      setShareId(res.shareId);
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(res.url).catch(() => {});
        setCopied(true);
        setTimeout(() => setCopied(false), 3000);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao gerar link de emergência.');
    } finally {
      setSharing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="flex-1" onClick={onClose} />
      <aside className="w-full max-w-lg bg-[#161616] border-l border-neutral-800 h-full overflow-y-auto shadow-2xl flex flex-col">
        <div className="sticky top-0 z-10 bg-[#181818] border-b border-neutral-800 px-4 py-3 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Navigation className="w-4 h-4 text-emerald-400" />
              <h3 className="text-sm font-bold text-white truncate">Corrida {ride.id}</h3>
              <span className="px-2 py-0.5 rounded bg-neutral-800 border border-neutral-700 text-[10px] font-mono uppercase text-amber-300">
                {ride.status}
              </span>
            </div>
            <p className="text-[11px] font-mono text-neutral-400 mt-0.5">
              {ride.createdAt ? new Date(ride.createdAt).toLocaleString('pt-AO') : 'Sem data'}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-400 hover:text-white"
            title="Fechar gaveta"
            aria-label="Fechar gaveta"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-950/60 border border-red-500/40 text-red-200 text-xs">
              {errorMsg}
            </div>
          )}

          {/* Route */}
          <div className="bg-[#1B1B1B] border border-neutral-800 rounded-xl p-3 space-y-2">
            <div>
              <span className="text-[10px] font-mono uppercase text-emerald-400">Origem</span>
              <p className="text-sm font-semibold text-white">{ride.originName}</p>
            </div>
            <div className="border-t border-neutral-800 pt-2">
              <span className="text-[10px] font-mono uppercase text-amber-400">Destino</span>
              <p className="text-sm font-semibold text-white">{ride.destinationName}</p>
            </div>
          </div>

          {/* Split 85/15 */}
          <div className="bg-[#1B1B1B] border border-neutral-800 rounded-xl p-4 grid grid-cols-3 gap-2 text-center">
            <div>
              <span className="text-[10px] text-neutral-400 uppercase block">Tarifa ({ride.paymentMethod || 'CASH'})</span>
              <span className="text-sm font-bold font-mono text-white">{gross.toLocaleString('pt-AO')} Kz</span>
            </div>
            <div>
              <span className="text-[10px] text-neutral-400 uppercase block">Motorista (85%)</span>
              <span className="text-sm font-bold font-mono text-emerald-400">{driverShare.toLocaleString('pt-AO')} Kz</span>
            </div>
            <div>
              <span className="text-[10px] text-neutral-400 uppercase block">RIDING (15%)</span>
              <span className="text-sm font-bold font-mono text-[#FFC107]">{platformFee.toLocaleString('pt-AO')} Kz</span>
            </div>
          </div>

          {/* Actors */}
          <div className="bg-[#1B1B1B] border border-neutral-800 rounded-xl p-4 space-y-2.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-neutral-400">Passageiro:</span>
              <span className="font-semibold text-white">
                {ride.passengerName} {ride.passengerPhone ? `(${ride.passengerPhone})` : ''}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-neutral-400">Motorista:</span>
              {driver && onSelectDriver ? (
                <button
                  onClick={() => onSelectDriver(driver)}
                  className="font-semibold text-emerald-400 hover:underline"
                >
                  {driver.name} ({driver.vehiclePlate || 'Ver perfil'})
                </button>
              ) : (
                <span className="font-semibold text-neutral-200">
                  {ride.driverName || 'A aguardar atribuição'}
                </span>
              )}
            </div>
          </div>

          {/* Emergency Viaja Comigo */}
          <div className="bg-[#1B1B1B] border border-emerald-500/30 rounded-xl p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                <Share2 className="w-4 h-4" />
                Viaja Comigo (Emergência / Segurança)
              </span>
            </div>
            <button
              disabled={sharing}
              onClick={handleEmergencyShare}
              className="w-full py-2.5 px-3 rounded-xl bg-[#005A2B] hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors"
            >
              <ShieldAlert className="w-4 h-4 text-[#FFC107]" />
              <span>{sharing ? 'A gerar link auditado...' : 'Gerar Link "Viaja Comigo" Agora'}</span>
            </button>

            {shareUrl && (
              <div className="p-2.5 rounded-lg bg-neutral-950 border border-neutral-800 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-mono text-emerald-300 truncate">{shareUrl}</span>
                  <span className="text-[10px] text-emerald-400 flex items-center gap-1 shrink-0">
                    {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    {copied ? 'Copiado' : 'Pronto'}
                  </span>
                </div>
                <div className="flex gap-2">
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(`RIDING.ao — Acompanhar viagem em tempo real: ${shareUrl}`)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 py-1.5 px-2 rounded bg-emerald-950 hover:bg-emerald-900 border border-emerald-500/40 text-emerald-200 text-[11px] font-semibold text-center"
                  >
                    Partilhar WhatsApp
                  </a>
                  {shareId && (
                    <button
                      onClick={() => {
                        setActiveLiveShareId(shareId);
                        navigateSpaRoute(`/live/${shareId}`);
                        onClose();
                      }}
                      className="flex-1 py-1.5 px-2 rounded bg-neutral-800 hover:bg-neutral-700 text-white text-[11px] font-semibold"
                    >
                      Abrir Painel Live
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
};
