import React, { useState, useEffect } from 'react';
import { MapPin, Calendar, CheckSquare, Plus, Car, X, Trash2, Edit3, CheckCircle2, Circle } from 'lucide-react';
import { collection, onSnapshot, addDoc, updateDoc, deleteDoc, doc, query, orderBy } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import PlanningSection from './PlanningSection';
import ConfirmModal from './ConfirmModal';

interface LogisticsProps {
  actionSignal?: { action: string; seq: number } | null;
}

export default function Logistics({ actionSignal }: LogisticsProps = {}) {
  const [trips, setTrips] = useState<any[]>([]);
  const [checklist, setChecklist] = useState<any[]>([]);
  
  const [showAddTrip, setShowAddTrip] = useState(false);

  useEffect(() => {
    if (actionSignal?.action === 'new-trip') {
      setShowAddTrip(true);
    }
  }, [actionSignal]);
  const [newTrip, setNewTrip] = useState({ destination: '', date: '', time: '' });
  
  const [editingTripId, setEditingTripId] = useState<string | null>(null);
  const [editTripData, setEditTripData] = useState({ destination: '', date: '', time: '' });

  const [newItemTexts, setNewItemTexts] = useState<Record<string, string>>({});
  const [deleteConfirm, setDeleteConfirm] = useState<{
    isOpen: boolean;
    type: 'trip' | 'item' | null;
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
    const handleOpenTrip = () => {
      setShowAddTrip(true);
    };
    const handleCloseAll = () => {
      setShowAddTrip(false);
    };

    window.addEventListener('tour-open-logistics-trip', handleOpenTrip);
    window.addEventListener('tour-close-all-logistics', handleCloseAll);

    const qTrips = query(collection(db, 'logisticsTrips'), orderBy('date', 'asc'));
    const unsubTrips = onSnapshot(qTrips, (snapshot) => {
      setTrips(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    }, (error) => handleFirestoreError(error, OperationType.LIST, 'logisticsTrips'));

    const qChecklist = query(collection(db, 'logisticsChecklist'), orderBy('createdAt', 'asc'));
    const unsubChecklist = onSnapshot(qChecklist, (snapshot) => {
      setChecklist(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    }, (error) => handleFirestoreError(error, OperationType.LIST, 'logisticsChecklist'));
    
    return () => {
      unsubTrips();
      unsubChecklist();
      window.removeEventListener('tour-open-logistics-trip', handleOpenTrip);
      window.removeEventListener('tour-close-all-logistics', handleCloseAll);
    };
  }, []);

  const handleAddTrip = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTrip.destination || !newTrip.date) return;
    try {
      await addDoc(collection(db, 'logisticsTrips'), {
        ...newTrip,
        createdAt: Date.now()
      });
      setNewTrip({ destination: '', date: '', time: '' });
      setShowAddTrip(false);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'logisticsTrips');
    }
  };

  const startEditingTrip = (trip: any) => {
    setEditingTripId(trip.id);
    setEditTripData({
      destination: trip.destination,
      date: trip.date,
      time: trip.time || ''
    });
  };

  const handleEditTripSubmit = async (e: React.FormEvent, id: string) => {
    e.preventDefault();
    if (!editTripData.destination.trim() || !editTripData.date) return;
    try {
      await updateDoc(doc(db, 'logisticsTrips', id), {
        destination: editTripData.destination,
        date: editTripData.date,
        time: editTripData.time
      });
      setEditingTripId(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `logisticsTrips/${id}`);
    }
  };

  const requestDeleteTrip = (trip: any) => {
    const itemsCount = checklist.filter(item => item.tripId === trip.id).length;
    setDeleteConfirm({
      isOpen: true,
      type: 'trip',
      id: trip.id,
      title: 'Excluir Viagem',
      description: itemsCount > 0
        ? `Tem certeza que deseja excluir a viagem para "${trip.destination}"? Todos os ${itemsCount} item(ns) do checklist desta viagem também serão excluídos.`
        : `Tem certeza que deseja excluir a viagem para "${trip.destination}"? Esta ação não poderá ser desfeita.`
    });
  };

  const requestDeleteItem = (item: any) => {
    setDeleteConfirm({
      isOpen: true,
      type: 'item',
      id: item.id,
      title: 'Excluir Item do Checklist',
      description: `Tem certeza que deseja excluir o item "${item.item}" do checklist?`
    });
  };

  const handleConfirmDelete = async () => {
    if (!deleteConfirm.id || !deleteConfirm.type) return;
    try {
      if (deleteConfirm.type === 'trip') {
        const tripId = deleteConfirm.id;
        await deleteDoc(doc(db, 'logisticsTrips', tripId));
        const itemsToDelete = checklist.filter(item => item.tripId === tripId);
        for (const item of itemsToDelete) {
          await deleteDoc(doc(db, 'logisticsChecklist', item.id));
        }
        if (editingTripId === tripId) {
          setEditingTripId(null);
        }
      } else if (deleteConfirm.type === 'item') {
        await deleteDoc(doc(db, 'logisticsChecklist', deleteConfirm.id));
      }
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.DELETE,
        `${deleteConfirm.type === 'trip' ? 'logisticsTrips' : 'logisticsChecklist'}/${deleteConfirm.id}`
      );
    } finally {
      setDeleteConfirm({ isOpen: false, type: null, id: null, title: '', description: '' });
    }
  };

  const handleAddItem = async (e: React.FormEvent, tripId: string) => {
    e.preventDefault();
    const text = newItemTexts[tripId];
    if (!text || !text.trim()) return;
    
    try {
      await addDoc(collection(db, 'logisticsChecklist'), {
        tripId,
        item: text.trim(),
        done: false,
        createdAt: Date.now()
      });
      setNewItemTexts({ ...newItemTexts, [tripId]: '' });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'logisticsChecklist');
    }
  };

  const toggleItem = async (id: string) => {
    try {
      const item = checklist.find(i => i.id === id);
      if (item) {
        await updateDoc(doc(db, 'logisticsChecklist', id), { done: !item.done });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `logisticsChecklist/${id}`);
    }
  };

  const formatDate = (dateStr: string) => {
    const [y, m, d] = dateStr.split('-');
    return `${d}/${m}/${y}`;
  };

  return (
    <div id="tour-logistics-content" className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <p className="text-gray-500 dark:text-white/60">Planejamento do dia seguinte e checklists organizados para idas à cidade.</p>
        <button onClick={() => setShowAddTrip(!showAddTrip)} className="bg-emerald-600 hover:bg-emerald-500 text-gray-800 dark:text-white px-4 py-2 rounded-xl text-sm font-medium transition flex items-center justify-center gap-2">
          {showAddTrip ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          {showAddTrip ? 'Cancelar' : 'Nova Viagem'}
        </button>
      </div>

      {showAddTrip && (
        <form id="tour-logistics-trip-form" onSubmit={handleAddTrip} className="bg-gray-100 dark:bg-black/20 p-5 rounded-3xl border border-gray-200 dark:border-white/10 space-y-4">
          <h3 className="font-semibold text-gray-800 dark:text-white mb-2">Adicionar Viagem</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="text-xs text-gray-500 dark:text-white/60 font-medium mb-1 block">Destino</label>
              <input type="text" value={newTrip.destination} onChange={e => setNewTrip({...newTrip, destination: e.target.value})} className="w-full bg-gray-100 dark:bg-black/20 border border-gray-200 dark:border-white/10 rounded-lg px-3 py-2 text-sm text-gray-800 dark:text-white focus:outline-none focus:border-emerald-500" placeholder="Ex: Tianguá" required />
            </div>
            <div>
              <label className="text-xs text-gray-500 dark:text-white/60 font-medium mb-1 block">Data</label>
              <input type="date" value={newTrip.date} onChange={e => setNewTrip({...newTrip, date: e.target.value})} className="w-full bg-gray-100 dark:bg-black/20 border border-gray-200 dark:border-white/10 rounded-lg px-3 py-2 text-sm text-gray-800 dark:text-white focus:outline-none focus:border-emerald-500" required />
            </div>
            <div>
              <label className="text-xs text-gray-500 dark:text-white/60 font-medium mb-1 block">Horário</label>
              <input type="time" value={newTrip.time} onChange={e => setNewTrip({...newTrip, time: e.target.value})} className="w-full bg-gray-100 dark:bg-black/20 border border-gray-200 dark:border-white/10 rounded-lg px-3 py-2 text-sm text-gray-800 dark:text-white focus:outline-none focus:border-emerald-500" />
            </div>
          </div>
          <button type="submit" className="bg-emerald-600 border border-emerald-500 hover:bg-emerald-500 text-gray-800 dark:text-white px-6 py-2 rounded-lg text-sm font-medium transition">Salvar Viagem</button>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {trips.length === 0 ? (
          <div className="md:col-span-2 lg:col-span-3 text-center py-10 bg-gray-50 dark:bg-white/5 rounded-3xl border border-gray-200 dark:border-white/10">
            <Car className="w-10 h-10 text-gray-800 dark:text-white/20 mx-auto mb-3" />
            <p className="text-gray-500 dark:text-white/50">Nenhuma viagem cadastrada.</p>
          </div>
        ) : trips.map(trip => (
          <div key={trip.id} className="bg-gray-50 dark:bg-white/5 backdrop-blur-xl p-6 rounded-3xl border border-gray-200 dark:border-white/10 shadow-sm flex flex-col relative group">
            {editingTripId === trip.id ? (
              <form onSubmit={(e) => handleEditTripSubmit(e, trip.id)} className="space-y-3 mb-4">
                <input type="text" value={editTripData.destination} onChange={e => setEditTripData({...editTripData, destination: e.target.value})} className="w-full bg-gray-100 dark:bg-black/20 border border-gray-200 dark:border-white/10 rounded-lg px-3 py-1.5 text-sm text-gray-800 dark:text-white focus:outline-none focus:border-emerald-500" placeholder="Destino" required />
                <input type="date" value={editTripData.date} onChange={e => setEditTripData({...editTripData, date: e.target.value})} className="w-full bg-gray-100 dark:bg-black/20 border border-gray-200 dark:border-white/10 rounded-lg px-3 py-1.5 text-sm text-gray-800 dark:text-white focus:outline-none focus:border-emerald-500" required />
                <input type="time" value={editTripData.time} onChange={e => setEditTripData({...editTripData, time: e.target.value})} className="w-full bg-gray-100 dark:bg-black/20 border border-gray-200 dark:border-white/10 rounded-lg px-3 py-1.5 text-sm text-gray-800 dark:text-white focus:outline-none focus:border-emerald-500" />
                <div className="flex gap-2">
                  <button type="submit" className="bg-emerald-600 hover:bg-emerald-500 text-gray-800 dark:text-white px-3 py-1.5 rounded-lg text-xs font-medium flex-1">Salvar</button>
                  <button type="button" onClick={() => setEditingTripId(null)} className="bg-gray-100 dark:bg-white/10 hover:bg-emerald-500/30 text-gray-800 dark:text-white px-3 py-1.5 rounded-lg text-xs font-medium flex-1">Cancelar</button>
                </div>
              </form>
            ) : (
              <>
                <div className="flex justify-between items-start mb-4">
                  <div>
                    <h3 className="text-xl font-semibold text-gray-800 dark:text-white flex items-center gap-2">
                      <MapPin className="w-5 h-5 text-blue-400" />
                      {trip.destination}
                    </h3>
                    <p className="text-gray-500 dark:text-white/60 mt-1 flex items-center gap-2 text-sm">
                      <Calendar className="w-4 h-4" /> {formatDate(trip.date)} {trip.time ? `às ${trip.time}` : ''}
                    </p>
                  </div>
                  <div className="bg-blue-500/20 border border-blue-500/30 p-2.5 rounded-xl shrink-0">
                    <Car className="w-6 h-6 text-blue-400" />
                  </div>
                </div>
                
                <div className="flex items-center justify-end gap-2 mb-4">
                  <button
                    type="button"
                    onClick={() => startEditingTrip(trip)}
                    title="Editar viagem"
                    aria-label={`Editar viagem para ${trip.destination}`}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-blue-500/10 hover:bg-blue-500/20 text-blue-600 dark:text-blue-400 border border-blue-500/20 transition-colors"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Editar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => requestDeleteTrip(trip)}
                    title="Excluir viagem"
                    aria-label={`Excluir viagem para ${trip.destination}`}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 border border-red-500/20 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Excluir</span>
                  </button>
                </div>
              </>
            )}

            <div className="flex-1 bg-gray-50 dark:bg-white/5 p-4 rounded-xl border border-gray-200 dark:border-white/10 flex flex-col">
              <h4 className="font-semibold text-gray-800 dark:text-white flex items-center gap-2 mb-4 text-sm">
                <CheckSquare className="w-4 h-4 text-emerald-400" />
                Checklist
              </h4>

              <form onSubmit={(e) => handleAddItem(e, trip.id)} className="mb-4 flex gap-2">
                <input 
                  type="text" 
                  value={newItemTexts[trip.id] || ''}
                  onChange={(e) => setNewItemTexts({...newItemTexts, [trip.id]: e.target.value})}
                  placeholder="Adicionar item..."
                  className="flex-1 bg-gray-100 dark:bg-black/20 border border-gray-200 dark:border-white/10 rounded-lg px-3 py-1.5 text-sm text-gray-800 dark:text-white focus:outline-none focus:border-emerald-500 min-w-0"
                />
                <button type="submit" className="bg-emerald-600 border border-emerald-500 text-white px-3 py-1.5 rounded-lg flex items-center justify-center hover:bg-emerald-500 transition shrink-0">
                  <Plus className="w-4 h-4" />
                </button>
              </form>

              <div className="space-y-2 overflow-y-auto flex-1 pr-1">
                {checklist.filter(i => i.tripId === trip.id).length === 0 ? (
                  <p className="text-gray-400 dark:text-white/40 text-xs italic">Nenhum item adicionado.</p>
                ) : checklist.filter(i => i.tripId === trip.id).map(item => (
                  <div key={item.id} className="flex items-center justify-between group/item bg-gray-50 dark:bg-white/5 p-2 rounded-lg border border-gray-200 dark:border-white/5 hover:border-gray-200 dark:border-white/10 transition-colors">
                    <div className="flex items-center gap-3 overflow-hidden">
                      <button onClick={() => toggleItem(item.id)} className="shrink-0 focus:outline-none">
                        {item.done ? <CheckCircle2 className="w-5 h-5 text-emerald-400" /> : <Circle className="w-5 h-5 text-gray-800 dark:text-white/30 hover:text-gray-500 dark:text-white/50" />}
                      </button>
                      <span className={`text-sm truncate ${item.done ? 'line-through text-gray-400 dark:text-white/40' : 'text-gray-900 dark:text-slate-100'}`}>
                        {item.item}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => requestDeleteItem(item)}
                      title="Excluir item"
                      aria-label={`Excluir item ${item.item}`}
                      className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-red-500 dark:text-red-400 hover:bg-red-500/15 rounded-md transition-all shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Excluir</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Planning Section for Logistics */}
      <div className="mt-8">
        <PlanningSection moduleName="logistics" />
      </div>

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
