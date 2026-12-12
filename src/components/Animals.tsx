import React, { useState, useEffect } from 'react';
import { PawPrint, HeartPulse, ShieldAlert, Clock, Plus, AlertOctagon, X, Stethoscope, Baby } from 'lucide-react';
import { AnimalAlert, Animal, AnimalHealthRecord } from '../types';
import { collection, onSnapshot, addDoc, updateDoc, doc, query, orderBy, limit } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import PlanningSection from './PlanningSection';

interface AnimalsProps {
  activeSubOverride?: string | null;
  onSubChange?: (subId: string) => void;
}

export default function Animals({ activeSubOverride, onSubChange }: AnimalsProps = {}) {
  const [alerts, setAlerts] = useState<AnimalAlert[]>([]);
  const [animals, setAnimals] = useState<Animal[]>([]);
  const [healthRecords, setHealthRecords] = useState<AnimalHealthRecord[]>([]);
  
  const [showAlertForm, setShowAlertForm] = useState(false);
  const [newAlert, setNewAlert] = useState<Partial<AnimalAlert>>({ type: 'feeding', animal: '', message: '', time: '' });

  const [showAnimalForm, setShowAnimalForm] = useState(false);
  const [newAnimal, setNewAnimal] = useState({ name: '', species: '', motherId: '' });

  const [showHealthForm, setShowHealthForm] = useState(false);
  const [newHealthRecord, setNewHealthRecord] = useState<{
    animalId: string;
    disease: string;
    treatment: string;
    medications: { name: string; dosage: string; schedule: string }[];
  }>({ animalId: '', disease: '', treatment: '', medications: [] });

  useEffect(() => {
    const handleOpenAnimal = () => {
      setShowAnimalForm(true);
      setShowHealthForm(false);
      setShowAlertForm(false);
    };
    const handleOpenHealth = () => {
      setShowHealthForm(true);
      setShowAnimalForm(false);
      setShowAlertForm(false);
    };
    const handleOpenAlert = () => {
      setShowAlertForm(true);
      setShowAnimalForm(false);
      setShowHealthForm(false);
    };
    const handleCloseAll = () => {
      setShowAnimalForm(false);
      setShowHealthForm(false);
      setShowAlertForm(false);
    };

    window.addEventListener('tour-open-animal-form', handleOpenAnimal);
    window.addEventListener('tour-open-health-form', handleOpenHealth);
    window.addEventListener('tour-open-alert-form', handleOpenAlert);
    window.addEventListener('tour-close-all-animals', handleCloseAll);

    const unsubAlerts = onSnapshot(query(collection(db, 'animalAlerts'), orderBy('createdAt', 'desc'), limit(50)), (snapshot) => {
      setAlerts(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) as AnimalAlert[]);
    }, (error) => handleFirestoreError(error, OperationType.LIST, 'animalAlerts'));

    const unsubAnimals = onSnapshot(query(collection(db, 'animals'), orderBy('createdAt', 'desc'), limit(50)), (snapshot) => {
      setAnimals(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) as Animal[]);
    }, (error) => handleFirestoreError(error, OperationType.LIST, 'animals'));

    const unsubHealth = onSnapshot(query(collection(db, 'animalHealthRecords'), orderBy('createdAt', 'desc'), limit(50)), (snapshot) => {
      setHealthRecords(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) as AnimalHealthRecord[]);
    }, (error) => handleFirestoreError(error, OperationType.LIST, 'animalHealthRecords'));

    return () => {
      unsubAlerts();
      unsubAnimals();
      unsubHealth();
      window.removeEventListener('tour-open-animal-form', handleOpenAnimal);
      window.removeEventListener('tour-open-health-form', handleOpenHealth);
      window.removeEventListener('tour-open-alert-form', handleOpenAlert);
      window.removeEventListener('tour-close-all-animals', handleCloseAll);
    };
  }, []);

  useEffect(() => {
    if (!activeSubOverride) return;
    if (activeSubOverride === 'overview') {
      setShowAnimalForm(false);
      setShowHealthForm(false);
      setShowAlertForm(false);
    } else if (activeSubOverride === 'animal-form') {
      setShowAnimalForm(true);
      setShowHealthForm(false);
      setShowAlertForm(false);
    } else if (activeSubOverride === 'health-form') {
      setShowHealthForm(true);
      setShowAnimalForm(false);
      setShowAlertForm(false);
    } else if (activeSubOverride === 'alert-form') {
      setShowAlertForm(true);
      setShowAnimalForm(false);
      setShowHealthForm(false);
    }
  }, [activeSubOverride]);

  const handleAddAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAlert.animal || !newAlert.message) return;
    try {
      await addDoc(collection(db, 'animalAlerts'), { ...newAlert, time: newAlert.time || 'Agora', resolved: false, createdAt: Date.now() });
      setNewAlert({ type: 'feeding', animal: '', message: '', time: '' });
      setShowAlertForm(false);
    } catch (error) { handleFirestoreError(error, OperationType.CREATE, 'animalAlerts'); }
  };

  const handleAddAnimal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAnimal.name || !newAnimal.species) return;
    try {
      await addDoc(collection(db, 'animals'), { ...newAnimal, createdAt: Date.now() });
      setNewAnimal({ name: '', species: '', motherId: '' });
      setShowAnimalForm(false);
    } catch (error) { handleFirestoreError(error, OperationType.CREATE, 'animals'); }
  };

  const handleAddHealthRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newHealthRecord.animalId || !newHealthRecord.disease || !newHealthRecord.treatment) return;
    try {
      await addDoc(collection(db, 'animalHealthRecords'), { ...newHealthRecord, resolved: false, createdAt: Date.now() });
      setNewHealthRecord({ animalId: '', disease: '', treatment: '', medications: [] });
      setShowHealthForm(false);
    } catch (error) { handleFirestoreError(error, OperationType.CREATE, 'animalHealthRecords'); }
  };

  const toggleResolvedAlert = async (id: string, current: boolean) => {
    try { await updateDoc(doc(db, 'animalAlerts', id), { resolved: !current }); } 
    catch (error) { handleFirestoreError(error, OperationType.UPDATE, `animalAlerts/${id}`); }
  };

  const toggleResolvedHealth = async (id: string, current: boolean) => {
    try { await updateDoc(doc(db, 'animalHealthRecords', id), { resolved: !current }); } 
    catch (error) { handleFirestoreError(error, OperationType.UPDATE, `animalHealthRecords/${id}`); }
  };

  return (
    <div id="tour-animals-content" className="space-y-6">
      <p className="text-gray-500 dark:text-stone-400">Maternidade, alimentação, saúde e segurança dos bichos.</p>

      {/* Forms Section */}
      <div className="flex flex-wrap gap-3 mb-6">
        <button onClick={() => { const next = !showAnimalForm; setShowAnimalForm(next); setShowHealthForm(false); setShowAlertForm(false); onSubChange?.(next ? 'animal-form' : 'overview'); }} className={`px-4 py-2 rounded-xl text-sm font-medium transition flex items-center gap-2 ${showAnimalForm ? 'bg-emerald-600 text-white' : 'bg-gray-150 dark:bg-white/10 text-gray-800 dark:text-white hover:bg-emerald-200 dark:hover:bg-emerald-500/30'}`}>
          <Baby className="w-4 h-4" /> Cadastrar Animal
        </button>
        <button onClick={() => { const next = !showHealthForm; setShowHealthForm(next); setShowAnimalForm(false); setShowAlertForm(false); onSubChange?.(next ? 'health-form' : 'overview'); }} className={`px-4 py-2 rounded-xl text-sm font-medium transition flex items-center gap-2 ${showHealthForm ? 'bg-red-600 text-white' : 'bg-gray-150 dark:bg-white/10 text-gray-800 dark:text-white hover:bg-red-200 dark:hover:bg-red-500/30'}`}>
          <Stethoscope className="w-4 h-4" /> Registrar Saúde
        </button>
        <button onClick={() => { const next = !showAlertForm; setShowAlertForm(next); setShowAnimalForm(false); setShowHealthForm(false); onSubChange?.(next ? 'alert-form' : 'overview'); }} className={`px-4 py-2 rounded-xl text-sm font-medium transition flex items-center gap-2 ${showAlertForm ? 'bg-amber-600 text-white' : 'bg-gray-150 dark:bg-white/10 text-gray-800 dark:text-white hover:bg-amber-200 dark:hover:bg-amber-500/30'}`}>
          <Plus className="w-4 h-4" /> Novo Alerta
        </button>
      </div>

      {showAnimalForm && (
        <form id="tour-animals-add-form" onSubmit={handleAddAnimal} className="bg-white dark:bg-[#183028] p-5 rounded-3xl border border-gray-150 dark:border-white/10 shadow-sm">
          <h3 className="font-semibold text-gray-800 dark:text-white mb-4">Cadastrar Novo Animal</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="text-xs text-gray-500 dark:text-white/60 font-medium mb-1 block">Nome do Animal</label>
              <input type="text" required value={newAnimal.name} onChange={(e) => setNewAnimal({...newAnimal, name: e.target.value})} placeholder="Ex: Vaca Mimosa" className="w-full bg-gray-50 dark:bg-black/20 border border-gray-200 dark:border-white/10 rounded-lg px-3 py-2 text-sm text-gray-800 dark:text-white focus:outline-none focus:border-emerald-500" />
            </div>
            <div>
              <label className="text-xs text-gray-500 dark:text-white/60 font-medium mb-1 block">Espécie/Raça</label>
              <input type="text" required value={newAnimal.species} onChange={(e) => setNewAnimal({...newAnimal, species: e.target.value})} placeholder="Ex: Bovino / Holandesa" className="w-full bg-gray-50 dark:bg-black/20 border border-gray-200 dark:border-white/10 rounded-lg px-3 py-2 text-sm text-gray-800 dark:text-white focus:outline-none focus:border-emerald-500" />
            </div>
            <div>
              <label className="text-xs text-gray-500 dark:text-white/60 font-medium mb-1 block">Mãe (Opcional - Maternidade)</label>
              <select value={newAnimal.motherId} onChange={(e) => setNewAnimal({...newAnimal, motherId: e.target.value})} className="w-full bg-gray-50 dark:bg-black/20 border border-gray-200 dark:border-white/10 rounded-lg px-3 py-2 text-sm text-gray-800 dark:text-white focus:outline-none focus:border-emerald-500 appearance-none">
                <option value="">Nenhuma / Desconhecida</option>
                {animals.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </div>
          </div>
          <button type="submit" className="mt-4 bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2 rounded-lg text-sm font-medium transition">Salvar Animal</button>
        </form>
      )}

      {showHealthForm && (
        <form id="tour-animals-health-form" onSubmit={handleAddHealthRecord} className="bg-red-50 dark:bg-red-500/10 p-5 rounded-3xl border border-red-100 dark:border-red-500/20 shadow-sm">
          <h3 className="font-semibold text-red-600 dark:text-red-400 mb-4">Registrar Cuidados de Saúde</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="text-xs text-gray-500 dark:text-white/60 font-medium mb-1 block">Animal</label>
              <select required value={newHealthRecord.animalId} onChange={(e) => setNewHealthRecord({...newHealthRecord, animalId: e.target.value})} className="w-full bg-gray-50 dark:bg-black/20 border border-gray-200 dark:border-white/10 rounded-lg px-3 py-2 text-sm text-gray-800 dark:text-white focus:outline-none focus:border-red-500 appearance-none">
                <option value="">Selecione um animal...</option>
                {animals.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs text-gray-500 dark:text-white/60 font-medium mb-1 block">Doença / Sintoma</label>
              <input type="text" required value={newHealthRecord.disease} onChange={(e) => setNewHealthRecord({...newHealthRecord, disease: e.target.value})} placeholder="Ex: Tristeza Parasitária" className="w-full bg-gray-50 dark:bg-black/20 border border-gray-200 dark:border-white/10 rounded-lg px-3 py-2 text-sm text-gray-800 dark:text-white focus:outline-none focus:border-red-500" />
            </div>
            <div className="md:col-span-2">
              <label className="text-xs text-gray-500 dark:text-white/60 font-medium mb-1 block">Tratamento</label>
              <input type="text" required value={newHealthRecord.treatment} onChange={(e) => setNewHealthRecord({...newHealthRecord, treatment: e.target.value})} placeholder="Descreva os cuidados gerais" className="w-full bg-gray-50 dark:bg-black/20 border border-gray-200 dark:border-white/10 rounded-lg px-3 py-2 text-sm text-gray-800 dark:text-white focus:outline-none focus:border-red-500" />
            </div>
            <div className="md:col-span-2">
              <label className="text-xs text-gray-500 dark:text-white/60 font-medium mb-1 block">Medicações (Opcional)</label>
              <div className="space-y-3">
                {newHealthRecord.medications.map((med, index) => (
                  <div key={index} className="grid grid-cols-1 md:grid-cols-4 gap-2 bg-gray-100 dark:bg-black/20 p-3 rounded-xl border border-gray-200 dark:border-white/5 relative">
                    <button type="button" onClick={() => {
                      const newMeds = [...newHealthRecord.medications];
                      newMeds.splice(index, 1);
                      setNewHealthRecord({...newHealthRecord, medications: newMeds});
                    }} className="absolute top-2 right-2 text-gray-400 dark:text-white/40 hover:text-red-400">
                      <X className="w-4 h-4" />
                    </button>
                    <div className="md:col-span-2">
                      <label className="text-[10px] text-gray-500 dark:text-white/40 uppercase block mb-1">Nome</label>
                      <input type="text" value={med.name} onChange={(e) => {
                        const newMeds = [...newHealthRecord.medications];
                        newMeds[index].name = e.target.value;
                        setNewHealthRecord({...newHealthRecord, medications: newMeds});
                      }} placeholder="Nome do remédio" className="w-full bg-gray-50 dark:bg-black/20 border border-gray-200 dark:border-white/10 rounded-lg px-3 py-1.5 text-sm text-gray-800 dark:text-white focus:outline-none focus:border-red-500" />
                    </div>
                    <div>
                      <label className="text-[10px] text-gray-500 dark:text-white/40 uppercase block mb-1">Dosagem</label>
                      <input type="text" value={med.dosage} onChange={(e) => {
                        const newMeds = [...newHealthRecord.medications];
                        newMeds[index].dosage = e.target.value;
                        setNewHealthRecord({...newHealthRecord, medications: newMeds});
                      }} placeholder="Ex: 5ml" className="w-full bg-gray-50 dark:bg-black/20 border border-gray-200 dark:border-white/10 rounded-lg px-3 py-1.5 text-sm text-gray-800 dark:text-white focus:outline-none focus:border-red-500" />
                    </div>
                    <div>
                      <label className="text-[10px] text-gray-500 dark:text-white/40 uppercase block mb-1">Horários</label>
                      <input type="text" value={med.schedule} onChange={(e) => {
                        const newMeds = [...newHealthRecord.medications];
                        newMeds[index].schedule = e.target.value;
                        setNewHealthRecord({...newHealthRecord, medications: newMeds});
                      }} placeholder="Ex: 8h e 20h" className="w-full bg-gray-50 dark:bg-black/20 border border-gray-200 dark:border-white/10 rounded-lg px-3 py-1.5 text-sm text-gray-800 dark:text-white focus:outline-none focus:border-red-500" />
                    </div>
                  </div>
                ))}
                <button type="button" onClick={() => {
                  setNewHealthRecord({
                    ...newHealthRecord,
                    medications: [...newHealthRecord.medications, { name: '', dosage: '', schedule: '' }]
                  });
                }} className="text-sm text-emerald-600 dark:text-emerald-400 hover:text-emerald-500 font-medium flex items-center gap-1">
                  <Plus className="w-4 h-4" /> Adicionar Medicação
                </button>
              </div>
            </div>
          </div>
          <button type="submit" className="mt-4 bg-red-600 hover:bg-red-500 text-white px-4 py-2 rounded-lg text-sm font-medium transition">Salvar Tratamento</button>
        </form>
      )}

      {showAlertForm && (
        <form id="tour-animals-alert-form" onSubmit={handleAddAlert} className="bg-amber-50 dark:bg-amber-500/10 p-5 rounded-3xl border border-amber-100 dark:border-amber-500/20 shadow-sm">
          <h3 className="font-semibold text-amber-600 dark:text-amber-400 mb-4">Adicionar Alerta Rápido</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="text-xs text-gray-500 dark:text-white/60 font-medium mb-1 block">Tipo de Registro</label>
              <select value={newAlert.type} onChange={(e) => setNewAlert({...newAlert, type: e.target.value as any})} className="w-full bg-gray-50 dark:bg-black/20 border border-gray-200 dark:border-white/10 rounded-lg px-3 py-2 text-sm text-gray-800 dark:text-white focus:outline-none focus:border-amber-500 appearance-none">
                <option value="feeding">Alimentação</option>
                <option value="safety">Segurança</option>
              </select>
            </div>
            <div>
              <label className="text-xs text-gray-500 dark:text-white/60 font-medium mb-1 block">Alvo</label>
              <input type="text" required value={newAlert.animal} onChange={(e) => setNewAlert({...newAlert, animal: e.target.value})} placeholder="Ex: Galinhas" className="w-full bg-gray-50 dark:bg-black/20 border border-gray-200 dark:border-white/10 rounded-lg px-3 py-2 text-sm text-gray-800 dark:text-white focus:outline-none focus:border-amber-500" />
            </div>
            <div className="md:col-span-2">
              <label className="text-xs text-gray-500 dark:text-white/60 font-medium mb-1 block">Ação / Observação</label>
              <input type="text" required value={newAlert.message} onChange={(e) => setNewAlert({...newAlert, message: e.target.value})} placeholder="Ex: Dar milho" className="w-full bg-gray-50 dark:bg-black/20 border border-gray-200 dark:border-white/10 rounded-lg px-3 py-2 text-sm text-gray-800 dark:text-white focus:outline-none focus:border-amber-500" />
            </div>
          </div>
          <button type="submit" className="mt-4 bg-amber-600 hover:bg-amber-500 text-white px-4 py-2 rounded-lg text-sm font-medium transition">Salvar Alerta</button>
        </form>
      )}

      {/* Health Records Section */}
      {healthRecords.length > 0 && (
        <div className="bg-white dark:bg-[#183028] p-5 rounded-3xl border border-gray-100 dark:border-white/10 shadow-sm">
          <h3 className="font-semibold text-gray-800 dark:text-white flex items-center gap-2 mb-4">
            <Stethoscope className="w-5 h-5 text-red-500 dark:text-red-400" />
            Acompanhamento de Saúde e Tratamentos
          </h3>
          <div className="space-y-4">
            {healthRecords.map(record => {
              const animal = animals.find(a => a.id === record.animalId);
              return (
                <div key={record.id} className={`p-5 rounded-2xl border ${record.resolved ? 'bg-gray-50 dark:bg-white/5 border-gray-100 dark:border-white/10 opacity-60' : 'bg-red-50 dark:bg-red-500/10 border-red-100 dark:border-red-500/20 shadow-sm'} flex flex-col md:flex-row gap-4`}>
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      <input type="checkbox" checked={record.resolved} onChange={() => toggleResolvedHealth(record.id, record.resolved)} className="w-5 h-5 text-red-500 bg-transparent rounded border-gray-300 dark:border-white/30" />
                      <div>
                        <p className={`font-semibold text-lg ${record.resolved ? 'line-through text-gray-400 dark:text-white/40' : 'text-red-600 dark:text-red-400'}`}>{animal?.name || 'Animal Desconhecido'}</p>
                        <p className="text-sm font-medium text-gray-700 dark:text-white/80">{record.disease}</p>
                      </div>
                    </div>
                    <p className="text-sm text-gray-600 dark:text-white/70 ml-8 mb-3"><strong>Tratamento:</strong> {record.treatment}</p>
                    
                    {record.medications && record.medications.length > 0 && (
                      <div className="ml-8 space-y-2">
                        {record.medications.map((med, index) => (
                          <div key={index} className="bg-gray-50 dark:bg-black/20 p-3 rounded-xl border border-gray-150 dark:border-white/5">
                            <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
                              <div><span className="text-gray-500 dark:text-white/50 block text-xs">Medicação</span><span className="text-emerald-600 dark:text-emerald-400 font-medium">{med.name}</span></div>
                              {med.dosage && <div><span className="text-gray-500 dark:text-white/50 block text-xs">Dosagem</span><span className="text-gray-700 dark:text-white/90">{med.dosage}</span></div>}
                              {med.schedule && <div><span className="text-gray-500 dark:text-white/50 block text-xs">Horários</span><span className="text-gray-700 dark:text-white/90">{med.schedule}</span></div>}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  {!record.resolved && (
                    <div className="shrink-0">
                      <span className="text-xs font-semibold text-white bg-red-600 px-3 py-1.5 rounded-lg flex items-center justify-center animate-pulse">EM TRATAMENTO</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Animal Registry / Maternity Section */}
        <div className="bg-white dark:bg-[#183028] p-5 rounded-3xl border border-gray-100 dark:border-white/10 shadow-sm">
          <h3 className="font-semibold text-gray-800 dark:text-white flex items-center gap-2 mb-4">
            <HeartPulse className="w-5 h-5 text-pink-500 dark:text-pink-400" />
            Animais Cadastrados (Maternidade)
          </h3>
          <div className="space-y-3">
            {animals.length === 0 ? (
              <p className="text-gray-400 dark:text-white/40 text-sm">Nenhum animal cadastrado ainda.</p>
            ) : animals.map(animal => {
              const mother = animal.motherId ? animals.find(a => a.id === animal.motherId) : null;
              return (
                <div key={animal.id} className="p-3 bg-gray-50 dark:bg-black/20 rounded-xl border border-gray-150 dark:border-white/5 flex items-start gap-3">
                  <PawPrint className="w-5 h-5 text-gray-400 dark:text-white/20 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-gray-800 dark:text-white">{animal.name}</p>
                    <p className="text-xs text-gray-500 dark:text-white/50 mb-1">{animal.species}</p>
                    {mother && (
                      <p className="text-xs text-pink-600 dark:text-pink-400/80 bg-pink-500/10 px-2 py-0.5 rounded-md inline-block">
                        Filhote de: {mother.name}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Feeding Section */}
        <div className="bg-white dark:bg-[#183028] p-5 rounded-3xl border border-gray-100 dark:border-white/10 shadow-sm">
          <h3 className="font-semibold text-gray-800 dark:text-white flex items-center gap-2 mb-4">
            <PawPrint className="w-5 h-5 text-amber-500 dark:text-amber-400" />
            Alimentação & Segurança Rápida
          </h3>
          <div className="space-y-3">
            {alerts.filter(a => a.type === 'feeding' || a.type === 'safety').length === 0 ? (
              <p className="text-gray-400 dark:text-white/40 text-sm">Nenhum alerta ativo.</p>
            ) : alerts.filter(a => a.type === 'feeding' || a.type === 'safety').map(alert => (
              <div key={alert.id} className={`p-3 rounded-2xl border ${alert.resolved ? 'bg-gray-50 dark:bg-white/5 border-gray-100 dark:border-white/10 opacity-60' : 'bg-gray-50 dark:bg-black/20 border-gray-150 dark:border-white/10 shadow-sm'}`}>
                <div className="flex justify-between items-start">
                  <div className="flex gap-3">
                    <input type="checkbox" checked={alert.resolved} onChange={() => toggleResolvedAlert(alert.id, alert.resolved)} className="mt-0.5 w-5 h-5 text-emerald-500 bg-transparent rounded border-gray-300 dark:border-white/30" />
                    <div>
                      <p className={`font-semibold text-sm ${alert.resolved ? 'line-through text-gray-400 dark:text-white/40' : 'text-gray-800 dark:text-slate-100'}`}>
                        {alert.type === 'safety' ? <ShieldAlert className="w-3.5 h-3.5 inline text-amber-500 mr-1"/> : null}
                        {alert.animal}
                      </p>
                      <p className="text-gray-500 dark:text-white/60 text-xs mt-0.5">{alert.message}</p>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <PlanningSection moduleName="animals" />
    </div>
  );
}
