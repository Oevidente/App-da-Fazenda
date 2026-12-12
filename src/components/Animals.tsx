import React, { useState, useEffect, useMemo } from 'react';
import {
  PawPrint,
  HeartPulse,
  ShieldAlert,
  Plus,
  X,
  Stethoscope,
  Baby,
  Search,
  Pencil,
  Trash2,
  ArrowDownCircle,
  RotateCcw,
  Calendar,
  FileText,
  DollarSign,
  User,
} from 'lucide-react';
import { AnimalAlert, Animal, AnimalHealthRecord } from '../types';
import {
  collection,
  onSnapshot,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  query,
  orderBy,
  limit,
  writeBatch,
  deleteField,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import PlanningSection from './PlanningSection';
import ConfirmModal from './ConfirmModal';

interface AnimalsProps {
  activeSubOverride?: string | null;
  onSubChange?: (subId: string) => void;
}

type AnimalStatus = 'Ativo' | 'Vendido' | 'Morto' | 'Arquivado';
type StatusFilter = 'ativos' | 'baixados' | 'todos';

const OTHER_TARGET_VALUE = '__other__';

const normalizeText = (value: string) =>
  value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

const getAnimalStatus = (animal: Animal): AnimalStatus => animal.status || 'Ativo';
const isActiveAnimal = (animal: Animal): boolean => getAnimalStatus(animal) === 'Ativo';

const getTodayIso = () => new Date().toISOString().split('T')[0];

const formatDatePtBr = (dateStr?: string) => {
  if (!dateStr) return 'Não informado';
  const parts = dateStr.split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return dateStr;
};

const formatCurrencyPtBr = (value?: number) =>
  typeof value === 'number'
    ? `R$ ${value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    : 'Não informado';

const getDescendantIds = (rootId: string, allAnimals: Animal[]): Set<string> => {
  const descendants = new Set<string>();
  const queue = [rootId];
  while (queue.length > 0) {
    const currentId = queue.shift()!;
    for (const candidate of allAnimals) {
      if (candidate.motherId === currentId && !descendants.has(candidate.id)) {
        descendants.add(candidate.id);
        queue.push(candidate.id);
      }
    }
  }
  return descendants;
};

const getStatusBadgeClasses = (status: AnimalStatus) => {
  switch (status) {
    case 'Vendido':
      return 'bg-emerald-100 text-emerald-900 border-emerald-300 dark:bg-emerald-900/40 dark:text-[#C7E995] dark:border-emerald-500/40';
    case 'Morto':
      return 'bg-red-100 text-red-900 border-red-300 dark:bg-red-950/50 dark:text-red-300 dark:border-red-500/40';
    case 'Arquivado':
      return 'bg-stone-200 text-stone-800 border-stone-300 dark:bg-white/10 dark:text-stone-300 dark:border-white/20';
    default:
      return 'bg-[#00843D]/15 text-[#00602B] border-[#00843D]/30 dark:bg-[#00843D]/25 dark:text-[#C7E995] dark:border-[#00843D]/40';
  }
};

const getAlertTypeLabel = (type: AnimalAlert['type']) => {
  switch (type) {
    case 'feeding':
      return 'Alimentação';
    case 'safety':
      return 'Segurança';
    case 'maternity':
      return 'Maternidade';
    case 'health':
      return 'Saúde';
    default:
      return 'Alerta';
  }
};

export default function Animals({ activeSubOverride, onSubChange }: AnimalsProps = {}) {
  const [alerts, setAlerts] = useState<AnimalAlert[]>([]);
  const [animals, setAnimals] = useState<Animal[]>([]);
  const [healthRecords, setHealthRecords] = useState<AnimalHealthRecord[]>([]);

  // Search and filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ativos');
  const [speciesFilter, setSpeciesFilter] = useState('');

  // Animal create / edit form
  const [showAnimalForm, setShowAnimalForm] = useState(false);
  const [editingAnimalId, setEditingAnimalId] = useState<string | null>(null);
  const [animalForm, setAnimalForm] = useState<{
    name: string;
    species: string;
    motherId: string;
    sex: '' | 'Macho' | 'Fêmea';
    birthDate: string;
    notes: string;
  }>({
    name: '',
    species: '',
    motherId: '',
    sex: '',
    birthDate: '',
    notes: '',
  });

  // Health create / edit form
  const [showHealthForm, setShowHealthForm] = useState(false);
  const [editingHealthId, setEditingHealthId] = useState<string | null>(null);
  const [healthForm, setHealthForm] = useState<{
    animalId: string;
    disease: string;
    treatment: string;
    medications: { name: string; dosage: string; schedule: string }[];
  }>({
    animalId: '',
    disease: '',
    treatment: '',
    medications: [],
  });

  // Alert create / edit form
  const [showAlertForm, setShowAlertForm] = useState(false);
  const [editingAlertId, setEditingAlertId] = useState<string | null>(null);
  const [alertForm, setAlertForm] = useState<{
    type: AnimalAlert['type'];
    targetSelection: string;
    customTarget: string;
    message: string;
    time: string;
  }>({
    type: 'feeding',
    targetSelection: '',
    customTarget: '',
    message: '',
    time: '',
  });

  // Details modal
  const [selectedAnimalId, setSelectedAnimalId] = useState<string | null>(null);

  // Discharge modal
  const [dischargeTarget, setDischargeTarget] = useState<Animal | null>(null);
  const [dischargeType, setDischargeType] = useState<'Vendido' | 'Morto' | 'Arquivado'>('Vendido');
  const [dischargeDate, setDischargeDate] = useState<string>(getTodayIso);
  const [dischargeNote, setDischargeNote] = useState('');
  const [dischargeBuyer, setDischargeBuyer] = useState('');
  const [dischargeValue, setDischargeValue] = useState('');
  const [launchFinanceEntry, setLaunchFinanceEntry] = useState(true);
  const [dischargeError, setDischargeError] = useState('');
  const [submittingDischarge, setSubmittingDischarge] = useState(false);

  // Confirm modal state (delete animal, delete health, delete alert, reactivate animal)
  const [confirmState, setConfirmState] = useState<
    | { kind: 'delete-animal'; animal: Animal; healthCount: number; offspringCount: number }
    | { kind: 'delete-health'; record: AnimalHealthRecord; animalName: string }
    | { kind: 'delete-alert'; alert: AnimalAlert }
    | { kind: 'reactivate-animal'; animal: Animal }
    | null
  >(null);

  const resetAnimalForm = () => {
    setEditingAnimalId(null);
    setAnimalForm({
      name: '',
      species: '',
      motherId: '',
      sex: '',
      birthDate: '',
      notes: '',
    });
  };

  const resetHealthForm = () => {
    setEditingHealthId(null);
    setHealthForm({
      animalId: '',
      disease: '',
      treatment: '',
      medications: [],
    });
  };

  const resetAlertForm = () => {
    setEditingAlertId(null);
    setAlertForm({
      type: 'feeding',
      targetSelection: '',
      customTarget: '',
      message: '',
      time: '',
    });
  };

  useEffect(() => {
    const handleOpenAnimal = () => {
      resetAnimalForm();
      setShowAnimalForm(true);
      setShowHealthForm(false);
      setShowAlertForm(false);
    };
    const handleOpenHealth = () => {
      resetHealthForm();
      setShowHealthForm(true);
      setShowAnimalForm(false);
      setShowAlertForm(false);
    };
    const handleOpenAlert = () => {
      resetAlertForm();
      setShowAlertForm(true);
      setShowAnimalForm(false);
      setShowHealthForm(false);
    };
    const handleCloseAll = () => {
      setShowAnimalForm(false);
      setShowHealthForm(false);
      setShowAlertForm(false);
      resetAnimalForm();
      resetHealthForm();
      resetAlertForm();
    };

    window.addEventListener('tour-open-animal-form', handleOpenAnimal);
    window.addEventListener('tour-open-health-form', handleOpenHealth);
    window.addEventListener('tour-open-alert-form', handleOpenAlert);
    window.addEventListener('tour-close-all-animals', handleCloseAll);

    const unsubAlerts = onSnapshot(
      query(collection(db, 'animalAlerts'), orderBy('createdAt', 'desc'), limit(300)),
      (snapshot) => {
        setAlerts(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })) as AnimalAlert[]);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'animalAlerts')
    );

    const unsubAnimals = onSnapshot(
      query(collection(db, 'animals'), orderBy('createdAt', 'desc'), limit(300)),
      (snapshot) => {
        setAnimals(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })) as Animal[]);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'animals')
    );

    const unsubHealth = onSnapshot(
      query(collection(db, 'animalHealthRecords'), orderBy('createdAt', 'desc'), limit(300)),
      (snapshot) => {
        setHealthRecords(
          snapshot.docs.map((d) => ({ id: d.id, ...d.data() })) as AnimalHealthRecord[]
        );
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'animalHealthRecords')
    );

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

  const activeAnimals = useMemo(() => animals.filter(isActiveAnimal), [animals]);

  const availableSpecies = useMemo(() => {
    const map = new Map<string, string>();
    for (const animal of animals) {
      const trimmed = (animal.species || '').trim();
      if (!trimmed) continue;
      const key = normalizeText(trimmed);
      if (!map.has(key)) {
        map.set(key, trimmed);
      }
    }
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [animals]);

  const filteredAnimals = useMemo(() => {
    const q = normalizeText(searchQuery);
    const sp = normalizeText(speciesFilter);

    return animals.filter((animal) => {
      const active = isActiveAnimal(animal);
      if (statusFilter === 'ativos' && !active) return false;
      if (statusFilter === 'baixados' && active) return false;

      if (sp && normalizeText(animal.species || '') !== sp) return false;

      if (q) {
        const matchName = normalizeText(animal.name || '').includes(q);
        const matchSpecies = normalizeText(animal.species || '').includes(q);
        if (!matchName && !matchSpecies) return false;
      }

      return true;
    });
  }, [animals, searchQuery, statusFilter, speciesFilter]);

  const validMotherOptions = useMemo(() => {
    if (!editingAnimalId) {
      return animals;
    }
    const excludedIds = getDescendantIds(editingAnimalId, animals);
    excludedIds.add(editingAnimalId);
    return animals.filter((a) => !excludedIds.has(a.id));
  }, [animals, editingAnimalId]);

  const healthAnimalOptions = useMemo(() => {
    if (!editingHealthId || !healthForm.animalId) {
      return activeAnimals;
    }
    const alreadyInActive = activeAnimals.some((a) => a.id === healthForm.animalId);
    if (alreadyInActive) return activeAnimals;
    const currentAnimal = animals.find((a) => a.id === healthForm.animalId);
    return currentAnimal ? [currentAnimal, ...activeAnimals] : activeAnimals;
  }, [activeAnimals, animals, editingHealthId, healthForm.animalId]);

  const alertAnimalOptions = useMemo(() => {
    if (
      !editingAlertId ||
      !alertForm.targetSelection ||
      alertForm.targetSelection === OTHER_TARGET_VALUE
    ) {
      return activeAnimals;
    }
    const alreadyInActive = activeAnimals.some((a) => a.id === alertForm.targetSelection);
    if (alreadyInActive) return activeAnimals;
    const currentAnimal = animals.find((a) => a.id === alertForm.targetSelection);
    return currentAnimal ? [currentAnimal, ...activeAnimals] : activeAnimals;
  }, [activeAnimals, animals, editingAlertId, alertForm.targetSelection]);

  const selectedAnimal = useMemo(
    () => (selectedAnimalId ? animals.find((a) => a.id === selectedAnimalId) || null : null),
    [animals, selectedAnimalId]
  );

  // Handlers: Animal Create / Edit
  const handleSaveAnimal = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = animalForm.name.trim();
    const species = animalForm.species.trim();
    if (!name || !species) return;

    try {
      if (editingAnimalId) {
        await updateDoc(doc(db, 'animals', editingAnimalId), {
          name,
          species,
          motherId: animalForm.motherId || deleteField(),
          sex: animalForm.sex || deleteField(),
          birthDate: animalForm.birthDate || deleteField(),
          notes: animalForm.notes.trim() || deleteField(),
        });
      } else {
        const payload: Record<string, unknown> = {
          name,
          species,
          status: 'Ativo',
          createdAt: Date.now(),
        };
        if (animalForm.motherId) payload.motherId = animalForm.motherId;
        if (animalForm.sex) payload.sex = animalForm.sex;
        if (animalForm.birthDate) payload.birthDate = animalForm.birthDate;
        if (animalForm.notes.trim()) payload.notes = animalForm.notes.trim();

        await addDoc(collection(db, 'animals'), payload);
      }

      resetAnimalForm();
      setShowAnimalForm(false);
      onSubChange?.('overview');
    } catch (error) {
      handleFirestoreError(
        error,
        editingAnimalId ? OperationType.UPDATE : OperationType.CREATE,
        editingAnimalId ? `animals/${editingAnimalId}` : 'animals'
      );
    }
  };

  const startEditAnimal = (animal: Animal) => {
    setSelectedAnimalId(null);
    setEditingAnimalId(animal.id);
    setAnimalForm({
      name: animal.name || '',
      species: animal.species || '',
      motherId: animal.motherId || '',
      sex: animal.sex || '',
      birthDate: animal.birthDate || '',
      notes: animal.notes || '',
    });
    setShowAnimalForm(true);
    setShowHealthForm(false);
    setShowAlertForm(false);
    onSubChange?.('animal-form');
  };

  const requestDeleteAnimal = (animal: Animal) => {
    const healthCount = healthRecords.filter((r) => r.animalId === animal.id).length;
    const offspringCount = animals.filter((a) => a.motherId === animal.id).length;
    setConfirmState({
      kind: 'delete-animal',
      animal,
      healthCount,
      offspringCount,
    });
  };

  // Handlers: Discharge & Reactivate
  const openDischargeModal = (animal: Animal) => {
    setSelectedAnimalId(null);
    setDischargeTarget(animal);
    setDischargeType('Vendido');
    setDischargeDate(getTodayIso());
    setDischargeNote('');
    setDischargeBuyer('');
    setDischargeValue('');
    setLaunchFinanceEntry(true);
    setDischargeError('');
  };

  const handleConfirmDischarge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dischargeTarget) return;

    const numericValue = Number(dischargeValue);
    if (dischargeType === 'Vendido' && launchFinanceEntry && (!numericValue || numericValue <= 0)) {
      setDischargeError('Informe um valor de venda válido (maior que R$ 0,00) para lançar no Financeiro.');
      return;
    }

    setDischargeError('');
    setSubmittingDischarge(true);

    try {
      const cleanNote = dischargeNote.trim();
      const cleanBuyer = dischargeBuyer.trim();
      const dateStr = dischargeDate || getTodayIso();

      await updateDoc(doc(db, 'animals', dischargeTarget.id), {
        status: dischargeType,
        statusDate: dateStr,
        statusNote: cleanNote || deleteField(),
        buyerName:
          dischargeType === 'Vendido' && cleanBuyer ? cleanBuyer : deleteField(),
        saleValue:
          dischargeType === 'Vendido' && numericValue > 0 ? numericValue : deleteField(),
      });

      if (dischargeType === 'Vendido' && launchFinanceEntry) {
        const partyName = cleanBuyer || 'Comprador não informado';
        const documentNumber = `Venda animal - ${dischargeTarget.name}`;
        await addDoc(collection(db, 'invoices'), {
          movementType: 'Entrada',
          category: 'Venda de Gado',
          partyName,
          totalAmount: numericValue,
          issueDate: dateStr,
          paymentDate: dateStr,
          documentNumber,
          paymentMethod: 'Pix',
          notes: cleanNote || '',
          animalId: dischargeTarget.id,
          // Compatibilidade com Finance.tsx
          description: `${partyName} - ${documentNumber}`,
          value: numericValue,
          type: 'Receita',
          date: dateStr,
          createdAt: Date.now(),
        });
      }

      setDischargeTarget(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `animals/${dischargeTarget.id}`);
    } finally {
      setSubmittingDischarge(false);
    }
  };

  const requestReactivateAnimal = (animal: Animal) => {
    setConfirmState({
      kind: 'reactivate-animal',
      animal,
    });
  };

  // Handlers: Health Create / Edit / Delete
  const handleSaveHealthRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!healthForm.animalId || !healthForm.disease.trim() || !healthForm.treatment.trim()) return;

    const cleanMeds = healthForm.medications
      .map((m) => ({
        name: m.name.trim(),
        dosage: m.dosage.trim(),
        schedule: m.schedule.trim(),
      }))
      .filter((m) => m.name || m.dosage || m.schedule);

    try {
      if (editingHealthId) {
        await updateDoc(doc(db, 'animalHealthRecords', editingHealthId), {
          animalId: healthForm.animalId,
          disease: healthForm.disease.trim(),
          treatment: healthForm.treatment.trim(),
          medications: cleanMeds,
        });
      } else {
        await addDoc(collection(db, 'animalHealthRecords'), {
          animalId: healthForm.animalId,
          disease: healthForm.disease.trim(),
          treatment: healthForm.treatment.trim(),
          medications: cleanMeds,
          resolved: false,
          createdAt: Date.now(),
        });
      }
      resetHealthForm();
      setShowHealthForm(false);
      onSubChange?.('overview');
    } catch (error) {
      handleFirestoreError(
        error,
        editingHealthId ? OperationType.UPDATE : OperationType.CREATE,
        editingHealthId ? `animalHealthRecords/${editingHealthId}` : 'animalHealthRecords'
      );
    }
  };

  const startEditHealth = (record: AnimalHealthRecord) => {
    setEditingHealthId(record.id);
    setHealthForm({
      animalId: record.animalId || '',
      disease: record.disease || '',
      treatment: record.treatment || '',
      medications: (record.medications || []).map((m) => ({ ...m })),
    });
    setShowHealthForm(true);
    setShowAnimalForm(false);
    setShowAlertForm(false);
    onSubChange?.('health-form');
  };

  const toggleResolvedHealth = async (id: string, current: boolean) => {
    try {
      await updateDoc(doc(db, 'animalHealthRecords', id), { resolved: !current });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `animalHealthRecords/${id}`);
    }
  };

  // Handlers: Alert Create / Edit / Delete
  const handleSaveAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    const message = alertForm.message.trim();
    if (!alertForm.targetSelection || !message) return;

    const isOther = alertForm.targetSelection === OTHER_TARGET_VALUE;
    const chosenAnimal = isOther
      ? null
      : animals.find((a) => a.id === alertForm.targetSelection) || null;

    const animalName = isOther ? alertForm.customTarget.trim() : chosenAnimal?.name || '';
    if (!animalName) return;

    try {
      if (editingAlertId) {
        await updateDoc(doc(db, 'animalAlerts', editingAlertId), {
          type: alertForm.type,
          animal: animalName,
          animalId: chosenAnimal ? chosenAnimal.id : deleteField(),
          message,
          time: alertForm.time.trim() || 'Agora',
        });
      } else {
        const payload: Record<string, unknown> = {
          type: alertForm.type,
          animal: animalName,
          message,
          time: alertForm.time.trim() || 'Agora',
          resolved: false,
          createdAt: Date.now(),
        };
        if (chosenAnimal) {
          payload.animalId = chosenAnimal.id;
        }
        await addDoc(collection(db, 'animalAlerts'), payload);
      }

      resetAlertForm();
      setShowAlertForm(false);
      onSubChange?.('overview');
    } catch (error) {
      handleFirestoreError(
        error,
        editingAlertId ? OperationType.UPDATE : OperationType.CREATE,
        editingAlertId ? `animalAlerts/${editingAlertId}` : 'animalAlerts'
      );
    }
  };

  const startEditAlert = (alertItem: AnimalAlert) => {
    const linkedAnimal = alertItem.animalId
      ? animals.find((a) => a.id === alertItem.animalId)
      : undefined;

    setEditingAlertId(alertItem.id);
    setAlertForm({
      type: alertItem.type || 'feeding',
      targetSelection: linkedAnimal ? linkedAnimal.id : OTHER_TARGET_VALUE,
      customTarget: linkedAnimal ? '' : alertItem.animal || '',
      message: alertItem.message || '',
      time: alertItem.time || '',
    });
    setShowAlertForm(true);
    setShowAnimalForm(false);
    setShowHealthForm(false);
    onSubChange?.('alert-form');
  };

  const toggleResolvedAlert = async (id: string, current: boolean) => {
    try {
      await updateDoc(doc(db, 'animalAlerts', id), { resolved: !current });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `animalAlerts/${id}`);
    }
  };

  // Unified confirm handler
  const handleConfirmAction = async () => {
    if (!confirmState) return;

    if (confirmState.kind === 'delete-animal') {
      const { animal } = confirmState;
      try {
        const batch = writeBatch(db);
        batch.delete(doc(db, 'animals', animal.id));

        for (const hr of healthRecords) {
          if (hr.animalId === animal.id) {
            batch.delete(doc(db, 'animalHealthRecords', hr.id));
          }
        }
        for (const child of animals) {
          if (child.motherId === animal.id) {
            batch.update(doc(db, 'animals', child.id), { motherId: deleteField() });
          }
        }

        await batch.commit();
        if (selectedAnimalId === animal.id) {
          setSelectedAnimalId(null);
        }
        if (editingAnimalId === animal.id) {
          resetAnimalForm();
          setShowAnimalForm(false);
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `animals/${animal.id}`);
      } finally {
        setConfirmState(null);
      }
      return;
    }

    if (confirmState.kind === 'delete-health') {
      const { record } = confirmState;
      try {
        await deleteDoc(doc(db, 'animalHealthRecords', record.id));
        if (editingHealthId === record.id) {
          resetHealthForm();
          setShowHealthForm(false);
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `animalHealthRecords/${record.id}`);
      } finally {
        setConfirmState(null);
      }
      return;
    }

    if (confirmState.kind === 'delete-alert') {
      const { alert: alertItem } = confirmState;
      try {
        await deleteDoc(doc(db, 'animalAlerts', alertItem.id));
        if (editingAlertId === alertItem.id) {
          resetAlertForm();
          setShowAlertForm(false);
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `animalAlerts/${alertItem.id}`);
      } finally {
        setConfirmState(null);
      }
      return;
    }

    if (confirmState.kind === 'reactivate-animal') {
      const { animal } = confirmState;
      try {
        await updateDoc(doc(db, 'animals', animal.id), {
          status: 'Ativo',
          statusDate: deleteField(),
          statusNote: deleteField(),
          saleValue: deleteField(),
          buyerName: deleteField(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `animals/${animal.id}`);
      } finally {
        setConfirmState(null);
      }
    }
  };

  const confirmModalConfig = (() => {
    if (!confirmState) {
      return {
        isOpen: false,
        title: '',
        description: '',
        confirmText: 'Confirmar',
        isDanger: true,
      };
    }
    if (confirmState.kind === 'delete-animal') {
      return {
        isOpen: true,
        title: `Excluir "${confirmState.animal.name}"`,
        description: `Esta ação apagará o cadastro do animal e ${confirmState.healthCount} registro(s) de saúde vinculados. Além disso, ${confirmState.offspringCount} filhote(s) perderão a referência de mãe.`,
        confirmText: 'Excluir animal',
        isDanger: true,
      };
    }
    if (confirmState.kind === 'delete-health') {
      return {
        isOpen: true,
        title: 'Excluir registro de saúde',
        description: `Deseja remover o registro de tratamento "${confirmState.record.disease}" de ${confirmState.animalName}?`,
        confirmText: 'Excluir registro',
        isDanger: true,
      };
    }
    if (confirmState.kind === 'delete-alert') {
      return {
        isOpen: true,
        title: 'Excluir alerta',
        description: `Deseja remover o alerta para "${confirmState.alert.animal}" (${confirmState.alert.message})?`,
        confirmText: 'Excluir alerta',
        isDanger: true,
      };
    }
    return {
      isOpen: true,
      title: `Reativar "${confirmState.animal.name}"`,
      description:
        'O animal voltará para a situação Ativo e os dados da baixa serão limpos. Observação: se uma entrada foi lançada no Financeiro durante a venda, ela não será apagada automaticamente.',
      confirmText: 'Reativar animal',
      isDanger: false,
    };
  })();

  // Derived details data for selected animal modal
  const selectedDetails = useMemo(() => {
    if (!selectedAnimal) return null;
    const mother = selectedAnimal.motherId
      ? animals.find((a) => a.id === selectedAnimal.motherId) || null
      : null;
    const offspring = animals.filter((a) => a.motherId === selectedAnimal.id);
    const history = healthRecords.filter((h) => h.animalId === selectedAnimal.id);
    const normalizedSelectedName = normalizeText(selectedAnimal.name);
    const linkedAlerts = alerts.filter(
      (a) =>
        a.animalId === selectedAnimal.id ||
        (!a.animalId && normalizeText(a.animal || '') === normalizedSelectedName)
    );
    return { mother, offspring, history, linkedAlerts };
  }, [selectedAnimal, animals, healthRecords, alerts]);

  return (
    <div id="tour-animals-content" className="space-y-6">
      <p className="text-gray-600 dark:text-stone-300">
        Maternidade, alimentação, saúde e segurança dos bichos.
      </p>

      {/* Forms Action Bar */}
      <div className="flex flex-wrap gap-3 mb-6">
        <button
          type="button"
          title={showAnimalForm && !editingAnimalId ? 'Fechar formulário de animal' : 'Cadastrar Animal'}
          aria-label="Cadastrar Animal"
          onClick={() => {
            const willOpen = !showAnimalForm || Boolean(editingAnimalId);
            resetAnimalForm();
            setShowAnimalForm(willOpen);
            setShowHealthForm(false);
            setShowAlertForm(false);
            onSubChange?.(willOpen ? 'animal-form' : 'overview');
          }}
          className={`px-4 py-2.5 min-h-[44px] rounded-xl text-sm font-semibold transition flex items-center gap-2 ${
            showAnimalForm
              ? 'bg-[#00843D] text-white'
              : 'bg-white dark:bg-white/10 border border-gray-200 dark:border-white/10 text-gray-800 dark:text-white hover:bg-emerald-100 dark:hover:bg-emerald-500/30'
          }`}
        >
          <Baby className="w-4 h-4" />
          <span>Cadastrar Animal</span>
        </button>

        <button
          type="button"
          title={showHealthForm && !editingHealthId ? 'Fechar formulário de saúde' : 'Registrar Saúde'}
          aria-label="Registrar Saúde"
          onClick={() => {
            const willOpen = !showHealthForm || Boolean(editingHealthId);
            resetHealthForm();
            setShowHealthForm(willOpen);
            setShowAnimalForm(false);
            setShowAlertForm(false);
            onSubChange?.(willOpen ? 'health-form' : 'overview');
          }}
          className={`px-4 py-2.5 min-h-[44px] rounded-xl text-sm font-semibold transition flex items-center gap-2 ${
            showHealthForm
              ? 'bg-red-600 text-white'
              : 'bg-white dark:bg-white/10 border border-gray-200 dark:border-white/10 text-gray-800 dark:text-white hover:bg-red-100 dark:hover:bg-red-500/30'
          }`}
        >
          <Stethoscope className="w-4 h-4" />
          <span>Registrar Saúde</span>
        </button>

        <button
          type="button"
          title={showAlertForm && !editingAlertId ? 'Fechar formulário de alerta' : 'Novo Alerta'}
          aria-label="Novo Alerta"
          onClick={() => {
            const willOpen = !showAlertForm || Boolean(editingAlertId);
            resetAlertForm();
            setShowAlertForm(willOpen);
            setShowAnimalForm(false);
            setShowHealthForm(false);
            onSubChange?.(willOpen ? 'alert-form' : 'overview');
          }}
          className={`px-4 py-2.5 min-h-[44px] rounded-xl text-sm font-semibold transition flex items-center gap-2 ${
            showAlertForm
              ? 'bg-amber-600 text-white'
              : 'bg-white dark:bg-white/10 border border-gray-200 dark:border-white/10 text-gray-800 dark:text-white hover:bg-amber-100 dark:hover:bg-amber-500/30'
          }`}
        >
          <Plus className="w-4 h-4" />
          <span>Novo Alerta</span>
        </button>
      </div>

      {/* Create / Edit Animal Form */}
      {showAnimalForm && (
        <form
          id="tour-animals-add-form"
          onSubmit={handleSaveAnimal}
          className="bg-white dark:bg-[#183028] p-5 rounded-3xl border border-gray-200 dark:border-[#00843D]/30 shadow-sm space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-semibold text-gray-900 dark:text-white text-base">
              {editingAnimalId ? 'Editar animal' : 'Cadastrar Novo Animal'}
            </h3>
            <button
              type="button"
              title="Cancelar formulário de animal"
              aria-label="Cancelar"
              onClick={() => {
                resetAnimalForm();
                setShowAnimalForm(false);
                onSubChange?.('overview');
              }}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold text-gray-600 dark:text-white/70 hover:bg-gray-100 dark:hover:bg-white/10 flex items-center gap-1"
            >
              <X className="w-4 h-4" />
              <span>Cancelar</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="text-xs text-gray-600 dark:text-white/70 font-medium mb-1 block">
                Nome do Animal *
              </label>
              <input
                type="text"
                required
                value={animalForm.name}
                onChange={(e) => setAnimalForm({ ...animalForm, name: e.target.value })}
                placeholder="Ex: Vaca Mimosa"
                className="w-full bg-gray-50 dark:bg-black/20 border border-gray-200 dark:border-white/15 rounded-lg px-3 py-2 text-sm text-gray-900 dark:text-white focus:outline-none focus:border-[#00843D]"
              />
            </div>

            <div>
              <label className="text-xs text-gray-600 dark:text-white/70 font-medium mb-1 block">
                Espécie / Raça *
              </label>
              <input
                type="text"
                required
                value={animalForm.species}
                onChange={(e) => setAnimalForm({ ...animalForm, species: e.target.value })}
                placeholder="Ex: Bovino / Holandesa"
                className="w-full bg-gray-50 dark:bg-black/20 border border-gray-200 dark:border-white/15 rounded-lg px-3 py-2 text-sm text-gray-900 dark:text-white focus:outline-none focus:border-[#00843D]"
              />
            </div>

            <div>
              <label className="text-xs text-gray-600 dark:text-white/70 font-medium mb-1 block">
                Mãe (Opcional - Maternidade)
              </label>
              <select
                value={animalForm.motherId}
                onChange={(e) => setAnimalForm({ ...animalForm, motherId: e.target.value })}
                className="w-full bg-gray-50 dark:bg-black/20 border border-gray-200 dark:border-white/15 rounded-lg px-3 py-2 text-sm text-gray-900 dark:text-white focus:outline-none focus:border-[#00843D]"
              >
                <option value="">Nenhuma / Desconhecida</option>
                {validMotherOptions.map((a) => (
                  <option key={a.id} value={a.id} className="bg-white dark:bg-[#183028] text-gray-900 dark:text-white">
                    {a.name} ({a.species})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs text-gray-600 dark:text-white/70 font-medium mb-1 block">
                Sexo (Opcional)
              </label>
              <select
                value={animalForm.sex}
                onChange={(e) =>
                  setAnimalForm({ ...animalForm, sex: e.target.value as '' | 'Macho' | 'Fêmea' })
                }
                className="w-full bg-gray-50 dark:bg-black/20 border border-gray-200 dark:border-white/15 rounded-lg px-3 py-2 text-sm text-gray-900 dark:text-white focus:outline-none focus:border-[#00843D]"
              >
                <option value="">Não informado</option>
                <option value="Fêmea" className="bg-white dark:bg-[#183028]">Fêmea</option>
                <option value="Macho" className="bg-white dark:bg-[#183028]">Macho</option>
              </select>
            </div>

            <div>
              <label className="text-xs text-gray-600 dark:text-white/70 font-medium mb-1 block">
                Data de Nascimento (Opcional)
              </label>
              <input
                type="date"
                value={animalForm.birthDate}
                onChange={(e) => setAnimalForm({ ...animalForm, birthDate: e.target.value })}
                className="w-full bg-gray-50 dark:bg-black/20 border border-gray-200 dark:border-white/15 rounded-lg px-3 py-2 text-sm text-gray-900 dark:text-white focus:outline-none focus:border-[#00843D]"
              />
            </div>

            <div>
              <label className="text-xs text-gray-600 dark:text-white/70 font-medium mb-1 block">
                Observações (Opcional)
              </label>
              <input
                type="text"
                value={animalForm.notes}
                onChange={(e) => setAnimalForm({ ...animalForm, notes: e.target.value })}
                placeholder="Brinco, pelagem, histórico..."
                className="w-full bg-gray-50 dark:bg-black/20 border border-gray-200 dark:border-white/15 rounded-lg px-3 py-2 text-sm text-gray-900 dark:text-white focus:outline-none focus:border-[#00843D]"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="submit"
              title={editingAnimalId ? 'Salvar alterações do animal' : 'Salvar Animal'}
              aria-label={editingAnimalId ? 'Salvar alterações' : 'Salvar Animal'}
              className="bg-[#00843D] hover:bg-[#007034] text-white px-5 py-2.5 rounded-xl text-sm font-semibold transition"
            >
              {editingAnimalId ? 'Salvar alterações' : 'Salvar Animal'}
            </button>
          </div>
        </form>
      )}

      {/* Create / Edit Health Form */}
      {showHealthForm && (
        <form
          id="tour-animals-health-form"
          onSubmit={handleSaveHealthRecord}
          className="bg-red-50 dark:bg-red-500/10 p-5 rounded-3xl border border-red-200 dark:border-red-500/25 shadow-sm space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-semibold text-red-700 dark:text-red-400">
              {editingHealthId ? 'Editar Registro de Saúde' : 'Registrar Cuidados de Saúde'}
            </h3>
            <button
              type="button"
              title="Cancelar formulário de saúde"
              aria-label="Cancelar"
              onClick={() => {
                resetHealthForm();
                setShowHealthForm(false);
                onSubChange?.('overview');
              }}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold text-gray-700 dark:text-white/70 hover:bg-red-100 dark:hover:bg-white/10 flex items-center gap-1"
            >
              <X className="w-4 h-4" />
              <span>Cancelar</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="text-xs text-gray-600 dark:text-white/70 font-medium mb-1 block">
                Animal (Ativos) *
              </label>
              <select
                required
                value={healthForm.animalId}
                onChange={(e) => setHealthForm({ ...healthForm, animalId: e.target.value })}
                className="w-full bg-white dark:bg-black/20 border border-gray-200 dark:border-white/15 rounded-lg px-3 py-2 text-sm text-gray-900 dark:text-white focus:outline-none focus:border-red-500"
              >
                <option value="">Selecione um animal...</option>
                {healthAnimalOptions.map((a) => (
                  <option key={a.id} value={a.id} className="bg-white dark:bg-[#183028]">
                    {a.name} ({a.species})
                    {!isActiveAnimal(a) ? ` — ${getAnimalStatus(a)}` : ''}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs text-gray-600 dark:text-white/70 font-medium mb-1 block">
                Doença / Sintoma *
              </label>
              <input
                type="text"
                required
                value={healthForm.disease}
                onChange={(e) => setHealthForm({ ...healthForm, disease: e.target.value })}
                placeholder="Ex: Tristeza Parasitária"
                className="w-full bg-white dark:bg-black/20 border border-gray-200 dark:border-white/15 rounded-lg px-3 py-2 text-sm text-gray-900 dark:text-white focus:outline-none focus:border-red-500"
              />
            </div>
            <div className="md:col-span-2">
              <label className="text-xs text-gray-600 dark:text-white/70 font-medium mb-1 block">
                Tratamento *
              </label>
              <input
                type="text"
                required
                value={healthForm.treatment}
                onChange={(e) => setHealthForm({ ...healthForm, treatment: e.target.value })}
                placeholder="Descreva os cuidados gerais"
                className="w-full bg-white dark:bg-black/20 border border-gray-200 dark:border-white/15 rounded-lg px-3 py-2 text-sm text-gray-900 dark:text-white focus:outline-none focus:border-red-500"
              />
            </div>
            <div className="md:col-span-2">
              <label className="text-xs text-gray-600 dark:text-white/70 font-medium mb-1 block">
                Medicações (Opcional)
              </label>
              <div className="space-y-3">
                {healthForm.medications.map((med, index) => (
                  <div
                    key={index}
                    className="grid grid-cols-1 md:grid-cols-4 gap-2 bg-white dark:bg-black/20 p-3 rounded-xl border border-gray-200 dark:border-white/10 relative"
                  >
                    <button
                      type="button"
                      title="Remover medicação"
                      aria-label="Remover medicação"
                      onClick={() => {
                        const newMeds = [...healthForm.medications];
                        newMeds.splice(index, 1);
                        setHealthForm({ ...healthForm, medications: newMeds });
                      }}
                      className="absolute top-2 right-2 text-gray-500 dark:text-white/60 hover:text-red-500 flex items-center gap-1 text-xs font-semibold"
                    >
                      <X className="w-4 h-4" />
                      <span>Remover</span>
                    </button>
                    <div className="md:col-span-2">
                      <label className="text-[10px] text-gray-600 dark:text-white/50 uppercase block mb-1">
                        Nome
                      </label>
                      <input
                        type="text"
                        value={med.name}
                        onChange={(e) => {
                          const newMeds = [...healthForm.medications];
                          newMeds[index] = { ...newMeds[index], name: e.target.value };
                          setHealthForm({ ...healthForm, medications: newMeds });
                        }}
                        placeholder="Nome do remédio"
                        className="w-full bg-gray-50 dark:bg-black/20 border border-gray-200 dark:border-white/10 rounded-lg px-3 py-1.5 text-sm text-gray-900 dark:text-white focus:outline-none focus:border-red-500"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-gray-600 dark:text-white/50 uppercase block mb-1">
                        Dosagem
                      </label>
                      <input
                        type="text"
                        value={med.dosage}
                        onChange={(e) => {
                          const newMeds = [...healthForm.medications];
                          newMeds[index] = { ...newMeds[index], dosage: e.target.value };
                          setHealthForm({ ...healthForm, medications: newMeds });
                        }}
                        placeholder="Ex: 5ml"
                        className="w-full bg-gray-50 dark:bg-black/20 border border-gray-200 dark:border-white/10 rounded-lg px-3 py-1.5 text-sm text-gray-900 dark:text-white focus:outline-none focus:border-red-500"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-gray-600 dark:text-white/50 uppercase block mb-1">
                        Horários
                      </label>
                      <input
                        type="text"
                        value={med.schedule}
                        onChange={(e) => {
                          const newMeds = [...healthForm.medications];
                          newMeds[index] = { ...newMeds[index], schedule: e.target.value };
                          setHealthForm({ ...healthForm, medications: newMeds });
                        }}
                        placeholder="Ex: 8h e 20h"
                        className="w-full bg-gray-50 dark:bg-black/20 border border-gray-200 dark:border-white/10 rounded-lg px-3 py-1.5 text-sm text-gray-900 dark:text-white focus:outline-none focus:border-red-500"
                      />
                    </div>
                  </div>
                ))}
                <button
                  type="button"
                  title="Adicionar Medicação"
                  aria-label="Adicionar Medicação"
                  onClick={() =>
                    setHealthForm({
                      ...healthForm,
                      medications: [...healthForm.medications, { name: '', dosage: '', schedule: '' }],
                    })
                  }
                  className="text-sm text-[#00602B] dark:text-emerald-400 hover:underline font-semibold flex items-center gap-1"
                >
                  <Plus className="w-4 h-4" />
                  <span>Adicionar Medicação</span>
                </button>
              </div>
            </div>
          </div>
          <button
            type="submit"
            title={editingHealthId ? 'Salvar alterações de saúde' : 'Salvar Tratamento'}
            aria-label={editingHealthId ? 'Salvar alterações' : 'Salvar Tratamento'}
            className="bg-red-600 hover:bg-red-500 text-white px-5 py-2.5 rounded-xl text-sm font-semibold transition"
          >
            {editingHealthId ? 'Salvar alterações' : 'Salvar Tratamento'}
          </button>
        </form>
      )}

      {/* Create / Edit Alert Form */}
      {showAlertForm && (
        <form
          id="tour-animals-alert-form"
          onSubmit={handleSaveAlert}
          className="bg-amber-50 dark:bg-amber-500/10 p-5 rounded-3xl border border-amber-200 dark:border-amber-500/25 shadow-sm space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-semibold text-amber-800 dark:text-amber-400">
              {editingAlertId ? 'Editar Alerta' : 'Adicionar Alerta Rápido'}
            </h3>
            <button
              type="button"
              title="Cancelar formulário de alerta"
              aria-label="Cancelar"
              onClick={() => {
                resetAlertForm();
                setShowAlertForm(false);
                onSubChange?.('overview');
              }}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold text-gray-700 dark:text-white/70 hover:bg-amber-100 dark:hover:bg-white/10 flex items-center gap-1"
            >
              <X className="w-4 h-4" />
              <span>Cancelar</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="text-xs text-gray-600 dark:text-white/70 font-medium mb-1 block">
                Tipo de Registro *
              </label>
              <select
                value={alertForm.type}
                onChange={(e) =>
                  setAlertForm({ ...alertForm, type: e.target.value as AnimalAlert['type'] })
                }
                className="w-full bg-white dark:bg-black/20 border border-gray-200 dark:border-white/15 rounded-lg px-3 py-2 text-sm text-gray-900 dark:text-white focus:outline-none focus:border-amber-500"
              >
                <option value="feeding" className="bg-white dark:bg-[#183028]">Alimentação</option>
                <option value="safety" className="bg-white dark:bg-[#183028]">Segurança</option>
                <option value="maternity" className="bg-white dark:bg-[#183028]">Maternidade</option>
                <option value="health" className="bg-white dark:bg-[#183028]">Saúde</option>
              </select>
            </div>

            <div>
              <label className="text-xs text-gray-600 dark:text-white/70 font-medium mb-1 block">
                Animal / Alvo *
              </label>
              <select
                required
                value={alertForm.targetSelection}
                onChange={(e) =>
                  setAlertForm({
                    ...alertForm,
                    targetSelection: e.target.value,
                    customTarget:
                      e.target.value === OTHER_TARGET_VALUE ? alertForm.customTarget : '',
                  })
                }
                className="w-full bg-white dark:bg-black/20 border border-gray-200 dark:border-white/15 rounded-lg px-3 py-2 text-sm text-gray-900 dark:text-white focus:outline-none focus:border-amber-500"
              >
                <option value="">Selecione um animal...</option>
                {alertAnimalOptions.map((a) => (
                  <option key={a.id} value={a.id} className="bg-white dark:bg-[#183028]">
                    {a.name} ({a.species})
                    {!isActiveAnimal(a) ? ` — ${getAnimalStatus(a)}` : ''}
                  </option>
                ))}
                <option value={OTHER_TARGET_VALUE} className="bg-white dark:bg-[#183028]">
                  Outro (grupo/lote)
                </option>
              </select>
            </div>

            {alertForm.targetSelection === OTHER_TARGET_VALUE && (
              <div className="md:col-span-2">
                <label className="text-xs text-gray-600 dark:text-white/70 font-medium mb-1 block">
                  Nome do grupo ou lote *
                </label>
                <input
                  type="text"
                  required
                  value={alertForm.customTarget}
                  onChange={(e) => setAlertForm({ ...alertForm, customTarget: e.target.value })}
                  placeholder="Ex: Galinhas, Lote de bezerros..."
                  className="w-full bg-white dark:bg-black/20 border border-gray-200 dark:border-white/15 rounded-lg px-3 py-2 text-sm text-gray-900 dark:text-white focus:outline-none focus:border-amber-500"
                />
              </div>
            )}

            <div>
              <label className="text-xs text-gray-600 dark:text-white/70 font-medium mb-1 block">
                Ação / Observação *
              </label>
              <input
                type="text"
                required
                value={alertForm.message}
                onChange={(e) => setAlertForm({ ...alertForm, message: e.target.value })}
                placeholder="Ex: Dar milho"
                className="w-full bg-white dark:bg-black/20 border border-gray-200 dark:border-white/15 rounded-lg px-3 py-2 text-sm text-gray-900 dark:text-white focus:outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label className="text-xs text-gray-600 dark:text-white/70 font-medium mb-1 block">
                Horário / Referência (Opcional)
              </label>
              <input
                type="text"
                value={alertForm.time}
                onChange={(e) => setAlertForm({ ...alertForm, time: e.target.value })}
                placeholder="Ex: Hoje às 17h"
                className="w-full bg-white dark:bg-black/20 border border-gray-200 dark:border-white/15 rounded-lg px-3 py-2 text-sm text-gray-900 dark:text-white focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>

          <button
            type="submit"
            title={editingAlertId ? 'Salvar alterações do alerta' : 'Salvar Alerta'}
            aria-label={editingAlertId ? 'Salvar alterações' : 'Salvar Alerta'}
            className="bg-amber-600 hover:bg-amber-500 text-white px-5 py-2.5 rounded-xl text-sm font-semibold transition"
          >
            {editingAlertId ? 'Salvar alterações' : 'Salvar Alerta'}
          </button>
        </form>
      )}

      {/* Health Records Section */}
      {healthRecords.length > 0 && (
        <div className="bg-white dark:bg-[#183028] p-5 rounded-3xl border border-gray-200 dark:border-[#00843D]/30 shadow-sm">
          <h3 className="font-semibold text-gray-900 dark:text-white flex items-center gap-2 mb-4">
            <Stethoscope className="w-5 h-5 text-red-500 dark:text-red-400" />
            Acompanhamento de Saúde e Tratamentos
          </h3>
          <div className="space-y-4">
            {healthRecords.map((record) => {
              const animal = animals.find((a) => a.id === record.animalId);
              const animalName = animal?.name || 'Animal Desconhecido';
              return (
                <div
                  key={record.id}
                  className={`p-5 rounded-2xl border ${
                    record.resolved
                      ? 'bg-gray-50 dark:bg-white/5 border-gray-200 dark:border-white/10 opacity-70'
                      : 'bg-red-50 dark:bg-red-500/10 border-red-200 dark:border-red-500/25 shadow-sm'
                  } flex flex-col md:flex-row gap-4 justify-between`}
                >
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      <input
                        type="checkbox"
                        checked={record.resolved}
                        aria-label={`Marcar tratamento de ${animalName} como ${
                          record.resolved ? 'em andamento' : 'resolvido'
                        }`}
                        onChange={() => toggleResolvedHealth(record.id, record.resolved)}
                        className="w-5 h-5 text-red-500 bg-transparent rounded border-gray-300 dark:border-white/30"
                      />
                      <div>
                        <p
                          className={`font-semibold text-lg ${
                            record.resolved
                              ? 'line-through text-gray-500 dark:text-white/50'
                              : 'text-red-700 dark:text-red-400'
                          }`}
                        >
                          {animalName}
                        </p>
                        <p className="text-sm font-medium text-gray-800 dark:text-white/85">
                          {record.disease}
                        </p>
                      </div>
                    </div>
                    <p className="text-sm text-gray-700 dark:text-white/75 ml-8 mb-3">
                      <strong>Tratamento:</strong> {record.treatment}
                    </p>

                    {record.medications && record.medications.length > 0 && (
                      <div className="ml-8 space-y-2">
                        {record.medications.map((med, index) => (
                          <div
                            key={index}
                            className="bg-white dark:bg-black/20 p-3 rounded-xl border border-gray-200 dark:border-white/10"
                          >
                            <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
                              <div>
                                <span className="text-gray-500 dark:text-white/50 block text-xs">
                                  Medicação
                                </span>
                                <span className="text-[#00602B] dark:text-emerald-400 font-semibold">
                                  {med.name}
                                </span>
                              </div>
                              {med.dosage && (
                                <div>
                                  <span className="text-gray-500 dark:text-white/50 block text-xs">
                                    Dosagem
                                  </span>
                                  <span className="text-gray-800 dark:text-white/90">{med.dosage}</span>
                                </div>
                              )}
                              {med.schedule && (
                                <div>
                                  <span className="text-gray-500 dark:text-white/50 block text-xs">
                                    Horários
                                  </span>
                                  <span className="text-gray-800 dark:text-white/90">{med.schedule}</span>
                                </div>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-row md:flex-col items-center md:items-end justify-between gap-2 shrink-0">
                    {!record.resolved && (
                      <span className="text-xs font-semibold text-white bg-red-600 px-3 py-1.5 rounded-lg flex items-center justify-center">
                        EM TRATAMENTO
                      </span>
                    )}
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        title={`Editar tratamento de ${animalName}`}
                        aria-label={`Editar tratamento de ${animalName}`}
                        onClick={() => startEditHealth(record)}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-white/10 border border-gray-200 dark:border-white/15 text-gray-800 dark:text-white hover:bg-emerald-50 dark:hover:bg-emerald-500/20 flex items-center gap-1.5"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>Editar</span>
                      </button>
                      <button
                        type="button"
                        title={`Excluir tratamento de ${animalName}`}
                        aria-label={`Excluir tratamento de ${animalName}`}
                        onClick={() =>
                          setConfirmState({ kind: 'delete-health', record, animalName })
                        }
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-red-600/10 hover:bg-red-600 hover:text-white text-red-700 dark:text-red-300 border border-red-500/25 flex items-center gap-1.5 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Excluir</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Animal Registry / Maternity Section */}
        <div className="bg-white dark:bg-[#183028] p-5 rounded-3xl border border-gray-200 dark:border-[#00843D]/30 shadow-sm space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-semibold text-gray-900 dark:text-white flex items-center gap-2">
              <HeartPulse className="w-5 h-5 text-pink-500 dark:text-pink-400" />
              <span>Animais Cadastrados (Maternidade)</span>
            </h3>
            <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-[#00843D]/15 text-[#00602B] dark:text-[#C7E995]">
              {filteredAnimals.length}
            </span>
          </div>

          {/* Search & Filters */}
          <div className="space-y-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-gray-500 dark:text-white/50 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar por nome ou espécie..."
                aria-label="Buscar animal por nome ou espécie"
                className="w-full bg-gray-50 dark:bg-black/20 border border-gray-200 dark:border-white/15 rounded-xl pl-9 pr-9 py-2 text-sm text-gray-900 dark:text-white placeholder:text-gray-500 dark:placeholder:text-white/40 focus:outline-none focus:border-[#00843D]"
              />
              {searchQuery && (
                <button
                  type="button"
                  title="Limpar busca"
                  aria-label="Limpar busca"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-md text-gray-500 hover:text-gray-800 dark:text-white/60 dark:hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-xl bg-gray-100 dark:bg-black/25 p-1 border border-gray-200 dark:border-white/10">
                {(
                  [
                    { id: 'ativos', label: 'Ativos' },
                    { id: 'baixados', label: 'Baixados' },
                    { id: 'todos', label: 'Todos' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    title={`Mostrar ${opt.label.toLowerCase()}`}
                    aria-label={`Filtrar por ${opt.label}`}
                    aria-pressed={statusFilter === opt.id}
                    onClick={() => setStatusFilter(opt.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                      statusFilter === opt.id
                        ? 'bg-[#00843D] text-white shadow-xs'
                        : 'text-gray-700 dark:text-white/75 hover:bg-gray-200 dark:hover:bg-white/10'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <select
                value={speciesFilter}
                onChange={(e) => setSpeciesFilter(e.target.value)}
                aria-label="Filtrar por espécie"
                className="flex-1 min-w-[160px] bg-gray-50 dark:bg-black/20 border border-gray-200 dark:border-white/15 rounded-xl px-3 py-2 text-xs font-semibold text-gray-900 dark:text-white focus:outline-none focus:border-[#00843D]"
              >
                <option value="">Todas as espécies</option>
                {availableSpecies.map((sp) => (
                  <option key={sp} value={sp} className="bg-white dark:bg-[#183028]">
                    {sp}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-3">
            {animals.length === 0 ? (
              <p className="text-gray-500 dark:text-white/50 text-sm py-4">
                Nenhum animal cadastrado ainda.
              </p>
            ) : filteredAnimals.length === 0 ? (
              <div className="text-center py-6 space-y-2 bg-gray-50 dark:bg-black/15 rounded-2xl border border-dashed border-gray-200 dark:border-white/10">
                <p className="text-gray-600 dark:text-white/65 text-sm font-medium">
                  Nenhum animal encontrado para os filtros selecionados.
                </p>
                <button
                  type="button"
                  title="Limpar filtros de animais"
                  aria-label="Limpar filtros"
                  onClick={() => {
                    setSearchQuery('');
                    setStatusFilter('ativos');
                    setSpeciesFilter('');
                  }}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#00843D] text-white hover:bg-[#007034]"
                >
                  Limpar filtros
                </button>
              </div>
            ) : (
              filteredAnimals.map((animal) => {
                const mother = animal.motherId
                  ? animals.find((a) => a.id === animal.motherId)
                  : null;
                const status = getAnimalStatus(animal);
                const active = status === 'Ativo';
                return (
                  <button
                    key={animal.id}
                    type="button"
                    title={`Abrir detalhes de ${animal.name}`}
                    aria-label={`Abrir detalhes de ${animal.name}`}
                    onClick={() => setSelectedAnimalId(animal.id)}
                    className={`w-full text-left p-3.5 rounded-2xl border transition flex items-start gap-3 cursor-pointer hover:border-[#00843D] dark:hover:border-[#C7E995]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00843D] ${
                      active
                        ? 'bg-gray-50 dark:bg-black/20 border-gray-200 dark:border-white/10'
                        : 'bg-gray-100/80 dark:bg-black/30 border-gray-200 dark:border-white/10 opacity-70'
                    }`}
                  >
                    <PawPrint className="w-5 h-5 text-[#00602B] dark:text-[#C7E995]/70 shrink-0 mt-0.5" />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <p className="font-semibold text-gray-900 dark:text-white truncate">
                          {animal.name}
                        </p>
                        {!active && (
                          <span
                            className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${getStatusBadgeClasses(
                              status
                            )}`}
                          >
                            {status}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-gray-600 dark:text-white/65 mb-1">
                        {animal.species}
                        {animal.sex ? ` • ${animal.sex}` : ''}
                      </p>
                      {mother && (
                        <p className="text-xs text-pink-700 dark:text-pink-300 bg-pink-500/10 px-2 py-0.5 rounded-md inline-block font-medium">
                          Filhote de: {mother.name}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Feeding & Safety Alerts Section */}
        <div className="bg-white dark:bg-[#183028] p-5 rounded-3xl border border-gray-200 dark:border-[#00843D]/30 shadow-sm">
          <h3 className="font-semibold text-gray-900 dark:text-white flex items-center gap-2 mb-4">
            <PawPrint className="w-5 h-5 text-amber-500 dark:text-amber-400" />
            <span>Alimentação & Segurança Rápida</span>
          </h3>
          <div className="space-y-3">
            {alerts.length === 0 ? (
              <p className="text-gray-500 dark:text-white/50 text-sm">Nenhum alerta ativo.</p>
            ) : (
              alerts.map((alert) => (
                <div
                  key={alert.id}
                  className={`p-3.5 rounded-2xl border space-y-2.5 ${
                    alert.resolved
                      ? 'bg-gray-50 dark:bg-white/5 border-gray-200 dark:border-white/10 opacity-70'
                      : 'bg-gray-50 dark:bg-black/20 border-gray-200 dark:border-white/10 shadow-sm'
                  }`}
                >
                  <div className="flex justify-between items-start gap-2">
                    <div className="flex gap-3 min-w-0">
                      <input
                        type="checkbox"
                        checked={alert.resolved}
                        aria-label={`Marcar alerta de ${alert.animal} como ${
                          alert.resolved ? 'ativo' : 'resolvido'
                        }`}
                        onChange={() => toggleResolvedAlert(alert.id, alert.resolved)}
                        className="mt-0.5 w-5 h-5 text-emerald-500 bg-transparent rounded border-gray-300 dark:border-white/30 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p
                            className={`font-semibold text-sm ${
                              alert.resolved
                                ? 'line-through text-gray-500 dark:text-white/50'
                                : 'text-gray-900 dark:text-slate-100'
                            }`}
                          >
                            {alert.type === 'safety' && (
                              <ShieldAlert className="w-3.5 h-3.5 inline text-amber-500 mr-1" />
                            )}
                            {alert.animal}
                          </p>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-800 dark:text-amber-300">
                            {getAlertTypeLabel(alert.type)}
                          </span>
                        </div>
                        <p className="text-gray-700 dark:text-white/75 text-xs mt-1">
                          {alert.message}
                        </p>
                        {alert.time && (
                          <p className="text-[11px] text-gray-500 dark:text-white/50 mt-0.5">
                            {alert.time}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-1 border-t border-gray-200/70 dark:border-white/10">
                    <button
                      type="button"
                      title={`Editar alerta de ${alert.animal}`}
                      aria-label={`Editar alerta de ${alert.animal}`}
                      onClick={() => startEditAlert(alert)}
                      className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-white dark:bg-white/10 border border-gray-200 dark:border-white/15 text-gray-800 dark:text-white hover:bg-amber-50 dark:hover:bg-amber-500/20 flex items-center gap-1"
                    >
                      <Pencil className="w-3 h-3" />
                      <span>Editar</span>
                    </button>
                    <button
                      type="button"
                      title={`Excluir alerta de ${alert.animal}`}
                      aria-label={`Excluir alerta de ${alert.animal}`}
                      onClick={() => setConfirmState({ kind: 'delete-alert', alert })}
                      className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-red-600/10 hover:bg-red-600 hover:text-white text-red-700 dark:text-red-300 border border-red-500/25 flex items-center gap-1 transition-colors"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Excluir</span>
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Animal Details Modal */}
      {selectedAnimal && selectedDetails && (
        <div
          className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 z-50"
          onClick={() => setSelectedAnimalId(null)}
        >
          <div
            className="bg-white dark:bg-[#183028] border border-gray-200 dark:border-[#00843D]/40 rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl text-gray-900 dark:text-[#FEF3DF]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="p-6 border-b border-gray-200 dark:border-white/10 flex items-start justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <h3 className="text-xl font-bold">{selectedAnimal.name}</h3>
                  <span
                    className={`text-xs font-bold px-2.5 py-0.5 rounded-full border ${getStatusBadgeClasses(
                      getAnimalStatus(selectedAnimal)
                    )}`}
                  >
                    {getAnimalStatus(selectedAnimal)}
                  </span>
                </div>
                <p className="text-sm text-gray-600 dark:text-[#C7E995] mt-1 font-medium">
                  {selectedAnimal.species}
                </p>
              </div>
              <button
                type="button"
                title="Fechar detalhes"
                aria-label="Fechar detalhes"
                onClick={() => setSelectedAnimalId(null)}
                className="px-3 py-1.5 rounded-xl bg-gray-100 dark:bg-white/10 hover:bg-gray-200 dark:hover:bg-white/20 text-xs font-semibold flex items-center gap-1"
              >
                <X className="w-4 h-4" />
                <span>Fechar</span>
              </button>
            </div>

            {/* Body */}
            <div className="p-6 space-y-5">
              {/* Discharge banner if not active */}
              {!isActiveAnimal(selectedAnimal) && (
                <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 space-y-1.5 text-sm">
                  <p className="font-bold text-amber-900 dark:text-amber-300">
                    Registro de Baixa ({getAnimalStatus(selectedAnimal)})
                  </p>
                  {selectedAnimal.statusDate && (
                    <p className="text-xs text-gray-700 dark:text-white/80">
                      <strong>Data:</strong> {formatDatePtBr(selectedAnimal.statusDate)}
                    </p>
                  )}
                  {selectedAnimal.buyerName && (
                    <p className="text-xs text-gray-700 dark:text-white/80">
                      <strong>Comprador:</strong> {selectedAnimal.buyerName}
                    </p>
                  )}
                  {typeof selectedAnimal.saleValue === 'number' && (
                    <p className="text-xs text-gray-700 dark:text-white/80">
                      <strong>Valor da venda:</strong> {formatCurrencyPtBr(selectedAnimal.saleValue)}
                    </p>
                  )}
                  {selectedAnimal.statusNote && (
                    <p className="text-xs text-gray-700 dark:text-white/80">
                      <strong>Observação da baixa:</strong> {selectedAnimal.statusNote}
                    </p>
                  )}
                </div>
              )}

              {/* Basic metadata grid */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3 rounded-2xl bg-gray-50 dark:bg-black/20 border border-gray-200 dark:border-white/10">
                  <span className="text-[11px] uppercase font-bold text-gray-500 dark:text-white/55 block">
                    Sexo
                  </span>
                  <span className="text-sm font-semibold mt-0.5 block">
                    {selectedAnimal.sex || 'Não informado'}
                  </span>
                </div>

                <div className="p-3 rounded-2xl bg-gray-50 dark:bg-black/20 border border-gray-200 dark:border-white/10">
                  <span className="text-[11px] uppercase font-bold text-gray-500 dark:text-white/55 flex items-center gap-1">
                    <Calendar className="w-3 h-3" /> Nascimento
                  </span>
                  <span className="text-sm font-semibold mt-0.5 block">
                    {formatDatePtBr(selectedAnimal.birthDate)}
                  </span>
                </div>

                <div className="p-3 rounded-2xl bg-gray-50 dark:bg-black/20 border border-gray-200 dark:border-white/10">
                  <span className="text-[11px] uppercase font-bold text-gray-500 dark:text-white/55 block">
                    Mãe
                  </span>
                  {selectedDetails.mother ? (
                    <button
                      type="button"
                      title={`Ver detalhes de ${selectedDetails.mother.name}`}
                      aria-label={`Ver detalhes da mãe ${selectedDetails.mother.name}`}
                      onClick={() => setSelectedAnimalId(selectedDetails.mother!.id)}
                      className="text-sm font-semibold text-[#00602B] dark:text-[#C7E995] hover:underline mt-0.5 text-left"
                    >
                      {selectedDetails.mother.name}
                    </button>
                  ) : (
                    <span className="text-sm font-semibold mt-0.5 block text-gray-600 dark:text-white/60">
                      Não informada
                    </span>
                  )}
                </div>
              </div>

              {/* Notes */}
              <div className="p-3.5 rounded-2xl bg-gray-50 dark:bg-black/20 border border-gray-200 dark:border-white/10">
                <span className="text-[11px] uppercase font-bold text-gray-500 dark:text-white/55 flex items-center gap-1 mb-1">
                  <FileText className="w-3.5 h-3.5" /> Observações
                </span>
                <p className="text-sm text-gray-800 dark:text-white/85">
                  {selectedAnimal.notes || 'Sem observações registradas.'}
                </p>
              </div>

              {/* Offspring */}
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-[#C7E995] mb-2">
                  Filhotes ({selectedDetails.offspring.length})
                </h4>
                {selectedDetails.offspring.length === 0 ? (
                  <p className="text-xs text-gray-500 dark:text-white/55">
                    Nenhum filhote vinculado a este animal.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {selectedDetails.offspring.map((child) => (
                      <button
                        key={child.id}
                        type="button"
                        title={`Ver detalhes de ${child.name}`}
                        aria-label={`Ver detalhes de ${child.name}`}
                        onClick={() => setSelectedAnimalId(child.id)}
                        className="px-3 py-1.5 rounded-xl bg-pink-500/10 hover:bg-pink-500/20 border border-pink-500/25 text-xs font-semibold text-pink-800 dark:text-pink-300"
                      >
                        {child.name} ({child.species})
                        {!isActiveAnimal(child) ? ` • ${getAnimalStatus(child)}` : ''}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Health History */}
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-[#C7E995] mb-2">
                  Histórico de Saúde ({selectedDetails.history.length})
                </h4>
                {selectedDetails.history.length === 0 ? (
                  <p className="text-xs text-gray-500 dark:text-white/55">
                    Nenhum registro de saúde para este animal.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {selectedDetails.history.map((hr) => (
                      <div
                        key={hr.id}
                        className="p-3 rounded-xl bg-gray-50 dark:bg-black/20 border border-gray-200 dark:border-white/10 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-gray-900 dark:text-white">
                            {hr.disease}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                              hr.resolved
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-[#C7E995]'
                                : 'bg-red-500/15 text-red-700 dark:text-red-300'
                            }`}
                          >
                            {hr.resolved ? 'Resolvido' : 'Em tratamento'}
                          </span>
                        </div>
                        <p className="text-gray-700 dark:text-white/75">{hr.treatment}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Linked Alerts */}
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-[#C7E995] mb-2">
                  Alertas Ligados ({selectedDetails.linkedAlerts.length})
                </h4>
                {selectedDetails.linkedAlerts.length === 0 ? (
                  <p className="text-xs text-gray-500 dark:text-white/55">
                    Nenhum alerta ligado a este animal.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {selectedDetails.linkedAlerts.map((al) => (
                      <div
                        key={al.id}
                        className="p-3 rounded-xl bg-gray-50 dark:bg-black/20 border border-gray-200 dark:border-white/10 text-xs flex items-center justify-between gap-2"
                      >
                        <div>
                          <span className="font-bold text-gray-900 dark:text-white">
                            {getAlertTypeLabel(al.type)}:
                          </span>{' '}
                          <span className="text-gray-700 dark:text-white/80">{al.message}</span>
                        </div>
                        <span className="text-[11px] font-semibold text-gray-500 dark:text-white/60 shrink-0">
                          {al.resolved ? 'Concluído' : al.time || 'Ativo'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Footer Action Buttons */}
            <div className="p-5 border-t border-gray-200 dark:border-white/10 flex flex-wrap items-center justify-end gap-2.5 bg-gray-50 dark:bg-black/20 rounded-b-3xl">
              <button
                type="button"
                title={`Editar ${selectedAnimal.name}`}
                aria-label={`Editar ${selectedAnimal.name}`}
                onClick={() => startEditAnimal(selectedAnimal)}
                className="px-4 py-2.5 rounded-xl bg-[#00843D] hover:bg-[#007034] text-white text-xs font-semibold flex items-center gap-1.5"
              >
                <Pencil className="w-4 h-4" />
                <span>Editar</span>
              </button>

              {isActiveAnimal(selectedAnimal) ? (
                <button
                  type="button"
                  title={`Dar baixa em ${selectedAnimal.name}`}
                  aria-label={`Dar baixa em ${selectedAnimal.name}`}
                  onClick={() => openDischargeModal(selectedAnimal)}
                  className="px-4 py-2.5 rounded-xl bg-[#FF8C2E] hover:bg-[#e57822] text-white text-xs font-semibold flex items-center gap-1.5"
                >
                  <ArrowDownCircle className="w-4 h-4" />
                  <span>Dar baixa</span>
                </button>
              ) : (
                <button
                  type="button"
                  title={`Reativar ${selectedAnimal.name}`}
                  aria-label={`Reativar ${selectedAnimal.name}`}
                  onClick={() => requestReactivateAnimal(selectedAnimal)}
                  className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Reativar</span>
                </button>
              )}

              <button
                type="button"
                title={`Excluir ${selectedAnimal.name}`}
                aria-label={`Excluir ${selectedAnimal.name}`}
                onClick={() => requestDeleteAnimal(selectedAnimal)}
                className="px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-semibold flex items-center gap-1.5"
              >
                <Trash2 className="w-4 h-4" />
                <span>Excluir</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Discharge Modal (Dar baixa) */}
      {dischargeTarget && (
        <div
          className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 z-50"
          onClick={() => setDischargeTarget(null)}
        >
          <form
            onSubmit={handleConfirmDischarge}
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#183028] border border-gray-200 dark:border-[#00843D]/40 rounded-3xl max-w-md w-full p-6 shadow-2xl text-gray-900 dark:text-[#FEF3DF] space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-lg font-bold">Dar baixa — {dischargeTarget.name}</h3>
                <p className="text-xs text-gray-600 dark:text-white/65">
                  {dischargeTarget.species}
                </p>
              </div>
              <button
                type="button"
                title="Cancelar baixa"
                aria-label="Cancelar baixa"
                onClick={() => setDischargeTarget(null)}
                className="px-2.5 py-1.5 rounded-lg bg-gray-100 dark:bg-white/10 text-xs font-semibold flex items-center gap-1"
              >
                <X className="w-4 h-4" />
                <span>Fechar</span>
              </button>
            </div>

            {dischargeError && (
              <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/35 text-xs font-semibold text-red-700 dark:text-red-300">
                {dischargeError}
              </div>
            )}

            <div>
              <label className="text-xs font-semibold text-gray-600 dark:text-white/70 block mb-1.5">
                Motivo da Baixa *
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { value: 'Vendido', label: 'Venda' },
                    { value: 'Morto', label: 'Morte' },
                    { value: 'Arquivado', label: 'Arquivar' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    title={opt.label}
                    aria-label={opt.label}
                    onClick={() => {
                      setDischargeType(opt.value);
                      setDischargeError('');
                    }}
                    className={`py-2 px-3 rounded-xl text-xs font-bold border transition ${
                      dischargeType === opt.value
                        ? 'bg-[#00843D] text-white border-[#00843D]'
                        : 'bg-gray-50 dark:bg-black/20 text-gray-800 dark:text-white border-gray-200 dark:border-white/15'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-gray-600 dark:text-white/70 block mb-1">
                Data da Baixa *
              </label>
              <input
                type="date"
                required
                value={dischargeDate}
                onChange={(e) => setDischargeDate(e.target.value)}
                className="w-full bg-gray-50 dark:bg-black/20 border border-gray-200 dark:border-white/15 rounded-xl px-3 py-2 text-sm text-gray-900 dark:text-white focus:outline-none focus:border-[#00843D]"
              />
            </div>

            {dischargeType === 'Vendido' && (
              <div className="space-y-3 p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-500/30">
                <div>
                  <label className="text-xs font-semibold text-gray-700 dark:text-white/80 flex items-center gap-1 mb-1">
                    <User className="w-3.5 h-3.5" /> Comprador
                  </label>
                  <input
                    type="text"
                    value={dischargeBuyer}
                    onChange={(e) => setDischargeBuyer(e.target.value)}
                    placeholder="Nome do comprador ou frigorífico"
                    className="w-full bg-white dark:bg-black/25 border border-gray-200 dark:border-white/15 rounded-xl px-3 py-2 text-sm text-gray-900 dark:text-white focus:outline-none focus:border-[#00843D]"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-gray-700 dark:text-white/80 flex items-center gap-1 mb-1">
                    <DollarSign className="w-3.5 h-3.5" /> Valor da Venda (R$)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={dischargeValue}
                    onChange={(e) => {
                      setDischargeValue(e.target.value);
                      setDischargeError('');
                    }}
                    placeholder="0,00"
                    className="w-full bg-white dark:bg-black/25 border border-gray-200 dark:border-white/15 rounded-xl px-3 py-2 text-sm text-gray-900 dark:text-white focus:outline-none focus:border-[#00843D]"
                  />
                </div>

                <label className="flex items-center gap-2.5 text-xs font-semibold text-gray-800 dark:text-[#C7E995] cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={launchFinanceEntry}
                    onChange={(e) => {
                      setLaunchFinanceEntry(e.target.checked);
                      setDischargeError('');
                    }}
                    className="w-4 h-4 rounded accent-[#00843D]"
                  />
                  <span>Lançar entrada no Financeiro</span>
                </label>
              </div>
            )}

            <div>
              <label className="text-xs font-semibold text-gray-600 dark:text-white/70 block mb-1">
                Observação (Opcional)
              </label>
              <textarea
                rows={2}
                value={dischargeNote}
                onChange={(e) => setDischargeNote(e.target.value)}
                placeholder="Detalhes sobre a baixa..."
                className="w-full bg-gray-50 dark:bg-black/20 border border-gray-200 dark:border-white/15 rounded-xl px-3 py-2 text-sm text-gray-900 dark:text-white focus:outline-none focus:border-[#00843D]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-gray-200 dark:border-white/10">
              <button
                type="button"
                title="Cancelar baixa"
                aria-label="Cancelar"
                onClick={() => setDischargeTarget(null)}
                className="px-4 py-2.5 rounded-xl text-xs font-semibold text-gray-700 dark:text-white/80 hover:bg-gray-100 dark:hover:bg-white/10"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={submittingDischarge}
                title="Confirmar baixa do animal"
                aria-label="Confirmar baixa"
                className="px-5 py-2.5 rounded-xl bg-[#00843D] hover:bg-[#007034] disabled:opacity-60 text-white text-xs font-semibold"
              >
                {submittingDischarge ? 'Salvando...' : 'Confirmar baixa'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ConfirmModal for Deletes & Reactivation */}
      <ConfirmModal
        isOpen={confirmModalConfig.isOpen}
        title={confirmModalConfig.title}
        description={confirmModalConfig.description}
        confirmText={confirmModalConfig.confirmText}
        cancelText="Cancelar"
        isDanger={confirmModalConfig.isDanger}
        onConfirm={handleConfirmAction}
        onCancel={() => setConfirmState(null)}
      />

      <PlanningSection moduleName="animals" />
    </div>
  );
}
