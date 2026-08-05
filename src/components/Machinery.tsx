import React, { useState, useEffect } from 'react';
import { Tractor, Wrench, Search, FileText, CheckCircle2, Plus, X, Trash2, Link as LinkIcon } from 'lucide-react';
import { collection, onSnapshot, addDoc, updateDoc, deleteDoc, doc, query, orderBy } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';

export default function Machinery() {
  const [activeTab, setActiveTab] = useState<'frota' | 'ferramentas'>('frota');
  
  const [machines, setMachines] = useState<any[]>([]);
  const [showAddMachine, setShowAddMachine] = useState(false);
  const [newMachine, setNewMachine] = useState({ name: '', status: 'OK', nextMaintenance: '' });

  const [purchases, setPurchases] = useState<any[]>([]);
  const [showAddPurchase, setShowAddPurchase] = useState(false);
  const [newPurchase, setNewPurchase] = useState({ name: '', price: 0, link: '', status: 'Monitorando' });

  useEffect(() => {
    const handleOpenFleet = () => {
      setActiveTab('frota');
      setShowAddMachine(true);
      setShowAddPurchase(false);
    };
    const handleOpenTools = () => {
      setActiveTab('ferramentas');
      setShowAddPurchase(true);
      setShowAddMachine(false);
    };
    const handleCloseAll = () => {
      setShowAddMachine(false);
      setShowAddPurchase(false);
    };

    window.addEventListener('tour-open-machinery-fleet', handleOpenFleet);
    window.addEventListener('tour-open-machinery-tools', handleOpenTools);
    window.addEventListener('tour-close-all-machinery', handleCloseAll);

    const qMachines = query(collection(db, 'machines'), orderBy('createdAt', 'desc'));
    const unsubMachines = onSnapshot(qMachines, (snapshot) => {
      setMachines(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    }, (error) => handleFirestoreError(error, OperationType.LIST, 'machines'));

    const qPurchases = query(collection(db, 'toolPurchases'), orderBy('createdAt', 'desc'));
    const unsubPurchases = onSnapshot(qPurchases, (snapshot) => {
      setPurchases(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    }, (error) => handleFirestoreError(error, OperationType.LIST, 'toolPurchases'));

    return () => {
      unsubMachines();
      unsubPurchases();
      window.removeEventListener('tour-open-machinery-fleet', handleOpenFleet);
      window.removeEventListener('tour-open-machinery-tools', handleOpenTools);
      window.removeEventListener('tour-close-all-machinery', handleCloseAll);
    };
  }, []);

  const handleAddMachine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMachine.name) return;
    try {
      await addDoc(collection(db, 'machines'), {
        ...newMachine,
        createdAt: Date.now()
      });
      setNewMachine({ name: '', status: 'OK', nextMaintenance: '' });
      setShowAddMachine(false);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'machines');
    }
  };

  const handleDeleteMachine = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'machines', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `machines/${id}`);
    }
  };

  const handleAddPurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPurchase.name) return;
    try {
      await addDoc(collection(db, 'toolPurchases'), {
        ...newPurchase,
        price: Number(newPurchase.price),
        createdAt: Date.now()
      });
      setNewPurchase({ name: '', price: 0, link: '', status: 'Monitorando' });
      setShowAddPurchase(false);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'toolPurchases');
    }
  };

  const handleDeletePurchase = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'toolPurchases', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `toolPurchases/${id}`);
    }
  };

  return (
    <div id="tour-machinery-content" className="space-y-6">
      <p className="text-gray-500 dark:text-[#FEF3DF]/60 text-sm">Controle de manutenção da frota e compras (ferramentas e peças).</p>

      {/* Tabs */}
      <div className="flex bg-gray-100 dark:bg-[#183028]/50 border border-gray-200 dark:border-[#00843D]/20 p-1 rounded-xl w-full md:w-fit">
        <button 
          onClick={() => setActiveTab('frota')}
          className={`flex-1 md:flex-none px-6 py-2 rounded-lg text-sm font-semibold transition-all ${
            activeTab === 'frota'
              ? 'bg-white dark:bg-[#183028] shadow-sm text-gray-800 dark:text-[#FEF3DF] border border-gray-200 dark:border-[#00843D]/30'
              : 'text-gray-500 dark:text-[#FEF3DF]/60 hover:text-[#00843D] dark:hover:text-[#C7E995]'
          }`}
        >
          Tratores & Frota
        </button>
        <button 
          onClick={() => setActiveTab('ferramentas')}
          className={`flex-1 md:flex-none px-6 py-2 rounded-lg text-sm font-semibold transition-all ${
            activeTab === 'ferramentas'
              ? 'bg-white dark:bg-[#183028] shadow-sm text-gray-800 dark:text-[#FEF3DF] border border-gray-200 dark:border-[#00843D]/30'
              : 'text-gray-500 dark:text-[#FEF3DF]/60 hover:text-[#00843D] dark:hover:text-[#C7E995]'
          }`}
        >
          Ferramentas & Compras
        </button>
      </div>

      {activeTab === 'frota' ? (
        <div className="bg-white dark:bg-[#183028] p-6 rounded-3xl border border-gray-100 dark:border-[#00843D]/20 shadow-sm">
          <div className="flex justify-between items-center mb-6">
            <h3 className="text-xl font-bold text-gray-800 dark:text-[#FEF3DF] flex items-center gap-2">
              <Tractor className="w-5 h-5 text-[#00843D] dark:text-[#C7E995]" /> Máquinas
            </h3>
            <button
              onClick={() => setShowAddMachine(!showAddMachine)}
              className="text-xs text-[#00843D] dark:text-[#C7E995] font-bold border border-[#00843D]/30 dark:border-[#C7E995]/30 px-3 py-1 rounded-full hover:bg-[#00843D]/10 dark:hover:bg-[#C7E995]/10 transition flex items-center gap-1"
            >
              {showAddMachine ? <X className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
              {showAddMachine ? 'Cancelar' : 'Nova Máquina'}
            </button>
          </div>

          {showAddMachine && (
            <form id="tour-machinery-machine-form" onSubmit={handleAddMachine} className="mb-6 bg-gray-50 dark:bg-[#183028]/50 p-4 rounded-xl border border-gray-200 dark:border-[#00843D]/20 space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="text-xs text-gray-500 dark:text-[#FEF3DF]/60 font-medium mb-1 block">Nome/Modelo</label>
                  <input
                    type="text"
                    value={newMachine.name}
                    onChange={e => setNewMachine({...newMachine, name: e.target.value})}
                    className="w-full bg-white dark:bg-[#183028] border border-gray-200 dark:border-[#00843D]/30 rounded-lg px-3 py-2 text-sm text-gray-800 dark:text-[#FEF3DF] focus:outline-none focus:border-[#00843D]"
                    placeholder="Ex: Trator MF 4292"
                    required
                  />
                </div>
                <div>
                  <label className="text-xs text-gray-500 dark:text-[#FEF3DF]/60 font-medium mb-1 block">Status</label>
                  <select
                    value={newMachine.status}
                    onChange={e => setNewMachine({...newMachine, status: e.target.value})}
                    className="w-full bg-white dark:bg-[#183028] border border-gray-200 dark:border-[#00843D]/30 rounded-lg px-3 py-2 text-sm text-gray-800 dark:text-[#FEF3DF] focus:outline-none focus:border-[#00843D] appearance-none"
                  >
                    <option value="OK">OK</option>
                    <option value="Atenção">Atenção</option>
                    <option value="Manutenção">Manutenção</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs text-gray-500 dark:text-[#FEF3DF]/60 font-medium mb-1 block">Próx. Manutenção</label>
                  <input
                    type="text"
                    value={newMachine.nextMaintenance}
                    onChange={e => setNewMachine({...newMachine, nextMaintenance: e.target.value})}
                    className="w-full bg-white dark:bg-[#183028] border border-gray-200 dark:border-[#00843D]/30 rounded-lg px-3 py-2 text-sm text-gray-800 dark:text-[#FEF3DF] focus:outline-none focus:border-[#00843D]"
                    placeholder="Ex: Daqui a 50h"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="w-full md:w-auto bg-[#00843D] hover:bg-[#00843D]/95 text-[#FEF3DF] px-4 py-2 rounded-lg text-sm font-medium transition border border-[#C7E995]/30 shadow-md"
              >
                Adicionar Máquina
              </button>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {machines.length === 0 ? (
              <p className="text-gray-500 dark:text-[#FEF3DF]/60 text-sm">Nenhuma máquina cadastrada.</p>
            ) : machines.map(machine => (
              <div
                key={machine.id}
                className="bg-gray-50 dark:bg-[#183028]/60 p-5 rounded-2xl border border-gray-100 dark:border-[#00843D]/10 hover:border-[#00843D]/30 dark:hover:border-[#00843D]/50 flex flex-col relative group transition-all"
              >
                <div className="flex items-start justify-between mb-4">
                  <div className="flex items-center gap-3">
                    <div className="bg-[#00843D]/10 p-3 rounded-xl border border-gray-100 dark:border-[#00843D]/20">
                      <Tractor className="w-6 h-6 text-[#00843D] dark:text-[#C7E995]" />
                    </div>
                    <div>
                      <h3 className="font-bold text-gray-800 dark:text-[#FEF3DF] text-lg">{machine.name}</h3>
                      {machine.nextMaintenance && <p className="text-gray-500 dark:text-[#FEF3DF]/60 text-sm">Próx: {machine.nextMaintenance}</p>}
                    </div>
                  </div>
                  <span className={`text-xs font-bold px-2 py-1 rounded-lg border ${
                    machine.status === 'OK' ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border-emerald-500/30' : 
                    machine.status === 'Atenção' ? 'bg-amber-500/20 text-amber-600 dark:text-amber-400 border-amber-500/30' : 
                    'bg-red-500/20 text-red-600 dark:text-red-400 border-red-500/30'
                  }`}>
                    {machine.status}
                  </span>
                </div>
                <button
                  onClick={() => handleDeleteMachine(machine.id)}
                  className="absolute top-2 right-2 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition text-red-400 hover:bg-red-400/20 p-1.5 rounded-lg"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="bg-white dark:bg-[#183028] p-6 rounded-3xl border border-gray-100 dark:border-[#00843D]/20 shadow-sm">
          <div className="flex justify-between items-center mb-6">
            <h3 className="text-lg font-bold text-gray-800 dark:text-[#FEF3DF] flex items-center gap-2">
              <Wrench className="w-5 h-5 text-[#00843D] dark:text-[#C7E995]" /> Produtos & Preços
            </h3>
            <button
              onClick={() => setShowAddPurchase(!showAddPurchase)}
              className="text-xs text-[#00843D] dark:text-[#C7E995] font-bold border border-[#00843D]/30 dark:border-[#C7E995]/30 px-3 py-1 rounded-full hover:bg-[#00843D]/10 dark:hover:bg-[#C7E995]/10 transition flex items-center gap-1"
            >
              {showAddPurchase ? <X className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
              {showAddPurchase ? 'Cancelar' : 'Novo Produto'}
            </button>
          </div>
          
          {showAddPurchase && (
            <form id="tour-machinery-purchase-form" onSubmit={handleAddPurchase} className="mb-6 bg-gray-50 dark:bg-[#183028]/50 p-4 rounded-xl border border-gray-200 dark:border-[#00843D]/20 space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-gray-500 dark:text-[#FEF3DF]/60 font-medium mb-1 block">Produto</label>
                  <input
                    type="text"
                    value={newPurchase.name}
                    onChange={e => setNewPurchase({...newPurchase, name: e.target.value})}
                    className="w-full bg-white dark:bg-[#183028] border border-gray-200 dark:border-[#00843D]/30 rounded-lg px-3 py-2 text-sm text-gray-800 dark:text-[#FEF3DF] focus:outline-none focus:border-[#00843D]"
                    placeholder="Ex: Motosserra Stihl"
                    required
                  />
                </div>
                <div>
                  <label className="text-xs text-gray-500 dark:text-[#FEF3DF]/60 font-medium mb-1 block">Preço (R$)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={newPurchase.price}
                    onChange={e => setNewPurchase({...newPurchase, price: parseFloat(e.target.value) || 0})}
                    className="w-full bg-white dark:bg-[#183028] border border-gray-200 dark:border-[#00843D]/30 rounded-lg px-3 py-2 text-sm text-gray-800 dark:text-[#FEF3DF] focus:outline-none focus:border-[#00843D]"
                    placeholder="0.00"
                  />
                </div>
                <div>
                  <label className="text-xs text-gray-500 dark:text-[#FEF3DF]/60 font-medium mb-1 block">Status</label>
                  <select
                    value={newPurchase.status}
                    onChange={e => setNewPurchase({...newPurchase, status: e.target.value})}
                    className="w-full bg-white dark:bg-[#183028] border border-gray-200 dark:border-[#00843D]/30 rounded-lg px-3 py-2 text-sm text-gray-800 dark:text-[#FEF3DF] focus:outline-none focus:border-[#00843D] appearance-none"
                  >
                    <option value="Monitorando">Monitorando preço</option>
                    <option value="Comprado">Já comprado</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs text-gray-500 dark:text-[#FEF3DF]/60 font-medium mb-1 block">Link / Loja</label>
                  <input
                    type="text"
                    value={newPurchase.link}
                    onChange={e => setNewPurchase({...newPurchase, link: e.target.value})}
                    className="w-full bg-white dark:bg-[#183028] border border-gray-200 dark:border-[#00843D]/30 rounded-lg px-3 py-2 text-sm text-gray-800 dark:text-[#FEF3DF] focus:outline-none focus:border-[#00843D]"
                    placeholder="https://..."
                  />
                </div>
              </div>
              <button
                type="submit"
                className="w-full md:w-auto bg-[#00843D] hover:bg-[#00843D]/95 text-[#FEF3DF] px-4 py-2 rounded-lg text-sm font-medium transition border border-[#C7E995]/30 shadow-md"
              >
                Salvar Produto
              </button>
            </form>
          )}

          <div className="space-y-3">
            {purchases.length === 0 ? (
              <p className="text-gray-500 dark:text-[#FEF3DF]/60 text-sm">Nenhum produto monitorado.</p>
            ) : purchases.map(purchase => (
              <div
                key={purchase.id}
                className="bg-gray-50 dark:bg-[#183028]/60 p-4 rounded-xl border border-gray-100 dark:border-[#00843D]/10 hover:border-[#00843D]/30 dark:hover:border-[#00843D]/50 flex flex-col md:flex-row justify-between md:items-center gap-3 relative group transition-all"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <p className="font-semibold text-gray-800 dark:text-[#FEF3DF]">{purchase.name}</p>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${purchase.status === 'Comprado' ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border-emerald-500/30' : 'bg-blue-500/20 text-blue-600 dark:text-blue-400 border-blue-500/30'}`}>
                      {purchase.status}
                    </span>
                  </div>
                  {purchase.link && (
                    <a href={purchase.link} target="_blank" rel="noreferrer" className="text-xs text-[#00843D] dark:text-[#C7E995] hover:underline flex items-center gap-1 mt-1">
                      <LinkIcon className="w-3 h-3" /> Abrir Link
                    </a>
                  )}
                </div>
                <div className="text-left md:text-right flex items-center md:block gap-4">
                  <p className="font-extrabold text-lg text-[#00843D] dark:text-[#C7E995]">R$ {Number(purchase.price).toFixed(2)}</p>
                  <button
                    onClick={() => handleDeletePurchase(purchase.id)}
                    className="md:hidden lg:block md:absolute top-2 right-2 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition text-red-400 hover:bg-red-400/20 p-1.5 rounded-lg"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
