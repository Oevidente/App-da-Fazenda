import React, { useState, useEffect } from 'react';
import { Sprout, Calendar, TrendingUp, DollarSign, Layers, Plus, Trash2, ArrowRight, Gauge, Droplets, Leaf, Edit3 } from 'lucide-react';
import { collection, onSnapshot, addDoc, updateDoc, deleteDoc, doc, query, orderBy } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import ConfirmModal from './ConfirmModal';
import SearchInput from './SearchInput';
import { normalizeSearchText } from '../lib/text';

const CROP_STAGES: CropCycle['stage'][] = [
  'Preparo de Solo',
  'Plantio',
  'Emergência',
  'Desenvolvimento',
  'Floração',
  'Colheita',
  'Finalizado',
];

interface CropCycle {
  id: string;
  name: string;
  cropType: 'Soja' | 'Milho' | 'Algodão' | 'Feijão' | 'Trigo' | 'Outro';
  area: number; // in hectares
  stage: 'Preparo de Solo' | 'Plantio' | 'Emergência' | 'Desenvolvimento' | 'Floração' | 'Colheita' | 'Finalizado';
  soilMoisture: number; // humidity %
  expectedYield: number; // bags per hectare (sc/ha)
  startDate: string;
  notes: string;
}

interface CropsProps {
  actionSignal?: { action: string; seq: number } | null;
}

export default function Crops({ actionSignal }: CropsProps = {}) {
  const [crops, setCrops] = useState<CropCycle[]>([]);
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [cropToDelete, setCropToDelete] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const emptyCropForm: Omit<CropCycle, 'id'> = {
    name: '',
    cropType: 'Soja',
    area: 0,
    stage: 'Plantio',
    soilMoisture: 70,
    expectedYield: 0,
    startDate: new Date().toISOString().split('T')[0],
    notes: ''
  };

  const [newCrop, setNewCrop] = useState<Omit<CropCycle, 'id'>>(emptyCropForm);

  useEffect(() => {
    if (actionSignal?.action === 'new-crop') {
      setEditingId(null);
      setNewCrop({
        ...emptyCropForm,
        startDate: new Date().toISOString().split('T')[0]
      });
      setShowAddModal(true);
    }
  }, [actionSignal]);

  useEffect(() => {
    const q = query(collection(db, 'crops'), orderBy('createdAt', 'desc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const docs = snapshot.docs.map(doc => {
        const data = doc.data();
        return {
          id: doc.id,
          name: data.name || '',
          cropType: data.cropType || 'Outro',
          area: Number(data.area || 0),
          stage: data.stage || data.status || 'Plantio',
          soilMoisture: Number(data.soilMoisture ?? 70),
          expectedYield: Number(data.expectedYield || 0),
          startDate: data.startDate || data.plantingDate || new Date().toISOString().split('T')[0],
          notes: data.notes || data.details || ''
        } as CropCycle;
      });
      setCrops(docs);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'crops');
    });

    return () => unsubscribe();
  }, []);

  const resetCropModal = () => {
    setEditingId(null);
    setNewCrop({
      name: '',
      cropType: 'Soja',
      area: 0,
      stage: 'Plantio',
      soilMoisture: 70,
      expectedYield: 0,
      startDate: new Date().toISOString().split('T')[0],
      notes: ''
    });
    setShowAddModal(false);
  };

  const startEditCrop = (crop: CropCycle) => {
    setEditingId(crop.id);
    setNewCrop({
      name: crop.name,
      cropType: crop.cropType,
      area: crop.area,
      stage: crop.stage,
      soilMoisture: crop.soilMoisture,
      expectedYield: crop.expectedYield,
      startDate: crop.startDate,
      notes: crop.notes || ''
    });
    setShowAddModal(true);
  };

  const handleSaveCrop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCrop.name.trim()) return;

    const payload = {
      name: newCrop.name.trim(),
      cropType: newCrop.cropType,
      area: Number(newCrop.area),
      stage: newCrop.stage,
      soilMoisture: Number(newCrop.soilMoisture),
      expectedYield: Number(newCrop.expectedYield),
      startDate: newCrop.startDate,
      notes: newCrop.notes,
      status: newCrop.stage,
    };

    try {
      if (editingId) {
        await updateDoc(doc(db, 'crops', editingId), payload);
      } else {
        await addDoc(collection(db, 'crops'), {
          ...payload,
          createdAt: Date.now()
        });
      }

      resetCropModal();
    } catch (error) {
      handleFirestoreError(error, editingId ? OperationType.UPDATE : OperationType.CREATE, editingId ? `crops/${editingId}` : 'crops');
    }
  };

  const handleAdvanceStage = async (crop: CropCycle) => {
    const currentIndex = CROP_STAGES.indexOf(crop.stage);
    if (currentIndex === -1 || currentIndex >= CROP_STAGES.length - 1) return;
    const nextStage = CROP_STAGES[currentIndex + 1];
    try {
      await updateDoc(doc(db, 'crops', crop.id), {
        stage: nextStage,
        status: nextStage
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `crops/${crop.id}`);
    }
  };

  const handleDeleteCrop = (id: string) => {
    setCropToDelete(id);
  };

  const confirmDeleteCrop = async () => {
    if (cropToDelete) {
      try {
        await deleteDoc(doc(db, 'crops', cropToDelete));
        setCropToDelete(null);
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `crops/${cropToDelete}`);
      }
    }
  };

  const getStageProgress = (stage: CropCycle['stage']) => {
    switch (stage) {
      case 'Preparo de Solo': return 15;
      case 'Plantio': return 30;
      case 'Emergência': return 45;
      case 'Desenvolvimento': return 65;
      case 'Floração': return 80;
      case 'Colheita': return 95;
      case 'Finalizado': return 100;
      default: return 0;
    }
  };

  const totalArea = crops.reduce((acc, c) => acc + c.area, 0);
  const normalizedSearch = normalizeSearchText(searchQuery);
  const filteredCrops = normalizedSearch
    ? crops.filter((c) =>
        [c.name, c.cropType]
          .filter(Boolean)
          .some((field) => normalizeSearchText(String(field)).includes(normalizedSearch))
      )
    : crops;

  return (
    <div className="space-y-6">
      {/* Visual Header inspired by the screenshot */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#183028] p-4 rounded-2xl border border-gray-100 dark:border-[#00843D]/20 shadow-sm">
          <p className="text-xs text-gray-500 dark:text-[#FEF3DF]/60 font-medium">Área de Lavouras</p>
          <h4 className="text-xl font-semibold text-gray-800 dark:text-[#FEF3DF]">{totalArea.toLocaleString('pt-BR')} ha</h4>
        </div>

        <div className="bg-white dark:bg-[#183028] p-4 rounded-2xl border border-gray-100 dark:border-[#00843D]/20 shadow-sm">
          <p className="text-xs text-gray-500 dark:text-[#FEF3DF]/60 font-medium">Lavouras Ativas</p>
          <h4 className="text-xl font-semibold text-gray-800 dark:text-[#FEF3DF]">{crops.filter(c => c.stage !== 'Finalizado').length}</h4>
        </div>

        <div className="bg-white dark:bg-[#183028] p-4 rounded-2xl border border-gray-100 dark:border-[#00843D]/20 shadow-sm">
          <p className="text-xs text-gray-500 dark:text-[#FEF3DF]/60 font-medium">Umidade Média do Solo</p>
          <h4 className="text-xl font-semibold text-gray-800 dark:text-[#FEF3DF]">
            {Math.round(crops.reduce((acc, c) => acc + c.soilMoisture, 0) / (crops.length || 1))}%
          </h4>
        </div>

        <div className="bg-white dark:bg-[#183028] p-4 rounded-2xl border border-gray-100 dark:border-[#00843D]/20 shadow-sm">
          <p className="text-xs text-gray-500 dark:text-[#FEF3DF]/60 font-medium">Lavouras Finalizadas</p>
          <h4 className="text-xl font-semibold text-gray-800 dark:text-[#FEF3DF]">{crops.filter(c => c.stage === 'Finalizado').length}</h4>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-3">
        <h3 className="text-lg font-semibold text-gray-800 dark:text-[#FEF3DF]">Ciclos de Cultivo e Monitoramento</h3>
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <SearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Buscar por nome ou cultura..."
            className="w-full sm:w-64"
          />
          <button
            onClick={() => {
              setEditingId(null);
              setNewCrop({
                name: '',
                cropType: 'Soja',
                area: 0,
                stage: 'Plantio',
                soilMoisture: 70,
                expectedYield: 0,
                startDate: new Date().toISOString().split('T')[0],
                notes: ''
              });
              setShowAddModal(true);
            }}
            className="flex items-center justify-center gap-2 px-4 py-2 bg-[#00843D] hover:bg-[#00843D]/90 text-[#FEF3DF] font-semibold rounded-xl text-sm transition-all shadow-md border border-[#C7E995]/30 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" /> Novo Ciclo
          </button>
        </div>
      </div>

      {/* List of crops */}
      {normalizedSearch && filteredCrops.length === 0 ? (
        <div className="bg-white dark:bg-[#183028] border border-gray-100 dark:border-[#00843D]/20 rounded-3xl p-8 text-center">
          <p className="text-sm text-gray-600 dark:text-[#FEF3DF]/75 font-medium">
            Nada encontrado pra '{searchQuery.trim()}'
          </p>
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            className="mt-3 px-4 py-2 rounded-xl text-xs font-semibold bg-[#00843D]/10 text-[#00843D] dark:text-[#C7E995] hover:bg-[#00843D]/20 transition-colors"
          >
            Limpar busca
          </button>
        </div>
      ) : (
      <div className="space-y-4">
        {filteredCrops.map((crop) => (
          <div 
            key={crop.id}
            className="bg-white dark:bg-[#183028] border border-gray-100 dark:border-[#00843D]/20 rounded-3xl p-5 shadow-sm hover:shadow-md transition-all"
          >
            <div className="flex flex-col lg:flex-row justify-between lg:items-center gap-4">
              {/* Info Column */}
              <div className="flex items-start gap-4">
                <div className="p-3 bg-[#00843D]/10 dark:bg-[#00843D]/30 text-[#00843D] dark:text-[#C7E995] rounded-2xl border border-[#00843D]/20">
                  <Leaf className="w-6 h-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="text-lg font-semibold text-gray-800 dark:text-[#FEF3DF]">{crop.name}</h4>
                    <span className="bg-gray-100 dark:bg-[#183028]/60 text-gray-600 dark:text-[#FEF3DF]/80 text-[10px] font-semibold px-2 py-0.5 rounded-full uppercase">
                      {crop.cropType}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 mt-1 text-xs text-gray-500 dark:text-[#FEF3DF]/70">
                    <span className="flex items-center gap-1"><Layers className="w-3.5 h-3.5 text-gray-400 dark:text-gray-500" /> <strong>{crop.area} ha</strong></span>
                    <span className="flex items-center gap-1"><Calendar className="w-3.5 h-3.5 text-gray-400 dark:text-gray-500" /> Iniciado em: {new Date(crop.startDate).toLocaleDateString('pt-BR')}</span>
                    <span className="flex items-center gap-1"><TrendingUp className="w-3.5 h-3.5 text-gray-400 dark:text-gray-500" /> Previsto: <strong>{crop.expectedYield} sc/ha</strong></span>
                  </div>
                </div>
              </div>

              {/* Progress Column */}
              <div className="flex-1 max-w-md">
                <div className="flex justify-between items-center mb-1 text-xs">
                  <span className="text-gray-600 dark:text-[#FEF3DF]/80 font-semibold flex items-center gap-1">
                    Fase: <span className="text-[#FF8C2E]">{crop.stage}</span>
                  </span>
                  <span className="text-gray-500 dark:text-[#FEF3DF]/60 font-semibold">{getStageProgress(crop.stage)}%</span>
                </div>
                <div className="w-full bg-gray-100 dark:bg-[#183028]/80 h-3 rounded-full overflow-hidden border border-gray-200/50 dark:border-[#00843D]/20">
                  <div 
                    className="bg-[#00843D] h-full rounded-full transition-all duration-500" 
                    style={{ width: `${getStageProgress(crop.stage)}%` }}
                  />
                </div>
              </div>

              {/* Soil Humidity Column */}
              <div className="flex items-center gap-3 bg-blue-50 dark:bg-sky-950/20 px-4 py-2.5 rounded-2xl border border-blue-100 dark:border-sky-500/20">
                <Droplets className="w-5 h-5 text-sky-500" />
                <div>
                  <p className="text-[10px] text-sky-600 dark:text-sky-300 font-semibold uppercase leading-tight">Umidade do Solo</p>
                  <p className="text-sm font-bold text-sky-900 dark:text-sky-200">{crop.soilMoisture}%</p>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center justify-end gap-2">
                {crop.stage !== 'Finalizado' && (
                  <button
                    type="button"
                    onClick={() => handleAdvanceStage(crop)}
                    title="Avançar para a próxima fase"
                    aria-label={`Avançar fase de ${crop.name}`}
                    className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-[#C7E995] border border-emerald-500/30 rounded-xl text-xs font-semibold transition-all"
                  >
                    <ArrowRight className="w-3.5 h-3.5" />
                    <span>Avançar fase</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => startEditCrop(crop)}
                  title="Editar lavoura"
                  aria-label={`Editar ${crop.name}`}
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-blue-500/10 hover:bg-blue-500/20 text-blue-600 dark:text-blue-400 border border-blue-500/20 rounded-xl text-xs font-semibold transition-all"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Editar</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteCrop(crop.id)}
                  title="Excluir lavoura"
                  aria-label={`Excluir ${crop.name}`}
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 border border-red-500/20 rounded-xl text-xs font-semibold transition-all"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Excluir</span>
                </button>
              </div>
            </div>
            {crop.notes && (
              <p className="mt-3 text-xs text-gray-500 dark:text-[#FEF3DF]/60 bg-gray-50 dark:bg-[#183028]/40 p-2.5 rounded-xl border border-gray-100 dark:border-[#00843D]/10 font-medium">
                <strong>Observações:</strong> {crop.notes}
              </p>
            )}
          </div>
        ))}
      </div>
      )}

      {/* Add Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-[#183028] border border-gray-100 dark:border-[#00843D]/40 rounded-3xl p-6 max-w-md w-full shadow-2xl text-gray-800 dark:text-[#FEF3DF]">
            <h3 className="text-xl font-semibold mb-4">
              {editingId ? 'Editar Ciclo de Lavoura' : 'Novo Ciclo de Lavouras'}
            </h3>
            <form onSubmit={handleSaveCrop} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase mb-1">Identificação do Talhão / Nome *</label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Soja Safra Leste"
                  value={newCrop.name}
                  onChange={e => setNewCrop({...newCrop, name: e.target.value})}
                  className="w-full bg-gray-50 dark:bg-[#183028]/50 border border-gray-200 dark:border-[#00843D]/30 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-[#00843D]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase mb-1">Cultura *</label>
                  <select
                    value={newCrop.cropType}
                    onChange={e => setNewCrop({...newCrop, cropType: e.target.value as any})}
                    className="w-full bg-gray-50 dark:bg-[#183028]/50 border border-gray-200 dark:border-[#00843D]/30 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-[#00843D]"
                  >
                    <option value="Soja">Soja</option>
                    <option value="Milho">Milho</option>
                    <option value="Algodão">Algodão</option>
                    <option value="Feijão">Feijão</option>
                    <option value="Trigo">Trigo</option>
                    <option value="Outro">Outro</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase mb-1">Área do Talhão (ha) *</label>
                  <input
                    type="number"
                    required
                    min="1"
                    placeholder="Ex: 120"
                    value={newCrop.area || ''}
                    onChange={e => setNewCrop({...newCrop, area: Number(e.target.value)})}
                    className="w-full bg-gray-50 dark:bg-[#183028]/50 border border-gray-200 dark:border-[#00843D]/30 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-[#00843D]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase mb-1">Estágio Atual *</label>
                  <select
                    value={newCrop.stage}
                    onChange={e => setNewCrop({...newCrop, stage: e.target.value as any})}
                    className="w-full bg-gray-50 dark:bg-[#183028]/50 border border-gray-200 dark:border-[#00843D]/30 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-[#00843D]"
                  >
                    <option value="Preparo de Solo">Preparo de Solo</option>
                    <option value="Plantio">Plantio</option>
                    <option value="Emergência">Emergência</option>
                    <option value="Desenvolvimento">Desenvolvimento</option>
                    <option value="Floração">Floração</option>
                    <option value="Colheita">Colheita</option>
                    <option value="Finalizado">Finalizado</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase mb-1">Prod. Estimada (sc/ha)</label>
                  <input
                    type="number"
                    required
                    placeholder="Ex: 62"
                    value={newCrop.expectedYield || ''}
                    onChange={e => setNewCrop({...newCrop, expectedYield: Number(e.target.value)})}
                    className="w-full bg-gray-50 dark:bg-[#183028]/50 border border-gray-200 dark:border-[#00843D]/30 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-[#00843D]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase mb-1">Umidade Solo (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={newCrop.soilMoisture}
                    onChange={e => setNewCrop({...newCrop, soilMoisture: Number(e.target.value)})}
                    className="w-full bg-gray-50 dark:bg-[#183028]/50 border border-gray-200 dark:border-[#00843D]/30 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-[#00843D]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase mb-1">Data de Início *</label>
                  <input
                    type="date"
                    required
                    value={newCrop.startDate}
                    onChange={e => setNewCrop({...newCrop, startDate: e.target.value})}
                    className="w-full bg-gray-50 dark:bg-[#183028]/50 border border-gray-200 dark:border-[#00843D]/30 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-[#00843D]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase mb-1">Anotações Gerais</label>
                <textarea
                  placeholder="Ex: Adubações foliares pendentes..."
                  value={newCrop.notes}
                  onChange={e => setNewCrop({...newCrop, notes: e.target.value})}
                  rows={2}
                  className="w-full bg-gray-50 dark:bg-[#183028]/50 border border-gray-200 dark:border-[#00843D]/30 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-[#00843D]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={resetCropModal}
                  className="px-4 py-2.5 rounded-xl text-sm font-medium hover:bg-emerald-100 dark:hover:bg-emerald-500/10 transition-all"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-[#00843D] hover:bg-[#00843D]/95 text-[#FEF3DF] font-semibold rounded-xl text-sm transition-all shadow-md"
                >
                  {editingId ? 'Salvar alterações' : 'Salvar Safra'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={cropToDelete !== null}
        title="Remover Safra"
        description="Deseja realmente remover este ciclo de cultivo permanente? Esta ação não pode ser desfeita."
        onConfirm={confirmDeleteCrop}
        onCancel={() => setCropToDelete(null)}
      />
    </div>
  );
}
