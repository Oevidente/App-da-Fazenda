import React, { useState, useEffect } from 'react';
import { Tractor, Wrench, Search, FileText, CheckCircle2, Plus, X, Trash2, Link as LinkIcon, Calendar } from 'lucide-react';
import { collection, onSnapshot, addDoc, updateDoc, deleteDoc, doc, query, orderBy } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';

interface MachineryProps {
  activeTabOverride?: 'frota' | 'ferramentas';
  onTabChange?: (tab: 'frota' | 'ferramentas') => void;
  actionSignal?: { action: string; seq: number } | null;
}

export default function Machinery({ activeTabOverride, onTabChange, actionSignal }: MachineryProps = {}) {
  const [activeTab, setActiveTab] = useState<'frota' | 'ferramentas'>(activeTabOverride || 'frota');
  
  const [machines, setMachines] = useState<any[]>([]);
  const [showAddMachine, setShowAddMachine] = useState(false);
  const [newMachine, setNewMachine] = useState({ name: '', status: 'OK', nextMaintenance: '' });
  
  const [scheduleMachineId, setScheduleMachineId] = useState<string | null>(null);
  const [scheduleDate, setScheduleDate] = useState<string>('');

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

  useEffect(() => {
    if (activeTabOverride) {
      setActiveTab(activeTabOverride);
    }
  }, [activeTabOverride]);

  useEffect(() => {
    if (!actionSignal) return;
    if (actionSignal.action === 'new-machine') {
      setActiveTab('frota');
      onTabChange?.('frota');
      setShowAddMachine(true);
      setShowAddPurchase(false);
    } else if (actionSignal.action === 'new-purchase') {
      setActiveTab('ferramentas');
      onTabChange?.('ferramentas');
      setShowAddPurchase(true);
      setShowAddMachine(false);
    }
  }, [actionSignal]);

  const scheduleTask = (machineName: string, date: string) => {
    if (!date) return;
    try {
      const savedTasks = localStorage.getItem('agro_tasks');
      
      const INITIAL_TASKS = [
        { id: '1', title: 'Vacinação contra Febre Aftosa - Lote Principal', dueDate: '2026-08-10', assignedTo: 'Maria Santos', priority: 'URGENTE', category: 'Pecuária', completed: false },
        { id: '2', title: 'Manutenção Preventiva Trator John Deere', dueDate: '2026-08-08', assignedTo: 'Carlos Lima', priority: 'Alta', category: 'Maquinário', completed: false },
        { id: '3', title: 'Monitoramento Umidade Solo - Lavoura 5', dueDate: '2026-08-06', assignedTo: 'João Silva', priority: 'URGENTE', category: 'Lavoura', completed: false },
        { id: '4', title: 'Fechamento de Caixa Semanal', dueDate: '2026-08-07', assignedTo: 'Bela de Souza', priority: 'Média', category: 'Financeiro', completed: false },
        { id: '5', title: 'Compra de Sementes e Fertilizantes NPK', dueDate: '2026-08-12', assignedTo: 'Bela de Souza', priority: 'Alta', category: 'Geral', completed: false },
        { id: '6', title: 'Limpeza de Cochos no Piquete Norte', dueDate: '2026-08-15', assignedTo: 'João Silva', priority: 'Baixa', category: 'Pecuária', completed: true },
        { id: '7', title: 'Ajuste de bicos de pulverização', dueDate: '2026-08-09', assignedTo: 'Carlos Lima', priority: 'Média', category: 'Maquinário', completed: true }
      ];
      
      const currentTasks = savedTasks ? JSON.parse(savedTasks) : INITIAL_TASKS;
      
      const newTask = {
        id: Date.now().toString(),
        title: `Manutenção: ${machineName}`,
        dueDate: date,
        assignedTo: '',
        priority: 'Alta',
        category: 'Maquinário',
        completed: false
      };
      
      const updated = [newTask, ...currentTasks];
      localStorage.setItem('agro_tasks', JSON.stringify(updated));
      window.dispatchEvent(new Event('agro_tasks_changed'));
    } catch(err) {
      console.error(err);
    }
  };

  const handleAddMachine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMachine.name) return;
    try {
      let maintenanceDisplay = newMachine.nextMaintenance;
      if (newMachine.nextMaintenance) {
        const parts = newMachine.nextMaintenance.split('-');
        if (parts.length === 3) {
          maintenanceDisplay = `${parts[2]}/${parts[1]}/${parts[0]}`;
        }
      }

      await addDoc(collection(db, 'machines'), {
        ...newMachine,
        nextMaintenance: maintenanceDisplay,
        createdAt: Date.now()
      });
      
      if (newMachine.nextMaintenance) {
        scheduleTask(newMachine.name, newMachine.nextMaintenance);
      }
      
      setNewMachine({ name: '', status: 'OK', nextMaintenance: '' });
      setShowAddMachine(false);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'machines');
    }
  };

  const handleScheduleSubmit = async (e: React.FormEvent, machine: any) => {
    e.preventDefault();
    if (!scheduleDate) return;
    try {
      const parts = scheduleDate.split('-');
      const maintenanceDisplay = `${parts[2]}/${parts[1]}/${parts[0]}`;
      
      await updateDoc(doc(db, 'machines', machine.id), {
        nextMaintenance: maintenanceDisplay
      });
      
      scheduleTask(machine.name, scheduleDate);
      setScheduleMachineId(null);
      setScheduleDate('');
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `machines/${machine.id}`);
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
          onClick={() => { setActiveTab('frota'); onTabChange?.('frota'); }}
          className={`flex-1 md:flex-none px-6 py-2 rounded-lg text-sm font-semibold transition-all ${
            activeTab === 'frota'
              ? 'bg-white dark:bg-[#183028] shadow-sm text-gray-800 dark:text-[#FEF3DF] border border-gray-200 dark:border-[#00843D]/30'
              : 'text-gray-500 dark:text-[#FEF3DF]/60 hover:text-[#00843D] dark:hover:text-[#C7E995]'
          }`}
        >
          Tratores & Frota
        </button>
        <button 
          onClick={() => { setActiveTab('ferramentas'); onTabChange?.('ferramentas'); }}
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
            <h3 className="text-xl font-semibold text-gray-800 dark:text-[#FEF3DF] flex items-center gap-2">
              <Tractor className="w-5 h-5 text-[#00843D] dark:text-[#C7E995]" /> Máquinas
            </h3>
            <button
              onClick={() => setShowAddMachine(!showAddMachine)}
              className="text-xs text-[#00843D] dark:text-[#C7E995] font-semibold border border-[#00843D]/30 dark:border-[#C7E995]/30 px-3 py-1 rounded-full hover:bg-[#00843D]/10 dark:hover:bg-[#C7E995]/10 transition flex items-center gap-1"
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
                    type="date"
                    value={newMachine.nextMaintenance}
                    onChange={e => setNewMachine({...newMachine, nextMaintenance: e.target.value})}
                    className="w-full bg-white dark:bg-[#183028] border border-gray-200 dark:border-[#00843D]/30 rounded-lg px-3 py-2 text-sm text-gray-800 dark:text-[#FEF3DF] focus:outline-none focus:border-[#00843D]"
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
                      <h3 className="font-semibold text-gray-800 dark:text-[#FEF3DF] text-lg">{machine.name}</h3>
                      {machine.nextMaintenance ? (
                        <p className="text-gray-500 dark:text-[#FEF3DF]/60 text-sm flex items-center gap-1 mt-0.5">
                          <Calendar className="w-3.5 h-3.5" /> Próx: {machine.nextMaintenance}
                        </p>
                      ) : (
                        <p className="text-gray-400 dark:text-[#FEF3DF]/40 text-xs italic mt-0.5">Sem manutenção agendada</p>
                      )}
                    </div>
                  </div>
                  <span className={`text-xs font-semibold px-2 py-1 rounded-lg border h-fit ${
                    machine.status === 'OK' ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border-emerald-500/30' : 
                    machine.status === 'Atenção' ? 'bg-amber-500/20 text-amber-600 dark:text-amber-400 border-amber-500/30' : 
                    'bg-red-500/20 text-red-600 dark:text-red-400 border-red-500/30'
                  }`}>
                    {machine.status}
                  </span>
                </div>
                
                {scheduleMachineId === machine.id ? (
                  <form onSubmit={(e) => handleScheduleSubmit(e, machine)} className="mt-4 pt-4 border-t border-gray-100 dark:border-[#00843D]/20">
                    <label className="text-xs font-semibold uppercase text-gray-500 dark:text-[#FEF3DF]/60 mb-2 block">Agendar para quando?</label>
                    <div className="flex items-center gap-2">
                      <input 
                        type="date" 
                        required
                        value={scheduleDate}
                        onChange={e => setScheduleDate(e.target.value)}
                        className="flex-1 bg-white dark:bg-[#183028] border border-gray-200 dark:border-[#00843D]/30 rounded-lg px-3 py-2 text-sm text-gray-800 dark:text-[#FEF3DF] focus:outline-none focus:border-[#00843D]"
                      />
                      <button type="button" onClick={() => setScheduleMachineId(null)} className="px-3 py-2 text-gray-500 hover:bg-emerald-200 dark:hover:bg-[#183028] rounded-lg text-sm font-medium">
                        Cancelar
                      </button>
                      <button type="submit" className="px-3 py-2 bg-[#00843D] text-[#FEF3DF] rounded-lg text-sm font-semibold shadow-md">
                        Salvar
                      </button>
                    </div>
                  </form>
                ) : (
                  <button 
                    onClick={() => setScheduleMachineId(machine.id)}
                    className="mt-4 w-full py-2 bg-white dark:bg-[#183028] border border-gray-200 dark:border-[#00843D]/30 text-[#00843D] dark:text-[#C7E995] rounded-xl text-sm font-semibold hover:bg-emerald-50 dark:hover:bg-[#00843D]/10 transition-colors flex items-center justify-center gap-2"
                  >
                    <Calendar className="w-4 h-4" /> Agendar Manutenção
                  </button>
                )}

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
            <h3 className="text-lg font-semibold text-gray-800 dark:text-[#FEF3DF] flex items-center gap-2">
              <Wrench className="w-5 h-5 text-[#00843D] dark:text-[#C7E995]" /> Produtos & Preços
            </h3>
            <button
              onClick={() => setShowAddPurchase(!showAddPurchase)}
              className="text-xs text-[#00843D] dark:text-[#C7E995] font-semibold border border-[#00843D]/30 dark:border-[#C7E995]/30 px-3 py-1 rounded-full hover:bg-[#00843D]/10 dark:hover:bg-[#C7E995]/10 transition flex items-center gap-1"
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
                    <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${purchase.status === 'Comprado' ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border-emerald-500/30' : 'bg-blue-500/20 text-blue-600 dark:text-blue-400 border-blue-500/30'}`}>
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
                  <p className="font-bold text-lg text-[#00843D] dark:text-[#C7E995]">R$ {Number(purchase.price).toFixed(2)}</p>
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
