/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { useSystem } from '../../context/SystemContext';
import {
  approveDriverVerificationBySuperAdmin,
  AuthenticatedDriverProfile,
  registerDriverAccountBySuperAdmin,
  subscribeToSuperAdminDriversList
} from '../../services/authService';
import {
  Users,
  Car,
  FileCheck2,
  CheckCircle2,
  XCircle,
  Clock,
  ShieldCheck,
  Search,
  Filter,
  ExternalLink,
  Award,
  AlertTriangle,
  FileText,
  UserPlus,
  Mail,
  Volume2,
  X
} from 'lucide-react';

interface DriverApplication {
  id: string;
  name: string;
  phone: string;
  city: string;
  experienceYears: number;
  vehicleModel: string;
  vehiclePlate: string;
  vehicleYear: number;
  inspectionStatus: 'APPROVED' | 'PENDING' | 'REJECTED';
  documentStatus: 'VERIFIED' | 'UNDER_REVIEW' | 'REJECTED';
  overallStatus: 'APPROVED' | 'IN_QUEUE' | 'SUSPENDED';
  rating: number;
  completedTrips: number;
  appliedDate: string;
}

export const DriverFleetManagement: React.FC = () => {
  const { drivers, resolvedAuthRole } = useSystem();
  const [selectedTab, setSelectedTab] = useState<'POOL' | 'ONBOARDING' | 'INSPECTIONS' | 'REGISTER_AUTH'>('POOL');
  const [searchQuery, setSearchQuery] = useState('');
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Real Firestore drivers registered via Progressive Onboarding or Super Admin
  const [liveDrivers, setLiveDrivers] = useState<AuthenticatedDriverProfile[]>([]);
  const [approvingUid, setApprovingUid] = useState<string | null>(null);
  const [docPreview, setDocPreview] = useState<{ title: string; url: string } | null>(null);

  // Firebase Auth Driver Registration Form State
  const [drvName, setDrvName] = useState('');
  const [drvEmail, setDrvEmail] = useState('');
  const [drvPassword, setDrvPassword] = useState('');
  const [drvPhone, setDrvPhone] = useState('');
  const [drvVehicleModel, setDrvVehicleModel] = useState('');
  const [drvVehiclePlate, setDrvVehiclePlate] = useState('');
  const [isRegisteringDriver, setIsRegisteringDriver] = useState(false);

  useEffect(() => {
    if (resolvedAuthRole !== 'SUPER_ADMIN') return;
    const unsub = subscribeToSuperAdminDriversList((list) => {
      setLiveDrivers(list);
    });
    return () => unsub();
  }, [resolvedAuthRole]);

  const [applications, setApplications] = useState<DriverApplication[]>([
    {
      id: 'drv-app-101',
      name: 'Bernardo Samuele',
      phone: '+244 923 112 233',
      city: 'Luanda (Cazenga)',
      experienceYears: 4,
      vehicleModel: 'Toyota Corolla 1.6',
      vehiclePlate: 'LD-44-22-KJ',
      vehicleYear: 2021,
      inspectionStatus: 'APPROVED',
      documentStatus: 'VERIFIED',
      overallStatus: 'APPROVED',
      rating: 4.92,
      completedTrips: 342,
      appliedDate: '2026-08-15'
    },
    {
      id: 'drv-app-102',
      name: 'João Baptista Kiala',
      phone: '+244 912 889 900',
      city: 'Luanda (Talatona)',
      experienceYears: 6,
      vehicleModel: 'Hyundai Accent',
      vehiclePlate: 'LD-88-99-PL',
      vehicleYear: 2022,
      inspectionStatus: 'APPROVED',
      documentStatus: 'UNDER_REVIEW',
      overallStatus: 'IN_QUEUE',
      rating: 0,
      completedTrips: 0,
      appliedDate: '2026-08-28'
    },
    {
      id: 'drv-app-103',
      name: 'Paulo Ndongala',
      phone: '+244 945 001 928',
      city: 'Luanda (Viana)',
      experienceYears: 2,
      vehicleModel: 'Kia Picanto',
      vehiclePlate: 'LD-11-77-MN',
      vehicleYear: 2017,
      inspectionStatus: 'PENDING',
      documentStatus: 'UNDER_REVIEW',
      overallStatus: 'IN_QUEUE',
      rating: 0,
      completedTrips: 0,
      appliedDate: '2026-08-29'
    }
  ]);

  const handleApprove = (id: string) => {
    setApplications(prev => prev.map(a => a.id === id ? { ...a, overallStatus: 'APPROVED', documentStatus: 'VERIFIED', inspectionStatus: 'APPROVED' } : a));
    setActionMessage(`Candidatura ${id} aprovada com sucesso. Credenciais de acesso enviadas via SMS/WhatsApp.`);
    setTimeout(() => setActionMessage(null), 4000);
  };

  const handleReject = (id: string) => {
    setApplications(prev => prev.map(a => a.id === id ? { ...a, overallStatus: 'SUSPENDED' } : a));
    setActionMessage(`Candidatura ${id} recusada com base no Cap. 09 (Padrões de Frota).`);
    setTimeout(() => setActionMessage(null), 4000);
  };

  const handleApproveFirestoreDriver = async (driver: AuthenticatedDriverProfile) => {
    if (approvingUid) return;
    setActionError(null);
    setActionMessage(null);
    setApprovingUid(driver.uid);
    try {
      await approveDriverVerificationBySuperAdmin(driver.uid);
      setActionMessage(`Selo Verificado ativado para ${driver.name} (verified: true).`);
      setTimeout(() => setActionMessage(null), 4000);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Erro ao ativar selo verificado.');
    } finally {
      setApprovingUid(null);
    }
  };

  const handleRegisterFirebaseDriver = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isRegisteringDriver) return;
    setActionError(null);
    setActionMessage(null);
    setIsRegisteringDriver(true);

    try {
      const res = await registerDriverAccountBySuperAdmin({
        name: drvName,
        email: drvEmail,
        password: drvPassword,
        phone: drvPhone,
        vehicleModel: drvVehicleModel,
        vehiclePlate: drvVehiclePlate
      });

      setActionMessage(
        `Motorista ${drvName.trim()} cadastrado (UID: ${res.uid}). Link de verificação enviado para ${res.email}.`
      );
      setDrvName('');
      setDrvEmail('');
      setDrvPassword('');
      setDrvPhone('');
      setDrvVehicleModel('');
      setDrvVehiclePlate('');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Erro ao registar motorista no Firebase Auth.');
    } finally {
      setIsRegisteringDriver(false);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Header */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-[#FFC107]/20 border border-[#FFC107]/40 flex items-center justify-center text-[#FFC107]">
            <Car className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              15. Motoristas & Gestão de Frota
              <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-[#FFC107]/10 text-[#FFC107] border border-[#FFC107]/30">
                Cap. 09 Padrões Soberanos
              </span>
            </h2>
            <p className="text-xs text-neutral-400">
              Onboarding, inspeções técnicas, homologação documental e auditoria de desempenho
            </p>
          </div>
        </div>

        {/* Global Summary */}
        <div className="flex items-center gap-3">
          <div className="bg-neutral-950 border border-neutral-800 px-3.5 py-1.5 rounded-xl text-center">
            <span className="text-[10px] text-neutral-400 uppercase font-mono block">Frota Cadastrada</span>
            <span className="text-base font-black font-mono text-white">{applications.length + drivers.length}</span>
          </div>
          <div className="bg-neutral-950 border border-amber-800/40 px-3.5 py-1.5 rounded-xl text-center">
            <span className="text-[10px] text-amber-400 uppercase font-mono block">Na Fila de Homologação</span>
            <span className="text-base font-black font-mono text-[#FFC107]">
              {applications.filter((a) => a.overallStatus === 'IN_QUEUE').length +
                liveDrivers.filter((d) => !d.verified).length}
            </span>
          </div>
        </div>
      </div>

      {actionMessage && (
        <div className="bg-emerald-950/80 border border-emerald-500/80 rounded-xl p-3.5 text-emerald-200 text-xs flex items-center gap-2.5 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
          <span>{actionMessage}</span>
        </div>
      )}

      {actionError && (
        <div className="bg-red-950/80 border border-red-500/80 rounded-xl p-3.5 text-red-200 text-xs flex items-center gap-2.5 animate-in fade-in">
          <AlertTriangle className="w-4 h-4 text-red-400 flex-shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-neutral-800 pb-3">
        <button
          onClick={() => setSelectedTab('POOL')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            selectedTab === 'POOL' ? 'bg-[#005A2B] text-white shadow' : 'bg-neutral-900 text-neutral-400 hover:text-white'
          }`}
        >
          Pool Ativo ({drivers.length} Motoristas)
        </button>
        <button
          onClick={() => setSelectedTab('REGISTER_AUTH')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
            selectedTab === 'REGISTER_AUTH' ? 'bg-[#005A2B] text-white shadow' : 'bg-neutral-900 text-neutral-400 hover:text-white'
          }`}
        >
          <UserPlus className="w-3.5 h-3.5 text-[#FFC107]" />
          <span>Cadastrar Motorista (Auth)</span>
        </button>
        <button
          onClick={() => setSelectedTab('ONBOARDING')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
            selectedTab === 'ONBOARDING' ? 'bg-[#005A2B] text-white shadow' : 'bg-neutral-900 text-neutral-400 hover:text-white'
          }`}
        >
          <span>Fila de Onboarding & Documentos</span>
          <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-amber-500 text-neutral-950 font-black">
            {applications.filter((a) => a.overallStatus === 'IN_QUEUE').length +
              liveDrivers.filter((d) => !d.verified).length}
          </span>
        </button>
        <button
          onClick={() => setSelectedTab('INSPECTIONS')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            selectedTab === 'INSPECTIONS' ? 'bg-[#005A2B] text-white shadow' : 'bg-neutral-900 text-neutral-400 hover:text-white'
          }`}
        >
          Inspeções Veiculares & Segurança
        </button>
      </div>

      {/* Firebase Auth Isolated Driver Registration View */}
      {selectedTab === 'REGISTER_AUTH' && (
        <form
          onSubmit={(e) => void handleRegisterFirebaseDriver(e)}
          className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 space-y-4"
        >
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Mail className="w-4 h-4 text-[#FFC107]" />
              <span>Criar Conta Isolada de Motorista (Firebase Auth + Verificação de E-mail)</span>
            </h3>
            <p className="text-xs text-neutral-400">
              Cria a conta no Firebase Auth sem terminar a sua sessão de Super Admin, envia automaticamente o link de verificação por e-mail e isola carteira e corridas no Firestore.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div className="space-y-1">
              <label className="text-neutral-300 font-medium block">Nome Completo</label>
              <input
                type="text"
                required
                value={drvName}
                onChange={(e) => setDrvName(e.target.value)}
                placeholder="Ex: Manuel Sebastião"
                className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="space-y-1">
              <label className="text-neutral-300 font-medium block">E-mail do Motorista</label>
              <input
                type="email"
                required
                value={drvEmail}
                onChange={(e) => setDrvEmail(e.target.value)}
                placeholder="motorista@exemplo.com"
                className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="space-y-1">
              <label className="text-neutral-300 font-medium block">Senha Inicial (mín. 6 caracteres)</label>
              <input
                type="password"
                required
                minLength={6}
                value={drvPassword}
                onChange={(e) => setDrvPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="space-y-1">
              <label className="text-neutral-300 font-medium block">Telefone (+244)</label>
              <input
                type="tel"
                required
                value={drvPhone}
                onChange={(e) => setDrvPhone(e.target.value)}
                placeholder="+244 923 000 000"
                className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="space-y-1">
              <label className="text-neutral-300 font-medium block">Modelo da Viatura</label>
              <input
                type="text"
                required
                value={drvVehicleModel}
                onChange={(e) => setDrvVehicleModel(e.target.value)}
                placeholder="Ex: Hyundai i10 Grand"
                className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="space-y-1">
              <label className="text-neutral-300 font-medium block">Matrícula</label>
              <input
                type="text"
                required
                value={drvVehiclePlate}
                onChange={(e) => setDrvVehiclePlate(e.target.value)}
                placeholder="Ex: LD-42-89-HZ"
                className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-white uppercase font-mono focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={isRegisteringDriver}
            className="px-5 py-2.5 rounded-xl bg-[#005A2B] hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-xs flex items-center gap-2 transition-colors"
          >
            {isRegisteringDriver ? (
              <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            ) : (
              <UserPlus className="w-4 h-4 text-[#FFC107]" />
            )}
            <span>Criar Conta &amp; Enviar Link de Verificação</span>
          </button>
        </form>
      )}

      {/* Onboarding / Queue View */}
      {selectedTab === 'ONBOARDING' && (
        <div className="space-y-4">
          {/* Real Firestore Progressive Onboarding Drivers */}
          {liveDrivers.length > 0 && (
            <div className="space-y-2.5">
              <div className="bg-neutral-900 border border-emerald-500/30 rounded-xl p-4">
                <h3 className="text-sm font-bold text-white mb-1 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  <span>Motoristas Reais — Funil Progressivo (Firestore)</span>
                </h3>
                <p className="text-xs text-neutral-400">
                  Revise documentos submetidos (Livrete, BI, Carta) e ative o selo Verificado com 1 clique.
                </p>
              </div>

              {liveDrivers.map((drv) => (
                <div
                  key={drv.uid}
                  className="bg-neutral-900 border border-neutral-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <strong className="text-white text-sm">{drv.name}</strong>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-neutral-950 border border-neutral-800 text-neutral-300">
                        Passo {drv.onboardingStep}/4
                      </span>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                        drv.verified
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : drv.docsSubmitted
                          ? 'bg-amber-500/20 text-amber-300'
                          : 'bg-neutral-800 text-neutral-300'
                      }`}>
                        {drv.verified ? 'VERIFICADO' : drv.docsSubmitted ? 'DOCS SUBMETIDOS' : 'NÃO VERIFICADO'}
                      </span>
                    </div>

                    <div className="text-xs text-neutral-400 flex flex-wrap items-center gap-3">
                      <span>{drv.email}</span>
                      <span>Tel: <strong className="text-neutral-200">{drv.phone || 'N/D'}</strong></span>
                      <span>Viatura: <strong className="text-neutral-200">{drv.vehicleModel}</strong> ({drv.vehiclePlate})</span>
                      {drv.licenseNumber && (
                        <span>Licença: <strong className="text-neutral-200 font-mono">{drv.licenseNumber}</strong></span>
                      )}
                      <span>Corridas: <strong className="text-emerald-400">{drv.completedTrips}</strong></span>
                    </div>

                    {drv.docUrls && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {drv.docUrls.livrete && (
                          <button
                            type="button"
                            onClick={() => setDocPreview({ title: `${drv.name} · Livrete`, url: drv.docUrls!.livrete! })}
                            className="px-2.5 py-1 rounded-lg bg-neutral-950 hover:bg-neutral-800 border border-neutral-700 text-[11px] text-emerald-300 font-semibold flex items-center gap-1"
                          >
                            <FileText className="w-3 h-3" />
                            <span>Ver Livrete</span>
                          </button>
                        )}
                        {drv.docUrls.bi && (
                          <button
                            type="button"
                            onClick={() => setDocPreview({ title: `${drv.name} · Bilhete de Identidade`, url: drv.docUrls!.bi! })}
                            className="px-2.5 py-1 rounded-lg bg-neutral-950 hover:bg-neutral-800 border border-neutral-700 text-[11px] text-emerald-300 font-semibold flex items-center gap-1"
                          >
                            <FileText className="w-3 h-3" />
                            <span>Ver BI</span>
                          </button>
                        )}
                        {drv.docUrls.carta && (
                          <button
                            type="button"
                            onClick={() => setDocPreview({ title: `${drv.name} · Carta de Condução`, url: drv.docUrls!.carta! })}
                            className="px-2.5 py-1 rounded-lg bg-neutral-950 hover:bg-neutral-800 border border-neutral-700 text-[11px] text-emerald-300 font-semibold flex items-center gap-1"
                          >
                            <FileText className="w-3 h-3" />
                            <span>Ver Carta</span>
                          </button>
                        )}
                        {drv.welcomeAudioUrl && (
                          <span className="px-2.5 py-1 rounded-lg bg-neutral-950 border border-neutral-800 text-[11px] text-[#FFC107] inline-flex items-center gap-1">
                            <Volume2 className="w-3 h-3" />
                            <span>Voz 4s gravada</span>
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {!drv.verified ? (
                      <button
                        type="button"
                        disabled={approvingUid === drv.uid}
                        onClick={() => void handleApproveFirestoreDriver(drv)}
                        className="px-3.5 py-2 rounded-xl bg-[#005A2B] hover:bg-emerald-600 disabled:opacity-50 text-white font-bold text-xs flex items-center gap-1.5 transition-colors"
                      >
                        <CheckCircle2 className="w-4 h-4 text-[#FFC107]" />
                        <span>{approvingUid === drv.uid ? 'A ativar...' : 'Ativar Verificado'}</span>
                      </button>
                    ) : (
                      <span className="text-xs font-bold text-emerald-400 px-3 py-1.5 rounded-lg bg-emerald-950 border border-emerald-800">
                        Selo Verificado Ativo
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
            <h3 className="text-sm font-bold text-white mb-1">Candidaturas Submetidas & Verificação de Documentos</h3>
            <p className="text-xs text-neutral-400">
              Validação de Carta de Condução Profissional (Ligeiro/Pesado), Registo Criminal e Livrete do Veículo.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3">
            {applications.map((app) => (
              <div key={app.id} className="bg-neutral-900 border border-neutral-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-white bg-neutral-950 px-2 py-0.5 rounded border border-neutral-800">
                      {app.id}
                    </span>
                    <strong className="text-white text-sm">{app.name}</strong>
                    <span className="text-xs text-neutral-400 font-mono">({app.phone})</span>
                  </div>
                  <div className="text-xs text-neutral-400 flex items-center gap-3">
                    <span>Veículo: <strong className="text-neutral-200">{app.vehicleModel}</strong> ({app.vehiclePlate})</span>
                    <span>Ano: <strong className="text-neutral-200">{app.vehicleYear}</strong></span>
                    <span>Local: <strong className="text-neutral-200">{app.city}</strong></span>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <span className={`text-[10px] font-mono px-2 py-0.5 rounded font-bold uppercase block ${
                      app.documentStatus === 'VERIFIED' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-amber-500/20 text-amber-400'
                    }`}>
                      Doc: {app.documentStatus}
                    </span>
                    <span className="text-[10px] text-neutral-500 font-mono">Submetido: {app.appliedDate}</span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {app.overallStatus !== 'APPROVED' ? (
                      <>
                        <button
                          onClick={() => handleApprove(app.id)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1 transition-colors"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Aprovar</span>
                        </button>
                        <button
                          onClick={() => handleReject(app.id)}
                          className="px-3 py-1.5 rounded-lg bg-neutral-800 hover:bg-red-900/50 text-neutral-300 hover:text-red-300 text-xs transition-colors"
                        >
                          Rejeitar
                        </button>
                      </>
                    ) : (
                      <span className="text-xs font-bold text-emerald-400 px-3 py-1.5 rounded-lg bg-emerald-950 border border-emerald-800">
                        Ativo na Frota
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Pool View */}
      {selectedTab === 'POOL' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {drivers.map((drv) => (
              <div key={drv.id} className="bg-neutral-900 border border-neutral-800 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-neutral-800">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                    <strong className="text-white text-sm">{drv.name}</strong>
                  </div>
                  <span className="text-xs font-mono font-bold text-[#FFC107] bg-neutral-950 px-2 py-0.5 rounded border border-neutral-800">
                    ⭐ {drv.rating.toFixed(2)} ({drv.totalTrips} viagens)
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs bg-neutral-950 p-2.5 rounded-lg border border-neutral-800">
                  <div>
                    <span className="text-[10px] text-neutral-500 font-mono uppercase block">Veículo</span>
                    <span className="text-neutral-200">{drv.vehicleModel}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-neutral-500 font-mono uppercase block">Matrícula</span>
                    <span className="text-amber-400 font-mono font-bold">{drv.vehiclePlate}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-neutral-500 font-mono uppercase block">Geohash Luanda</span>
                    <span className="text-emerald-400 font-mono font-bold">{drv.geohash}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-neutral-500 font-mono uppercase block">Status</span>
                    <span className={`font-bold ${drv.status !== 'offline' ? 'text-emerald-300' : 'text-neutral-500'}`}>
                      {drv.status.toUpperCase()}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Inspections View */}
      {selectedTab === 'INSPECTIONS' && (
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 space-y-4">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span>Critérios de Inspeção Técnica Veicular (Portaria DNV Luanda)</span>
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div className="bg-neutral-950 p-3 rounded-lg border border-neutral-800">
              <strong className="text-white block mb-1">1. Segurança Ativa</strong>
              <p className="text-neutral-400">Pneus com sulco &gt; 1.6mm, travões ABS operacionais, cintos em todos os 5 assentos.</p>
            </div>
            <div className="bg-neutral-950 p-3 rounded-lg border border-neutral-800">
              <strong className="text-white block mb-1">2. Conforto & Climatização</strong>
              <p className="text-neutral-400">Ar condicionado obrigatório para calor de Luanda, estofos sem rasgões e higienizados.</p>
            </div>
            <div className="bg-neutral-950 p-3 rounded-lg border border-neutral-800">
              <strong className="text-white block mb-1">3. Idade Máxima da Frota</strong>
              <p className="text-neutral-400">Máximo 10 anos de fabrico (Standard) e 6 anos (Comfort/VIP) para homologação.</p>
            </div>
          </div>
        </div>
      )}

      {/* Inline Document Lightbox Preview */}
      {docPreview && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={docPreview.title}
        >
          <div className="w-full max-w-xl bg-neutral-900 border border-neutral-700 rounded-2xl p-4 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-white">{docPreview.title}</h4>
              <button
                type="button"
                onClick={() => setDocPreview(null)}
                className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800"
                aria-label="Fechar pré-visualização"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-[70vh] overflow-auto rounded-xl bg-neutral-950 border border-neutral-800 p-2 flex items-center justify-center">
              {docPreview.url.includes('application/pdf') || docPreview.url.toLowerCase().includes('.pdf') ? (
                <iframe
                  src={docPreview.url}
                  title={docPreview.title}
                  className="w-full h-[60vh] rounded-lg"
                />
              ) : (
                <img
                  src={docPreview.url}
                  alt={docPreview.title}
                  className="max-w-full max-h-[65vh] object-contain rounded-lg"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
