import React, { useState, useEffect, useRef } from 'react';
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
  Download,
  Upload,
  Database,
  AlertTriangle,
} from 'lucide-react';
import { collection, deleteField, doc, getDocs, onSnapshot, setDoc } from 'firebase/firestore';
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

const BACKUP_COLLECTIONS = [
  'animals',
  'animalHealthRecords',
  'animalAlerts',
  'tasks',
  'inventory',
  'team',
  'units',
  'crops',
  'machines',
  'toolPurchases',
  'invoices',
  'financeWorkers',
  'farmRoles',
  'cashClosings',
  'salesContacts',
  'sales',
  'logisticsTrips',
  'logisticsChecklist',
  'notes',
  'plans',
  'settings',
] as const;

const COLLECTION_LABELS: Record<string, string> = {
  animals: 'Animais',
  animalHealthRecords: 'Saúde Animal',
  animalAlerts: 'Alertas de Animais',
  tasks: 'Tarefas',
  inventory: 'Estoque',
  team: 'Equipe',
  units: 'Unidades Rurais',
  crops: 'Lavouras & Safras',
  machines: 'Máquinas',
  toolPurchases: 'Lista de Compras',
  invoices: 'Notas Fiscais',
  financeWorkers: 'Diárias Rurais',
  farmRoles: 'Funções & Cargos',
  cashClosings: 'Fechamentos de Caixa',
  salesContacts: 'Contatos de Venda',
  sales: 'Vendas',
  logisticsTrips: 'Logística / Viagens',
  logisticsChecklist: 'Checklist Logística',
  notes: 'Anotações',
  plans: 'Planejamento',
  settings: 'Configurações',
};

interface BackupDocItem {
  id: string;
  [key: string]: unknown;
}

interface ParsedBackupData {
  fileName: string;
  versao: number | string;
  geradoEm?: string;
  colecoes: Record<string, BackupDocItem[]>;
  totalDocs: number;
}

function sanitizeFirestoreValue(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === 'object') {
    if (value instanceof Date) return value.toISOString();
    if ('toDate' in value && typeof (value as { toDate: () => Date }).toDate === 'function') {
      return (value as { toDate: () => Date }).toDate().toISOString();
    }
    if (Array.isArray(value)) {
      return value.map((item) => sanitizeFirestoreValue(item)).filter((item) => item !== undefined);
    }
    const out: Record<string, unknown> = {};
    Object.entries(value as Record<string, unknown>).forEach(([k, v]) => {
      if (v !== undefined) {
        out[k] = sanitizeFirestoreValue(v);
      }
    });
    return out;
  }
  return value;
}

function stripUndefinedFields(obj: Record<string, unknown>): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  Object.entries(obj).forEach(([k, v]) => {
    if (v !== undefined) {
      clean[k] = v;
    }
  });
  return clean;
}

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

  // Backup & Restore state
  const backupInputRef = useRef<HTMLInputElement | null>(null);
  const [exportingBackup, setExportingBackup] = useState(false);
  const [backupNotice, setBackupNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [pendingRestore, setPendingRestore] = useState<ParsedBackupData | null>(null);
  const [restoreConfirmOpen, setRestoreConfirmOpen] = useState(false);
  const [restoringBackup, setRestoringBackup] = useState(false);
  const [restoreProgress, setRestoreProgress] = useState<{ done: number; total: number }>({
    done: 0,
    total: 0,
  });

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

  const handleExportBackup = async () => {
    setExportingBackup(true);
    setBackupNotice(null);
    try {
      const colecoes: Record<string, BackupDocItem[]> = {};
      let totalDocs = 0;

      for (const colName of BACKUP_COLLECTIONS) {
        try {
          const snap = await getDocs(collection(db, colName));
          const items = snap.docs.map((docSnap) => ({
            id: docSnap.id,
            ...(sanitizeFirestoreValue(docSnap.data()) as Record<string, unknown>),
          }));
          colecoes[colName] = items;
          totalDocs += items.length;
        } catch {
          // Coleção ausente ou ainda não utilizada é ignorada
          colecoes[colName] = [];
        }
      }

      const payload = {
        versao: 1,
        geradoEm: new Date().toISOString(),
        colecoes,
      };

      const jsonStr = JSON.stringify(payload, null, 2);
      const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      const today = new Date().toISOString().split('T')[0];
      link.setAttribute('href', url);
      link.setAttribute('download', `backup-fazenda-${today}.json`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      setBackupNotice({
        type: 'success',
        text: `Backup exportado com ${totalDocs} documento(s) em ${BACKUP_COLLECTIONS.length} coleções.`,
      });
    } catch {
      setBackupNotice({
        type: 'error',
        text: 'Erro ao exportar backup dos dados. Tente novamente.',
      });
    } finally {
      setExportingBackup(false);
    }
  };

  const handleSelectBackupFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setBackupNotice(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as {
        versao?: number | string;
        geradoEm?: string;
        colecoes?: Record<string, unknown>;
      };

      if (!parsed || typeof parsed !== 'object' || !parsed.colecoes || typeof parsed.colecoes !== 'object') {
        setPendingRestore(null);
        setBackupNotice({
          type: 'error',
          text: 'Arquivo de backup inválido: campo "colecoes" não encontrado.',
        });
        return;
      }

      const allowedSet = new Set<string>(BACKUP_COLLECTIONS);
      const validColecoes: Record<string, BackupDocItem[]> = {};
      let totalDocs = 0;

      Object.entries(parsed.colecoes).forEach(([colName, list]) => {
        if (!allowedSet.has(colName) || !Array.isArray(list)) return;
        const validDocs = list.filter(
          (entry): entry is BackupDocItem =>
            Boolean(entry) && typeof entry === 'object' && typeof (entry as BackupDocItem).id === 'string' && (entry as BackupDocItem).id.trim().length > 0
        );
        if (validDocs.length > 0) {
          validColecoes[colName] = validDocs;
          totalDocs += validDocs.length;
        }
      });

      if (totalDocs === 0) {
        setPendingRestore(null);
        setBackupNotice({
          type: 'error',
          text: 'O arquivo selecionado não contém documentos válidos para restaurar.',
        });
        return;
      }

      setPendingRestore({
        fileName: file.name,
        versao: parsed.versao ?? 1,
        geradoEm: parsed.geradoEm,
        colecoes: validColecoes,
        totalDocs,
      });
    } catch {
      setPendingRestore(null);
      setBackupNotice({
        type: 'error',
        text: 'Não foi possível ler o arquivo JSON selecionado.',
      });
    }
  };

  const handleConfirmRestore = async () => {
    if (!pendingRestore) return;
    setRestoreConfirmOpen(false);
    setRestoringBackup(true);
    setBackupNotice(null);
    setRestoreProgress({ done: 0, total: pendingRestore.totalDocs });

    let restoredCount = 0;
    let failedCount = 0;
    let processedCount = 0;

    try {
      for (const [colName, docs] of Object.entries(pendingRestore.colecoes)) {
        for (const item of docs) {
          const { id, ...rest } = item;
          const cleanPayload = stripUndefinedFields(rest);
          try {
            await setDoc(doc(db, colName, id), cleanPayload, { merge: true });
            restoredCount += 1;

            if (colName === 'settings' && id === 'farm') {
              if (typeof cleanPayload.farmName === 'string' && cleanPayload.farmName.trim()) {
                setFarmName(cleanPayload.farmName);
                localStorage.setItem('agro_farm_name', cleanPayload.farmName);
              }
              if (typeof cleanPayload.managerName === 'string') {
                setManagerName(cleanPayload.managerName);
                localStorage.setItem('agro_manager_name', cleanPayload.managerName);
              }
              if (cleanPayload.farmAreaTotal !== undefined) {
                const areaStr = String(cleanPayload.farmAreaTotal);
                setFarmAreaTotal(areaStr);
                localStorage.setItem('agro_farm_area_total', areaStr);
              }
              if (isValidWeatherLocation(cleanPayload.weatherLocation)) {
                setWeatherLocation(cleanPayload.weatherLocation);
                setCachedWeatherLocation(cleanPayload.weatherLocation);
              }
              window.dispatchEvent(new Event('agro_settings_changed'));
            }
          } catch {
            failedCount += 1;
          } finally {
            processedCount += 1;
            setRestoreProgress({ done: processedCount, total: pendingRestore.totalDocs });
          }
        }
      }

      setPendingRestore(null);
      setBackupNotice({
        type: failedCount > 0 ? 'error' : 'success',
        text:
          failedCount > 0
            ? `${restoredCount} documentos restaurados (${failedCount} falharam).`
            : `${restoredCount} documentos restaurados com sucesso.`,
      });
    } finally {
      setRestoringBackup(false);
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
    <div className="max-w-2xl mx-auto space-y-6">
      <div className="bg-white dark:bg-[#183028] border border-gray-100 dark:border-[#00843D]/20 rounded-3xl p-6 md:p-8 shadow-sm">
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
      </div>

      {/* Backup & Restore Card */}
      <div className="bg-white dark:bg-[#183028] border border-gray-100 dark:border-[#00843D]/20 rounded-3xl p-6 md:p-8 shadow-sm space-y-5">
        <div className="flex items-center gap-3 pb-4 border-b border-gray-100 dark:border-[#00843D]/10">
          <div className="p-2.5 bg-[#00843D]/10 rounded-2xl">
            <Database className="w-6 h-6 text-[#00843D] dark:text-[#C7E995]" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-gray-800 dark:text-[#FEF3DF]">
              Backup e Restauração de Dados
            </h3>
            <p className="text-xs text-gray-500 dark:text-[#FEF3DF]/60">
              Exporte todos os registros da fazenda em JSON ou restaure um arquivo salvo sem apagar dados existentes.
            </p>
          </div>
        </div>

        {backupNotice && (
          <div
            className={`p-3.5 rounded-2xl border text-xs font-semibold flex items-center gap-2 ${
              backupNotice.type === 'success'
                ? 'bg-green-500/10 border-green-500/25 text-green-700 dark:text-green-300'
                : 'bg-red-500/10 border-red-500/25 text-red-700 dark:text-red-300'
            }`}
          >
            {backupNotice.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{backupNotice.text}</span>
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-3">
          <button
            type="button"
            onClick={handleExportBackup}
            disabled={exportingBackup || restoringBackup}
            className="flex-1 px-4 py-3 rounded-xl bg-[#00843D] hover:bg-[#00843D]/90 disabled:opacity-50 text-[#FEF3DF] font-semibold text-xs transition flex items-center justify-center gap-2 border border-[#C7E995]/30 shadow-sm"
          >
            {exportingBackup ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Download className="w-4 h-4" />
            )}
            <span>{exportingBackup ? 'Exportando backup...' : 'Exportar backup (JSON)'}</span>
          </button>

          <input
            ref={backupInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleSelectBackupFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => backupInputRef.current?.click()}
            disabled={exportingBackup || restoringBackup}
            className="flex-1 px-4 py-3 rounded-xl bg-gray-100 dark:bg-white/10 hover:bg-[#00843D]/15 disabled:opacity-50 text-gray-800 dark:text-[#FEF3DF] font-semibold text-xs transition flex items-center justify-center gap-2 border border-gray-200 dark:border-[#00843D]/30"
          >
            <Upload className="w-4 h-4 text-[#00843D] dark:text-[#C7E995]" />
            <span>Selecionar backup para restaurar</span>
          </button>
        </div>

        {restoringBackup && (
          <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-2xl p-4 space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-emerald-800 dark:text-emerald-200">
              <span className="flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                Restaurando documentos...
              </span>
              <span className="font-mono">
                {restoreProgress.done} / {restoreProgress.total}
              </span>
            </div>
            <div className="w-full h-2 bg-emerald-950/20 dark:bg-black/40 rounded-full overflow-hidden">
              <div
                className="h-full bg-[#00843D] transition-all duration-200"
                style={{
                  width: `${
                    restoreProgress.total > 0
                      ? Math.round((restoreProgress.done / restoreProgress.total) * 100)
                      : 0
                  }%`,
                }}
              />
            </div>
          </div>
        )}

        {pendingRestore && !restoringBackup && (
          <div className="bg-gray-50 dark:bg-black/25 border border-gray-200 dark:border-[#00843D]/30 rounded-2xl p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-gray-800 dark:text-[#FEF3DF]">
                  Arquivo carregado: {pendingRestore.fileName}
                </p>
                <p className="text-[11px] text-gray-500 dark:text-[#FEF3DF]/60">
                  {pendingRestore.totalDocs} documento(s) pronto(s) para restauração
                  {pendingRestore.geradoEm
                    ? ` • Gerado em ${new Date(pendingRestore.geradoEm).toLocaleString('pt-BR')}`
                    : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPendingRestore(null)}
                aria-label="Cancelar seleção do arquivo"
                className="text-gray-400 hover:text-gray-700 dark:hover:text-white p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-48 overflow-y-auto pr-1">
              {Object.entries(pendingRestore.colecoes).map(([colName, list]) => (
                <div
                  key={colName}
                  className="px-3 py-2 rounded-xl bg-white dark:bg-[#183028] border border-gray-200 dark:border-[#00843D]/20 text-[11px] flex items-center justify-between gap-2"
                >
                  <span className="truncate font-medium text-gray-700 dark:text-[#FEF3DF]/85">
                    {COLLECTION_LABELS[colName] || colName}
                  </span>
                  <span className="font-mono font-bold text-[#00843D] dark:text-[#C7E995] shrink-0">
                    {list.length}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-gray-200 dark:border-white/10">
              <button
                type="button"
                onClick={() => setPendingRestore(null)}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold border border-gray-200 dark:border-white/15 text-gray-600 dark:text-white/70 hover:bg-gray-100 dark:hover:bg-white/10"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => setRestoreConfirmOpen(true)}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#00843D] hover:bg-[#007034] text-white transition"
              >
                Restaurar {pendingRestore.totalDocs} documento(s)
              </button>
            </div>
          </div>
        )}
      </div>

      <ConfirmModal
        isOpen={resetConfirmOpen}
        title="Limpar Cache Local"
        description="Esta ação remove apenas preferências locais do navegador (tema, estado do menu lateral e sinalizadores de migração) e recarrega a página. O nome da fazenda, cidade do clima, configurações e registros no servidor continuarão preservados."
        confirmText="Limpar e Recarregar"
        cancelText="Cancelar"
        onConfirm={handleConfirmReset}
        onCancel={() => setResetConfirmOpen(false)}
        isDanger={true}
      />

      <ConfirmModal
        isOpen={restoreConfirmOpen}
        title="Restaurar Backup"
        description={`Deseja restaurar ${pendingRestore?.totalDocs ?? 0} documento(s) do arquivo "${pendingRestore?.fileName ?? ''}"? Registros com o mesmo identificador serão mesclados/atualizados e nenhum dado existente será apagado.`}
        confirmText="Sim, Restaurar"
        cancelText="Cancelar"
        onConfirm={handleConfirmRestore}
        onCancel={() => setRestoreConfirmOpen(false)}
        isDanger={true}
      />
    </div>
  );
}

