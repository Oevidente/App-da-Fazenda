import React, { useState } from 'react';
import { Plus, Trash2, Edit3, ShieldAlert, Filter, ShoppingCart, Archive } from 'lucide-react';
import ConfirmModal from './ConfirmModal';
import SearchInput from './SearchInput';
import { useFirestoreCollection } from '../lib/useFirestoreCollection';
import { normalizeSearchText } from '../lib/text';

interface InventoryItem {
  id: string;
  name: string;
  category: 'Fertilizantes' | 'Sementes' | 'Defensivos' | 'Ração/Nutrição' | 'Combustível' | 'Outros';
  quantity: number;
  unit: 'kg' | 'ton' | 'L' | 'sacos' | 'unidades';
  minThreshold: number;
  location: string;
  createdAt?: number;
}

export default function Inventory() {
  const { items: inventory, add, update, remove } = useFirestoreCollection<InventoryItem>('inventory');

  const [filterCategory, setFilterCategory] = useState<string>('todos');
  const [searchQuery, setSearchQuery] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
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

  const resetForm = () => {
    setEditingId(null);
    setNewItem({
      name: '',
      category: 'Fertilizantes',
      quantity: 0,
      unit: 'kg',
      minThreshold: 0,
      location: ''
    });
  };

  const handleOpenAddModal = () => {
    resetForm();
    setShowAddModal(true);
  };

  const handleEditItem = (item: InventoryItem) => {
    setEditingId(item.id);
    setNewItem({
      name: item.name || '',
      category: item.category || 'Fertilizantes',
      quantity: Number(item.quantity || 0),
      unit: item.unit || 'kg',
      minThreshold: Number(item.minThreshold || 0),
      location: item.location || ''
    });
    setShowAddModal(true);
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newItem.name.trim()) return;

    const payload = {
      name: newItem.name.trim(),
      category: newItem.category,
      quantity: Number(newItem.quantity || 0),
      unit: newItem.unit,
      minThreshold: Number(newItem.minThreshold || 0),
      location: newItem.location.trim(),
    };

    if (editingId) {
      await update(editingId, payload);
    } else {
      await add(payload);
    }

    resetForm();
    setShowAddModal(false);
  };

  const handleAdjustQuantity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!showAdjustModal.item || adjustQty <= 0) return;

    const target = showAdjustModal.item;
    const newQty = showAdjustModal.type === 'add'
      ? Number(target.quantity || 0) + adjustQty
      : Math.max(0, Number(target.quantity || 0) - adjustQty);

    await update(target.id, { quantity: newQty });
    setAdjustQty(0);
    setShowAdjustModal({ isOpen: false, item: null, type: 'add' });
  };

  const handleDeleteItem = (id: string) => {
    setItemToDelete(id);
  };

  const confirmDeleteItem = async () => {
    if (itemToDelete) {
      await remove(itemToDelete);
      setItemToDelete(null);
    }
  };

  const criticalItems = inventory.filter(item => item.quantity < item.minThreshold);
  const zeroQuantityCount = inventory.filter(item => Number(item.quantity || 0) === 0).length;
  const normalizedSearch = normalizeSearchText(searchQuery);
  const filteredInventory = inventory.filter((item) => {
    const categoryMatch = filterCategory === 'todos' || item.category === filterCategory;
    const searchMatch =
      !normalizedSearch ||
      [item.name, item.location]
        .filter(Boolean)
        .some((field) => normalizeSearchText(String(field)).includes(normalizedSearch));
    return categoryMatch && searchMatch;
  });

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
            <p className="text-xs text-gray-500 dark:text-[#FEF3DF]/60 font-medium">Itens Zerados</p>
            <h4 className="text-2xl font-semibold text-gray-800 dark:text-[#FEF3DF]">{zeroQuantityCount}</h4>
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
            onChange={e => setFilterCategory(e.target.value)}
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

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <SearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Buscar por nome ou localização..."
            className="w-full sm:w-64"
          />
          <button
            onClick={handleOpenAddModal}
            className="flex items-center justify-center gap-2 px-4 py-2 bg-[#00843D] hover:bg-[#00843D]/95 text-[#FEF3DF] font-semibold rounded-xl text-sm transition-all shadow-md border border-[#C7E995]/30 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" /> Cadastrar Item
          </button>
        </div>
      </div>

      {/* Table / Grid */}
      <div className="bg-white dark:bg-[#183028] border border-gray-100 dark:border-[#00843D]/20 rounded-3xl overflow-hidden shadow-sm">
        {normalizedSearch && filteredInventory.length === 0 ? (
          <div className="p-8 text-center">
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
              {filteredInventory.map((item) => {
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
                            onClick={() => handleEditItem(item)}
                            className="p-1.5 hover:bg-emerald-100 dark:hover:bg-[#00843D]/20 text-gray-500 dark:text-[#FEF3DF]/70 hover:text-[#00843D] dark:hover:text-[#C7E995] rounded-lg transition-all"
                            title="Editar item"
                            aria-label="Editar item"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDeleteItem(item.id)}
                            className="p-1.5 hover:bg-red-50 dark:hover:bg-red-900/20 text-red-500 rounded-lg transition-all"
                            title="Remover item permanentemente"
                            aria-label="Remover item permanentemente"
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
        )}
      </div>

      {/* Add / Edit Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-[#183028] border border-gray-100 dark:border-[#00843D]/40 rounded-3xl p-6 max-w-md w-full shadow-2xl text-gray-800 dark:text-[#FEF3DF]">
            <h3 className="text-xl font-semibold mb-4">
              {editingId ? 'Editar Insumo / Material' : 'Cadastrar Insumo / Material'}
            </h3>
            <form onSubmit={handleSaveItem} className="space-y-4">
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
                    onChange={e => setNewItem({...newItem, category: e.target.value as InventoryItem['category']})}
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
                    onChange={e => setNewItem({...newItem, unit: e.target.value as InventoryItem['unit']})}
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
                  <label className="block text-xs font-semibold uppercase mb-1">
                    {editingId ? 'Quantidade Atual *' : 'Qtd Inicial *'}
                  </label>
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
                  onClick={() => {
                    resetForm();
                    setShowAddModal(false);
                  }}
                  className="px-4 py-2.5 rounded-xl text-sm font-medium hover:bg-emerald-100 dark:hover:bg-emerald-500/10 transition-all"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-[#00843D] hover:bg-[#00843D]/95 text-[#FEF3DF] font-semibold rounded-xl text-sm transition-all shadow-md"
                >
                  {editingId ? 'Salvar Alterações' : 'Cadastrar'}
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
