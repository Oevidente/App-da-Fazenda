import React, { useState, useEffect } from 'react';
import { 
  Users, 
  Calendar, 
  Award, 
  PlusCircle, 
  MinusCircle, 
  Calculator, 
  Printer, 
  Check, 
  X, 
  Plus, 
  CheckCircle2, 
  DollarSign, 
  Edit3, 
  Copy, 
  ShieldAlert, 
  Clock, 
  FileText, 
  Trash2, 
  Briefcase,
  Settings,
  AlertTriangle
} from 'lucide-react';
import { Worker, FarmRole } from '../types';
import { collection, addDoc, updateDoc, deleteDoc, doc, onSnapshot, query, orderBy, where, getDocs } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';

// Initial default roles to seed if database is empty
const INITIAL_DEFAULT_ROLES: Omit<FarmRole, 'id'>[] = [
  { 
    title: 'Tratorista', 
    defaultRate: 150, 
    description: 'Especialização em operação e manutenção de maquinários agrícolas.',
    hasHazardousDefault: true,
    hazardousReason: 'Operação com agrotóxicos / defensivos químicos'
  },
  { 
    title: 'Vaqueiro', 
    defaultRate: 110, 
    description: 'Manejo do rebanho, alimentação, curral e vacinação.' 
  },
  { 
    title: 'Operador de Colhedora', 
    defaultRate: 170, 
    description: 'Operação de colheitadeiras e máquinas pesadas na lavoura.' 
  },
  { 
    title: 'Campeiro / Manejo', 
    defaultRate: 100, 
    description: 'Acompanhamento do campo, pastagem e manutenção de cercas.' 
  },
  { 
    title: 'Serviços Gerais / Capina', 
    defaultRate: 85, 
    description: 'Trabalhos braçais de limpeza, roçada e suporte geral.' 
  },
  { 
    title: 'Cozinheiro(a) da Sede', 
    defaultRate: 95, 
    description: 'Preparo das refeições para as equipes da fazenda.' 
  }
];

const DAYS_OF_WEEK = [
  { short: 'Seg', full: 'Segunda-feira' },
  { short: 'Ter', full: 'Terça-feira' },
  { short: 'Qua', full: 'Quarta-feira' },
  { short: 'Qui', full: 'Quinta-feira' },
  { short: 'Sex', full: 'Sexta-feira' },
  { short: 'Sáb', full: 'Sábado' },
  { short: 'Dom', full: 'Domingo' }
];

interface DailyRatesSectionProps {
  workers: Worker[];
}

export default function DailyRatesSection({ workers }: DailyRatesSectionProps) {
  // Roles list from Firestore
  const [farmRoles, setFarmRoles] = useState<FarmRole[]>([]);
  const [showRoleManagerModal, setShowRoleManagerModal] = useState<boolean>(false);

  // Form state for creating/editing a Role
  const [roleForm, setRoleForm] = useState<{
    id?: string;
    title: string;
    defaultRate: number;
    description: string;
    hasHazardousDefault: boolean;
    hazardousReason: string;
  }>({
    title: '',
    defaultRate: 100,
    description: '',
    hasHazardousDefault: false,
    hazardousReason: 'Insalubridade / Atividade Risco'
  });
  const [editingRoleId, setEditingRoleId] = useState<string | null>(null);

  // Stepper & Modal state for Diária Calculation
  const [activeStep, setActiveStep] = useState<number>(1);
  const [showModal, setShowModal] = useState<boolean>(false);
  const [filterPaid, setFilterPaid] = useState<'all' | 'pending' | 'paid'>('all');

  // Selected worker for view receipt modal
  const [selectedWorkerForReceipt, setSelectedWorkerForReceipt] = useState<Worker | null>(null);
  const [showReceiptModal, setShowReceiptModal] = useState<boolean>(false);
  const [copiedReceipt, setCopiedReceipt] = useState(false);

  const [teamMembers, setTeamMembers] = useState<any[]>([]);

  useEffect(() => {
    const saved = localStorage.getItem('agro_team');
    if (saved) {
      try {
        setTeamMembers(JSON.parse(saved));
      } catch (e) {
        console.error('Erro ao ler agro_team:', e);
      }
    }
  }, [showModal]);

  const handleSelectTeamMember = (member: any) => {
    setFormData(prev => {
      const updated = {
        ...prev,
        name: member.name,
        cpf: member.cpf || '',
        role: member.role || prev.role
      };
      
      const matchedRole = farmRoles.find(r => r.title.trim().toLowerCase() === (member.role || '').trim().toLowerCase());
      if (matchedRole) {
        updated.ratePerDay = matchedRole.defaultRate;
        updated.hazardousAddition = matchedRole.hasHazardousDefault ? 100 : 0;
        updated.hazardousReason = matchedRole.hazardousReason || 'Insalubridade / Atividade Risco';
      }
      
      return updated;
    });
  };

  // Form State for Diária calculation (6 steps)
  const [formData, setFormData] = useState({
    id: '',
    name: '',
    role: 'Tratorista',
    cpf: '',
    daysWorked: 6,
    ratePerDay: 150,
    workedDaysList: ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'] as string[],
    
    // Adicionais
    overtimeHours: 0,
    overtimeRate: 20,
    hazardousAddition: 0,
    hazardousReason: 'Aplicação de Defensivos Químicos',
    otherAdditions: 0,
    
    // Descontos
    advances: 0,
    legalDeductions: 0,
    
    // Notes
    notes: '',
    paid: false
  });

  // Load Farm Roles from Firestore
  useEffect(() => {
    const q = query(collection(db, 'farmRoles'), orderBy('createdAt', 'asc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const docs: FarmRole[] = [];
      snapshot.forEach(doc => {
        docs.push({ id: doc.id, ...doc.data() } as FarmRole);
      });
      setFarmRoles(docs);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'farmRoles');
    });

    return () => unsubscribe();
  }, []);

  // Seed default roles helper
  const seedDefaultRoles = async () => {
    try {
      for (const role of INITIAL_DEFAULT_ROLES) {
        await addDoc(collection(db, 'farmRoles'), {
          ...role,
          createdAt: Date.now()
        });
      }
    } catch (error) {
      console.error('Erro ao semear funções padrão:', error);
    }
  };

  // Role Form Handlers
  const handleSaveRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roleForm.title.trim() || roleForm.defaultRate <= 0) return;

    try {
      const payload = {
        title: roleForm.title.trim(),
        defaultRate: Number(roleForm.defaultRate),
        description: roleForm.description.trim(),
        hasHazardousDefault: roleForm.hasHazardousDefault,
        hazardousReason: roleForm.hazardousReason.trim(),
        createdAt: Date.now()
      };

      if (editingRoleId) {
        await updateDoc(doc(db, 'farmRoles', editingRoleId), payload);
      } else {
        await addDoc(collection(db, 'farmRoles'), payload);
      }

      setRoleForm({
        title: '',
        defaultRate: 100,
        description: '',
        hasHazardousDefault: false,
        hazardousReason: 'Insalubridade / Atividade Risco'
      });
      setEditingRoleId(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'farmRoles');
    }
  };

  const handleEditRole = (role: FarmRole) => {
    setEditingRoleId(role.id);
    setRoleForm({
      title: role.title,
      defaultRate: role.defaultRate,
      description: role.description || '',
      hasHazardousDefault: !!role.hasHazardousDefault,
      hazardousReason: role.hazardousReason || 'Insalubridade / Atividade Risco'
    });
  };

  const handleDeleteRole = async (roleId: string) => {
    try {
      await deleteDoc(doc(db, 'farmRoles', roleId));
      if (editingRoleId === roleId) {
        setEditingRoleId(null);
        setRoleForm({
          title: '',
          defaultRate: 100,
          description: '',
          hasHazardousDefault: false,
          hazardousReason: 'Insalubridade / Atividade Risco'
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `farmRoles/${roleId}`);
    }
  };

  // When role changes in Diária Calculator
  const handleRoleSelection = (selectedRoleTitle: string) => {
    const matchedRole = farmRoles.find(r => r.title === selectedRoleTitle);
    if (matchedRole) {
      setFormData(prev => ({
        ...prev,
        role: matchedRole.title,
        ratePerDay: matchedRole.defaultRate,
        hazardousAddition: matchedRole.hasHazardousDefault ? 100 : 0,
        hazardousReason: matchedRole.hazardousReason || 'Insalubridade / Atividade Risco'
      }));
    } else {
      setFormData(prev => ({ ...prev, role: selectedRoleTitle }));
    }
  };

  // Step 1: Toggle Frequency
  const toggleWorkedDay = (dayShort: string) => {
    setFormData(prev => {
      const exists = prev.workedDaysList.includes(dayShort);
      const updatedList = exists 
        ? prev.workedDaysList.filter(d => d !== dayShort)
        : [...prev.workedDaysList, dayShort];
      return {
        ...prev,
        workedDaysList: updatedList,
        daysWorked: Math.max(1, updatedList.length)
      };
    });
  };

  // Math Calculations (Step 5)
  const baseTotal = formData.daysWorked * formData.ratePerDay;
  const overtimeTotal = (formData.overtimeHours || 0) * (formData.overtimeRate || 0);
  const totalAdditions = overtimeTotal + (formData.hazardousAddition || 0) + (formData.otherAdditions || 0);
  const totalDeductions = (formData.advances || 0) + (formData.legalDeductions || 0);
  const netTotal = Math.max(0, baseTotal + totalAdditions - totalDeductions);

  // Helper for calculated worker values
  const getWorkerCalculations = (w: Worker) => {
    const base = w.daysWorked * w.ratePerDay;
    const ovt = (w.overtimeHours || 0) * (w.overtimeRate || 0);
    const add = ovt + (w.hazardousAddition || 0) + (w.otherAdditions || 0);
    const ded = (w.advances || 0) + (w.legalDeductions || 0);
    const net = Math.max(0, base + add - ded);
    return { base, add, ded, net };
  };

  // Reset form for new worker
  const handleOpenNewWorkerModal = () => {
    const defaultRole = farmRoles[0]?.title || 'Tratorista';
    const defaultRate = farmRoles[0]?.defaultRate || 150;

    setFormData({
      id: '',
      name: '',
      role: defaultRole,
      cpf: '',
      daysWorked: 6,
      ratePerDay: defaultRate,
      workedDaysList: ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'],
      overtimeHours: 0,
      overtimeRate: 20,
      hazardousAddition: farmRoles[0]?.hasHazardousDefault ? 100 : 0,
      hazardousReason: farmRoles[0]?.hazardousReason || 'Aplicação de Defensivos Químicos',
      otherAdditions: 0,
      advances: 0,
      legalDeductions: 0,
      notes: '',
      paid: false
    });
    setActiveStep(1);
    setShowModal(true);
  };

  const handleEditWorker = (w: Worker) => {
    setFormData({
      id: w.id,
      name: w.name,
      role: w.role || 'Geral',
      cpf: w.cpf || '',
      daysWorked: w.daysWorked,
      ratePerDay: w.ratePerDay,
      workedDaysList: w.workedDaysList || ['Seg', 'Ter', 'Qua', 'Qui', 'Sex'],
      overtimeHours: w.overtimeHours || 0,
      overtimeRate: w.overtimeRate || 20,
      hazardousAddition: w.hazardousAddition || 0,
      hazardousReason: w.hazardousReason || 'Insalubridade',
      otherAdditions: w.otherAdditions || 0,
      advances: w.advances || 0,
      legalDeductions: w.legalDeductions || 0,
      notes: w.notes || '',
      paid: w.paid
    });
    setActiveStep(1);
    setShowModal(true);
  };

  // Sincroniza a transação de despesa (Saída) de Diária Rural no banco de dados financeiro (coleção invoices)
  const syncWorkerInvoice = async (workerId: string, workerObj: Worker, isPaid: boolean) => {
    try {
      const q = query(collection(db, 'invoices'), where('workerPaymentId', '==', workerId));
      const snapshot = await getDocs(q);

      if (isPaid) {
        const calc = getWorkerCalculations(workerObj);
        const todayISO = new Date().toISOString().split('T')[0];
        const invoiceData = {
          movementType: 'Saída' as const,
          type: 'Despesa',
          partyName: workerObj.name || 'Trabalhador Rural',
          category: 'Mão de Obra & Diárias',
          totalAmount: calc.net,
          value: calc.net,
          documentNumber: `REC-${workerId.substring(0, 8).toUpperCase()}`,
          issueDate: todayISO,
          paymentDate: workerObj.paymentDate || todayISO,
          paymentMethod: 'Pix' as const,
          notes: `Pagamento de diária rural (${workerObj.daysWorked || 0} dias) - Função: ${workerObj.role || 'Trabalhador'}. CPF: ${workerObj.cpf || 'Não informado'}.`,
          receiptUrl: `Comprovante de Recibo de Diária - ${workerObj.name}`,
          workerPaymentId: workerId,
          createdAt: Date.now()
        };

        if (!snapshot.empty) {
          const docId = snapshot.docs[0].id;
          await updateDoc(doc(db, 'invoices', docId), invoiceData);
        } else {
          await addDoc(collection(db, 'invoices'), invoiceData);
        }
      } else {
        // Se desmarcado como pago, remove o registro financeiro correspondente
        for (const docItem of snapshot.docs) {
          await deleteDoc(doc(db, 'invoices', docItem.id));
        }
      }
    } catch (err) {
      console.error('Erro ao sincronizar diária com módulo financeiro:', err);
    }
  };

  // Save worker diária to Firestore
  const handleSaveWorker = async () => {
    if (!formData.name.trim()) return;
    try {
      const payload = {
        name: formData.name.trim(),
        role: formData.role,
        cpf: formData.cpf.trim(),
        daysWorked: formData.daysWorked,
        ratePerDay: formData.ratePerDay,
        workedDaysList: formData.workedDaysList,
        overtimeHours: formData.overtimeHours,
        overtimeRate: formData.overtimeRate,
        hazardousAddition: formData.hazardousAddition,
        hazardousReason: formData.hazardousReason,
        otherAdditions: formData.otherAdditions,
        advances: formData.advances,
        legalDeductions: formData.legalDeductions,
        notes: formData.notes,
        paid: formData.paid,
        createdAt: Date.now()
      };

      let workerId = formData.id;

      if (formData.id) {
        await updateDoc(doc(db, 'financeWorkers', formData.id), payload);
      } else {
        const docRef = await addDoc(collection(db, 'financeWorkers'), payload);
        workerId = docRef.id;
      }

      if (workerId) {
        const workerObj: Worker = { id: workerId, ...payload };
        await syncWorkerInvoice(workerId, workerObj, formData.paid);
      }

      // Save/sync with team list (localStorage)
      const savedTeam = localStorage.getItem('agro_team');
      let currentTeam = [];
      if (savedTeam) {
        try {
          currentTeam = JSON.parse(savedTeam);
        } catch (e) {
          console.error('Erro ao parsear agro_team:', e);
        }
      }

      const existingMemberIndex = currentTeam.findIndex(
        (m: any) => m.name.trim().toLowerCase() === formData.name.trim().toLowerCase()
      );

      if (existingMemberIndex === -1) {
        const newTeamMember = {
          id: Date.now().toString(),
          name: formData.name.trim(),
          role: formData.role || 'Trabalhador Rural',
          phone: '',
          email: '',
          status: 'Ativo' as const,
          location: 'Sede da Fazenda',
          tasksCount: 0,
          cpf: formData.cpf.trim() || undefined
        };
        currentTeam.push(newTeamMember);
      } else {
        const existing = currentTeam[existingMemberIndex];
        currentTeam[existingMemberIndex] = {
          ...existing,
          role: formData.role || existing.role,
          cpf: formData.cpf.trim() ? formData.cpf.trim() : existing.cpf
        };
      }

      localStorage.setItem('agro_team', JSON.stringify(currentTeam));
      window.dispatchEvent(new Event('agro_team_changed'));

      setShowModal(false);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'financeWorkers');
    }
  };

  // Delete confirmation modal state
  const [deleteConfirmModal, setDeleteConfirmModal] = useState<{
    isOpen: boolean;
    type: 'worker' | 'role' | null;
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

  const requestDeleteWorker = (worker: Worker) => {
    const calc = getWorkerCalculations(worker);
    setDeleteConfirmModal({
      isOpen: true,
      type: 'worker',
      id: worker.id,
      title: 'Excluir Lançamento de Diária',
      description: `Tem certeza que deseja excluir o registro do trabalhador "${worker.name}" (${worker.daysWorked} dia(s) - Valor Líquido: R$ ${calc.net.toFixed(2)})? Se este lançamento estiver pago, o registro correspondente também será removido do financeiro.`
    });
  };

  const requestDeleteRole = (role: FarmRole) => {
    setDeleteConfirmModal({
      isOpen: true,
      type: 'role',
      id: role.id,
      title: 'Excluir Função de Diária',
      description: `Tem certeza que deseja excluir a função "${role.title}" (Valor padrão: R$ ${role.defaultRate.toFixed(2)}/dia)?`
    });
  };

  const handleConfirmDelete = async () => {
    if (!deleteConfirmModal.id || !deleteConfirmModal.type) return;
    try {
      if (deleteConfirmModal.type === 'worker') {
        await deleteDoc(doc(db, 'financeWorkers', deleteConfirmModal.id));
        await syncWorkerInvoice(deleteConfirmModal.id, {} as Worker, false);
      } else if (deleteConfirmModal.type === 'role') {
        await deleteDoc(doc(db, 'farmRoles', deleteConfirmModal.id));
        if (editingRoleId === deleteConfirmModal.id) {
          setEditingRoleId(null);
          setRoleForm({
            title: '',
            defaultRate: 100,
            description: '',
            hasHazardousDefault: false,
            hazardousReason: 'Insalubridade / Atividade Risco'
          });
        }
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `${deleteConfirmModal.type === 'worker' ? 'financeWorkers' : 'farmRoles'}/${deleteConfirmModal.id}`);
    } finally {
      setDeleteConfirmModal({ isOpen: false, type: null, id: null, title: '', description: '' });
    }
  };

  const toggleWorkerPaidStatus = async (worker: Worker) => {
    try {
      const newPaid = !worker.paid;
      const todayISO = new Date().toISOString().split('T')[0];
      const paymentDate = newPaid ? todayISO : '';

      await updateDoc(doc(db, 'financeWorkers', worker.id), {
        paid: newPaid,
        paymentDate: paymentDate
      });

      const updatedWorker: Worker = {
        ...worker,
        paid: newPaid,
        paymentDate: paymentDate
      };

      await syncWorkerInvoice(worker.id, updatedWorker, newPaid);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `financeWorkers/${worker.id}`);
    }
  };

  const openReceipt = (w: Worker) => {
    setSelectedWorkerForReceipt(w);
    setShowReceiptModal(true);
  };

  const copyReceiptText = () => {
    if (!selectedWorkerForReceipt) return;
    const w = selectedWorkerForReceipt;
    const calc = getWorkerCalculations(w);
    const text = `=== RECIBO DE PAGAMENTO DE DIÁRIA RURAL ===\n` +
      `Fazenda / Empregador: App da Fazenda\n` +
      `Trabalhador: ${w.name} ${w.cpf ? `(CPF: ${w.cpf})` : ''}\n` +
      `Função: ${w.role || 'Trabalhador Rural'}\n` +
      `-------------------------------------------\n` +
      `1. Dias Trabalhados: ${w.daysWorked} dias × R$ ${w.ratePerDay.toFixed(2)} = R$ ${calc.base.toFixed(2)}\n` +
      `2. Adicionais:\n` +
      (w.overtimeHours ? `   - Horas Extras (${w.overtimeHours}h): R$ ${((w.overtimeHours || 0) * (w.overtimeRate || 0)).toFixed(2)}\n` : '') +
      (w.hazardousAddition ? `   - Insalubridade (${w.hazardousReason || 'Insalubridade'}): R$ ${w.hazardousAddition.toFixed(2)}\n` : '') +
      (w.otherAdditions ? `   - Outros Adicionais: R$ ${w.otherAdditions.toFixed(2)}\n` : '') +
      `   Total Adicionais: R$ ${calc.add.toFixed(2)}\n` +
      `3. Descontos:\n` +
      (w.advances ? `   - Vales/Adiantamentos: R$ ${w.advances.toFixed(2)}\n` : '') +
      (w.legalDeductions ? `   - Retenções Legais (INSS/Funrural): R$ ${w.legalDeductions.toFixed(2)}\n` : '') +
      `   Total Descontos: R$ ${calc.ded.toFixed(2)}\n` +
      `-------------------------------------------\n` +
      `VALOR LÍQUIDO PAGO: R$ ${calc.net.toFixed(2)}\n` +
      `Status: ${w.paid ? 'PAGO' : 'PENDENTE'}\n` +
      `Data: ${new Date().toLocaleDateString('pt-BR')}\n`;

    navigator.clipboard.writeText(text);
    setCopiedReceipt(true);
    setTimeout(() => setCopiedReceipt(false), 2500);
  };

  // Filter workers
  const filteredWorkers = workers.filter(w => {
    if (filterPaid === 'pending') return !w.paid;
    if (filterPaid === 'paid') return w.paid;
    return true;
  });

  const grandTotalNet = workers.reduce((acc, w) => acc + getWorkerCalculations(w).net, 0);
  const pendingTotalNet = workers.filter(w => !w.paid).reduce((acc, w) => acc + getWorkerCalculations(w).net, 0);

  return (
    <div className="space-y-6">
      {/* Printable Receipt Hidden Layer (Used during window.print()) */}
      {selectedWorkerForReceipt && (
        <div className="hidden print:block print:p-8 print:bg-white print:text-slate-900 font-serif">
          <div className="border-2 border-slate-900 p-8 max-w-2xl mx-auto space-y-6">
            <div className="text-center border-b-2 border-slate-900 pb-4">
              <h1 className="text-2xl font-semibold uppercase tracking-wider">Recibo de Pagamento de Diária Rural</h1>
              <p className="text-sm font-sans mt-1">Gestão Agropecuária — Registro Formal de Quitação de Diárias</p>
            </div>

            <div className="grid grid-cols-2 gap-4 text-sm font-sans">
              <div>
                <strong>Empregador / Fazenda:</strong> Fazenda Principal
              </div>
              <div>
                <strong>Data de Emissão:</strong> {new Date().toLocaleDateString('pt-BR')}
              </div>
              <div>
                <strong>Trabalhador:</strong> {selectedWorkerForReceipt.name}
              </div>
              <div>
                <strong>CPF/RG:</strong> {selectedWorkerForReceipt.cpf || 'Não informado'}
              </div>
              <div>
                <strong>Função / Cargo:</strong> {selectedWorkerForReceipt.role || 'Trabalhador Rural'}
              </div>
              <div>
                <strong>Dias Trabalhados:</strong> {selectedWorkerForReceipt.daysWorked} dias
              </div>
            </div>

            {/* Table of values */}
            <table className="w-full text-left border-collapse border border-slate-900 text-sm font-sans">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-900">
                  <th className="p-2 border-r border-slate-900">Discriminação do Cálculo</th>
                  <th className="p-2 text-right">Valor (R$)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-300">
                <tr>
                  <td className="p-2 border-r border-slate-900">
                    Valor Base ({selectedWorkerForReceipt.daysWorked} diárias × R$ {selectedWorkerForReceipt.ratePerDay.toFixed(2)})
                  </td>
                  <td className="p-2 text-right font-mono">
                    R$ {(selectedWorkerForReceipt.daysWorked * selectedWorkerForReceipt.ratePerDay).toFixed(2)}
                  </td>
                </tr>
                {(selectedWorkerForReceipt.overtimeHours || 0) > 0 && (
                  <tr>
                    <td className="p-2 border-r border-slate-900">
                      (+) Horas Extras ({selectedWorkerForReceipt.overtimeHours}h × R$ {selectedWorkerForReceipt.overtimeRate?.toFixed(2)})
                    </td>
                    <td className="p-2 text-right font-mono text-emerald-800">
                      + R$ {((selectedWorkerForReceipt.overtimeHours || 0) * (selectedWorkerForReceipt.overtimeRate || 0)).toFixed(2)}
                    </td>
                  </tr>
                )}
                {(selectedWorkerForReceipt.hazardousAddition || 0) > 0 && (
                  <tr>
                    <td className="p-2 border-r border-slate-900">
                      (+) Adicional de Insalubridade ({selectedWorkerForReceipt.hazardousReason || 'Atividade Risco'})
                    </td>
                    <td className="p-2 text-right font-mono text-emerald-800">
                      + R$ {selectedWorkerForReceipt.hazardousAddition?.toFixed(2)}
                    </td>
                  </tr>
                )}
                {(selectedWorkerForReceipt.otherAdditions || 0) > 0 && (
                  <tr>
                    <td className="p-2 border-r border-slate-900">
                      (+) Outros Adicionais
                    </td>
                    <td className="p-2 text-right font-mono text-emerald-800">
                      + R$ {selectedWorkerForReceipt.otherAdditions?.toFixed(2)}
                    </td>
                  </tr>
                )}
                {(selectedWorkerForReceipt.advances || 0) > 0 && (
                  <tr>
                    <td className="p-2 border-r border-slate-900">
                      (-) Vales / Adiantamentos Concedidos
                    </td>
                    <td className="p-2 text-right font-mono text-red-800">
                      - R$ {selectedWorkerForReceipt.advances?.toFixed(2)}
                    </td>
                  </tr>
                )}
                {(selectedWorkerForReceipt.legalDeductions || 0) > 0 && (
                  <tr>
                    <td className="p-2 border-r border-slate-900">
                      (-) Retenções Legais (INSS/Funrural)
                    </td>
                    <td className="p-2 text-right font-mono text-red-800">
                      - R$ {selectedWorkerForReceipt.legalDeductions?.toFixed(2)}
                    </td>
                  </tr>
                )}
                <tr className="bg-slate-200 font-semibold">
                  <td className="p-3 border-r border-slate-900 text-base">VALOR LÍQUIDO PAGO</td>
                  <td className="p-3 text-right text-base font-mono">
                    R$ {getWorkerCalculations(selectedWorkerForReceipt).net.toFixed(2)}
                  </td>
                </tr>
              </tbody>
            </table>

            <p className="text-xs text-slate-700 italic">
              Recebi da Fazenda a quantia de R$ {getWorkerCalculations(selectedWorkerForReceipt).net.toFixed(2)} referente ao pagamento do período trabalhado acima discriminado, dando plena e geral quitação.
            </p>

            <div className="pt-16 grid grid-cols-2 gap-8 text-center text-xs font-sans">
              <div className="border-t border-slate-900 pt-2">
                <p className="font-semibold">{selectedWorkerForReceipt.name}</p>
                <p className="text-slate-600">Assinatura do Trabalhador</p>
              </div>
              <div className="border-t border-slate-900 pt-2">
                <p className="font-semibold">Administração da Fazenda</p>
                <p className="text-slate-600">Assinatura do Empregador / Gerente</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Header Banner & Main Actions */}
      <div className="bg-gray-50 dark:bg-white/5 backdrop-blur-xl border border-gray-200 dark:border-white/10 rounded-3xl p-6 shadow-sm">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6">
          <div>
            <h3 className="text-xl font-semibold text-gray-800 dark:text-white flex items-center gap-2">
              <Calculator className="w-6 h-6 text-emerald-400" />
              Gestão de Diárias e Recibos Rurais
            </h3>
            <p className="text-xs text-gray-500 dark:text-white/60 mt-1">
              Registro completo em 6 etapas: Frequência, Definição do Valor por Função, Adicionais (Insalubridade/Extras), Descontos, Cálculo Líquido e Recibo.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setShowRoleManagerModal(true)}
              className="bg-gray-100 dark:bg-white/10 hover:bg-white/20 text-gray-800 dark:text-white text-xs font-semibold px-3.5 py-2.5 rounded-xl transition flex items-center gap-2 border border-gray-200 dark:border-white/10"
            >
              <Briefcase className="w-4 h-4 text-emerald-400" />
              Cadastrar Funções & Diárias ({farmRoles.length})
            </button>

            <button
              onClick={handleOpenNewWorkerModal}
              className="bg-emerald-600 hover:bg-emerald-500 text-gray-800 dark:text-white text-xs font-semibold px-4 py-2.5 rounded-xl transition flex items-center gap-2 shadow-lg shadow-emerald-900/30 border border-emerald-500/40"
            >
              <Plus className="w-4 h-4" />
              Calcular Nova Diária
            </button>
          </div>
        </div>

        {/* Metric Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-gray-100 dark:bg-black/20 border border-gray-200 dark:border-white/10 rounded-2xl p-4">
            <span className="text-xs text-gray-500 dark:text-white/60 font-medium">Trabalhadores Cadastrados</span>
            <div className="text-2xl font-semibold text-gray-800 dark:text-white font-mono mt-1 flex items-center gap-2">
              <Users className="w-5 h-5 text-emerald-400" />
              {workers.length}
            </div>
          </div>

          <div className="bg-gray-100 dark:bg-black/20 border border-amber-500/20 rounded-2xl p-4">
            <span className="text-xs text-amber-300 font-medium">Pendente a Pagar</span>
            <div className="text-2xl font-semibold text-amber-400 font-mono mt-1 flex items-center gap-2">
              <DollarSign className="w-5 h-5 text-amber-400" />
              R$ {pendingTotalNet.toFixed(2)}
            </div>
          </div>

          <div className="bg-gray-100 dark:bg-black/20 border border-emerald-500/20 rounded-2xl p-4">
            <span className="text-xs text-emerald-300 font-medium">Total Geral de Diárias</span>
            <div className="text-2xl font-semibold text-emerald-400 font-mono mt-1 flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-400" />
              R$ {grandTotalNet.toFixed(2)}
            </div>
          </div>
        </div>
      </div>

      {/* Filter Tabs & List of Workers */}
      <div className="bg-gray-50 dark:bg-white/5 backdrop-blur-xl border border-gray-200 dark:border-white/10 rounded-3xl p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-6">
          <div className="flex gap-2 bg-gray-100 dark:bg-black/20 p-1 rounded-xl border border-gray-200 dark:border-white/10">
            <button
              onClick={() => setFilterPaid('all')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition ${
                filterPaid === 'all' ? 'bg-emerald-500/30 text-emerald-300 border border-emerald-500/40' : 'text-gray-500 dark:text-white/60 hover:text-gray-800 dark:text-white'
              }`}
            >
              Todos ({workers.length})
            </button>
            <button
              onClick={() => setFilterPaid('pending')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition ${
                filterPaid === 'pending' ? 'bg-amber-500/30 text-amber-300 border border-amber-500/40' : 'text-gray-500 dark:text-white/60 hover:text-gray-800 dark:text-white'
              }`}
            >
              Pendentes ({workers.filter(w => !w.paid).length})
            </button>
            <button
              onClick={() => setFilterPaid('paid')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition ${
                filterPaid === 'paid' ? 'bg-emerald-500/30 text-emerald-300 border border-emerald-500/40' : 'text-gray-500 dark:text-white/60 hover:text-gray-800 dark:text-white'
              }`}
            >
              Pagos ({workers.filter(w => w.paid).length})
            </button>
          </div>

          <button
            onClick={() => setShowRoleManagerModal(true)}
            className="text-xs text-emerald-400 hover:text-emerald-300 font-semibold underline flex items-center gap-1"
          >
            <Settings className="w-3.5 h-3.5" />
            Gerenciar Funções e Valores Personalizados
          </button>
        </div>

        {/* Worker Cards */}
        {filteredWorkers.length === 0 ? (
          <div className="text-center py-12 bg-gray-100 dark:bg-black/20 rounded-2xl border border-gray-200 dark:border-white/5">
            <Users className="w-12 h-12 text-gray-800 dark:text-white/20 mx-auto mb-3" />
            <p className="text-gray-500 dark:text-white/60 text-sm font-medium">Nenhum registro de diária encontrado.</p>
            <button
              onClick={handleOpenNewWorkerModal}
              className="mt-3 text-xs text-emerald-400 font-semibold underline hover:text-emerald-300"
            >
              Clique para cadastrar o primeiro trabalhador
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredWorkers.map(worker => {
              const calc = getWorkerCalculations(worker);
              return (
                <div
                  key={worker.id}
                  className={`p-5 rounded-2xl border transition-all ${
                    worker.paid 
                      ? 'bg-gray-50 dark:bg-white/5 border-emerald-500/20 opacity-85' 
                      : 'bg-gray-100 dark:bg-white/10 border-gray-200 dark:border-white/15 shadow-lg'
                  }`}
                >
                  <div className="flex justify-between items-start gap-2 mb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="font-semibold text-gray-800 dark:text-white text-base">{worker.name}</h4>
                        <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                          worker.role === 'Tratorista' 
                            ? 'bg-amber-500/20 text-amber-300 border-amber-500/30' 
                            : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                        }`}>
                          {worker.role || 'Trabalhador'}
                        </span>
                      </div>
                      {worker.cpf && <p className="text-[11px] text-gray-500 dark:text-white/50">CPF: {worker.cpf}</p>}
                    </div>

                    <span className={`text-xs font-semibold px-2.5 py-1 rounded-full border flex items-center gap-1 ${
                      worker.paid ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30' : 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                    }`}>
                      {worker.paid ? <CheckCircle2 className="w-3.5 h-3.5"/> : <Clock className="w-3.5 h-3.5"/>}
                      {worker.paid ? 'Pago' : 'Pendente'}
                    </span>
                  </div>

                  {/* Summary Breakdown */}
                  <div className="bg-gray-100 dark:bg-black/20 rounded-xl p-3 space-y-1 text-xs border border-gray-200 dark:border-white/5 mb-4">
                    <div className="flex justify-between text-gray-600 dark:text-white/70">
                      <span>Frequência ({worker.daysWorked} dias × R$ {worker.ratePerDay}):</span>
                      <span className="font-mono text-gray-800 dark:text-white">R$ {calc.base.toFixed(2)}</span>
                    </div>

                    {calc.add > 0 && (
                      <div className="flex justify-between text-emerald-400">
                        <span>(+) Adicionais (Insalubridade/Extras):</span>
                        <span className="font-mono">+ R$ {calc.add.toFixed(2)}</span>
                      </div>
                    )}

                    {calc.ded > 0 && (
                      <div className="flex justify-between text-red-400">
                        <span>(-) Descontos (Vales/Retenções):</span>
                        <span className="font-mono">- R$ {calc.ded.toFixed(2)}</span>
                      </div>
                    )}

                    <div className="pt-2 border-t border-gray-200 dark:border-white/10 flex justify-between font-semibold text-sm text-gray-800 dark:text-white">
                      <span className="text-emerald-400">Valor Líquido:</span>
                      <span className="font-mono text-emerald-400 text-base">R$ {calc.net.toFixed(2)}</span>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-gray-200 dark:border-white/10">
                    <button
                      onClick={() => toggleWorkerPaidStatus(worker)}
                      className={`text-xs px-3 py-1.5 rounded-lg font-semibold transition flex items-center gap-1 ${
                        worker.paid 
                          ? 'bg-gray-100 dark:bg-white/10 hover:bg-white/20 text-gray-700 dark:text-white/80' 
                          : 'bg-emerald-600 hover:bg-emerald-500 text-gray-800 dark:text-white shadow-sm'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {worker.paid ? 'Marcar como Pendente' : 'Marcar como Pago'}
                    </button>

                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => openReceipt(worker)}
                        className="text-xs bg-gray-100 dark:bg-white/10 hover:bg-white/20 text-emerald-300 px-3 py-1.5 rounded-lg font-semibold transition flex items-center gap-1 border border-gray-200 dark:border-white/10"
                        title="Ver Recibo"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        Recibo
                      </button>

                      <button
                        onClick={() => handleEditWorker(worker)}
                        className="text-gray-500 dark:text-white/60 hover:text-gray-800 dark:text-white p-1.5 rounded-lg hover:bg-[#00843D]/15 dark:hover:bg-[#00843D]/25 dark:bg-white/10 transition"
                        title="Editar"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>

                      <button
                        onClick={() => requestDeleteWorker(worker)}
                        className="text-red-400 hover:text-red-300 p-1.5 rounded-lg hover:bg-red-500/20 transition"
                        title="Excluir"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* MODAL: GERENCIAMENTO DE FUNÇÕES E VALORES (ROLES) */}
      {showRoleManagerModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-slate-900 border border-gray-200 dark:border-white/15 rounded-3xl max-w-2xl w-full p-6 text-gray-800 dark:text-white shadow-2xl space-y-6 my-8 max-h-[90vh] overflow-y-auto">
            
            <div className="flex justify-between items-center border-b border-gray-200 dark:border-white/10 pb-4">
              <div>
                <h3 className="text-xl font-semibold flex items-center gap-2">
                  <Briefcase className="w-5 h-5 text-emerald-400" />
                  Cadastro de Funções e Valores de Diárias
                </h3>
                <p className="text-xs text-gray-500 dark:text-white/60">Cadastre, edite ou exclua funções da fazenda e defina seus valores padrão.</p>
              </div>
              <button 
                onClick={() => {
                  setShowRoleManagerModal(false);
                  setEditingRoleId(null);
                  setRoleForm({ title: '', defaultRate: 100, description: '', hasHazardousDefault: false, hazardousReason: 'Insalubridade / Atividade Risco' });
                }}
                className="text-gray-500 dark:text-white/50 hover:text-gray-800 dark:text-white p-1 rounded-lg bg-gray-50 dark:bg-white/5 hover:bg-[#00843D]/15 dark:hover:bg-[#00843D]/25"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Form to create or edit a role */}
            <form onSubmit={handleSaveRole} className="bg-gray-50 dark:bg-black/40 border border-gray-200 dark:border-white/10 p-4 rounded-2xl space-y-4">
              <h4 className="text-xs font-semibold text-emerald-400 uppercase tracking-wider">
                {editingRoleId ? 'Editar Função Existente' : 'Cadastrar Nova Função / Cargo'}
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-gray-600 dark:text-white/70 font-semibold mb-1 block">Nome da Função *</label>
                  <input
                    type="text"
                    value={roleForm.title}
                    onChange={e => setRoleForm({ ...roleForm, title: e.target.value })}
                    placeholder="Ex: Operador de Motosserra, Vaqueiro Líder..."
                    className="w-full bg-gray-50 dark:bg-black/40 border border-gray-200 dark:border-white/15 rounded-xl px-3 py-2 text-sm text-gray-800 dark:text-white focus:outline-none focus:border-emerald-500"
                    required
                  />
                </div>

                <div>
                  <label className="text-xs text-gray-600 dark:text-white/70 font-semibold mb-1 block">Valor Padrão da Diária (R$) *</label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={roleForm.defaultRate}
                    onChange={e => setRoleForm({ ...roleForm, defaultRate: Number(e.target.value) })}
                    className="w-full bg-gray-50 dark:bg-black/40 border border-gray-200 dark:border-white/15 rounded-xl px-3 py-2 text-sm text-emerald-400 font-mono font-semibold focus:outline-none focus:border-emerald-500"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="text-xs text-gray-600 dark:text-white/70 font-semibold mb-1 block">Descrição da Função (Opcional)</label>
                <input
                  type="text"
                  value={roleForm.description}
                  onChange={e => setRoleForm({ ...roleForm, description: e.target.value })}
                  placeholder="Ex: Atribuições no campo, manuseio de máquinas ou rebanho"
                  className="w-full bg-gray-50 dark:bg-black/40 border border-gray-200 dark:border-white/15 rounded-xl px-3 py-2 text-xs text-gray-700 dark:text-white/80 focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="hasHazardousDefault"
                  checked={roleForm.hasHazardousDefault}
                  onChange={e => setRoleForm({ ...roleForm, hasHazardousDefault: e.target.checked })}
                  className="w-4 h-4 rounded text-emerald-500 focus:ring-emerald-500 bg-gray-100 dark:bg-black/50 border-gray-200 dark:border-white/20"
                />
                <label htmlFor="hasHazardousDefault" className="text-xs text-amber-300 font-medium cursor-pointer">
                  Esta função tem insalubridade/risco habitual por padrão (ex: aplicação de defensivos)
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-gray-200 dark:border-white/10">
                {editingRoleId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingRoleId(null);
                      setRoleForm({ title: '', defaultRate: 100, description: '', hasHazardousDefault: false, hazardousReason: 'Insalubridade / Atividade Risco' });
                    }}
                    className="text-xs text-gray-500 dark:text-white/60 hover:text-gray-800 dark:text-white px-3 py-2 rounded-xl bg-gray-50 dark:bg-white/5"
                  >
                    Cancelar Edição
                  </button>
                )}
                <button
                  type="submit"
                  className="bg-emerald-600 hover:bg-emerald-500 text-gray-800 dark:text-white text-xs font-semibold px-5 py-2 rounded-xl transition flex items-center gap-1 shadow"
                >
                  <Plus className="w-4 h-4" />
                  {editingRoleId ? 'Salvar Alterações' : 'Adicionar Função'}
                </button>
              </div>
            </form>

            {/* Registered Roles List */}
            <div>
              <h4 className="text-xs font-semibold text-gray-600 dark:text-white/70 uppercase tracking-wider mb-3">
                Funções Cadastradas ({farmRoles.length})
              </h4>

              {farmRoles.length === 0 ? (
                <div className="text-center py-6 bg-gray-100 dark:bg-black/20 rounded-2xl border border-gray-200 dark:border-white/5 space-y-3">
                  <p className="text-xs text-gray-500 dark:text-white/50">Nenhuma função cadastrada ainda.</p>
                  <button
                    type="button"
                    onClick={seedDefaultRoles}
                    className="text-xs bg-emerald-600/30 hover:bg-emerald-600/50 text-emerald-300 px-3 py-1.5 rounded-xl border border-emerald-500/30 font-semibold transition"
                  >
                    Restaurar Funções Padrão de Exemplo
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  {farmRoles.map(role => (
                    <div
                      key={role.id}
                      className="bg-gray-100 dark:bg-black/30 border border-gray-200 dark:border-white/10 rounded-2xl p-3 flex items-center justify-between gap-3 hover:border-gray-200 dark:border-white/20 transition"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-gray-800 dark:text-white text-sm">{role.title}</span>
                          <span className="font-mono text-emerald-400 font-semibold text-xs bg-emerald-500/20 px-2 py-0.5 rounded border border-emerald-500/30">
                            R$ {role.defaultRate.toFixed(2)}/dia
                          </span>
                          {role.hasHazardousDefault && (
                            <span className="text-[10px] bg-amber-500/20 text-amber-300 border border-amber-500/30 px-2 py-0.5 rounded">
                              Insalubre
                            </span>
                          )}
                        </div>
                        {role.description && (
                          <p className="text-[11px] text-gray-500 dark:text-white/60 line-clamp-1">{role.description}</p>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={() => handleEditRole(role)}
                          className="p-1.5 text-gray-500 dark:text-white/60 hover:text-gray-800 dark:text-white hover:bg-[#00843D]/15 dark:hover:bg-[#00843D]/25 dark:bg-white/10 rounded-lg transition"
                          title="Editar Função"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => requestDeleteRole(role)}
                          className="p-1.5 text-red-400 hover:text-red-300 hover:bg-red-500/20 rounded-lg transition"
                          title="Excluir Função"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="pt-2 border-t border-gray-200 dark:border-white/10 flex justify-end">
              <button
                onClick={() => setShowRoleManagerModal(false)}
                className="bg-gray-100 dark:bg-white/10 hover:bg-white/20 text-gray-800 dark:text-white text-xs font-semibold px-4 py-2 rounded-xl transition"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL CALCULADORA DE DIÁRIA (6 ETAPAS) */}
      {showModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-slate-900 border border-gray-200 dark:border-white/15 rounded-3xl max-w-2xl w-full p-6 text-gray-800 dark:text-white shadow-2xl space-y-6 my-8 max-h-[90vh] overflow-y-auto">
            
            {/* Modal Header */}
            <div className="flex justify-between items-center border-b border-gray-200 dark:border-white/10 pb-4">
              <div>
                <h3 className="text-xl font-semibold flex items-center gap-2">
                  <Calculator className="w-5 h-5 text-emerald-400" />
                  Cálculo de Diária Rural (6 Etapas)
                </h3>
                <p className="text-xs text-gray-500 dark:text-white/60">Siga as etapas para calcular os valores líquidos e gerar o recibo formal.</p>
              </div>
              <button 
                onClick={() => setShowModal(false)}
                className="text-gray-500 dark:text-white/50 hover:text-gray-800 dark:text-white p-1 rounded-lg bg-gray-50 dark:bg-white/5 hover:bg-[#00843D]/15 dark:hover:bg-[#00843D]/25"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Stepper Wizard Bar */}
            <div className="grid grid-cols-6 gap-1 text-center text-[10px] font-semibold">
              {[
                { num: 1, label: '1. Frequência' },
                { num: 2, label: '2. Valor Base' },
                { num: 3, label: '3. Adicionais' },
                { num: 4, label: '4. Descontos' },
                { num: 5, label: '5. Resultado' },
                { num: 6, label: '6. Recibo' },
              ].map(step => (
                <button
                  key={step.num}
                  onClick={() => setActiveStep(step.num)}
                  className={`py-2 px-1 rounded-xl transition border ${
                    activeStep === step.num 
                      ? 'bg-emerald-500/30 text-emerald-300 border-emerald-500/50 font-semibold shadow-sm' 
                      : activeStep > step.num 
                        ? 'bg-gray-100 dark:bg-white/10 text-emerald-400 border-gray-200 dark:border-white/10' 
                        : 'bg-gray-50 dark:bg-white/5 text-gray-400 dark:text-white/40 border-gray-200 dark:border-white/5'
                  }`}
                >
                  {step.label}
                </button>
              ))}
            </div>

            {/* STEP 1: CONTROLE DE FREQUÊNCIA */}
            {activeStep === 1 && (
              <div className="space-y-4 animate-in fade-in duration-300">
                <div className="bg-emerald-950/40 border border-emerald-500/30 p-3 rounded-2xl flex items-center gap-2 text-xs text-emerald-300">
                  <Calendar className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span><strong>Etapa 1: Controle de Frequência.</strong> Identifique o trabalhador e marque os dias efetivamente trabalhados no livro de ponto.</span>
                </div>

                {teamMembers.length > 0 && (
                  <div className="bg-gray-100 dark:bg-black/35 p-3.5 rounded-2xl border border-gray-200 dark:border-white/10 space-y-2">
                    <label className="text-[11px] font-semibold text-emerald-400 block uppercase tracking-wider">
                      Selecione da Equipe Cadastrada (Preenchimento Rápido):
                    </label>
                    <div className="flex flex-wrap gap-2 max-h-28 overflow-y-auto pr-1">
                      {teamMembers.map(member => {
                        const isSelected = formData.name.trim().toLowerCase() === member.name.trim().toLowerCase();
                        return (
                          <button
                            key={member.id}
                            type="button"
                            onClick={() => handleSelectTeamMember(member)}
                            className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition flex items-center gap-1.5 ${
                              isSelected
                                ? 'bg-[#00843D] text-[#FEF3DF] border-[#C7E995]/50 font-semibold shadow'
                                : 'bg-gray-100 dark:bg-white/5 text-gray-600 dark:text-[#FEF3DF]/70 border-gray-200 dark:border-white/10 hover:bg-gray-100 dark:hover:bg-white/10'
                            }`}
                          >
                            <span>{member.name}</span>
                            <span className="text-[10px] opacity-75 font-normal">({member.role || 'Geral'})</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs text-gray-600 dark:text-white/70 font-semibold mb-1 block">Nome do Trabalhador *</label>
                    <input
                      type="text"
                      value={formData.name}
                      onChange={e => setFormData({ ...formData, name: e.target.value })}
                      placeholder="Ex: José da Silva"
                      className="w-full bg-gray-50 dark:bg-black/40 border border-gray-200 dark:border-white/15 rounded-xl px-3 py-2.5 text-sm text-gray-800 dark:text-white focus:outline-none focus:border-emerald-500"
                      required
                    />
                  </div>

                  <div>
                    <label className="text-xs text-gray-600 dark:text-white/70 font-semibold mb-1 block">CPF / Doc (Opcional para Recibo)</label>
                    <input
                      type="text"
                      value={formData.cpf}
                      onChange={e => setFormData({ ...formData, cpf: e.target.value })}
                      placeholder="000.000.000-00"
                      className="w-full bg-gray-50 dark:bg-black/40 border border-gray-200 dark:border-white/15 rounded-xl px-3 py-2.5 text-sm text-gray-800 dark:text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                {/* Livro de Ponto Interativo */}
                <div>
                  <label className="text-xs text-gray-600 dark:text-white/70 font-semibold mb-2 block">Livro de Ponto — Dias Trabalhados na Semana</label>
                  <div className="grid grid-cols-7 gap-1.5">
                    {DAYS_OF_WEEK.map(day => {
                      const isSelected = formData.workedDaysList.includes(day.short);
                      return (
                        <button
                          key={day.short}
                          type="button"
                          onClick={() => toggleWorkedDay(day.short)}
                          className={`p-2 rounded-xl text-center border transition flex flex-col items-center justify-center ${
                            isSelected 
                              ? 'bg-emerald-600 text-white border-emerald-400 font-semibold shadow' 
                              : 'bg-gray-100 dark:bg-black/30 text-gray-500 dark:text-white/50 border-gray-200 dark:border-white/10 hover:bg-[#00843D]/15 dark:hover:bg-[#00843D]/25 dark:bg-white/10'
                          }`}
                        >
                          <span className="text-xs">{day.short}</span>
                          {isSelected && <Check className="w-3 h-3 mt-1" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="bg-gray-100 dark:bg-black/30 p-3 rounded-xl border border-gray-200 dark:border-white/10 flex justify-between items-center text-xs">
                  <span className="text-gray-600 dark:text-white/70">Total de Dias Efetivamente Trabalhados:</span>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min="1"
                      max="31"
                      value={formData.daysWorked}
                      onChange={e => setFormData({ ...formData, daysWorked: Number(e.target.value) })}
                      className="w-16 bg-gray-50 dark:bg-black/60 border border-gray-200 dark:border-white/20 rounded-lg px-2 py-1 text-center font-semibold text-emerald-400 text-sm focus:outline-none"
                    />
                    <span className="font-semibold text-gray-800 dark:text-white">dias</span>
                  </div>
                </div>
              </div>
            )}

            {/* STEP 2: DEFINIÇÃO DO VALOR BASE */}
            {activeStep === 2 && (
              <div className="space-y-4 animate-in fade-in duration-300">
                <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-500/30 p-3 rounded-2xl flex items-center justify-between gap-2 text-xs text-emerald-950 dark:text-emerald-300">
                  <div className="flex items-center gap-2">
                    <Award className="w-4 h-4 text-[#00602B] dark:text-emerald-400 shrink-0" />
                    <span><strong>Etapa 2: Valor Base por Função.</strong> Selecione uma das funções cadastradas na fazenda com seus respectivos valores.</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowRoleManagerModal(true)}
                    className="text-[11px] bg-emerald-600/15 dark:bg-emerald-500/20 hover:bg-emerald-600/25 dark:hover:bg-emerald-500/30 text-emerald-950 dark:text-emerald-200 border border-emerald-500/40 px-2.5 py-1 rounded-lg shrink-0 transition font-semibold"
                  >
                    + Gerenciar Funções
                  </button>
                </div>

                <div>
                  <label className="text-xs text-gray-600 dark:text-white/70 font-semibold mb-2 block">Selecione a Função / Cargo Registrado</label>
                  
                  {farmRoles.length === 0 ? (
                    <p className="text-xs text-amber-300 bg-amber-500/10 p-3 rounded-xl border border-amber-500/20">
                      Nenhuma função cadastrada. Clique em "Gerenciar Funções" para cadastrar cargos e valores de diárias.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-1">
                      {farmRoles.map(role => {
                        const isSelected = formData.role === role.title;
                        return (
                          <div
                            key={role.id}
                            onClick={() => handleRoleSelection(role.title)}
                            className={`p-3 rounded-xl border cursor-pointer transition ${
                              isSelected 
                                ? 'bg-emerald-500/20 border-emerald-500 text-gray-800 dark:text-white font-semibold shadow' 
                                : 'bg-gray-100 dark:bg-black/30 border-gray-200 dark:border-white/10 hover:bg-[#00843D]/15 dark:hover:bg-[#00843D]/25 dark:bg-white/10 text-gray-600 dark:text-white/70'
                            }`}
                          >
                            <div className="flex justify-between items-center">
                              <span className="text-sm">{role.title}</span>
                              <span className="text-xs font-mono text-emerald-400 font-semibold">
                                R$ {role.defaultRate.toFixed(2)}/dia
                              </span>
                            </div>
                            {role.description && (
                              <p className="text-[10px] text-gray-500 dark:text-white/50 mt-1 font-normal line-clamp-1">{role.description}</p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-gray-200 dark:border-white/10">
                  <div>
                    <label className="text-xs text-gray-600 dark:text-white/70 font-semibold mb-1 block">Cargo / Função do Trabalhador</label>
                    <input
                      type="text"
                      value={formData.role}
                      onChange={e => setFormData({ ...formData, role: e.target.value })}
                      placeholder="Ex: Tratorista"
                      className="w-full bg-gray-50 dark:bg-black/40 border border-gray-200 dark:border-white/15 rounded-xl px-3 py-2.5 text-sm text-gray-800 dark:text-white focus:outline-none focus:border-emerald-500"
                      required
                    />
                  </div>

                  <div>
                    <label className="text-xs text-gray-600 dark:text-white/70 font-semibold mb-1 block">Valor da Diária Aplicado (R$)</label>
                    <input
                      type="number"
                      step="1"
                      min="0"
                      value={formData.ratePerDay}
                      onChange={e => setFormData({ ...formData, ratePerDay: Number(e.target.value) })}
                      className="w-full bg-gray-50 dark:bg-black/40 border border-gray-200 dark:border-white/15 rounded-xl px-3 py-2.5 text-sm text-gray-800 dark:text-white font-mono focus:outline-none focus:border-emerald-500 font-semibold"
                    />
                  </div>

                  <div className="sm:col-span-2 bg-gray-100 dark:bg-black/20 p-3 rounded-xl border border-gray-200 dark:border-white/10 text-xs flex flex-col justify-center">
                    <span className="text-gray-500 dark:text-white/60">Subtotal Valor Base:</span>
                    <span className="text-lg font-semibold text-emerald-400 font-mono mt-0.5">
                      {formData.daysWorked} dias × R$ {formData.ratePerDay} = R$ {(formData.daysWorked * formData.ratePerDay).toFixed(2)}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* STEP 3: CÁLCULO DE ADICIONAIS */}
            {activeStep === 3 && (
              <div className="space-y-4 animate-in fade-in duration-300">
                <div className="bg-amber-950/40 border border-amber-500/30 p-3 rounded-2xl flex items-center gap-2 text-xs text-amber-300">
                  <PlusCircle className="w-4 h-4 text-amber-400 shrink-0" />
                  <span><strong>Etapa 3: Adicionais Legais e Extras.</strong> Adicione horas extras e insalubridade (ex: tratorista que aplica defensivos agrícolas).</span>
                </div>

                {/* Insalubridade */}
                <div className="bg-gray-100 dark:bg-black/30 p-4 rounded-2xl border border-gray-200 dark:border-white/10 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <ShieldAlert className="w-4 h-4 text-amber-400" />
                      <span className="text-xs font-semibold text-gray-800 dark:text-white">Adicional de Insalubridade / Risco</span>
                    </div>
                    <span className="text-[10px] text-amber-300 bg-amber-500/20 px-2 py-0.5 rounded border border-amber-500/30">
                      Defensivos Químicos / Risco
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-[11px] text-gray-500 dark:text-white/60 mb-1 block">Motivo do Adicional</label>
                      <input
                        type="text"
                        value={formData.hazardousReason}
                        onChange={e => setFormData({ ...formData, hazardousReason: e.target.value })}
                        placeholder="Ex: Aplicação de Defensivos Químicos"
                        className="w-full bg-gray-50 dark:bg-black/40 border border-gray-200 dark:border-white/15 rounded-xl px-3 py-2 text-xs text-gray-800 dark:text-white focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="text-[11px] text-gray-500 dark:text-white/60 mb-1 block">Valor Adicional de Insalubridade (R$)</label>
                      <input
                        type="number"
                        min="0"
                        value={formData.hazardousAddition}
                        onChange={e => setFormData({ ...formData, hazardousAddition: Number(e.target.value) })}
                        className="w-full bg-gray-50 dark:bg-black/40 border border-gray-200 dark:border-white/15 rounded-xl px-3 py-2 text-xs font-mono text-amber-300 font-semibold focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                {/* Horas Extras */}
                <div className="bg-gray-100 dark:bg-black/30 p-4 rounded-2xl border border-gray-200 dark:border-white/10 space-y-3">
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-emerald-400" />
                    <span className="text-xs font-semibold text-gray-800 dark:text-white">Horas Trabalhadas Além da Jornada Normal (Horas Extras)</span>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-[11px] text-gray-500 dark:text-white/60 mb-1 block">Horas Extras Trabalhadas</label>
                      <input
                        type="number"
                        min="0"
                        value={formData.overtimeHours}
                        onChange={e => setFormData({ ...formData, overtimeHours: Number(e.target.value) })}
                        className="w-full bg-gray-50 dark:bg-black/40 border border-gray-200 dark:border-white/15 rounded-xl px-3 py-2 text-xs text-gray-800 dark:text-white font-mono focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="text-[11px] text-gray-500 dark:text-white/60 mb-1 block">Valor por Hora Extra (R$)</label>
                      <input
                        type="number"
                        min="0"
                        value={formData.overtimeRate}
                        onChange={e => setFormData({ ...formData, overtimeRate: Number(e.target.value) })}
                        className="w-full bg-gray-50 dark:bg-black/40 border border-gray-200 dark:border-white/15 rounded-xl px-3 py-2 text-xs text-gray-800 dark:text-white font-mono focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                {/* Outros adicionais */}
                <div>
                  <label className="text-xs text-gray-600 dark:text-white/70 font-semibold mb-1 block">Outras Bonificações / Adicionais (R$)</label>
                  <input
                    type="number"
                    min="0"
                    value={formData.otherAdditions}
                    onChange={e => setFormData({ ...formData, otherAdditions: Number(e.target.value) })}
                    placeholder="0.00"
                    className="w-full bg-gray-50 dark:bg-black/40 border border-gray-200 dark:border-white/15 rounded-xl px-3 py-2.5 text-sm text-gray-800 dark:text-white font-mono focus:outline-none"
                  />
                </div>
              </div>
            )}

            {/* STEP 4: APLICAÇÃO DE DESCONTOS */}
            {activeStep === 4 && (
              <div className="space-y-4 animate-in fade-in duration-300">
                <div className="bg-red-950/40 border border-red-500/30 p-3 rounded-2xl flex items-center gap-2 text-xs text-red-300">
                  <MinusCircle className="w-4 h-4 text-red-400 shrink-0" />
                  <span><strong>Etapa 4: Aplicação de Descontos.</strong> Subtraia vales/adiantamentos de compras e retenções legais obrigatórias.</span>
                </div>

                <div className="bg-gray-100 dark:bg-black/30 p-4 rounded-2xl border border-gray-200 dark:border-white/10 space-y-3">
                  <div>
                    <label className="text-xs text-gray-600 dark:text-white/70 font-semibold mb-1 block">Adiantamentos / Vales Concedidos no Período (R$)</label>
                    <input
                      type="number"
                      min="0"
                      value={formData.advances}
                      onChange={e => setFormData({ ...formData, advances: Number(e.target.value) })}
                      placeholder="Ex: Vales de marmita, mercado, combustível"
                      className="w-full bg-gray-50 dark:bg-black/40 border border-gray-200 dark:border-white/15 rounded-xl px-3 py-2.5 text-sm text-red-300 font-mono font-semibold focus:outline-none"
                    />
                    <p className="text-[10px] text-gray-500 dark:text-white/50 mt-1">Vales em dinheiro, compras na mercearia ou combustível fornecido previamente.</p>
                  </div>

                  <div>
                    <label className="text-xs text-gray-600 dark:text-white/70 font-semibold mb-1 block">Retenções Legais Obrigatórias / Funrural (R$)</label>
                    <input
                      type="number"
                      min="0"
                      value={formData.legalDeductions}
                      onChange={e => setFormData({ ...formData, legalDeductions: Number(e.target.value) })}
                      placeholder="Ex: Retenção de INSS / Funrural"
                      className="w-full bg-gray-50 dark:bg-black/40 border border-gray-200 dark:border-white/15 rounded-xl px-3 py-2.5 text-sm text-red-300 font-mono font-semibold focus:outline-none"
                    />
                  </div>
                </div>

                <div className="bg-gray-100 dark:bg-black/20 p-3 rounded-xl border border-gray-200 dark:border-white/10 text-xs text-right">
                  <span className="text-gray-500 dark:text-white/60">Total de Descontos Aplicados: </span>
                  <span className="font-semibold text-red-400 font-mono text-sm">- R$ {totalDeductions.toFixed(2)}</span>
                </div>
              </div>
            )}

            {/* STEP 5: EXECUÇÃO DO CÁLCULO FINAL */}
            {activeStep === 5 && (
              <div className="space-y-4 animate-in fade-in duration-300">
                <div className="bg-emerald-950/40 border border-emerald-500/30 p-3 rounded-2xl flex items-center gap-2 text-xs text-emerald-300">
                  <Calculator className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span><strong>Etapa 5: Execução do Cálculo Final.</strong> Confira o demonstrativo aritmético detalhado antes de confirmar a diária.</span>
                </div>

                {/* Arithmetic Breakdown */}
                <div className="bg-gray-100 dark:bg-black/50 border border-gray-200 dark:border-white/15 rounded-2xl p-5 space-y-3 font-mono">
                  <div className="flex justify-between items-center text-sm border-b border-gray-200 dark:border-white/10 pb-2">
                    <span className="text-gray-600 dark:text-white/70">1. Valor Base ({formData.daysWorked}d × R$ {formData.ratePerDay})</span>
                    <span className="text-gray-800 dark:text-white font-semibold">R$ {baseTotal.toFixed(2)}</span>
                  </div>

                  <div className="flex justify-between items-center text-xs text-emerald-400">
                    <span>2. Total de Adicionais (Horas Extras + Insalubridade)</span>
                    <span className="font-semibold">+ R$ {totalAdditions.toFixed(2)}</span>
                  </div>

                  <div className="flex justify-between items-center text-xs text-red-400 border-b border-gray-200 dark:border-white/10 pb-2">
                    <span>3. Total de Descontos (Vales + Retenções)</span>
                    <span className="font-semibold">- R$ {totalDeductions.toFixed(2)}</span>
                  </div>

                  <div className="flex justify-between items-center pt-2 text-base">
                    <span className="font-sans font-semibold text-gray-800 dark:text-white">VALOR LÍQUIDO FINAL A PAGAR:</span>
                    <span className="text-xl font-semibold text-emerald-400">R$ {netTotal.toFixed(2)}</span>
                  </div>
                </div>

                <div>
                  <label className="text-xs text-gray-600 dark:text-white/70 font-semibold mb-1 block">Observações do Recibo (Opcional)</label>
                  <textarea
                    value={formData.notes}
                    onChange={e => setFormData({ ...formData, notes: e.target.value })}
                    rows={2}
                    placeholder="Anotações sobre a execução dos serviços..."
                    className="w-full bg-gray-50 dark:bg-black/40 border border-gray-200 dark:border-white/15 rounded-xl px-3 py-2 text-xs text-gray-800 dark:text-white focus:outline-none"
                  />
                </div>
              </div>
            )}

            {/* STEP 6: EMISSÃO DO RECIBO */}
            {activeStep === 6 && (
              <div className="space-y-4 animate-in fade-in duration-300">
                <div className="bg-emerald-950/40 border border-emerald-500/30 p-3 rounded-2xl flex items-center gap-2 text-xs text-emerald-300">
                  <FileText className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span><strong>Etapa 6: Emissão e Validação do Recibo.</strong> O recibo está pronto para ser salvo e impresso.</span>
                </div>

                {/* Recibo Preview */}
                <div className="bg-white text-slate-900 p-5 rounded-2xl space-y-4 font-sans text-xs border border-slate-300 shadow">
                  <div className="text-center border-b border-slate-300 pb-3">
                    <h4 className="font-semibold text-base uppercase">Recibo de Diária Rural</h4>
                    <p className="text-[10px] text-slate-500">Fazenda Principal — Comprovante de Quitação</p>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <p><strong>Trabalhador:</strong> {formData.name || 'Não Informado'}</p>
                    <p><strong>Função:</strong> {formData.role}</p>
                    <p><strong>CPF:</strong> {formData.cpf || '—'}</p>
                    <p><strong>Dias Trabalhados:</strong> {formData.daysWorked} dias</p>
                  </div>

                  <div className="bg-slate-100 p-3 rounded border border-slate-300 font-mono space-y-1">
                    <div className="flex justify-between">
                      <span>(+) Valor Base:</span>
                      <span>R$ {baseTotal.toFixed(2)}</span>
                    </div>
                    {totalAdditions > 0 && (
                      <div className="flex justify-between text-emerald-700">
                        <span>(+) Adicionais:</span>
                        <span>+ R$ {totalAdditions.toFixed(2)}</span>
                      </div>
                    )}
                    {totalDeductions > 0 && (
                      <div className="flex justify-between text-red-700">
                        <span>(-) Descontos:</span>
                        <span>- R$ {totalDeductions.toFixed(2)}</span>
                      </div>
                    )}
                    <div className="pt-2 border-t border-slate-300 font-semibold flex justify-between text-sm text-slate-900">
                      <span>VALOR LÍQUIDO:</span>
                      <span>R$ {netTotal.toFixed(2)}</span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Modal Bottom Stepper Controls */}
            <div className="flex justify-between items-center pt-4 border-t border-gray-200 dark:border-white/10">
              {activeStep > 1 ? (
                <button
                  type="button"
                  onClick={() => setActiveStep(prev => prev - 1)}
                  className="bg-gray-100 dark:bg-white/10 hover:bg-white/20 text-gray-800 dark:text-white text-xs font-semibold px-4 py-2.5 rounded-xl transition"
                >
                  Voltar
                </button>
              ) : (
                <div></div>
              )}

              {activeStep < 6 ? (
                <button
                  type="button"
                  onClick={() => setActiveStep(prev => prev + 1)}
                  className="bg-emerald-600 hover:bg-emerald-500 text-gray-800 dark:text-white text-xs font-semibold px-6 py-2.5 rounded-xl transition shadow"
                >
                  Próxima Etapa
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleSaveWorker}
                  className="bg-emerald-600 hover:bg-emerald-500 text-gray-800 dark:text-white text-sm font-semibold px-6 py-2.5 rounded-xl transition shadow-lg flex items-center gap-2"
                >
                  <Check className="w-4 h-4" />
                  Salvar e Concluir Recibo
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL VER / IMPRIMIR RECIBO EXISTENTE */}
      {showReceiptModal && selectedWorkerForReceipt && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-slate-900 border border-gray-200 dark:border-white/15 rounded-3xl max-w-xl w-full p-6 text-gray-800 dark:text-white shadow-2xl space-y-6 my-8">
            <div className="flex justify-between items-center border-b border-gray-200 dark:border-white/10 pb-4">
              <h3 className="text-lg font-semibold flex items-center gap-2">
                <FileText className="w-5 h-5 text-emerald-400" />
                Recibo de Pagamento
              </h3>
              <button 
                onClick={() => setShowReceiptModal(false)}
                className="text-gray-500 dark:text-white/50 hover:text-gray-800 dark:text-white p-1 rounded-lg bg-gray-50 dark:bg-white/5 hover:bg-[#00843D]/15 dark:hover:bg-[#00843D]/25"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Recibo Box */}
            <div className="bg-white text-slate-900 p-6 rounded-2xl space-y-4 font-sans border border-slate-300">
              <div className="text-center border-b border-slate-300 pb-3">
                <h4 className="font-semibold text-lg uppercase tracking-wider">Recibo de Diária Rural</h4>
                <p className="text-xs text-slate-500">Fazenda Principal — Comprovante de Quitação</p>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <p><strong>Trabalhador:</strong> {selectedWorkerForReceipt.name}</p>
                <p><strong>Função:</strong> {selectedWorkerForReceipt.role || 'Trabalhador'}</p>
                <p><strong>CPF:</strong> {selectedWorkerForReceipt.cpf || 'Não informado'}</p>
                <p><strong>Dias:</strong> {selectedWorkerForReceipt.daysWorked} dias</p>
              </div>

              <div className="bg-slate-100 p-3 rounded-xl border border-slate-300 font-mono text-xs space-y-1">
                <div className="flex justify-between">
                  <span>Valor Base ({selectedWorkerForReceipt.daysWorked}d × R$ {selectedWorkerForReceipt.ratePerDay}):</span>
                  <span>R$ {(selectedWorkerForReceipt.daysWorked * selectedWorkerForReceipt.ratePerDay).toFixed(2)}</span>
                </div>
                {(getWorkerCalculations(selectedWorkerForReceipt).add) > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>(+) Adicionais:</span>
                    <span>+ R$ {getWorkerCalculations(selectedWorkerForReceipt).add.toFixed(2)}</span>
                  </div>
                )}
                {(getWorkerCalculations(selectedWorkerForReceipt).ded) > 0 && (
                  <div className="flex justify-between text-red-700">
                    <span>(-) Descontos:</span>
                    <span>- R$ {getWorkerCalculations(selectedWorkerForReceipt).ded.toFixed(2)}</span>
                  </div>
                )}
                <div className="pt-2 border-t border-slate-300 font-semibold flex justify-between text-sm text-slate-900">
                  <span>VALOR LÍQUIDO:</span>
                  <span>R$ {getWorkerCalculations(selectedWorkerForReceipt).net.toFixed(2)}</span>
                </div>
              </div>

              <p className="text-[11px] text-slate-600 italic">
                Declaramos que recebemos o valor líquido discriminado acima referente ao pagamento das diárias rurais prestadas na propriedade.
              </p>

              <div className="pt-8 grid grid-cols-2 gap-4 text-center text-xs">
                <div className="border-t border-slate-800 pt-1">
                  <p className="font-semibold">{selectedWorkerForReceipt.name}</p>
                  <p className="text-slate-500 text-[10px]">Trabalhador</p>
                </div>
                <div className="border-t border-slate-800 pt-1">
                  <p className="font-semibold">Administração Fazenda</p>
                  <p className="text-slate-500 text-[10px]">Empregador</p>
                </div>
              </div>
            </div>

            <div className="flex justify-between items-center pt-2">
              <button
                onClick={copyReceiptText}
                className="bg-gray-100 dark:bg-white/10 hover:bg-white/20 text-gray-800 dark:text-white text-xs font-semibold px-4 py-2.5 rounded-xl transition flex items-center gap-2 border border-gray-200 dark:border-white/10"
              >
                <Copy className="w-4 h-4 text-emerald-400" />
                {copiedReceipt ? 'Copiado para a área de transferência!' : 'Copiar Texto do Recibo'}
              </button>

              <button
                onClick={() => window.print()}
                className="bg-emerald-600 hover:bg-emerald-500 text-gray-800 dark:text-white text-xs font-semibold px-5 py-2.5 rounded-xl transition flex items-center gap-2 shadow"
              >
                <Printer className="w-4 h-4" />
                Imprimir Recibo
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Confirmação de Exclusão (In-App) */}
      {deleteConfirmModal.isOpen && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-[100] flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-slate-900 border border-red-500/40 rounded-3xl max-w-md w-full p-6 text-gray-800 dark:text-white shadow-2xl space-y-5">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-red-500/20 text-red-400 rounded-2xl border border-red-500/30 shrink-0">
                <Trash2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-gray-800 dark:text-white">{deleteConfirmModal.title}</h3>
                <p className="text-xs text-gray-500 dark:text-white/60">Confirmação de Exclusão</p>
              </div>
            </div>

            <p className="text-sm text-gray-700 dark:text-white/80 bg-gray-50 dark:bg-black/40 border border-gray-200 dark:border-white/10 p-4 rounded-2xl leading-relaxed">
              {deleteConfirmModal.description}
            </p>

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-gray-200 dark:border-white/10">
              <button
                type="button"
                onClick={() => setDeleteConfirmModal({ isOpen: false, type: null, id: null, title: '', description: '' })}
                className="px-4 py-2.5 rounded-xl border border-gray-200 dark:border-white/20 text-xs font-semibold text-gray-700 dark:text-white/80 hover:bg-[#00843D]/15 dark:hover:bg-[#00843D]/25 dark:bg-white/10 hover:text-gray-800 dark:text-white transition"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-semibold transition flex items-center gap-1.5 shadow-lg shadow-red-900/40 border border-red-500/50"
              >
                <Trash2 className="w-4 h-4" />
                Sim, Excluir
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
