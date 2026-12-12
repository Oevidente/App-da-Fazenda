import React, { useState, useEffect } from 'react';
import { Sprout, Phone, MessageSquare, Search, Plus, X, Leaf, Trash2, Edit3 } from 'lucide-react';
import { collection, onSnapshot, addDoc, updateDoc, deleteDoc, doc, query, orderBy } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import PlanningSection from './PlanningSection';
import ConfirmModal from './ConfirmModal';

interface SalesProps {
  actionSignal?: { action: string; seq: number } | null;
}

export default function Sales({ actionSignal }: SalesProps = {}) {
  const [contacts, setContacts] = useState<any[]>([]);
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [contactToDelete, setContactToDelete] = useState<any | null>(null);
  const [newContact, setNewContact] = useState({ name: '', type: 'Atacadista', phone: '', status: 'Novo Contato' });

  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (actionSignal?.action === 'new-buyer') {
      setEditingId(null);
      setNewContact({ name: '', type: 'Atacadista', phone: '', status: 'Novo Contato' });
      setShowAddForm(true);
    }
  }, [actionSignal]);

  useEffect(() => {
    const handleOpenBuyer = () => {
      setEditingId(null);
      setNewContact({ name: '', type: 'Atacadista', phone: '', status: 'Novo Contato' });
      setShowAddForm(true);
    };
    const handleCloseAll = () => {
      setShowAddForm(false);
      setEditingId(null);
      setNewContact({ name: '', type: 'Atacadista', phone: '', status: 'Novo Contato' });
    };

    window.addEventListener('tour-open-sales-buyer', handleOpenBuyer);
    window.addEventListener('tour-close-all-sales', handleCloseAll);

    const qContacts = query(collection(db, 'salesContacts'), orderBy('createdAt', 'desc'));
    const unsubscribeContacts = onSnapshot(qContacts, (snapshot) => {
      const contactsData = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      setContacts(contactsData);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'salesContacts');
    });

    return () => {
      unsubscribeContacts();
      window.removeEventListener('tour-open-sales-buyer', handleOpenBuyer);
      window.removeEventListener('tour-close-all-sales', handleCloseAll);
    };
  }, []);

  const resetContactForm = () => {
    setEditingId(null);
    setNewContact({ name: '', type: 'Atacadista', phone: '', status: 'Novo Contato' });
    setShowAddForm(false);
  };

  const startEditContact = (contact: any) => {
    setEditingId(contact.id);
    setNewContact({
      name: contact.name || '',
      type: contact.type || 'Atacadista',
      phone: contact.phone || '',
      status: contact.status || 'Novo Contato'
    });
    setShowAddForm(true);
  };

  const handleSaveContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newContact.name.trim() || !newContact.phone.trim()) return;
    
    try {
      if (editingId) {
        await updateDoc(doc(db, 'salesContacts', editingId), {
          name: newContact.name.trim(),
          type: newContact.type,
          phone: newContact.phone.trim(),
          status: newContact.status
        });
      } else {
        await addDoc(collection(db, 'salesContacts'), {
          name: newContact.name.trim(),
          type: newContact.type,
          phone: newContact.phone.trim(),
          status: newContact.status || 'Novo Contato',
          lastContact: 'Agora',
          createdAt: Date.now()
        });
      }

      resetContactForm();
    } catch (error) {
      handleFirestoreError(error, editingId ? OperationType.UPDATE : OperationType.CREATE, editingId ? `salesContacts/${editingId}` : 'salesContacts');
    }
  };

  const confirmDeleteContact = async () => {
    if (!contactToDelete?.id) return;
    try {
      await deleteDoc(doc(db, 'salesContacts', contactToDelete.id));
      if (editingId === contactToDelete.id) {
        resetContactForm();
      }
      setContactToDelete(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `salesContacts/${contactToDelete.id}`);
    }
  };


  const filteredContacts = contacts.filter(c => 
    c.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
    c.type.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div id="tour-sales-content" className="space-y-6">
      <div className="flex flex-col md:flex-row gap-4 justify-between md:items-center">
        <p className="text-gray-500 dark:text-white/60">Gestão de contatos e escoamento da safra de melancia.</p>
        
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 dark:text-white/40" />
          <input 
            type="text" 
            placeholder="Buscar comprador..." 
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9 pr-4 py-2 bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-xl w-full md:w-64 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent text-sm text-gray-800 dark:text-white placeholder-white/40"
          />
        </div>
      </div>

      <div className="bg-gray-50 dark:bg-white/5 backdrop-blur-xl rounded-3xl shadow-sm border border-gray-200 dark:border-white/10 overflow-hidden">
        <div className="p-4 border-b border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-white/5 flex justify-between items-center">
          <h3 className="font-semibold text-gray-800 dark:text-white">Lista Rápida de Compradores</h3>
          <button 
            onClick={() => {
              if (showAddForm) {
                resetContactForm();
              } else {
                setEditingId(null);
                setNewContact({ name: '', type: 'Atacadista', phone: '', status: 'Novo Contato' });
                setShowAddForm(true);
              }
            }}
            className="text-xs text-emerald-400 font-semibold border border-emerald-500/30 px-3 py-1 rounded-full hover:bg-emerald-500/10 transition flex items-center gap-1"
          >
            {showAddForm ? <X className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
            {showAddForm ? 'Cancelar' : 'Adicionar'}
          </button>
        </div>

        {showAddForm && (
          <div className="p-4 bg-gray-50 dark:bg-white/5 border-b border-gray-200 dark:border-white/10">
            <form id="tour-sales-buyer-form" onSubmit={handleSaveContact} className="space-y-3">
              <h4 className="text-sm font-semibold text-gray-800 dark:text-white">
                {editingId ? 'Editar Comprador' : 'Novo Comprador'}
              </h4>
              <div>
                <label className="text-xs text-gray-500 dark:text-white/60 font-medium mb-1 block">Nome do Comprador</label>
                <input 
                  type="text" 
                  value={newContact.name}
                  onChange={(e) => setNewContact({...newContact, name: e.target.value})}
                  className="w-full bg-gray-100 dark:bg-black/20 border border-gray-200 dark:border-white/10 rounded-lg px-3 py-2 text-sm text-gray-800 dark:text-white focus:outline-none focus:border-emerald-500"
                  placeholder="Ex: Mercadinho São José"
                  required
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-xs text-gray-500 dark:text-white/60 font-medium mb-1 block">Telefone / WhatsApp</label>
                  <input 
                    type="text" 
                    value={newContact.phone}
                    onChange={(e) => setNewContact({...newContact, phone: e.target.value})}
                    className="w-full bg-gray-100 dark:bg-black/20 border border-gray-200 dark:border-white/10 rounded-lg px-3 py-2 text-sm text-gray-800 dark:text-white focus:outline-none focus:border-emerald-500"
                    placeholder="(88) 99999-0000"
                    required
                  />
                </div>
                <div>
                  <label className="text-xs text-gray-500 dark:text-white/60 font-medium mb-1 block">Tipo</label>
                  <select 
                    value={newContact.type}
                    onChange={(e) => setNewContact({...newContact, type: e.target.value})}
                    className="w-full bg-gray-100 dark:bg-black/20 border border-gray-200 dark:border-white/10 rounded-lg px-3 py-2 text-sm text-gray-800 dark:text-white focus:outline-none focus:border-emerald-500 appearance-none"
                  >
                    <option value="Atacadista">Atacadista</option>
                    <option value="Varejo">Varejo</option>
                    <option value="Feirante">Feirante</option>
                    <option value="Consumidor">Consumidor</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs text-gray-500 dark:text-white/60 font-medium mb-1 block">Status</label>
                  <select 
                    value={newContact.status}
                    onChange={(e) => setNewContact({...newContact, status: e.target.value})}
                    className="w-full bg-gray-100 dark:bg-black/20 border border-gray-200 dark:border-white/10 rounded-lg px-3 py-2 text-sm text-gray-800 dark:text-white focus:outline-none focus:border-emerald-500 appearance-none"
                  >
                    <option value="Novo Contato">Novo Contato</option>
                    <option value="Aguardando">Aguardando</option>
                    <option value="Confirmado">Confirmado</option>
                  </select>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button 
                  type="submit"
                  className="flex-1 sm:flex-none bg-emerald-600 border border-emerald-500 hover:bg-emerald-500 text-white px-5 py-2 rounded-lg text-sm font-medium transition"
                >
                  {editingId ? 'Salvar alterações' : 'Salvar Contato'}
                </button>
                <button
                  type="button"
                  onClick={resetContactForm}
                  className="px-4 py-2 rounded-lg text-sm font-medium text-gray-600 dark:text-white/70 border border-gray-200 dark:border-white/10 hover:bg-gray-100 dark:hover:bg-white/10 transition"
                >
                  Cancelar
                </button>
              </div>
            </form>
          </div>
        )}

        <div className="divide-y divide-white/10">
          {filteredContacts.map(contact => (
            <div key={contact.id} className="p-4 flex flex-col md:flex-row justify-between items-start md:items-center gap-4 hover:bg-emerald-50 dark:bg-white/5 transition">
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="font-semibold text-gray-800 dark:text-white text-lg">{contact.name}</h4>
                  <span className="text-xs bg-gray-100 dark:bg-white/10 text-gray-600 dark:text-white/70 px-2 py-0.5 rounded-full font-medium">
                    {contact.type}
                  </span>
                </div>
                <p className="text-sm text-gray-500 dark:text-white/60 mt-1 flex items-center gap-1">
                  <Phone className="w-3 h-3" /> {contact.phone}
                </p>
                <p className="text-xs text-gray-400 dark:text-white/40 mt-1">Último contato: {contact.lastContact}</p>
              </div>
              
              <div className="flex flex-col md:items-end gap-2 w-full md:w-auto">
                <span className={`text-[10px] font-semibold px-2 py-1 rounded-lg uppercase tracking-wider self-start md:self-auto border ${
                  contact.status.includes('Confirmado') ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30' :
                  contact.status.includes('Aguardando') ? 'bg-amber-500/20 text-amber-400 border-amber-500/30' :
                  'bg-blue-500/20 text-blue-400 border-blue-500/30'
                }`}>
                  {contact.status}
                </span>
                
                <div className="flex flex-wrap gap-2 w-full md:w-auto">
                  <button className="flex-1 md:flex-none flex justify-center items-center gap-1 px-3 py-2 bg-gray-100 dark:bg-white/10 text-emerald-400 border border-gray-200 dark:border-white/20 rounded-lg text-sm font-medium hover:bg-emerald-500/30 transition">
                    <MessageSquare className="w-4 h-4" /> Zap
                  </button>
                  <button className="flex-1 md:flex-none flex justify-center items-center gap-1 px-3 py-2 bg-gray-50 dark:bg-white/5 text-gray-600 dark:text-white/70 border border-gray-200 dark:border-white/10 rounded-lg text-sm font-medium hover:bg-emerald-100 dark:bg-white/10 transition">
                    <Phone className="w-4 h-4" /> Ligar
                  </button>
                  <button
                    type="button"
                    onClick={() => startEditContact(contact)}
                    title="Editar comprador"
                    aria-label={`Editar ${contact.name}`}
                    className="flex-1 md:flex-none flex justify-center items-center gap-1 px-3 py-2 bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 rounded-lg text-sm font-medium hover:bg-blue-500/20 transition"
                  >
                    <Edit3 className="w-4 h-4" /> Editar
                  </button>
                  <button
                    type="button"
                    onClick={() => setContactToDelete(contact)}
                    title="Excluir comprador"
                    aria-label={`Excluir ${contact.name}`}
                    className="flex-1 md:flex-none flex justify-center items-center gap-1 px-3 py-2 bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20 rounded-lg text-sm font-medium hover:bg-red-500/20 transition"
                  >
                    <Trash2 className="w-4 h-4" /> Excluir
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <PlanningSection moduleName="sales" />

      <ConfirmModal
        isOpen={contactToDelete !== null}
        title="Excluir Comprador"
        description={contactToDelete ? `Tem certeza que deseja excluir "${contactToDelete.name}" da lista de compradores? Esta ação não poderá ser desfeita.` : ''}
        confirmText="Sim, Excluir"
        onConfirm={confirmDeleteContact}
        onCancel={() => setContactToDelete(null)}
      />
    </div>
  );
}
