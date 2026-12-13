/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * RIDING.ao — Global Command Palette (Ctrl+K) inside /master
 * Instant search across real Firestore drivers, plates, rides, and all operational/engineering tabs.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MasterTab } from '../../utils/spaRouter';
import { OpsDriverRecord } from '../../services/masterOpsService';
import { FirestoreRideDocument } from '../../services/realtimeRidesService';
import {
  Search,
  Car,
  Navigation,
  Radio,
  Users,
  Wallet,
  Sliders,
  Terminal,
  X,
  ArrowRight
} from 'lucide-react';

interface MasterCommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  drivers: OpsDriverRecord[];
  rides: FirestoreRideDocument[];
  onSelectTab: (tab: MasterTab) => void;
  onSelectDriver: (driver: OpsDriverRecord) => void;
  onSelectRide: (ride: FirestoreRideDocument) => void;
}

const QUICK_TABS: { id: MasterTab; label: string; group: string }[] = [
  { id: 'live', label: 'Aba 1: Ao Vivo (Radar & Alertas)', group: 'Operação' },
  { id: 'fleet_ops', label: 'Aba 2: Frota & Auditoria de Motoristas', group: 'Operação' },
  { id: 'cash', label: 'Aba 3: Caixa (85/15 Dinheiro & Liquidação)', group: 'Operação' },
  { id: 'rules', label: 'Aba 4: Regras Tarifárias & Dinâmica', group: 'Operação' },
  { id: 'shell', label: '1. V2 Unified Shell & RBAC', group: 'Engenharia / Lab' },
  { id: 'simulator', label: '2. Simulador Dual (Web/PWA)', group: 'Engenharia / Lab' },
  { id: 'constitution', label: '3. Constituição RIDING.ao (FROZEN)', group: 'Engenharia / Lab' },
  { id: 'matching', label: '4. Motor de Matching (K-Ring)', group: 'Engenharia / Lab' },
  { id: 'topology', label: '5. Topologia & Rede', group: 'Engenharia / Lab' },
  { id: 'database', label: '6. Bancos & Dados (Firestore / SQL)', group: 'Engenharia / Lab' },
  { id: 'finance', label: '7. Cadeia Financeira (Cap 17)', group: 'Engenharia / Lab' },
  { id: 'gmail', label: '8. Gmail & Recibos Workspace', group: 'Engenharia / Lab' },
  { id: 'chat', label: '9. Google Chat & Frota', group: 'Engenharia / Lab' },
  { id: 'tests', label: '10. Testes de Integração (8 Suítes)', group: 'Engenharia / Lab' },
  { id: 'api', label: '11. APIs & Payloads Sandbox', group: 'Engenharia / Lab' },
  { id: 'design', label: '12. Design System RIDING.ao', group: 'Engenharia / Lab' },
  { id: 'analytics', label: '13. Eventos & Auditoria Stream', group: 'Engenharia / Lab' },
  { id: 'operations', label: '14. Central de Viagens & Despacho (Legado)', group: 'Engenharia / Lab' },
  { id: 'fleet', label: '15. Motoristas & Frota (Legado)', group: 'Engenharia / Lab' },
  { id: 'security', label: '16. Segurança & Anti-Fraude (Shamir)', group: 'Engenharia / Lab' },
  { id: 'sre', label: '17. Observabilidade & SRE', group: 'Engenharia / Lab' },
  { id: 'cicd', label: '18. CI/CD & Ambientes', group: 'Engenharia / Lab' }
];

export const MasterCommandPalette: React.FC<MasterCommandPaletteProps> = ({
  isOpen,
  onClose,
  drivers,
  rides,
  onSelectTab,
  onSelectDriver,
  onSelectRide
}) => {
  const [queryText, setQueryText] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setQueryText('');
      setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const q = queryText.trim().toLowerCase();

  const matchedDrivers = useMemo(() => {
    if (!q) return drivers.slice(0, 5);
    return drivers
      .filter(
        (d) =>
          d.name.toLowerCase().includes(q) ||
          d.vehiclePlate.toLowerCase().includes(q) ||
          d.vehicleModel.toLowerCase().includes(q) ||
          d.phone.toLowerCase().includes(q) ||
          d.email.toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [drivers, q]);

  const matchedRides = useMemo(() => {
    if (!q) return rides.slice(0, 4);
    return rides
      .filter(
        (r) =>
          r.id.toLowerCase().includes(q) ||
          r.originName.toLowerCase().includes(q) ||
          r.destinationName.toLowerCase().includes(q) ||
          r.passengerName.toLowerCase().includes(q) ||
          (r.driverName || '').toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [rides, q]);

  const matchedTabs = useMemo(() => {
    if (!q) return QUICK_TABS.slice(0, 4);
    return QUICK_TABS.filter(
      (t) => t.label.toLowerCase().includes(q) || t.group.toLowerCase().includes(q) || t.id.includes(q)
    ).slice(0, 8);
  }, [q]);

  if (!isOpen) return null;

  const getTabIcon = (id: MasterTab) => {
    if (id === 'live') return <Radio className="w-4 h-4 text-emerald-400" />;
    if (id === 'fleet_ops') return <Users className="w-4 h-4 text-[#FFC107]" />;
    if (id === 'cash') return <Wallet className="w-4 h-4 text-emerald-400" />;
    if (id === 'rules') return <Sliders className="w-4 h-4 text-amber-300" />;
    return <Terminal className="w-4 h-4 text-neutral-400" />;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] px-4 bg-black/70 backdrop-blur-xs animate-in fade-in duration-100">
      <div className="fixed inset-0" onClick={onClose} />
      <div className="relative z-10 w-full max-w-2xl bg-[#181818] border border-neutral-700 rounded-2xl shadow-2xl overflow-hidden">
        {/* Search Header */}
        <div className="flex items-center gap-3 px-3.5 py-2.5 border-b border-neutral-800 bg-[#141414]">
          <Search className="w-4 h-4 text-[#FFC107] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Pesquisar motorista, matrícula (LD-...), ID de corrida ou módulo..."
            className="flex-1 bg-transparent text-sm text-white placeholder-neutral-500 focus:outline-none"
          />
          <span className="hidden sm:inline px-1.5 py-0.5 rounded bg-neutral-800 text-[10px] font-mono text-neutral-400">
            ESC
          </span>
          <button
            onClick={onClose}
            className="text-neutral-400 hover:text-white"
            title="Fechar pesquisa"
            aria-label="Fechar pesquisa"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Results */}
        <div className="max-h-[65vh] overflow-y-auto p-2.5 space-y-2.5">
          {/* Drivers */}
          <div>
            <p className="px-2 pb-1.5 text-[10px] font-mono uppercase tracking-wider text-neutral-500">
              Motoristas & Matrículas ({matchedDrivers.length})
            </p>
            {matchedDrivers.length === 0 ? (
              <p className="px-2 py-1.5 text-xs text-neutral-500">Sem motoristas correspondentes.</p>
            ) : (
              <div className="space-y-1">
                {matchedDrivers.map((d) => (
                  <button
                    key={d.uid}
                    onClick={() => {
                      onSelectDriver(d);
                      onClose();
                    }}
                    className="w-full px-3 py-2 rounded-xl hover:bg-neutral-800/80 flex items-center justify-between gap-3 text-left transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Car className="w-4 h-4 text-[#FFC107] shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-white truncate">{d.name}</p>
                        <p className="text-[11px] font-mono text-neutral-400 truncate">
                          {d.vehiclePlate || 'Sem matrícula'} • {d.vehicleModel || 'Viatura'} • {d.phone || d.email}
                        </p>
                      </div>
                    </div>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-neutral-900 border border-neutral-700 text-neutral-300 shrink-0">
                      {d.status === 'online' ? 'ONLINE' : d.accountStatus === 'suspended' ? 'SUSPENSO' : 'OFFLINE'}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Rides */}
          <div>
            <p className="px-2 pb-1.5 text-[10px] font-mono uppercase tracking-wider text-neutral-500">
              Corridas Firestore ({matchedRides.length})
            </p>
            {matchedRides.length === 0 ? (
              <p className="px-2 py-1.5 text-xs text-neutral-500">Sem corridas correspondentes.</p>
            ) : (
              <div className="space-y-1">
                {matchedRides.map((r) => (
                  <button
                    key={r.id}
                    onClick={() => {
                      onSelectRide(r);
                      onClose();
                    }}
                    className="w-full px-3 py-2 rounded-xl hover:bg-neutral-800/80 flex items-center justify-between gap-3 text-left transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Navigation className="w-4 h-4 text-emerald-400 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-white truncate">
                          {r.originName} → {r.destinationName}
                        </p>
                        <p className="text-[11px] font-mono text-neutral-400 truncate">
                          {r.id} • {r.passengerName} • {r.driverName || 'Sem motorista'}
                        </p>
                      </div>
                    </div>
                    <span className="text-[10px] font-mono text-[#FFC107] shrink-0">
                      {r.estimatedPriceAOA.toLocaleString('pt-AO')} Kz
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Tabs & Modules */}
          <div>
            <p className="px-2 pb-1.5 text-[10px] font-mono uppercase tracking-wider text-neutral-500">
              Navegação Rápida
            </p>
            <div className="space-y-1">
              {matchedTabs.map((t) => (
                <button
                  key={t.id}
                  onClick={() => {
                    onSelectTab(t.id);
                    onClose();
                  }}
                  className="w-full px-3 py-2 rounded-xl hover:bg-neutral-800/80 flex items-center justify-between gap-3 text-left transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {getTabIcon(t.id)}
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-white truncate">{t.label}</p>
                      <p className="text-[10px] font-mono text-neutral-500">{t.group}</p>
                    </div>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-neutral-500" />
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
