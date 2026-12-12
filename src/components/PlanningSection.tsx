import React, { useState, useEffect } from 'react';
import { Plus, X, Trash2, CheckCircle2, Circle, Calendar as CalendarIcon, Clock, ChevronLeft, ChevronRight, Edit3 } from 'lucide-react';
import { collection, onSnapshot, addDoc, updateDoc, deleteDoc, doc, query, where, orderBy } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import ConfirmModal from './ConfirmModal';

interface Plan {
  id: string;
  module: string;
  date: string;
  time: string;
  title: string;
  description: string;
  done: boolean;
  createdAt: number;
}

export default function PlanningSection({ moduleName }: { moduleName: string }) {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [editingPlanId, setEditingPlanId] = useState<string | null>(null);
  const [editPlanData, setEditPlanData] = useState({ title: '', description: '', date: '', time: '' });
  const [planToDelete, setPlanToDelete] = useState<Plan | null>(null);
  const [viewMode, setViewMode] = useState<'day' | 'week' | 'month'>('day');
  
  const getTodayStr = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };

  const [selectedDateStr, setSelectedDateStr] = useState(getTodayStr());
  const [newPlan, setNewPlan] = useState({ 
    title: '', 
    description: '', 
    date: getTodayStr(),
    time: '08:00'
  });

  useEffect(() => {
    const q = query(
      collection(db, 'plans'), 
      where('module', '==', moduleName),
      orderBy('createdAt', 'asc')
    );
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const plansData = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as Plan[];
      setPlans(plansData);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'plans');
    });
    return () => unsubscribe();
  }, [moduleName]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlan.title.trim()) return;
    try {
      await addDoc(collection(db, 'plans'), {
        module: moduleName,
        date: newPlan.date,
        time: newPlan.time,
        title: newPlan.title,
        description: newPlan.description,
        done: false,
        createdAt: Date.now()
      });
      setNewPlan({ title: '', description: '', date: selectedDateStr, time: '08:00' });
      setShowAdd(false);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'plans');
    }
  };

  const toggleDone = async (id: string, currentDone: boolean) => {
    try {
      await updateDoc(doc(db, 'plans', id), { done: !currentDone });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `plans/${id}`);
    }
  };

  const confirmDeletePlan = async () => {
    if (!planToDelete?.id) return;
    try {
      await deleteDoc(doc(db, 'plans', planToDelete.id));
      if (editingPlanId === planToDelete.id) {
        setEditingPlanId(null);
      }
      setPlanToDelete(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `plans/${planToDelete.id}`);
    }
  };

  const startEditing = (plan: Plan) => {
    setEditingPlanId(plan.id);
    setEditPlanData({
      title: plan.title,
      description: plan.description || '',
      date: plan.date,
      time: plan.time || ''
    });
  };

  const handleEditSubmit = async (e: React.FormEvent, id: string) => {
    e.preventDefault();
    if (!editPlanData.title.trim()) return;
    try {
      await updateDoc(doc(db, 'plans', id), {
        title: editPlanData.title,
        description: editPlanData.description,
        date: editPlanData.date,
        time: editPlanData.time
      });
      setEditingPlanId(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `plans/${id}`);
    }
  };

  const formatDateLabel = (dateStr: string) => {
    const [y, m, d] = dateStr.split('-');
    return `${d}/${m}/${y}`;
  };

  const getWeekRange = (dateStr: string) => {
    const date = new Date(dateStr + 'T12:00:00');
    const day = date.getDay();
    const diff = date.getDate() - day;
    const start = new Date(date.setDate(diff));
    const end = new Date(start);
    end.setDate(start.getDate() + 6);
    return { start, end };
  };

  const filterPlans = () => {
    let filtered = [...plans];
    
    if (viewMode === 'day') {
      filtered = filtered.filter(p => p.date === selectedDateStr);
    } else if (viewMode === 'week') {
      const { start, end } = getWeekRange(selectedDateStr);
      filtered = filtered.filter(p => {
        const pd = new Date(p.date + 'T12:00:00');
        return pd >= start && pd <= end;
      });
    } else if (viewMode === 'month') {
      const [year, month] = selectedDateStr.split('-');
      filtered = filtered.filter(p => p.date.startsWith(`${year}-${month}`));
    }
    
    // Sort by date then time
    filtered.sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      return (a.time || '').localeCompare(b.time || '');
    });
    
    return filtered;
  };

  const shiftDate = (days: number) => {
    const d = new Date(selectedDateStr + 'T12:00:00');
    d.setDate(d.getDate() + days);
    setSelectedDateStr(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
  };

  const shiftMonth = (months: number) => {
    const d = new Date(selectedDateStr + 'T12:00:00');
    d.setMonth(d.getMonth() + months);
    setSelectedDateStr(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
  };

  const handlePrev = () => {
    if (viewMode === 'day') shiftDate(-1);
    else if (viewMode === 'week') shiftDate(-7);
    else if (viewMode === 'month') shiftMonth(-1);
  };

  const handleNext = () => {
    if (viewMode === 'day') shiftDate(1);
    else if (viewMode === 'week') shiftDate(7);
    else if (viewMode === 'month') shiftMonth(1);
  };

  const getHeaderTitle = () => {
    if (viewMode === 'day') {
      return formatDateLabel(selectedDateStr);
    } else if (viewMode === 'week') {
      const { start, end } = getWeekRange(selectedDateStr);
      return `${String(start.getDate()).padStart(2, '0')}/${String(start.getMonth() + 1).padStart(2, '0')} - ${String(end.getDate()).padStart(2, '0')}/${String(end.getMonth() + 1).padStart(2, '0')}`;
    } else {
      const [year, month] = selectedDateStr.split('-');
      const monthNames = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
      return `${monthNames[parseInt(month) - 1]} ${year}`;
    }
  };

  const filteredPlans = filterPlans();

  // Group by date for week/month views
  const groupedPlans = filteredPlans.reduce((acc, plan) => {
    if (!acc[plan.date]) acc[plan.date] = [];
    acc[plan.date].push(plan);
    return acc;
  }, {} as Record<string, Plan[]>);

  const dates = Object.keys(groupedPlans).sort();

  return (
    <div className="mt-8 bg-gray-50 dark:bg-white/5 backdrop-blur-xl rounded-3xl border border-gray-200 dark:border-white/10 overflow-hidden shadow-sm">
      <div className="p-6 border-b border-gray-200 dark:border-white/10">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
          <h2 className="text-xl font-semibold text-gray-800 dark:text-white flex items-center gap-2">
            <CalendarIcon className="w-5 h-5 text-emerald-400" />
            Agenda
          </h2>
          
          <div className="flex items-center gap-2 bg-gray-100 dark:bg-black/20 p-1 rounded-xl">
            {(['day', 'week', 'month'] as const).map((mode) => (
              <button
                key={mode}
                onClick={() => setViewMode(mode)}
                className={`px-4 py-1.5 text-sm font-medium rounded-lg transition-colors ${viewMode === mode ? 'bg-gray-100 dark:bg-white/10 text-gray-800 dark:text-white shadow-sm' : 'text-gray-500 dark:text-white/50 hover:text-gray-700 dark:text-white/80'}`}
              >
                {mode === 'day' ? 'Dia' : mode === 'week' ? 'Semana' : 'Mês'}
              </button>
            ))}
          </div>
          
          <button 
            onClick={() => { setShowAdd(!showAdd); setNewPlan({...newPlan, date: selectedDateStr}); }}
            className="bg-emerald-600 hover:bg-emerald-500 text-gray-800 dark:text-white px-4 py-2 rounded-xl text-sm font-medium transition flex items-center justify-center gap-2"
          >
            {showAdd ? <X className="w-4 h-4"/> : <Plus className="w-4 h-4"/>}
            {showAdd ? 'Cancelar' : 'Novo'}
          </button>
        </div>

        {showAdd && (
          <form onSubmit={handleAdd} className="bg-gray-100 dark:bg-black/20 p-5 rounded-2xl border border-gray-200 dark:border-white/10 mb-6 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2">
                <label className="text-xs text-gray-500 dark:text-white/60 font-medium mb-1 block">Título</label>
                <input type="text" value={newPlan.title} onChange={e => setNewPlan({...newPlan, title: e.target.value})} required className="w-full bg-gray-100 dark:bg-black/20 border border-gray-200 dark:border-white/10 rounded-lg px-3 py-2 text-gray-800 dark:text-white text-sm focus:outline-none focus:border-emerald-500" placeholder="Ex: Vacinar gado" />
              </div>
              <div>
                <label className="text-xs text-gray-500 dark:text-white/60 font-medium mb-1 block">Data</label>
                <input type="date" value={newPlan.date} onChange={e => setNewPlan({...newPlan, date: e.target.value})} required className="w-full bg-gray-100 dark:bg-black/20 border border-gray-200 dark:border-white/10 rounded-lg px-3 py-2 text-gray-800 dark:text-white text-sm focus:outline-none focus:border-emerald-500" />
              </div>
              <div>
                <label className="text-xs text-gray-500 dark:text-white/60 font-medium mb-1 block">Horário</label>
                <input type="time" value={newPlan.time} onChange={e => setNewPlan({...newPlan, time: e.target.value})} className="w-full bg-gray-100 dark:bg-black/20 border border-gray-200 dark:border-white/10 rounded-lg px-3 py-2 text-gray-800 dark:text-white text-sm focus:outline-none focus:border-emerald-500" />
              </div>
              <div className="md:col-span-2">
                <label className="text-xs text-gray-500 dark:text-white/60 font-medium mb-1 block">Descrição (opcional)</label>
                <input type="text" value={newPlan.description} onChange={e => setNewPlan({...newPlan, description: e.target.value})} className="w-full bg-gray-100 dark:bg-black/20 border border-gray-200 dark:border-white/10 rounded-lg px-3 py-2 text-gray-800 dark:text-white text-sm focus:outline-none focus:border-emerald-500" placeholder="Detalhes do que fazer..." />
              </div>
            </div>
            <button type="submit" className="bg-emerald-600 border border-emerald-500 hover:bg-emerald-500 text-gray-800 dark:text-white px-6 py-2 rounded-lg text-sm font-medium w-full md:w-auto transition-colors">
              Adicionar à Agenda
            </button>
          </form>
        )}

        <div className="flex items-center justify-between mb-2">
          <button onClick={handlePrev} className="p-2 hover:bg-emerald-100 dark:bg-white/10 rounded-full transition text-gray-600 dark:text-white/70 hover:text-gray-800 dark:text-white">
            <ChevronLeft className="w-5 h-5" />
          </button>
          <div className="text-lg font-semibold text-emerald-400">
            {getHeaderTitle()}
          </div>
          <button onClick={handleNext} className="p-2 hover:bg-emerald-100 dark:bg-white/10 rounded-full transition text-gray-600 dark:text-white/70 hover:text-gray-800 dark:text-white">
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
      </div>

      <div className="p-6 bg-black/10">
        {dates.length === 0 ? (
          <div className="text-center py-10">
            <CalendarIcon className="w-12 h-12 text-gray-800 dark:text-white/10 mx-auto mb-3" />
            <p className="text-gray-500 dark:text-white/50">Nada agendado para este período.</p>
          </div>
        ) : (
          <div className="space-y-8">
            {dates.map(dateStr => (
              <div key={dateStr} className="relative">
                {viewMode !== 'day' && (
                  <div className="sticky top-0 bg-[#121212] z-10 py-2 border-b border-gray-200 dark:border-white/10 mb-4 flex items-center gap-3">
                    <div className="bg-emerald-500/20 text-emerald-400 font-semibold px-3 py-1 rounded-lg text-sm">
                      {formatDateLabel(dateStr)}
                    </div>
                    <div className="h-px bg-gray-100 dark:bg-white/10 flex-1"></div>
                  </div>
                )}
                
                <div className="space-y-3">
                  {groupedPlans[dateStr].map(plan => (
                    editingPlanId === plan.id ? (
                      <form key={plan.id} onSubmit={(e) => handleEditSubmit(e, plan.id)} className="bg-gray-100 dark:bg-black/20 p-4 rounded-2xl border border-gray-200 dark:border-white/10 space-y-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div className="md:col-span-2">
                            <label className="text-xs text-gray-500 dark:text-white/60 font-medium mb-1 block">Título</label>
                            <input type="text" value={editPlanData.title} onChange={e => setEditPlanData({...editPlanData, title: e.target.value})} required className="w-full bg-gray-100 dark:bg-black/20 border border-gray-200 dark:border-white/10 rounded-lg px-3 py-2 text-gray-800 dark:text-white text-sm focus:outline-none focus:border-emerald-500" />
                          </div>
                          <div>
                            <label className="text-xs text-gray-500 dark:text-white/60 font-medium mb-1 block">Data</label>
                            <input type="date" value={editPlanData.date} onChange={e => setEditPlanData({...editPlanData, date: e.target.value})} required className="w-full bg-gray-100 dark:bg-black/20 border border-gray-200 dark:border-white/10 rounded-lg px-3 py-2 text-gray-800 dark:text-white text-sm focus:outline-none focus:border-emerald-500" />
                          </div>
                          <div>
                            <label className="text-xs text-gray-500 dark:text-white/60 font-medium mb-1 block">Horário</label>
                            <input type="time" value={editPlanData.time} onChange={e => setEditPlanData({...editPlanData, time: e.target.value})} className="w-full bg-gray-100 dark:bg-black/20 border border-gray-200 dark:border-white/10 rounded-lg px-3 py-2 text-gray-800 dark:text-white text-sm focus:outline-none focus:border-emerald-500" />
                          </div>
                          <div className="md:col-span-2">
                            <label className="text-xs text-gray-500 dark:text-white/60 font-medium mb-1 block">Descrição (opcional)</label>
                            <input type="text" value={editPlanData.description} onChange={e => setEditPlanData({...editPlanData, description: e.target.value})} className="w-full bg-gray-100 dark:bg-black/20 border border-gray-200 dark:border-white/10 rounded-lg px-3 py-2 text-gray-800 dark:text-white text-sm focus:outline-none focus:border-emerald-500" />
                          </div>
                        </div>
                        <div className="flex gap-2">
                          <button type="submit" className="bg-emerald-600 hover:bg-emerald-500 text-gray-800 dark:text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors">
                            Salvar
                          </button>
                          <button type="button" onClick={() => setEditingPlanId(null)} className="bg-gray-100 dark:bg-white/10 hover:bg-emerald-500/30 text-gray-800 dark:text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors">
                            Cancelar
                          </button>
                        </div>
                      </form>
                    ) : (
                    <div key={plan.id} className="bg-gray-50 dark:bg-white/5 p-4 rounded-2xl border border-gray-200 dark:border-white/10 hover:border-gray-200 dark:border-white/20 transition-all flex flex-col md:flex-row md:items-center gap-4 group">
                      <div className="flex items-center gap-3 md:w-32 shrink-0">
                        <button onClick={() => toggleDone(plan.id, plan.done)} className="shrink-0 focus:outline-none">
                          {plan.done ? <CheckCircle2 className="w-6 h-6 text-emerald-400" /> : <Circle className="w-6 h-6 text-gray-800 dark:text-white/30 group-hover:text-gray-500 dark:text-white/50 transition-colors" />}
                        </button>
                        {plan.time && (
                          <div className="flex items-center gap-1.5 text-sm font-mono text-emerald-400/80 bg-emerald-500/10 px-2 py-1 rounded-md">
                            <Clock className="w-3.5 h-3.5" />
                            {plan.time}
                          </div>
                        )}
                      </div>
                      
                      <div className={`flex-1 ${plan.done ? 'opacity-40' : ''}`}>
                        <p className={`font-semibold text-gray-800 dark:text-white text-lg ${plan.done ? 'line-through text-gray-600 dark:text-white/70' : ''}`}>
                          {plan.title}
                        </p>
                        {plan.description && (
                          <p className="text-sm text-gray-500 dark:text-white/60 mt-1">{plan.description}</p>
                        )}
                      </div>
                      
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => startEditing(plan)}
                          title="Editar agendamento"
                          aria-label={`Editar ${plan.title}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-blue-500/10 hover:bg-blue-500/20 text-blue-600 dark:text-blue-400 border border-blue-500/20 transition-colors"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Editar</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setPlanToDelete(plan)}
                          title="Excluir agendamento"
                          aria-label={`Excluir ${plan.title}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 border border-red-500/20 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Excluir</span>
                        </button>
                      </div>
                    </div>
                    )
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <ConfirmModal
        isOpen={planToDelete !== null}
        title="Excluir Agendamento"
        description={planToDelete ? `Tem certeza que deseja excluir "${planToDelete.title}" da agenda? Esta ação não poderá ser desfeita.` : ''}
        confirmText="Sim, Excluir"
        onConfirm={confirmDeletePlan}
        onCancel={() => setPlanToDelete(null)}
      />
    </div>
  );
}
