import React, { useState } from 'react';
import { Building2, Plus, Trash2, MapPin, Layers, Users, Tractor, CheckCircle, Info } from 'lucide-react';
import ConfirmModal from './ConfirmModal';

interface Unit {
  id: string;
  name: string;
  type: 'Lavoura' | 'Sede' | 'Estábulo' | 'Galpão' | 'Outro';
  area: number; // in hectares
  responsible: string;
  status: 'Ativo' | 'Manutenção' | 'Inativo';
  description: string;
}

const INITIAL_UNITS: Unit[] = [
  { id: '1', name: 'Sede Principal', type: 'Sede', area: 12, responsible: 'Bela de Souza', status: 'Ativo', description: 'Área administrativa, casa principal e alojamentos.' },
  { id: '2', name: 'Setor Norte - Soja', type: 'Lavoura', area: 580, responsible: 'João Silva', status: 'Ativo', description: 'Principal setor de plantio de soja desta safra.' },
  { id: '3', name: 'Estábulo Leiteiro', type: 'Estábulo', area: 45, responsible: 'Maria Santos', status: 'Ativo', description: 'Instalações de ordenha mecânica e confinamento do rebanho.' },
  { id: '4', name: 'Galpão de Maquinário', type: 'Galpão', area: 8, responsible: 'Carlos Lima', status: 'Ativo', description: 'Abrigo e oficina para tratores, colheitadeiras e pulverizadores.' },
  { id: '5', name: 'Setor Sul - Milho', type: 'Lavoura', area: 320, responsible: 'João Silva', status: 'Ativo', description: 'Área destinada ao cultivo de milho safrinha.' },
  { id: '6', name: 'Piquete Central', type: 'Outro', area: 150, responsible: 'Maria Santos', status: 'Ativo', description: 'Área de pastagem rotacionada para o rebanho.' }
];

interface UnitsProps {
  actionSignal?: { action: string; seq: number } | null;
}

export default function Units({ actionSignal }: UnitsProps = {}) {
  const [units, setUnits] = useState<Unit[]>(() => {
    const saved = localStorage.getItem('agro_units');
    return saved ? JSON.parse(saved) : INITIAL_UNITS;
  });

  const [showAddModal, setShowAddModal] = useState(false);

  React.useEffect(() => {
    if (actionSignal?.action === 'new-unit') {
      setShowAddModal(true);
    }
  }, [actionSignal]);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [unitToDeleteId, setUnitToDeleteId] = useState<string | null>(null);
  const [newUnit, setNewUnit] = useState<Omit<Unit, 'id'>>({
    name: '',
    type: 'Lavoura',
    area: 0,
    responsible: '',
    status: 'Ativo',
    description: ''
  });

  const saveUnits = (updated: Unit[]) => {
    setUnits(updated);
    localStorage.setItem('agro_units', JSON.stringify(updated));
  };

  const handleAddUnit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUnit.name.trim()) return;
    const item: Unit = {
      id: Date.now().toString(),
      ...newUnit
    };
    const updated = [...units, item];
    saveUnits(updated);
    setNewUnit({
      name: '',
      type: 'Lavoura',
      area: 0,
      responsible: '',
      status: 'Ativo',
      description: ''
    });
    setShowAddModal(false);
  };

  const confirmDeleteUnit = (id: string) => {
    setUnitToDeleteId(id);
    setDeleteConfirmOpen(true);
  };

  const handleDeleteUnit = () => {
    if (!unitToDeleteId) return;
    const updated = units.filter(u => u.id !== unitToDeleteId);
    saveUnits(updated);
    setDeleteConfirmOpen(false);
    setUnitToDeleteId(null);
  };

  const totalArea = units.reduce((acc, u) => acc + u.area, 0);

  return (
    <div className="space-y-6">
      {/* Metrics Banner */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-[#183028] p-5 rounded-2xl border border-gray-100 dark:border-[#00843D]/20 shadow-sm flex items-center gap-4">
          <div className="p-3 bg-[#00843D]/10 rounded-xl">
            <Building2 className="w-6 h-6 text-[#00843D] dark:text-[#C7E995]" />
          </div>
          <div>
            <p className="text-xs text-gray-500 dark:text-[#FEF3DF]/60 font-medium">Unidades Registradas</p>
            <h4 className="text-2xl font-semibold text-gray-800 dark:text-[#FEF3DF]">{units.length}</h4>
          </div>
        </div>

        <div className="bg-white dark:bg-[#183028] p-5 rounded-2xl border border-gray-100 dark:border-[#00843D]/20 shadow-sm flex items-center gap-4">
          <div className="p-3 bg-[#FF8C2E]/10 rounded-xl">
            <Layers className="w-6 h-6 text-[#FF8C2E]" />
          </div>
          <div>
            <p className="text-xs text-gray-500 dark:text-[#FEF3DF]/60 font-medium">Área Total Gerenciada</p>
            <h4 className="text-2xl font-semibold text-gray-800 dark:text-[#FEF3DF]">{totalArea.toLocaleString('pt-BR')} ha</h4>
          </div>
        </div>

        <div className="bg-white dark:bg-[#183028] p-5 rounded-2xl border border-gray-100 dark:border-[#00843D]/20 shadow-sm flex items-center gap-4">
          <div className="p-3 bg-[#C7E995]/20 rounded-xl">
            <CheckCircle className="w-6 h-6 text-[#00843D] dark:text-[#C7E995]" />
          </div>
          <div>
            <p className="text-xs text-gray-500 dark:text-[#FEF3DF]/60 font-medium">Unidades Ativas</p>
            <h4 className="text-2xl font-semibold text-gray-800 dark:text-[#FEF3DF]">{units.filter(u => u.status === 'Ativo').length}</h4>
          </div>
        </div>
      </div>

      {/* Header action */}
      <div className="flex justify-between items-center">
        <h3 className="text-lg font-semibold text-gray-800 dark:text-[#FEF3DF]">Lista de Setores e Instalações</h3>
        <button
          onClick={() => setShowAddModal(true)}
          className="flex items-center gap-2 px-4 py-2 bg-[#00843D] hover:bg-[#00843D]/90 text-[#FEF3DF] font-semibold rounded-xl text-sm transition-all shadow-md border border-[#C7E995]/30"
        >
          <Plus className="w-4 h-4" /> Nova Unidade
        </button>
      </div>

      {/* Grid List */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {units.map((unit) => (
          <div 
            key={unit.id}
            className="bg-white dark:bg-[#183028] border border-gray-100 dark:border-[#00843D]/20 hover:border-[#00843D]/30 dark:hover:border-[#00843D]/50 rounded-2xl p-5 shadow-sm hover:shadow-md transition-all flex flex-col justify-between"
          >
            <div>
              <div className="flex justify-between items-start mb-3">
                <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                  unit.type === 'Lavoura' ? 'bg-[#00843D]/10 text-[#00843D] dark:text-[#C7E995] dark:bg-[#00843D]/20' :
                  unit.type === 'Sede' ? 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300' :
                  unit.type === 'Estábulo' ? 'bg-orange-100 text-[#FF8C2E] dark:bg-orange-900/20 dark:text-[#FF8C2E]' :
                  'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300'
                }`}>
                  {unit.type}
                </span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                  unit.status === 'Ativo' ? 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400' :
                  unit.status === 'Manutenção' ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400' :
                  'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400'
                }`}>
                  {unit.status}
                </span>
              </div>

              <h4 className="text-lg font-semibold text-gray-800 dark:text-[#FEF3DF] mb-1">{unit.name}</h4>
              <p className="text-xs text-gray-500 dark:text-[#FEF3DF]/70 line-clamp-2 mb-4 h-8">{unit.description}</p>
              
              <div className="space-y-2 border-t border-gray-50 dark:border-[#00843D]/10 pt-3">
                <div className="flex items-center gap-2 text-xs text-gray-600 dark:text-[#FEF3DF]/80">
                  <Layers className="w-4 h-4 text-gray-400 dark:text-gray-500" />
                  <span>Área: <strong className="text-gray-800 dark:text-[#FEF3DF]">{unit.area} hectares</strong></span>
                </div>
                <div className="flex items-center gap-2 text-xs text-gray-600 dark:text-[#FEF3DF]/80">
                  <Users className="w-4 h-4 text-gray-400 dark:text-gray-500" />
                  <span>Responsável: <strong className="text-gray-800 dark:text-[#FEF3DF]">{unit.responsible}</strong></span>
                </div>
              </div>
            </div>

            <div className="mt-5 pt-3 border-t border-gray-50 dark:border-[#00843D]/10 flex justify-end">
              <button
                onClick={() => confirmDeleteUnit(unit.id)}
                className="p-1.5 hover:bg-red-50 dark:hover:bg-red-900/20 text-red-500 hover:text-red-600 rounded-lg transition-all"
                title="Excluir unidade"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Add Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-[#183028] border border-gray-100 dark:border-[#00843D]/40 rounded-3xl p-6 max-w-md w-full shadow-2xl text-gray-800 dark:text-[#FEF3DF]">
            <h3 className="text-xl font-semibold mb-4">Nova Unidade / Setor</h3>
            <form onSubmit={handleAddUnit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase mb-1">Nome da Unidade *</label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Setor Leste - Milho"
                  value={newUnit.name}
                  onChange={e => setNewUnit({...newUnit, name: e.target.value})}
                  className="w-full bg-gray-50 dark:bg-[#183028]/50 border border-gray-200 dark:border-[#00843D]/30 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-[#00843D]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase mb-1">Tipo *</label>
                  <select
                    value={newUnit.type}
                    onChange={e => setNewUnit({...newUnit, type: e.target.value as any})}
                    className="w-full bg-gray-50 dark:bg-[#183028]/50 border border-gray-200 dark:border-[#00843D]/30 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-[#00843D]"
                  >
                    <option value="Lavoura">Lavoura</option>
                    <option value="Sede">Sede</option>
                    <option value="Estábulo">Estábulo</option>
                    <option value="Galpão">Galpão</option>
                    <option value="Outro">Outro</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase mb-1">Área (ha) *</label>
                  <input
                    type="number"
                    required
                    min="0"
                    step="any"
                    placeholder="Ex: 120"
                    value={newUnit.area || ''}
                    onChange={e => setNewUnit({...newUnit, area: Number(e.target.value)})}
                    className="w-full bg-gray-50 dark:bg-[#183028]/50 border border-gray-200 dark:border-[#00843D]/30 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-[#00843D]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase mb-1">Responsável *</label>
                <input
                  type="text"
                  required
                  placeholder="Nome do operador / gestor"
                  value={newUnit.responsible}
                  onChange={e => setNewUnit({...newUnit, responsible: e.target.value})}
                  className="w-full bg-gray-50 dark:bg-[#183028]/50 border border-gray-200 dark:border-[#00843D]/30 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-[#00843D]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase mb-1">Descrição</label>
                <textarea
                  placeholder="Descreva a finalidade ou estado do setor"
                  value={newUnit.description}
                  onChange={e => setNewUnit({...newUnit, description: e.target.value})}
                  rows={3}
                  className="w-full bg-gray-50 dark:bg-[#183028]/50 border border-gray-200 dark:border-[#00843D]/30 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-[#00843D]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2.5 rounded-xl text-sm font-medium hover:bg-emerald-100 dark:hover:bg-emerald-500/10 transition-all"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-[#00843D] hover:bg-[#00843D]/95 text-[#FEF3DF] font-semibold rounded-xl text-sm transition-all shadow-md"
                >
                  Salvar Setor
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={deleteConfirmOpen}
        title="Remover Unidade / Setor"
        description="Deseja realmente remover esta unidade? Esta ação não poderá ser desfeita."
        confirmText="Remover"
        cancelText="Cancelar"
        onConfirm={handleDeleteUnit}
        onCancel={() => {
          setDeleteConfirmOpen(false);
          setUnitToDeleteId(null);
        }}
        isDanger={true}
      />
    </div>
  );
}
