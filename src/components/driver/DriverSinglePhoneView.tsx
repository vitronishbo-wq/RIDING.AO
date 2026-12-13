import React from 'react';
import { DriverProductionCockpit } from './DriverProductionCockpit';
import { useSystem } from '../../context/SystemContext';
import { ArrowLeft, LogOut, Shield } from 'lucide-react';

export const DriverSinglePhoneView: React.FC = () => {
  const { returnToPublicView, logoutAccount, resolvedAuthRole, setShellMode } = useSystem();

  return (
    <div className="flex flex-col items-center justify-center min-h-[100dvh] w-full bg-neutral-950 sm:py-4 animate-in fade-in duration-200">
      {/* Desktop external return helper bar (Cockpit itself also includes an in-screen Passageiro button) */}
      <div className="hidden sm:flex w-full max-w-[390px] mb-2.5 items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={returnToPublicView}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-neutral-200 hover:text-white text-xs font-semibold transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-emerald-400" />
            <span>Passageiro</span>
          </button>

          {resolvedAuthRole === 'SUPER_ADMIN' && (
            <button
              type="button"
              onClick={() => setShellMode('master_ecosystem')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#005A2B]/80 hover:bg-[#005A2B] border border-emerald-500/30 text-white text-xs font-semibold transition-colors"
            >
              <Shield className="w-3.5 h-3.5 text-[#FFC107]" />
              <span>Admin</span>
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => void logoutAccount()}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-neutral-900 hover:bg-red-950/70 border border-neutral-800 hover:border-red-800/60 text-neutral-300 hover:text-red-200 text-xs font-medium transition-colors"
        >
          <LogOut className="w-3.5 h-3.5 text-red-400" />
          <span>Sair</span>
        </button>
      </div>

      {/* Responsive Production Driving Cockpit (Full-screen on mobile, phone frame on desktop) */}
      <div className="w-full h-[100dvh] sm:w-[390px] sm:h-[740px] sm:rounded-[30px] sm:border sm:border-neutral-800 sm:shadow-2xl overflow-hidden bg-[#070B11]">
        <DriverProductionCockpit />
      </div>
    </div>
  );
};
