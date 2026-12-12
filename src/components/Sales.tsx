import React, { useState, useEffect } from 'react';
import { Sprout, Phone, MessageSquare, Search, Plus, X, Leaf, Trash2 } from 'lucide-react';
import { collection, onSnapshot, addDoc, updateDoc, deleteDoc, doc, query, orderBy } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import PlanningSection from './PlanningSection';

interface SalesProps {
  actionSignal?: { action: string; seq: number } | null;
}

export default function Sales({ actionSignal }: SalesProps = {}) {
  const [contacts, setContacts] = useState<any[]>([]);
  const [showAddForm, setShowAddForm] = useState(false);

  useEffect(() => {
    if (actionSignal?.action === 'new-buyer') {
      setShowAddForm(true);
    }
  }, [actionSignal]);
  const [newContact, setNewContact] = useState({ name: '', type: 'Atacadista', phone: '' });

  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    const handleOpenBuyer = () => {
      setShowAddForm(true);
    };
    const handleCloseAll = () => {
      setShowAddForm(false);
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

  const handleAddContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newContact.name || !newContact.phone) return;
    
    try {
      await addDoc(collection(db, 'salesContacts'), {
        name: newContact.name,
        type: newContact.type,
        phone: newContact.phone,
        status: 'Novo Contato',
        lastContact: 'Agora',
        createdAt: Date.now()
      });

      setNewContact({ name: '', type: 'Atacadista', phone: '' });
      setShowAddForm(false);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'salesContacts');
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
            onClick={() => setShowAddForm(!showAddForm)}
            className="text-xs text-emerald-400 font-semibold border border-emerald-500/30 px-3 py-1 rounded-full hover:bg-emerald-500/10 transition flex items-center gap-1"
          >
            {showAddForm ? <X className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
            {showAddForm ? 'Cancelar' : 'Adicionar'}
          </button>
        </div>

        {showAddForm && (
          <div className="p-4 bg-gray-50 dark:bg-white/5 border-b border-gray-200 dark:border-white/10">
            <form id="tour-sales-buyer-form" onSubmit={handleAddContact} className="space-y-3">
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
              <div className="grid grid-cols-2 gap-3">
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
              </div>
              <button 
                type="submit"
                className="w-full bg-emerald-600 border border-emerald-500 hover:bg-emerald-500 text-gray-800 dark:text-white py-2 rounded-lg text-sm font-medium transition"
              >
                Salvar Contato
              </button>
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
                
                <div className="flex gap-2 w-full md:w-auto">
                  <button className="flex-1 md:flex-none flex justify-center items-center gap-1 px-3 py-2 bg-gray-100 dark:bg-white/10 text-emerald-400 border border-gray-200 dark:border-white/20 rounded-lg text-sm font-medium hover:bg-emerald-500/30 transition">
                    <MessageSquare className="w-4 h-4" /> Zap
                  </button>
                  <button className="flex-1 md:flex-none flex justify-center items-center gap-1 px-3 py-2 bg-gray-50 dark:bg-white/5 text-gray-600 dark:text-white/70 border border-gray-200 dark:border-white/10 rounded-lg text-sm font-medium hover:bg-emerald-100 dark:bg-white/10 transition">
                    <Phone className="w-4 h-4" /> Ligar
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <PlanningSection moduleName="sales" />
    </div>
  );
}
