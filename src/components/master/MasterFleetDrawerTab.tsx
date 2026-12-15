/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * ABA 2: FROTA (MasterFleetDrawerTab)
 * Lista pesquisável de motoristas e viaturas reais do Firestore
 * Filtros: Pendentes | Ativos | Suspensos | Todos
 * Clicar num registo abre a gaveta contextual (DriverInspectionDrawer).
 */

import React, { useMemo, useState } from 'react';
import { registerDriverAccountBySuperAdmin } from '../../services/authService';
import { hasVerifiedRealSuperAdminAuth, OpsDriverRecord } from '../../services/masterOpsService';
import {
  Car,
  Search,
  ShieldCheck,
  Clock,
  Ban,
  UserPlus,
  Volume2,
  FileText,
  X,
  CheckCircle2,
  AlertTriangle
} from 'lucide-react';

interface MasterFleetDrawerTabProps {
  drivers: OpsDriverRecord[];
  onSelectDriver: (driver: OpsDriverRecord) => void;
}

type FleetFilter = 'PENDING' | 'ACTIVE' | 'SUSPENDED' | 'ALL';

export const MasterFleetDrawerTab: React.FC<MasterFleetDrawerTabProps> = ({ drivers, onSelectDriver }) => {
  const [filter, setFilter] = useState<FleetFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [newDriverModalOpen, setNewDriverModalOpen] = useState(false);

  // Real Driver Registration Form State
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [vehicleModel, setVehicleModel] = useState('');
  const [vehiclePlate, setVehiclePlate] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formMsg, setFormMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const realAuth = hasVerifiedRealSuperAdminAuth();

  const counts = useMemo(() => {
    let pending = 0;
    let active = 0;
    let suspended = 0;
    for (const d of drivers) {
      if (d.accountStatus === 'suspended' || d.accountStatus === 'blocked') {
        suspended++;
      } else if (!d.verified) {
        pending++;
      } else {
        active++;
      }
    }
    return { pending, active, suspended, all: drivers.length };
  }, [drivers]);

  const filteredDrivers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return drivers.filter((d) => {
      const isSuspended = d.accountStatus === 'suspended' || d.accountStatus === 'blocked';
      const isPending = !isSuspended && !d.verified;
      const isActive = !isSuspended && d.verified;

      if (filter === 'PENDING' && !isPending) return false;
      if (filter === 'ACTIVE' && !isActive) return false;
      if (filter === 'SUSPENDED' && !isSuspended) return false;

      if (!q) return true;
      return (
        d.name.toLowerCase().includes(q) ||
        d.vehiclePlate.toLowerCase().includes(q) ||
        d.vehicleModel.toLowerCase().includes(q) ||
        d.phone.toLowerCase().includes(q) ||
        d.email.toLowerCase().includes(q)
      );
    });
  }, [drivers, filter, searchQuery]);

  const handleCreateDriver = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFormMsg(null);
    try {
      const res = await registerDriverAccountBySuperAdmin({
        name,
        email,
        password,
        phone,
        vehicleModel,
        vehiclePlate
      });
      setFormMsg({
        type: 'ok',
        text: `Conta criada para ${res.email}. E-mail de verificação enviado.`
      });
      setName('');
      setEmail('');
      setPassword('');
      setPhone('');
      setVehicleModel('');
      setVehiclePlate('');
    } catch (err) {
      setFormMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao registar motorista.'
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-3 animate-in fade-in duration-150">
      {/* Header & Controls */}
      <div className="bg-[#181818] border border-neutral-800 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-sm font-bold text-white flex items-center gap-2">
          <Car className="w-4 h-4 text-[#FFC107]" />
          <span>Gestão Operacional de Frota ({drivers.length})</span>
        </h2>

        <button
          onClick={() => {
            setFormMsg(null);
            setNewDriverModalOpen(true);
          }}
          className="px-3.5 py-2 rounded-xl bg-[#005A2B] hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 transition-colors"
        >
          <UserPlus className="w-3.5 h-3.5 text-[#FFC107]" />
          <span>Novo Motorista (Auth)</span>
        </button>
      </div>

      {/* Filter Tabs + Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 bg-[#181818] border border-neutral-800 p-1 rounded-xl text-xs">
          {(
            [
              { id: 'ALL', label: 'Todos', count: counts.all },
              { id: 'PENDING', label: 'Pendentes', count: counts.pending },
              { id: 'ACTIVE', label: 'Ativos', count: counts.active },
              { id: 'SUSPENDED', label: 'Suspensos', count: counts.suspended }
            ] as { id: FleetFilter; label: string; count: number }[]
          ).map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 rounded-lg font-medium flex items-center gap-1.5 transition-colors ${
                filter === tab.id
                  ? 'bg-[#005A2B] text-white font-bold'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              <span>{tab.label}</span>
              <span className="font-mono text-[10px] px-1.5 py-0.2 rounded bg-black/30">
                {tab.count}
              </span>
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Procurar nome, matrícula, telefone..."
            className="w-full bg-[#181818] border border-neutral-800 rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-emerald-500"
          />
        </div>
      </div>

      {/* Real Fleet List */}
      {filteredDrivers.length === 0 ? (
        <div className="bg-[#181818] border border-neutral-800 rounded-2xl p-6 text-center space-y-1.5">
          <Car className="w-7 h-7 text-neutral-600 mx-auto" />
          <p className="text-xs font-semibold text-neutral-300">
            {realAuth
              ? 'Nenhum motorista encontrado para este filtro.'
              : 'Inicie sessão como Super Admin (fevereirosila1@gmail.com).'}
          </p>
        </div>
      ) : (
        <div className="bg-[#181818] border border-neutral-800 rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-neutral-800 bg-[#141414] text-[10px] font-mono uppercase text-neutral-400">
                  <th className="py-3 px-4">Motorista</th>
                  <th className="py-3 px-4">Viatura & Matrícula</th>
                  <th className="py-3 px-4">Estado</th>
                  <th className="py-3 px-4">Documentos & Voz</th>
                  <th className="py-3 px-4 text-right">Dívida 15%</th>
                  <th className="py-3 px-4 text-right">Corridas</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-800/70 text-xs">
                {filteredDrivers.map((d) => {
                  const isSuspended = d.accountStatus === 'suspended' || d.accountStatus === 'blocked';
                  return (
                    <tr
                      key={d.uid}
                      onClick={() => onSelectDriver(d)}
                      className="hover:bg-neutral-800/50 cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-4">
                        <p className="font-semibold text-white">{d.name}</p>
                        <p className="text-[11px] font-mono text-neutral-400">
                          {d.phone || 'Sem tel.'} • {d.email}
                        </p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="text-neutral-200">{d.vehicleModel || 'Por preencher'}</p>
                        <p className="text-[11px] font-mono text-amber-300">
                          {d.vehiclePlate || 'Sem matrícula'}
                        </p>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {isSuspended ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-950 border border-red-500/40 text-red-300 text-[10px] font-bold">
                              <Ban className="w-3 h-3" />
                              Suspenso
                            </span>
                          ) : d.verified ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-950 border border-emerald-500/40 text-emerald-300 text-[10px] font-bold">
                              <ShieldCheck className="w-3 h-3" />
                              Verificado
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-950 border border-amber-500/40 text-amber-300 text-[10px] font-bold">
                              <Clock className="w-3 h-3" />
                              Pendente
                            </span>
                          )}
                          <span
                            className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                              d.status === 'online'
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : 'bg-neutral-800 text-neutral-400'
                            }`}
                          >
                            {d.status === 'online' ? 'ONLINE' : 'OFFLINE'}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2 text-[11px] font-mono">
                          <span
                            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded ${
                              d.docsSubmitted
                                ? 'bg-emerald-950/60 text-emerald-300'
                                : 'bg-neutral-900 text-neutral-500'
                            }`}
                          >
                            <FileText className="w-3 h-3" />
                            {d.docsSubmitted ? 'BI/Carta/Liv' : 'Sem docs'}
                          </span>
                          {d.welcomeAudioUrl && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-950/50 text-amber-300">
                              <Volume2 className="w-3 h-3" />
                              4s
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-white">
                        {d.commissionDebtAOA.toLocaleString('pt-AO')} Kz
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-neutral-300">
                        {d.completedTrips}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Register Real Firebase Auth Driver Modal */}
      {newDriverModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
          <div className="w-full max-w-md bg-[#181818] border border-neutral-700 rounded-2xl p-4 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">Cadastrar Motorista (Firebase Auth)</h3>
              <button
                onClick={() => setNewDriverModalOpen(false)}
                className="text-neutral-400 hover:text-white"
                title="Fechar modal"
                aria-label="Fechar modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {formMsg && (
              <div
                className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
                  formMsg.type === 'ok'
                    ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-200'
                    : 'bg-red-950/60 border-red-500/40 text-red-200'
                }`}
              >
                {formMsg.type === 'ok' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                )}
                <span>{formMsg.text}</span>
              </div>
            )}

            <form onSubmit={handleCreateDriver} className="space-y-3 text-xs">
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nome completo"
                className="w-full bg-[#121212] border border-neutral-800 rounded-xl px-3 py-2.5 text-white"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="E-mail"
                  className="w-full bg-[#121212] border border-neutral-800 rounded-xl px-3 py-2.5 text-white"
                />
                <input
                  required
                  type="password"
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Palavra-passe (6+)"
                  className="w-full bg-[#121212] border border-neutral-800 rounded-xl px-3 py-2.5 text-white"
                />
              </div>
              <input
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Telemóvel (+244 9...)"
                className="w-full bg-[#121212] border border-neutral-800 rounded-xl px-3 py-2.5 text-white"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  required
                  value={vehicleModel}
                  onChange={(e) => setVehicleModel(e.target.value)}
                  placeholder="Modelo (ex: Hyundai i10)"
                  className="w-full bg-[#121212] border border-neutral-800 rounded-xl px-3 py-2.5 text-white"
                />
                <input
                  required
                  value={vehiclePlate}
                  onChange={(e) => setVehiclePlate(e.target.value)}
                  placeholder="Matrícula (LD-...)"
                  className="w-full bg-[#121212] border border-neutral-800 rounded-xl px-3 py-2.5 text-white font-mono uppercase"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 rounded-xl bg-[#005A2B] hover:bg-emerald-700 disabled:opacity-50 text-white font-bold"
              >
                {submitting ? 'A registar...' : 'Criar Conta & Enviar Verificação'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
