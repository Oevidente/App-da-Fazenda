import React, { useState, useEffect } from 'react';
import { Settings as SettingsIcon, Building2, User, RefreshCw, CheckCircle2, Layers } from 'lucide-react';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import ConfirmModal from './ConfirmModal';

interface SettingsProps {
  farmName: string;
  setFarmName: (name: string) => void;
  actionSignal?: { action: string; seq: number } | null;
}

export default function Settings({ farmName, setFarmName, actionSignal }: SettingsProps) {
  const [managerName, setManagerName] = useState(() => {
    return localStorage.getItem('agro_manager_name') || 'Bela de Souza';
  });
  const [farmAreaTotal, setFarmAreaTotal] = useState(() => {
    return localStorage.getItem('agro_farm_area_total') || '1248';
  });
  const [successMsg, setSuccessMsg] = useState('');
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);

  useEffect(() => {
    if (actionSignal?.action === 'reset-cache') {
      setResetConfirmOpen(true);
    }
  }, [actionSignal]);

  useEffect(() => {
    const unsubscribe = onSnapshot(
      doc(db, 'settings', 'farm'),
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data();
        if (typeof data.farmName === 'string' && data.farmName.trim()) {
          setFarmName(data.farmName);
          localStorage.setItem('agro_farm_name', data.farmName);
        }
        if (typeof data.managerName === 'string') {
          setManagerName(data.managerName);
          localStorage.setItem('agro_manager_name', data.managerName);
        }
        if (data.farmAreaTotal !== undefined) {
          const areaStr = String(data.farmAreaTotal);
          setFarmAreaTotal(areaStr);
          localStorage.setItem('agro_farm_area_total', areaStr);
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, 'settings/farm');
      }
    );

    return () => unsubscribe();
  }, [setFarmName]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedFarmName = farmName.trim() || 'Fazenda VerdeVale';
    const trimmedManager = managerName.trim();
    const numericArea = Number(farmAreaTotal) || 0;

    try {
      await setDoc(
        doc(db, 'settings', 'farm'),
        {
          farmName: trimmedFarmName,
          managerName: trimmedManager,
          farmAreaTotal: numericArea,
          updatedAt: Date.now()
        },
        { merge: true }
      );

      setFarmName(trimmedFarmName);
      localStorage.setItem('agro_farm_name', trimmedFarmName);
      localStorage.setItem('agro_manager_name', trimmedManager);
      localStorage.setItem('agro_farm_area_total', String(numericArea));

      // Dispatch custom event to notify other parts
      window.dispatchEvent(new Event('agro_settings_changed'));

      setSuccessMsg('Configurações salvas com sucesso!');
      setTimeout(() => setSuccessMsg(''), 3000);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'settings/farm');
    }
  };

  const handleResetData = () => {
    setResetConfirmOpen(true);
  };

  const handleConfirmReset = () => {
    localStorage.removeItem('verdevane-theme');
    localStorage.removeItem('agro_sidebar_expanded');
    localStorage.removeItem('agro_migrated_agro_tasks');
    localStorage.removeItem('agro_migrated_agro_inventory');
    localStorage.removeItem('agro_migrated_agro_team');
    localStorage.removeItem('agro_migrated_agro_units');
    setResetConfirmOpen(false);
    window.location.reload();
  };

  return (
    <div className="max-w-2xl mx-auto bg-white dark:bg-[#183028] border border-gray-100 dark:border-[#00843D]/20 rounded-3xl p-6 md:p-8 shadow-sm">
      <div className="flex items-center gap-3 mb-6 pb-4 border-b border-gray-100 dark:border-[#00843D]/10">
        <div className="p-2.5 bg-[#00843D]/10 rounded-2xl">
          <SettingsIcon className="w-6 h-6 text-[#00843D] dark:text-[#C7E995]" />
        </div>
        <div>
          <h3 className="text-xl font-semibold text-gray-800 dark:text-[#FEF3DF]">Configurações da Fazenda</h3>
          <p className="text-xs text-gray-500 dark:text-[#FEF3DF]/60">Customize as preferências do painel administrativo</p>
        </div>
      </div>

      {successMsg && (
        <div className="mb-6 bg-green-500/10 border border-green-500/20 text-green-700 dark:text-green-300 p-4 rounded-2xl flex items-center gap-2 text-sm font-semibold">
          <CheckCircle2 className="w-5 h-5 text-[#00843D] dark:text-[#C7E995]" />
          {successMsg}
        </div>
      )}

      <form onSubmit={handleSaveSettings} className="space-y-6">
        {/* Identity section */}
        <div className="space-y-4 pt-4 border-t border-gray-100 dark:border-[#00843D]/10">
          <div>
            <label className="block text-xs font-semibold uppercase text-gray-500 dark:text-[#FEF3DF]/70 mb-1.5 flex items-center gap-1">
              <Building2 className="w-3.5 h-3.5" /> Nome da Propriedade *
            </label>
            <input
              type="text"
              required
              value={farmName}
              onChange={e => setFarmName(e.target.value)}
              className="w-full bg-gray-50 dark:bg-[#183028]/50 border border-gray-200 dark:border-[#00843D]/30 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-[#00843D] text-gray-800 dark:text-[#FEF3DF]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase text-gray-500 dark:text-[#FEF3DF]/70 mb-1.5 flex items-center gap-1">
              <User className="w-3.5 h-3.5" /> Nome do Administrador Principal *
            </label>
            <input
              type="text"
              required
              value={managerName}
              onChange={e => setManagerName(e.target.value)}
              className="w-full bg-gray-50 dark:bg-[#183028]/50 border border-gray-200 dark:border-[#00843D]/30 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-[#00843D] text-gray-800 dark:text-[#FEF3DF]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase text-gray-500 dark:text-[#FEF3DF]/70 mb-1.5 flex items-center gap-1">
              <Layers className="w-3.5 h-3.5" /> Área Total da Fazenda (Hectares) *
            </label>
            <input
              type="number"
              required
              min="0"
              value={farmAreaTotal}
              onChange={e => setFarmAreaTotal(e.target.value)}
              className="w-full bg-gray-50 dark:bg-[#183028]/50 border border-gray-200 dark:border-[#00843D]/30 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-[#00843D] text-gray-800 dark:text-[#FEF3DF]"
            />
          </div>
        </div>

        {/* Save & Reset buttons */}
        <div className="flex flex-col sm:flex-row justify-between items-center gap-4 pt-4 border-t border-gray-100 dark:border-[#00843D]/10">
          <button
            type="button"
            onClick={handleResetData}
            className="flex items-center gap-1.5 text-xs font-semibold text-red-500 hover:text-red-600 transition-colors bg-red-500/10 hover:bg-red-500/15 p-2 px-3 rounded-xl"
          >
            <RefreshCw className="w-3.5 h-3.5 animate-spin-reverse" />
            Limpar Cache Local
          </button>

          <button
            type="submit"
            className="w-full sm:w-auto px-6 py-3 bg-[#00843D] hover:bg-[#00843D]/95 text-[#FEF3DF] font-semibold rounded-xl text-sm transition-all shadow-md border border-[#C7E995]/30"
          >
            Salvar Alterações
          </button>
        </div>
      </form>

      <ConfirmModal
        isOpen={resetConfirmOpen}
        title="Limpar Cache Local"
        description="Deseja realmente limpar as preferências locais de tema, menu lateral e marcações de cache do navegador? Seus dados da fazenda no servidor continuarão preservados."
        confirmText="Limpar e Recarregar"
        cancelText="Cancelar"
        onConfirm={handleConfirmReset}
        onCancel={() => setResetConfirmOpen(false)}
        isDanger={true}
      />
    </div>
  );
}
