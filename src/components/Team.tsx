import React, { useState } from 'react';
import { Users, Plus, Trash2, Edit3, Phone, Briefcase, Mail, Clock, MapPin, UserCheck } from 'lucide-react';
import ConfirmModal from './ConfirmModal';
import SearchInput from './SearchInput';
import { collection, query, orderBy, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { FarmRole } from '../types';
import { useFirestoreCollection } from '../lib/useFirestoreCollection';
import { normalizeSearchText } from '../lib/text';

interface Member {
  id: string;
  name: string;
  role: string;
  phone: string;
  email: string;
  status: 'Ativo' | 'Férias' | 'Indisponível';
  location: string;
  cpf?: string;
  createdAt?: number;
}

interface TaskSummary {
  id: string;
  assignedTo?: string;
  completed?: boolean;
}

interface TeamProps {
  actionSignal?: { action: string; seq: number } | null;
}

export default function Team({ actionSignal }: TeamProps = {}) {
  const { items: team, add, update, remove } = useFirestoreCollection<Member>('team');
  const { items: tasks } = useFirestoreCollection<TaskSummary>('tasks');

  const [farmRoles, setFarmRoles] = useState<FarmRole[]>([]);
  const [selectedRoleOption, setSelectedRoleOption] = useState<string>('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [memberToDelete, setMemberToDelete] = useState<string | null>(null);
  const [newMember, setNewMember] = useState<Omit<Member, 'id'>>({
    name: '',
    role: '',
    phone: '',
    email: '',
    status: 'Ativo',
    location: 'Sede da Fazenda',
    cpf: ''
  });

  React.useEffect(() => {
    const q = query(collection(db, 'farmRoles'), orderBy('createdAt', 'asc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const docs: FarmRole[] = [];
      snapshot.forEach(docSnap => {
        docs.push({ id: docSnap.id, ...docSnap.data() } as FarmRole);
      });
      setFarmRoles(docs);
    }, (error) => {
      console.error('Erro ao buscar farmRoles na equipe:', error);
    });

    return () => unsubscribe();
  }, []);

  const defaultRoleTitles = [
    'Tratorista',
    'Vaqueiro',
    'Operador de Colhedora',
    'Campeiro / Manejo',
    'Serviços Gerais / Capina',
    'Cozinheiro(a) da Sede'
  ];

  const availableRoles = Array.from(new Set([
    ...farmRoles.map(r => r.title),
    ...defaultRoleTitles
  ]));

  const resetForm = () => {
    setEditingId(null);
    setNewMember({
      name: '',
      role: '',
      phone: '',
      email: '',
      status: 'Ativo',
      location: 'Sede da Fazenda',
      cpf: ''
    });
    setSelectedRoleOption('');
  };

  React.useEffect(() => {
    if (actionSignal?.action === 'new-member') {
      resetForm();
      setShowAddModal(true);
    }
  }, [actionSignal]);

  const handleOpenAddModal = () => {
    resetForm();
    setShowAddModal(true);
  };

  const handleEditMember = (member: Member) => {
    const roleVal = member.role || '';
    const isListedRole = availableRoles.includes(roleVal);

    setEditingId(member.id);
    setNewMember({
      name: member.name || '',
      role: roleVal,
      phone: member.phone || '',
      email: member.email || '',
      status: member.status || 'Ativo',
      location: member.location || 'Sede da Fazenda',
      cpf: member.cpf || ''
    });
    setSelectedRoleOption(isListedRole ? roleVal : roleVal ? 'custom' : '');
    setShowAddModal(true);
  };

  const handleSaveMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMember.name.trim() || !newMember.role.trim()) return;

    const payload = {
      name: newMember.name.trim(),
      role: newMember.role.trim(),
      phone: newMember.phone.trim(),
      email: newMember.email.trim(),
      status: newMember.status,
      location: newMember.location.trim() || 'Sede da Fazenda',
      cpf: newMember.cpf?.trim() || ''
    };

    if (editingId) {
      await update(editingId, payload);
    } else {
      await add(payload);
    }

    resetForm();
    setShowAddModal(false);
  };

  const handleDeleteMember = (id: string) => {
    setMemberToDelete(id);
  };

  const confirmDeleteMember = async () => {
    if (memberToDelete) {
      await remove(memberToDelete);
      setMemberToDelete(null);
    }
  };

  const getActiveTasksCount = (memberName: string) => {
    const normalized = memberName.trim().toLowerCase();
    if (!normalized) return 0;
    return tasks.filter(
      t => !t.completed && (t.assignedTo || '').trim().toLowerCase() === normalized
    ).length;
  };

  const normalizedSearch = normalizeSearchText(searchQuery);
  const filteredTeam = normalizedSearch
    ? team.filter((m) =>
        [m.name, m.role]
          .filter(Boolean)
          .some((field) => normalizeSearchText(String(field)).includes(normalizedSearch))
      )
    : team;

  return (
    <div className="space-y-6">
      {/* Top statistics banners */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-[#183028] p-5 rounded-2xl border border-gray-100 dark:border-[#00843D]/20 shadow-sm flex items-center gap-4">
          <div className="p-3 bg-[#00843D]/10 rounded-xl">
            <Users className="w-6 h-6 text-[#00843D] dark:text-[#C7E995]" />
          </div>
          <div>
            <p className="text-xs text-gray-500 dark:text-[#FEF3DF]/60 font-medium">Equipe VerdeVale</p>
            <h4 className="text-2xl font-semibold text-gray-800 dark:text-[#FEF3DF]">{team.length} Colaboradores</h4>
          </div>
        </div>

        <div className="bg-white dark:bg-[#183028] p-5 rounded-2xl border border-gray-100 dark:border-[#00843D]/20 shadow-sm flex items-center gap-4">
          <div className="p-3 bg-[#FF8C2E]/10 rounded-xl">
            <UserCheck className="w-6 h-6 text-[#FF8C2E]" />
          </div>
          <div>
            <p className="text-xs text-gray-500 dark:text-[#FEF3DF]/60 font-medium">Colaboradores em Atividade</p>
            <h4 className="text-2xl font-semibold text-gray-800 dark:text-[#FEF3DF]">
              {team.filter(m => m.status === 'Ativo').length} Ativos
            </h4>
          </div>
        </div>

        <div className="bg-white dark:bg-[#183028] p-5 rounded-2xl border border-gray-100 dark:border-[#00843D]/20 shadow-sm flex items-center gap-4">
          <div className="p-3 bg-blue-100 dark:bg-blue-950/25 rounded-xl">
            <Clock className="w-6 h-6 text-blue-600 dark:text-blue-400" />
          </div>
          <div>
            <p className="text-xs text-gray-500 dark:text-[#FEF3DF]/60 font-medium">Férias / Afastamentos</p>
            <h4 className="text-2xl font-semibold text-gray-800 dark:text-[#FEF3DF]">
              {team.filter(m => m.status !== 'Ativo').length} Licenças
            </h4>
          </div>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-3">
        <h3 className="text-lg font-semibold text-gray-800 dark:text-[#FEF3DF]">Lista de Colaboradores e Especialistas</h3>
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <SearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Buscar por nome ou cargo..."
            className="w-full sm:w-64"
          />
          <button
            onClick={handleOpenAddModal}
            className="flex items-center justify-center gap-2 px-4 py-2 bg-[#00843D] hover:bg-[#00843D]/95 text-[#FEF3DF] font-semibold rounded-xl text-sm transition-all shadow-md border border-[#C7E995]/30 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" /> Adicionar Integrante
          </button>
        </div>
      </div>

      {/* Team Cards Grid */}
      {normalizedSearch && filteredTeam.length === 0 ? (
        <div className="bg-white dark:bg-[#183028] border border-gray-100 dark:border-[#00843D]/20 rounded-3xl p-8 text-center">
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
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredTeam.map((member) => {
          const activeTasksCount = getActiveTasksCount(member.name);
          return (
            <div 
              key={member.id}
              className="bg-white dark:bg-[#183028] border border-gray-100 dark:border-[#00843D]/20 hover:border-[#00843D]/40 rounded-3xl p-5 shadow-sm hover:shadow-md transition-all flex flex-col justify-between"
            >
              <div>
                <div className="flex justify-between items-start mb-3">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-gray-500 dark:text-[#FEF3DF]/60 bg-gray-50 dark:bg-[#183028]/50 px-2.5 py-1 rounded-full">
                    <Briefcase className="w-3.5 h-3.5 text-[#00843D]" />
                    <span className="truncate max-w-[140px]">{member.role}</span>
                  </div>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                    member.status === 'Ativo' ? 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400' :
                    'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400'
                  }`}>
                    {member.status}
                  </span>
                </div>

                <h4 className="text-base font-bold text-gray-800 dark:text-[#FEF3DF] mb-2">{member.name}</h4>
                
                <div className="space-y-2 border-t border-gray-50 dark:border-[#00843D]/10 pt-3 text-xs">
                  {member.cpf && (
                    <div className="flex items-center gap-2 text-gray-600 dark:text-[#FEF3DF]/80">
                      <span className="text-[10px] bg-[#00843D]/10 text-[#00843D] dark:text-[#C7E995] font-semibold px-1.5 py-0.5 rounded-md">CPF</span>
                      <span>{member.cpf}</span>
                    </div>
                  )}
                  {member.phone && (
                    <a href={`tel:${member.phone}`} className="flex items-center gap-2 text-gray-600 dark:text-[#FEF3DF]/80 hover:text-[#00843D]">
                      <Phone className="w-4 h-4 text-gray-400 dark:text-gray-500" />
                      <span>{member.phone}</span>
                    </a>
                  )}
                  {member.email && (
                    <a href={`mailto:${member.email}`} className="flex items-center gap-2 text-gray-600 dark:text-[#FEF3DF]/80 hover:text-[#00843D] truncate">
                      <Mail className="w-4 h-4 text-gray-400 dark:text-gray-500" />
                      <span className="truncate">{member.email}</span>
                    </a>
                  )}
                  <div className="flex items-center gap-2 text-gray-600 dark:text-[#FEF3DF]/80">
                    <MapPin className="w-4 h-4 text-gray-400 dark:text-gray-500" />
                    <span>Área: <strong>{member.location}</strong></span>
                  </div>
                </div>
              </div>

              <div className="mt-5 pt-3 border-t border-gray-50 dark:border-[#00843D]/10 flex justify-between items-center text-xs">
                <span className="text-gray-400 dark:text-[#FEF3DF]/40 font-semibold">
                  {activeTasksCount > 0 ? `📋 ${activeTasksCount} ${activeTasksCount === 1 ? 'tarefa ativa' : 'tarefas ativas'}` : '✅ Sem pendências'}
                </span>

                <div className="flex items-center gap-1">
                  <button
                    onClick={() => handleEditMember(member)}
                    className="p-1.5 hover:bg-emerald-100 dark:hover:bg-[#00843D]/20 text-gray-500 dark:text-[#FEF3DF]/70 hover:text-[#00843D] dark:hover:text-[#C7E995] rounded-lg transition-all"
                    title="Editar Colaborador"
                    aria-label="Editar Colaborador"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleDeleteMember(member.id)}
                    className="p-1.5 hover:bg-red-50 dark:hover:bg-red-900/20 text-red-500 hover:text-red-600 rounded-lg transition-all"
                    title="Excluir Colaborador"
                    aria-label="Excluir Colaborador"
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

      {/* Add / Edit Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-[#183028] border border-gray-100 dark:border-[#00843D]/40 rounded-3xl p-6 max-w-md w-full shadow-2xl text-gray-800 dark:text-[#FEF3DF]">
            <h3 className="text-xl font-semibold mb-4">
              {editingId ? 'Editar Integrante' : 'Adicionar Novo Integrante'}
            </h3>
            <form onSubmit={handleSaveMember} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase mb-1">Nome Completo *</label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Pedro Henrique"
                  value={newMember.name}
                  onChange={e => setNewMember({...newMember, name: e.target.value})}
                  className="w-full bg-gray-50 dark:bg-[#183028]/50 border border-gray-200 dark:border-[#00843D]/30 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-[#00843D]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase mb-1">Cargo / Especialidade *</label>
                <select
                  required
                  value={selectedRoleOption}
                  onChange={e => {
                    const val = e.target.value;
                    setSelectedRoleOption(val);
                    if (val !== 'custom') {
                      setNewMember(prev => ({ ...prev, role: val }));
                    } else {
                      setNewMember(prev => ({ ...prev, role: '' }));
                    }
                  }}
                  className="w-full bg-gray-50 dark:bg-[#183028]/50 border border-gray-200 dark:border-[#00843D]/30 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-[#00843D] text-gray-800 dark:text-[#FEF3DF]"
                >
                  <option value="" className="bg-white dark:bg-[#183028]">Selecione um Cargo...</option>
                  {availableRoles.map(role => (
                    <option key={role} value={role} className="bg-white dark:bg-[#183028]">{role}</option>
                  ))}
                  <option value="custom" className="bg-white dark:bg-[#183028] font-semibold text-emerald-600 dark:text-emerald-400">+ Outro (Digitar Manualmente)</option>
                </select>

                {selectedRoleOption === 'custom' && (
                  <input
                    type="text"
                    required
                    placeholder="Digite o cargo customizado"
                    value={newMember.role}
                    onChange={e => setNewMember({...newMember, role: e.target.value})}
                    className="w-full mt-2 bg-gray-50 dark:bg-[#183028]/50 border border-gray-200 dark:border-[#00843D]/30 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-[#00843D]"
                  />
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase mb-1">CPF (Opcional)</label>
                <input
                  type="text"
                  placeholder="Ex: 000.000.000-00"
                  value={newMember.cpf}
                  onChange={e => setNewMember({...newMember, cpf: e.target.value})}
                  className="w-full bg-gray-50 dark:bg-[#183028]/50 border border-gray-200 dark:border-[#00843D]/30 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-[#00843D]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase mb-1">Telefone / WhatsApp</label>
                  <input
                    type="text"
                    placeholder="Ex: (88) 99999-9999"
                    value={newMember.phone}
                    onChange={e => setNewMember({...newMember, phone: e.target.value})}
                    className="w-full bg-gray-50 dark:bg-[#183028]/50 border border-gray-200 dark:border-[#00843D]/30 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-[#00843D]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase mb-1">Setor de Atuação</label>
                  <input
                    type="text"
                    placeholder="Ex: Lavoura Leste"
                    value={newMember.location}
                    onChange={e => setNewMember({...newMember, location: e.target.value})}
                    className="w-full bg-gray-50 dark:bg-[#183028]/50 border border-gray-200 dark:border-[#00843D]/30 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-[#00843D]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase mb-1">Email Corporativo</label>
                  <input
                    type="email"
                    placeholder="Ex: pedro@empresa.com"
                    value={newMember.email}
                    onChange={e => setNewMember({...newMember, email: e.target.value})}
                    className="w-full bg-gray-50 dark:bg-[#183028]/50 border border-gray-200 dark:border-[#00843D]/30 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-[#00843D]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase mb-1">Status Atribuição *</label>
                  <select
                    value={newMember.status}
                    onChange={e => setNewMember({...newMember, status: e.target.value as Member['status']})}
                    className="w-full bg-gray-50 dark:bg-[#183028]/50 border border-gray-200 dark:border-[#00843D]/30 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-[#00843D]"
                  >
                    <option value="Ativo">Ativo</option>
                    <option value="Férias">Férias</option>
                    <option value="Indisponível">Indisponível</option>
                  </select>
                </div>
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
                  {editingId ? 'Salvar Alterações' : 'Salvar Integrante'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={memberToDelete !== null}
        title="Remover Integrante da Equipe"
        description="Deseja realmente desligar ou remover este colaborador? Esta ação não pode ser desfeita."
        onConfirm={confirmDeleteMember}
        onCancel={() => setMemberToDelete(null)}
      />
    </div>
  );
}
