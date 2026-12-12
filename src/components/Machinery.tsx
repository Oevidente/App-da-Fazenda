import React, { useState, useEffect } from 'react';
import { Tractor, Wrench, Search, FileText, CheckCircle2, Plus, X, Trash2, Link as LinkIcon, Calendar, Edit3 } from 'lucide-react';
import { collection, onSnapshot, addDoc, updateDoc, deleteDoc, doc, query, orderBy } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import ConfirmModal from './ConfirmModal';

interface MachineryProps {
  activeTabOverride?: 'frota' | 'ferramentas';
  onTabChange?: (tab: 'frota' | 'ferramentas') => void;
  actionSignal?: { action: string; seq: number } | null;
}

export default function Machinery({ activeTabOverride, onTabChange, actionSignal }: MachineryProps = {}) {
  const [activeTab, setActiveTab] = useState<'frota' | 'ferramentas'>(activeTabOverride || 'frota');
  
  const [machines, setMachines] = useState<any[]>([]);
  const [showAddMachine, setShowAddMachine] = useState(false);
  const [editingMachineId, setEditingMachineId] = useState<string | null>(null);
  const [newMachine, setNewMachine] = useState({ name: '', status: 'OK', nextMaintenance: '' });
  
  const [scheduleMachineId, setScheduleMachineId] = useState<string | null>(null);
  const [scheduleDate, setScheduleDate] = useState<string>('');

  const [purchases, setPurchases] = useState<any[]>([]);
  const [showAddPurchase, setShowAddPurchase] = useState(false);
  const [editingPurchaseId, setEditingPurchaseId] = useState<string | null>(null);
  const [newPurchase, setNewPurchase] = useState({ name: '', price: 0, link: '', status: 'Monitorando' });

  const [deleteConfirm, setDeleteConfirm] = useState<{
    isOpen: boolean;
    type: 'machine' | 'purchase' | null;
    id: string | null;
    title: string;
    description: string;
  }>({
    isOpen: false,
    type: null,
    id: null,
    title: '',
    description: ''
  });

  useEffect(() => {
    const handleOpenFleet = () => {
      setActiveTab('frota');
      setEditingMachineId(null);
      setNewMachine({ name: '', status: 'OK', nextMaintenance: '' });
      setShowAddMachine(true);
      setShowAddPurchase(false);
    };
    const handleOpenTools = () => {
      setActiveTab('ferramentas');
      setEditingPurchaseId(null);
      setNewPurchase({ name: '', price: 0, link: '', status: 'Monitorando' });
      setShowAddPurchase(true);
      setShowAddMachine(false);
    };
    const handleCloseAll = () => {
      setShowAddMachine(false);
      setShowAddPurchase(false);
      setEditingMachineId(null);
      setEditingPurchaseId(null);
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
      setEditingMachineId(null);
      setNewMachine({ name: '', status: 'OK', nextMaintenance: '' });
      setShowAddMachine(true);
      setShowAddPurchase(false);
    } else if (actionSignal.action === 'new-purchase') {
      setActiveTab('ferramentas');
      onTabChange?.('ferramentas');
      setEditingPurchaseId(null);
      setNewPurchase({ name: '', price: 0, link: '', status: 'Monitorando' });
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

  const toInputDate = (val: string) => {
    if (!val) return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(val)) return val;
    const parts = val.split('/');
    if (parts.length === 3) {
      return `${parts[2]}-${parts[1]}-${parts[0]}`;
    }
    return '';
  };

  const toDisplayDate = (val: string) => {
    if (!val) return '';
    const parts = val.split('-');
    if (parts.length === 3) {
      return `${parts[2]}/${parts[1]}/${parts[0]}`;
    }
    return val;
  };

  const resetMachineForm = () => {
    setEditingMachineId(null);
    setNewMachine({ name: '', status: 'OK', nextMaintenance: '' });
    setShowAddMachine(false);
  };

  const startEditMachine = (machine: any) => {
    setEditingMachineId(machine.id);
    setNewMachine({
      name: machine.name || '',
      status: machine.status || 'OK',
      nextMaintenance: toInputDate(machine.nextMaintenance || '')
    });
    setShowAddMachine(true);
  };

  const handleSaveMachine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMachine.name.trim()) return;
    try {
      const maintenanceDisplay = newMachine.nextMaintenance ? toDisplayDate(newMachine.nextMaintenance) : '';

      if (editingMachineId) {
        const previousMachine = machines.find(m => m.id === editingMachineId);
        await updateDoc(doc(db, 'machines', editingMachineId), {
          name: newMachine.name.trim(),
          status: newMachine.status,
          nextMaintenance: maintenanceDisplay
        });
        if (newMachine.nextMaintenance && maintenanceDisplay !== (previousMachine?.nextMaintenance || '')) {
          scheduleTask(newMachine.name.trim(), newMachine.nextMaintenance);
        }
      } else {
        await addDoc(collection(db, 'machines'), {
          name: newMachine.name.trim(),
          status: newMachine.status,
          nextMaintenance: maintenanceDisplay,
          createdAt: Date.now()
        });
        if (newMachine.nextMaintenance) {
          scheduleTask(newMachine.name.trim(), newMachine.nextMaintenance);
        }
      }

      resetMachineForm();
    } catch (error) {
      handleFirestoreError(error, editingMachineId ? OperationType.UPDATE : OperationType.CREATE, editingMachineId ? `machines/${editingMachineId}` : 'machines');
    }
  };

  const handleScheduleSubmit = async (e: React.FormEvent, machine: any) => {
    e.preventDefault();
    if (!scheduleDate) return;
    try {
      const maintenanceDisplay = toDisplayDate(scheduleDate);
      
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

  const requestDeleteMachine = (machine: any) => {
    setDeleteConfirm({
      isOpen: true,
      type: 'machine',
      id: machine.id,
      title: 'Excluir Máquina',
      description: `Tem certeza que deseja excluir "${machine.name}" da frota? Esta ação não poderá ser desfeita.`
    });
  };

  const resetPurchaseForm = () => {
    setEditingPurchaseId(null);
    setNewPurchase({ name: '', price: 0, link: '', status: 'Monitorando' });
    setShowAddPurchase(false);
  };

  const startEditPurchase = (purchase: any) => {
    setEditingPurchaseId(purchase.id);
    setNewPurchase({
      name: purchase.name || '',
      price: Number(purchase.price || 0),
      link: purchase.link || '',
      status: purchase.status || 'Monitorando'
    });
    setShowAddPurchase(true);
  };

  const handleSavePurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPurchase.name.trim()) return;
    try {
      const payload = {
        name: newPurchase.name.trim(),
        price: Number(newPurchase.price),
        link: newPurchase.link.trim(),
        status: newPurchase.status
      };
      if (editingPurchaseId) {
        await updateDoc(doc(db, 'toolPurchases', editingPurchaseId), payload);
      } else {
        await addDoc(collection(db, 'toolPurchases'), {
          ...payload,
          createdAt: Date.now()
        });
      }
      resetPurchaseForm();
    } catch (error) {
      handleFirestoreError(error, editingPurchaseId ? OperationType.UPDATE : OperationType.CREATE, editingPurchaseId ? `toolPurchases/${editingPurchaseId}` : 'toolPurchases');
    }
  };

  const requestDeletePurchase = (purchase: any) => {
    setDeleteConfirm({
      isOpen: true,
      type: 'purchase',
      id: purchase.id,
      title: 'Excluir Produto',
      description: `Tem certeza que deseja excluir "${purchase.name}" da lista de compras? Esta ação não poderá ser desfeita.`
    });
  };

  const handleConfirmDelete = async () => {
    if (!deleteConfirm.id || !deleteConfirm.type) return;
    const collectionName = deleteConfirm.type === 'machine' ? 'machines' : 'toolPurchases';
    try {
      await deleteDoc(doc(db, collectionName, deleteConfirm.id));
      if (deleteConfirm.type === 'machine' && editingMachineId === deleteConfirm.id) {
        resetMachineForm();
      }
      if (deleteConfirm.type === 'purchase' && editingPurchaseId === deleteConfirm.id) {
        resetPurchaseForm();
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `${collectionName}/${deleteConfirm.id}`);
    } finally {
      setDeleteConfirm({ isOpen: false, type: null, id: null, title: '', description: '' });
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
              onClick={() => {
                if (showAddMachine) {
                  resetMachineForm();
                } else {
                  setEditingMachineId(null);
                  setNewMachine({ name: '', status: 'OK', nextMaintenance: '' });
                  setShowAddMachine(true);
                }
              }}
              className="text-xs text-[#00843D] dark:text-[#C7E995] font-semibold border border-[#00843D]/30 dark:border-[#C7E995]/30 px-3 py-1 rounded-full hover:bg-[#00843D]/10 dark:hover:bg-[#C7E995]/10 transition flex items-center gap-1"
            >
              {showAddMachine ? <X className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
              {showAddMachine ? 'Cancelar' : 'Nova Máquina'}
            </button>
          </div>

          {showAddMachine && (
            <form id="tour-machinery-machine-form" onSubmit={handleSaveMachine} className="mb-6 bg-gray-50 dark:bg-[#183028]/50 p-4 rounded-xl border border-gray-200 dark:border-[#00843D]/20 space-y-3">
              <h4 className="text-sm font-semibold text-gray-800 dark:text-[#FEF3DF]">
                {editingMachineId ? 'Editar Máquina' : 'Nova Máquina'}
              </h4>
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
              <div className="flex flex-wrap gap-2">
                <button
                  type="submit"
                  className="w-full md:w-auto bg-[#00843D] hover:bg-[#00843D]/95 text-[#FEF3DF] px-4 py-2 rounded-lg text-sm font-medium transition border border-[#C7E995]/30 shadow-md"
                >
                  {editingMachineId ? 'Salvar alterações' : 'Adicionar Máquina'}
                </button>
                <button
                  type="button"
                  onClick={resetMachineForm}
                  className="w-full md:w-auto px-4 py-2 rounded-lg text-sm font-medium text-gray-600 dark:text-[#FEF3DF]/70 border border-gray-200 dark:border-[#00843D]/30 hover:bg-gray-100 dark:hover:bg-[#183028] transition"
                >
                  Cancelar
                </button>
              </div>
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
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <button 
                      type="button"
                      onClick={() => setScheduleMachineId(machine.id)}
                      className="flex-1 py-2 px-3 bg-white dark:bg-[#183028] border border-gray-200 dark:border-[#00843D]/30 text-[#00843D] dark:text-[#C7E995] rounded-xl text-sm font-semibold hover:bg-emerald-50 dark:hover:bg-[#00843D]/10 transition-colors flex items-center justify-center gap-2"
                    >
                      <Calendar className="w-4 h-4" /> Agendar Manutenção
                    </button>
                    <button
                      type="button"
                      onClick={() => startEditMachine(machine)}
                      title="Editar máquina"
                      aria-label={`Editar ${machine.name}`}
                      className="inline-flex items-center gap-1.5 px-3 py-2 bg-blue-500/10 hover:bg-blue-500/20 text-blue-600 dark:text-blue-400 border border-blue-500/20 rounded-xl text-xs font-semibold transition"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Editar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => requestDeleteMachine(machine)}
                      title="Excluir máquina"
                      aria-label={`Excluir ${machine.name}`}
                      className="inline-flex items-center gap-1.5 px-3 py-2 bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 border border-red-500/20 rounded-xl text-xs font-semibold transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Excluir</span>
                    </button>
                  </div>
                )}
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
              onClick={() => {
                if (showAddPurchase) {
                  resetPurchaseForm();
                } else {
                  setEditingPurchaseId(null);
                  setNewPurchase({ name: '', price: 0, link: '', status: 'Monitorando' });
                  setShowAddPurchase(true);
                }
              }}
              className="text-xs text-[#00843D] dark:text-[#C7E995] font-semibold border border-[#00843D]/30 dark:border-[#C7E995]/30 px-3 py-1 rounded-full hover:bg-[#00843D]/10 dark:hover:bg-[#C7E995]/10 transition flex items-center gap-1"
            >
              {showAddPurchase ? <X className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
              {showAddPurchase ? 'Cancelar' : 'Novo Produto'}
            </button>
          </div>
          
          {showAddPurchase && (
            <form id="tour-machinery-purchase-form" onSubmit={handleSavePurchase} className="mb-6 bg-gray-50 dark:bg-[#183028]/50 p-4 rounded-xl border border-gray-200 dark:border-[#00843D]/20 space-y-3">
              <h4 className="text-sm font-semibold text-gray-800 dark:text-[#FEF3DF]">
                {editingPurchaseId ? 'Editar Produto' : 'Novo Produto'}
              </h4>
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
              <div className="flex flex-wrap gap-2">
                <button
                  type="submit"
                  className="w-full md:w-auto bg-[#00843D] hover:bg-[#00843D]/95 text-[#FEF3DF] px-4 py-2 rounded-lg text-sm font-medium transition border border-[#C7E995]/30 shadow-md"
                >
                  {editingPurchaseId ? 'Salvar alterações' : 'Salvar Produto'}
                </button>
                <button
                  type="button"
                  onClick={resetPurchaseForm}
                  className="w-full md:w-auto px-4 py-2 rounded-lg text-sm font-medium text-gray-600 dark:text-[#FEF3DF]/70 border border-gray-200 dark:border-[#00843D]/30 hover:bg-gray-100 dark:hover:bg-[#183028] transition"
                >
                  Cancelar
                </button>
              </div>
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
                <div className="text-left md:text-right flex flex-wrap items-center gap-3">
                  <p className="font-bold text-lg text-[#00843D] dark:text-[#C7E995]">R$ {Number(purchase.price).toFixed(2)}</p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => startEditPurchase(purchase)}
                      title="Editar produto"
                      aria-label={`Editar ${purchase.name}`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-500/10 hover:bg-blue-500/20 text-blue-600 dark:text-blue-400 border border-blue-500/20 rounded-lg text-xs font-semibold transition"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Editar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => requestDeletePurchase(purchase)}
                      title="Excluir produto"
                      aria-label={`Excluir ${purchase.name}`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 border border-red-500/20 rounded-lg text-xs font-semibold transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Excluir</span>
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={deleteConfirm.isOpen}
        title={deleteConfirm.title}
        description={deleteConfirm.description}
        confirmText="Sim, Excluir"
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteConfirm({ isOpen: false, type: null, id: null, title: '', description: '' })}
      />
    </div>
  );
}
