import React, { useState, useEffect } from 'react';
import {
  Settings as SettingsIcon,
  Building2,
  User,
  RefreshCw,
  CheckCircle2,
  Layers,
  MapPin,
  Search,
  Loader2,
  X,
} from 'lucide-react';
import { deleteField, doc, onSnapshot, setDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  CitySearchResult,
  WeatherLocation,
  getCachedWeatherLocation,
  isValidWeatherLocation,
  searchCity,
  setCachedWeatherLocation,
} from '../lib/weather';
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
  const [weatherLocation, setWeatherLocation] = useState<WeatherLocation | null>(() =>
    getCachedWeatherLocation()
  );
  const [cityQuery, setCityQuery] = useState('');
  const [cityResults, setCityResults] = useState<CitySearchResult[]>([]);
  const [searchingCities, setSearchingCities] = useState(false);
  const [citySearchError, setCitySearchError] = useState<string | null>(null);
  const [hasSearchedCity, setHasSearchedCity] = useState(false);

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
        if (isValidWeatherLocation(data.weatherLocation)) {
          setWeatherLocation(data.weatherLocation);
          setCachedWeatherLocation(data.weatherLocation);
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, 'settings/farm');
      }
    );

    return () => unsubscribe();
  }, [setFarmName]);

  const runCitySearch = async () => {
    const trimmed = cityQuery.trim();
    if (trimmed.length < 2) {
      setCityResults([]);
      setHasSearchedCity(false);
      return;
    }
    setSearchingCities(true);
    setCitySearchError(null);
    try {
      const results = await searchCity(trimmed);
      setCityResults(results);
      setHasSearchedCity(true);
    } catch {
      setCitySearchError('Erro ao buscar cidades. Tente novamente.');
      setCityResults([]);
      setHasSearchedCity(true);
    } finally {
      setSearchingCities(false);
    }
  };

  const handleSelectCity = (city: CitySearchResult) => {
    const chosen: WeatherLocation = {
      name: city.displayName,
      lat: city.lat,
      lon: city.lon,
    };
    setWeatherLocation(chosen);
    setCityQuery('');
    setCityResults([]);
    setHasSearchedCity(false);
    setCitySearchError(null);
  };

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
          weatherLocation: weatherLocation ? weatherLocation : deleteField(),
          updatedAt: Date.now(),
        },
        { merge: true }
      );

      setFarmName(trimmedFarmName);
      localStorage.setItem('agro_farm_name', trimmedFarmName);
      localStorage.setItem('agro_manager_name', trimmedManager);
      localStorage.setItem('agro_farm_area_total', String(numericArea));
      setCachedWeatherLocation(weatherLocation);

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
          <h3 className="text-xl font-semibold text-gray-800 dark:text-[#FEF3DF]">
            Configurações da Fazenda
          </h3>
          <p className="text-xs text-gray-500 dark:text-[#FEF3DF]/60">
            Customize as preferências do painel administrativo
          </p>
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
              onChange={(e) => setFarmName(e.target.value)}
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
              onChange={(e) => setManagerName(e.target.value)}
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
              onChange={(e) => setFarmAreaTotal(e.target.value)}
              className="w-full bg-gray-50 dark:bg-[#183028]/50 border border-gray-200 dark:border-[#00843D]/30 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-[#00843D] text-gray-800 dark:text-[#FEF3DF]"
            />
          </div>

          {/* Cidade da propriedade */}
          <div className="space-y-2.5 pt-2 border-t border-gray-100 dark:border-[#00843D]/10">
            <label className="block text-xs font-semibold uppercase text-gray-500 dark:text-[#FEF3DF]/70 flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5" /> Cidade da propriedade
            </label>

            <div className="flex items-center justify-between gap-2 bg-gray-50 dark:bg-[#183028]/50 border border-gray-200 dark:border-[#00843D]/30 rounded-xl px-4 py-2.5 text-sm">
              <span className="text-gray-800 dark:text-[#FEF3DF] font-medium truncate">
                {weatherLocation ? weatherLocation.name : 'Nenhuma cidade definida'}
              </span>
              {weatherLocation && (
                <button
                  type="button"
                  onClick={() => setWeatherLocation(null)}
                  title="Remover cidade salva"
                  aria-label="Remover cidade salva"
                  className="text-xs text-red-500 hover:text-red-600 font-semibold flex items-center gap-1 shrink-0"
                >
                  <X className="w-3.5 h-3.5" /> Remover
                </button>
              )}
            </div>

            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 dark:text-[#FEF3DF]/45 pointer-events-none" />
                <input
                  type="text"
                  value={cityQuery}
                  onChange={(e) => setCityQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      runCitySearch();
                    }
                  }}
                  placeholder="Buscar cidade da propriedade..."
                  aria-label="Buscar cidade da propriedade"
                  className="w-full pl-10 pr-3 py-2.5 bg-gray-50 dark:bg-[#183028]/50 border border-gray-200 dark:border-[#00843D]/30 rounded-xl text-sm focus:outline-none focus:border-[#00843D] text-gray-800 dark:text-[#FEF3DF]"
                />
              </div>
              <button
                type="button"
                onClick={runCitySearch}
                disabled={searchingCities || cityQuery.trim().length < 2}
                className="px-4 py-2.5 bg-gray-100 dark:bg-white/10 hover:bg-[#00843D]/15 disabled:opacity-50 text-gray-700 dark:text-[#FEF3DF] font-semibold rounded-xl text-sm border border-gray-200 dark:border-[#00843D]/30 transition-colors flex items-center gap-1.5"
              >
                {searchingCities ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Buscar'}
              </button>
            </div>

            {citySearchError && (
              <p className="text-xs text-red-600 dark:text-red-400">{citySearchError}</p>
            )}

            {cityResults.length > 0 && (
              <div className="border border-gray-200 dark:border-[#00843D]/30 rounded-xl overflow-hidden divide-y divide-gray-100 dark:divide-[#00843D]/15 bg-gray-50 dark:bg-black/20">
                {cityResults.map((city) => (
                  <button
                    key={city.id}
                    type="button"
                    onClick={() => handleSelectCity(city)}
                    className="w-full px-3.5 py-2 text-left hover:bg-[#00843D]/10 dark:hover:bg-[#00843D]/20 transition-colors flex items-center justify-between gap-2 text-sm"
                  >
                    <span className="font-medium text-gray-800 dark:text-[#FEF3DF] flex items-center gap-2">
                      <MapPin className="w-3.5 h-3.5 text-[#00843D] dark:text-[#C7E995] shrink-0" />
                      {city.displayName}
                    </span>
                    {city.country && (
                      <span className="text-xs text-gray-500 dark:text-[#FEF3DF]/55 shrink-0">
                        {city.country}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}

            {!searchingCities && hasSearchedCity && cityResults.length === 0 && !citySearchError && (
              <p className="text-xs text-gray-500 dark:text-[#FEF3DF]/60">
                Nenhuma cidade encontrada para “{cityQuery}”.
              </p>
            )}

            <p className="text-[11px] text-gray-500 dark:text-[#FEF3DF]/55">
              Define a localização padrão usada na Visão Geral e no módulo Clima.
            </p>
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
