import React, { useState } from 'react';
import { Package, Plus, Trash2, ShieldAlert, ArrowDownUp, Filter, ShoppingCart, Archive, Eye } from 'lucide-react';
import ConfirmModal from './ConfirmModal';

interface InventoryItem {
  id: string;
  name: string;
  category: 'Fertilizantes' | 'Sementes' | 'Defensivos' | 'Ração/Nutrição' | 'Combustível' | 'Outros';
  quantity: number;
  unit: 'kg' | 'ton' | 'L' | 'sacos' | 'unidades';
  minThreshold: number; // minimum safe level
  location: string;
}

const INITIAL_INVENTORY: InventoryItem[] = [];

interface InventoryProps {
  activeSubOverride?: string | null;
  onSubChange?: (subId: string) => void;
  actionSignal?: { action: string; seq: number } | null;
}

export default function Inventory({ activeSubOverride, onSubChange, actionSignal }: InventoryProps = {}) {
  const [inventory, setInventory] = useState<InventoryItem[]>(() => {
    const saved = localStorage.getItem('agro_inventory');
    return saved ? JSON.parse(saved) : INITIAL_INVENTORY;
  });

  const [filterCategory, setFilterCategory] = useState<string>(activeSubOverride || 'todos');
  const [showAddModal, setShowAddModal] = useState(false);

  React.useEffect(() => {
    if (activeSubOverride) {
      setFilterCategory(activeSubOverride);
    }
  }, [activeSubOverride]);

  React.useEffect(() => {
    if (actionSignal?.action === 'new-item') {
      setShowAddModal(true);
    }
  }, [actionSignal]);
  const [itemToDelete, setItemToDelete] = useState<string | null>(null);
  const [showAdjustModal, setShowAdjustModal] = useState<{ isOpen: boolean; item: InventoryItem | null; type: 'add' | 'remove' }>({
    isOpen: false,
    item: null,
    type: 'add'
  });
  const [adjustQty, setAdjustQty] = useState<number>(0);

  const [newItem, setNewItem] = useState<Omit<InventoryItem, 'id'>>({
    name: '',
    category: 'Fertilizantes',
    quantity: 0,
    unit: 'kg',
    minThreshold: 0,
    location: ''
  });

  const saveInventory = (updated: InventoryItem[]) => {
    setInventory(updated);
    localStorage.setItem('agro_inventory', JSON.stringify(updated));
    window.dispatchEvent(new Event('agro_inventory_changed'));
  };

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newItem.name.trim()) return;
    const item: InventoryItem = {
      id: Date.now().toString(),
      ...newItem
    };
    const updated = [...inventory, item];
    saveInventory(updated);
    setNewItem({
      name: '',
      category: 'Fertilizantes',
      quantity: 0,
      unit: 'kg',
      minThreshold: 0,
      location: ''
    });
    setShowAddModal(false);
  };

  const handleAdjustQuantity = (e: React.FormEvent) => {
    e.preventDefault();
    if (!showAdjustModal.item || adjustQty <= 0) return;

    const updated = inventory.map(item => {
      if (item.id === showAdjustModal.item!.id) {
        const newQty = showAdjustModal.type === 'add' 
          ? item.quantity + adjustQty 
          : Math.max(0, item.quantity - adjustQty);
        return { ...item, quantity: newQty };
      }
      return item;
    });

    saveInventory(updated);
    setAdjustQty(0);
    setShowAdjustModal({ isOpen: false, item: null, type: 'add' });
  };

  const handleDeleteItem = (id: string) => {
    setItemToDelete(id);
  };

  const confirmDeleteItem = () => {
    if (itemToDelete) {
      const updated = inventory.filter(item => item.id !== itemToDelete);
      saveInventory(updated);
      setItemToDelete(null);
    }
  };

  const criticalItems = inventory.filter(item => item.quantity < item.minThreshold);

  return (
    <div className="space-y-6">
      {/* Metrics Section */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-[#183028] p-5 rounded-2xl border border-gray-100 dark:border-[#00843D]/20 shadow-sm flex items-center gap-4">
          <div className="p-3 bg-[#00843D]/10 rounded-xl">
            <Archive className="w-6 h-6 text-[#00843D] dark:text-[#C7E995]" />
          </div>
          <div>
            <p className="text-xs text-gray-500 dark:text-[#FEF3DF]/60 font-medium">Itens em Estoque</p>
            <h4 className="text-2xl font-semibold text-gray-800 dark:text-[#FEF3DF]">{inventory.length}</h4>
          </div>
        </div>

        <div className="bg-white dark:bg-[#183028] p-5 rounded-2xl border border-gray-100 dark:border-[#00843D]/20 shadow-sm flex items-center gap-4">
          <div className="p-3 bg-red-100 dark:bg-red-950/20 rounded-xl">
            <ShieldAlert className="w-6 h-6 text-red-500" />
          </div>
          <div>
            <p className="text-xs text-gray-500 dark:text-[#FEF3DF]/60 font-medium">Itens com Nível Crítico</p>
            <h4 className="text-2xl font-semibold text-gray-800 dark:text-[#FEF3DF]">{criticalItems.length}</h4>
          </div>
        </div>

        <div className="bg-white dark:bg-[#183028] p-5 rounded-2xl border border-gray-100 dark:border-[#00843D]/20 shadow-sm flex items-center gap-4">
          <div className="p-3 bg-[#FF8C2E]/10 rounded-xl">
            <ShoppingCart className="w-6 h-6 text-[#FF8C2E]" />
          </div>
          <div>
            <p className="text-xs text-gray-500 dark:text-[#FEF3DF]/60 font-medium">Recomposição de Estoque</p>
            <h4 className="text-2xl font-semibold text-gray-800 dark:text-[#FEF3DF]">Recomendada</h4>
          </div>
        </div>
      </div>

      {/* Critical Stock Warning Banner if any exists */}
      {criticalItems.length > 0 && (
        <div className="bg-red-500/10 border border-red-500/30 p-4 rounded-3xl flex items-start gap-3">
          <ShieldAlert className="text-red-500 w-5 h-5 mt-0.5" />
          <div>
            <h4 className="text-sm font-semibold text-red-600 dark:text-red-400">Estoque Baixo / Alerta de Reposição!</h4>
            <p className="text-xs text-red-600/80 dark:text-red-400/80 font-medium mt-1">
              Os seguintes itens estão abaixo do nível mínimo de segurança: {criticalItems.map(i => `${i.name} (${i.quantity} ${i.unit})`).join(', ')}. Providencie a compra dos insumos.
            </p>
          </div>
        </div>
      )}

      {/* Controls & Toolbar */}
      <div className="bg-white dark:bg-[#183028] border border-gray-100 dark:border-[#00843D]/20 p-4 rounded-3xl shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-[#FEF3DF]/70 font-semibold uppercase">
            <Filter className="w-4 h-4 text-gray-400 dark:text-gray-500" /> Categoria:
          </div>
          <select
            value={filterCategory}
            onChange={e => {
              setFilterCategory(e.target.value);
              onSubChange?.(e.target.value);
            }}
            className="bg-gray-50 dark:bg-[#183028]/60 border border-gray-200 dark:border-[#00843D]/30 text-xs px-3 py-1.5 rounded-xl text-gray-700 dark:text-[#FEF3DF]"
          >
            <option value="todos">Todas Categorias</option>
            <option value="Fertilizantes">Fertilizantes</option>
            <option value="Sementes">Sementes</option>
            <option value="Defensivos">Defensivos</option>
            <option value="Ração/Nutrição">Ração / Nutrição</option>
            <option value="Combustível">Combustível</option>
            <option value="Outros">Outros</option>
          </select>
        </div>

        <button
          onClick={() => setShowAddModal(true)}
          className="flex items-center justify-center gap-2 px-4 py-2 bg-[#00843D] hover:bg-[#00843D]/95 text-[#FEF3DF] font-semibold rounded-xl text-sm transition-all shadow-md border border-[#C7E995]/30"
        >
          <Plus className="w-4 h-4" /> Cadastrar Item
        </button>
      </div>

      {/* Table / Grid */}
      <div className="bg-white dark:bg-[#183028] border border-gray-100 dark:border-[#00843D]/20 rounded-3xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs md:text-sm">
            <thead>
              <tr className="bg-gray-50 dark:bg-[#00843D]/10 text-gray-500 dark:text-[#FEF3DF]/80 font-semibold uppercase tracking-wider border-b border-gray-100 dark:border-[#00843D]/10">
                <th className="p-4 px-6">Nome do Insumo</th>
                <th className="p-4">Categoria</th>
                <th className="p-4 text-center">Quantidade Atual</th>
                <th className="p-4">Estoque Mínimo</th>
                <th className="p-4">Localização</th>
                <th className="p-4 text-center">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50 dark:divide-[#00843D]/10">
              {inventory
                .filter(i => filterCategory === 'todos' || i.category === filterCategory)
                .map((item) => {
                  const isCritical = item.quantity < item.minThreshold;
                  return (
                    <tr key={item.id} className="hover:bg-emerald-50 dark:hover:bg-[#00843D]/5 font-medium">
                      <td className="p-4 px-6">
                        <div>
                          <p className="font-semibold text-gray-800 dark:text-[#FEF3DF]">{item.name}</p>
                          {isCritical && (
                            <span className="text-[10px] bg-red-100 text-red-800 dark:bg-red-950/40 dark:text-red-400 font-semibold px-1.5 py-0.5 rounded-md mt-1 inline-block uppercase">
                              ⚠️ Nível Crítico
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="p-4 text-gray-600 dark:text-[#FEF3DF]/80">{item.category}</td>
                      <td className="p-4 text-center">
                        <span className={`font-bold text-base ${isCritical ? 'text-red-500' : 'text-[#00843D] dark:text-[#C7E995]'}`}>
                          {item.quantity} {item.unit}
                        </span>
                      </td>
                      <td className="p-4 text-gray-500 dark:text-[#FEF3DF]/60">{item.minThreshold} {item.unit}</td>
                      <td className="p-4 text-gray-600 dark:text-[#FEF3DF]/80">{item.location}</td>
                      <td className="p-4 text-center">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            onClick={() => setShowAdjustModal({ isOpen: true, item, type: 'add' })}
                            className="bg-green-100 hover:bg-green-200 dark:bg-green-900/30 dark:hover:bg-green-900/50 text-green-800 dark:text-green-300 font-bold px-2 py-1 rounded-md text-xs transition-all"
                            title="Entrada de material"
                          >
                            + Entrada
                          </button>
                          <button
                            onClick={() => setShowAdjustModal({ isOpen: true, item, type: 'remove' })}
                            className="bg-red-100 hover:bg-red-200 dark:bg-red-900/30 dark:hover:bg-red-900/50 text-red-800 dark:text-red-300 font-bold px-2 py-1 rounded-md text-xs transition-all"
                            title="Saída de material"
                          >
                            - Saída
                          </button>
                          <button
                            onClick={() => handleDeleteItem(item.id)}
                            className="p-1.5 hover:bg-red-50 dark:hover:bg-red-900/20 text-red-500 rounded-lg transition-all"
                            title="Remover item permanentemente"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-[#183028] border border-gray-100 dark:border-[#00843D]/40 rounded-3xl p-6 max-w-md w-full shadow-2xl text-gray-800 dark:text-[#FEF3DF]">
            <h3 className="text-xl font-semibold mb-4">Cadastrar Insumo / Material</h3>
            <form onSubmit={handleAddItem} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase mb-1">Nome do Item *</label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Semente de Feijão Carioca"
                  value={newItem.name}
                  onChange={e => setNewItem({...newItem, name: e.target.value})}
                  className="w-full bg-gray-50 dark:bg-[#183028]/50 border border-gray-200 dark:border-[#00843D]/30 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-[#00843D]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase mb-1">Categoria *</label>
                  <select
                    value={newItem.category}
                    onChange={e => setNewItem({...newItem, category: e.target.value as any})}
                    className="w-full bg-gray-50 dark:bg-[#183028]/50 border border-gray-200 dark:border-[#00843D]/30 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-[#00843D]"
                  >
                    <option value="Fertilizantes">Fertilizantes</option>
                    <option value="Sementes">Sementes</option>
                    <option value="Defensivos">Defensivos</option>
                    <option value="Ração/Nutrição">Ração / Nutrição</option>
                    <option value="Combustível">Combustível</option>
                    <option value="Outros">Outros</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase mb-1">Unidade de Medida *</label>
                  <select
                    value={newItem.unit}
                    onChange={e => setNewItem({...newItem, unit: e.target.value as any})}
                    className="w-full bg-gray-50 dark:bg-[#183028]/50 border border-gray-200 dark:border-[#00843D]/30 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-[#00843D]"
                  >
                    <option value="kg">Quilos (kg)</option>
                    <option value="ton">Toneladas (ton)</option>
                    <option value="L">Litros (L)</option>
                    <option value="sacos">Sacos (sc)</option>
                    <option value="unidades">Unidades (un)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase mb-1">Qtd Inicial *</label>
                  <input
                    type="number"
                    required
                    min="0"
                    step="any"
                    placeholder="Ex: 50"
                    value={newItem.quantity || ''}
                    onChange={e => setNewItem({...newItem, quantity: Number(e.target.value)})}
                    className="w-full bg-gray-50 dark:bg-[#183028]/50 border border-gray-200 dark:border-[#00843D]/30 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-[#00843D]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase mb-1">Estoque Mínimo *</label>
                  <input
                    type="number"
                    required
                    min="0"
                    step="any"
                    placeholder="Ex: 10"
                    value={newItem.minThreshold || ''}
                    onChange={e => setNewItem({...newItem, minThreshold: Number(e.target.value)})}
                    className="w-full bg-gray-50 dark:bg-[#183028]/50 border border-gray-200 dark:border-[#00843D]/30 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-[#00843D]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase mb-1">Localização de Armazenamento</label>
                <input
                  type="text"
                  placeholder="Ex: Galpão Central - Prateleira 4"
                  value={newItem.location}
                  onChange={e => setNewItem({...newItem, location: e.target.value})}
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
                  Cadastrar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Adjust Quantity Modal */}
      {showAdjustModal.isOpen && showAdjustModal.item && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-[#183028] border border-gray-100 dark:border-[#00843D]/40 rounded-3xl p-6 max-w-sm w-full shadow-2xl text-gray-800 dark:text-[#FEF3DF]">
            <h3 className="text-lg font-semibold mb-1">
              {showAdjustModal.type === 'add' ? '📈 Registrar Entrada' : '📉 Registrar Saída'}
            </h3>
            <p className="text-xs text-gray-500 dark:text-[#FEF3DF]/60 mb-4">
              Item: <strong>{showAdjustModal.item.name}</strong> (Estoque atual: {showAdjustModal.item.quantity} {showAdjustModal.item.unit})
            </p>

            <form onSubmit={handleAdjustQuantity} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase mb-1">Quantidade a {showAdjustModal.type === 'add' ? 'adicionar' : 'retirar'} ({showAdjustModal.item.unit}) *</label>
                <input
                  type="number"
                  required
                  min="0.01"
                  step="any"
                  placeholder="Ex: 5"
                  value={adjustQty || ''}
                  onChange={e => setAdjustQty(Number(e.target.value))}
                  className="w-full bg-gray-50 dark:bg-[#183028]/50 border border-gray-200 dark:border-[#00843D]/30 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-[#00843D]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setAdjustQty(0);
                    setShowAdjustModal({ isOpen: false, item: null, type: 'add' });
                  }}
                  className="px-4 py-2.5 rounded-xl text-sm font-medium hover:bg-emerald-100 dark:hover:bg-emerald-500/10 transition-all"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className={`px-5 py-2.5 text-[#FEF3DF] font-semibold rounded-xl text-sm transition-all shadow-md ${
                    showAdjustModal.type === 'add' ? 'bg-[#00843D] hover:bg-[#00843D]/95' : 'bg-red-600 hover:bg-red-700'
                  }`}
                >
                  Confirmar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={itemToDelete !== null}
        title="Excluir Item do Estoque"
        description="Deseja realmente excluir este item do estoque permanente? Esta ação não pode ser desfeita."
        onConfirm={confirmDeleteItem}
        onCancel={() => setItemToDelete(null)}
      />
    </div>
  );
}
