export type ModuleType = 
  | 'overview' 
  | 'units' 
  | 'crops'
  | 'sales' 
  | 'animals' 
  | 'tasks' 
  | 'weather' 
  | 'machinery' 
  | 'inventory' 
  | 'finance' 
  | 'reports' 
  | 'team' 
  | 'logistics' 
  | 'notes' 
  | 'settings';

export interface Note {
  id: string;
  title: string;
  content: string;
  category: string; // Ex: animals, finance, etc., ou 'geral'
  tags: string[];   // Tags inseridas manualmente por Isabela
  autoTags?: string[]; // Tags extraídas de forma automática pela IA se Isabela desejar ou não colocar tags
  links: string[];  // IDs de outras notas que estão conectadas (vínculos conceituais)
  createdAt: number;
}

export interface Task {
  id: string;
  title: string;
  completed: boolean;
  category: ModuleType;
  urgent?: boolean;
}

export interface AnimalAlert {
  id: string;
  type: 'feeding' | 'maternity' | 'safety' | 'health';
  animalId?: string;
  animal: string;
  message: string;
  time: string;
  resolved: boolean;
}

export interface Animal {
  id: string;
  name: string;
  species: string;
  motherId?: string;
  sex?: 'Macho' | 'Fêmea';
  birthDate?: string;
  notes?: string;
  status?: 'Ativo' | 'Vendido' | 'Morto' | 'Arquivado';
  statusDate?: string;
  statusNote?: string;
  saleValue?: number;
  buyerName?: string;
  createdAt?: number;
}

export interface AnimalHealthRecord {
  id: string;
  animalId: string;
  disease: string;
  treatment: string;
  medications: {
    name: string;
    dosage: string;
    schedule: string;
  }[];
  resolved: boolean;
  createdAt?: number;
}

export interface FarmRole {
  id: string;
  title: string;
  defaultRate: number;
  description?: string;
  hasHazardousDefault?: boolean;
  hazardousReason?: string;
  createdAt?: number;
}

export interface Worker {
  id: string;
  teamMemberId?: string;
  name: string;
  role?: string; // Ex: Tratorista, Vaqueiro, Operador, Serviços Gerais
  cpf?: string;
  daysWorked: number;
  ratePerDay: number;
  workedDaysList?: string[]; // Registros do livro de ponto
  
  // Adicionais
  overtimeHours?: number;
  overtimeRate?: number;
  hazardousAddition?: number; // Insalubridade
  hazardousReason?: string; // Ex: "Aplicação de Defensivos Químicos"
  otherAdditions?: number;
  
  // Descontos
  advances?: number; // Adiantamentos e vales
  legalDeductions?: number; // Retenções legais (INSS/Funrural)
  
  // Recibo e Assinatura
  workerSignature?: string;
  employerSignature?: string;
  receiptIssuedAt?: string;
  
  paid: boolean;
  paymentDate?: string;
  notes?: string;
  createdAt?: number;
}

export interface Invoice {
  id?: string;
  // Estrutura Completa da Nota Fiscal
  movementType: 'Entrada' | 'Saída'; // Entrada (Receita) ou Saída (Despesa)
  issueDate: string;                 // Data de emissão da nota
  paymentDate: string;               // Data de pagamento/recebimento
  documentNumber: string;           // Número da NF-e, NFC-e ou recibo
  partyName: string;                // Fornecedor / Cliente
  category: string;                 // Categoria (Centro de Custo)
  totalAmount: number;              // Valor Total exato em R$
  paymentMethod: 'Dinheiro' | 'Pix' | 'Boleto' | 'Cartão' | 'Transferência' | 'Cheque'; // Forma de Pagamento
  notes?: string;                   // Observações e resumo dos itens
  receiptUrl?: string;              // Foto do comprovante / NF (base64 ou URL)
  workerPaymentId?: string;         // ID do lançamento da diária rural vinculada
  animalId?: string;                // ID do animal vendido vinculado à entrada
  
  // Compatibilidade com registros legados
  description?: string;
  value?: number;
  type?: string;
  date?: string;
  createdAt: number;
}

export interface CashClosing {
  id?: string;
  date: string;
  totalIncome: number;
  totalExpense: number;
  balance: number;
  notes?: string;
  createdAt: number;
}

export type SaleProduct = 'Soja' | 'Milho' | 'Algodão' | 'Leite' | 'Gado' | 'Outro';
export type SaleUnit = 'sc' | 'kg' | 'ton' | 'L' | 'cab';

export interface Sale {
  id?: string;
  date: string;
  buyerId?: string;
  buyerName: string;
  product: SaleProduct;
  description: string;
  quantity: number;
  unit: SaleUnit;
  unitPrice: number;
  total: number;
  paymentMethod: Invoice['paymentMethod'];
  status: 'Pendente' | 'Recebido';
  receivedDate?: string;
  invoiceId?: string;
  createdAt: number;
}

export interface SalesContact {
  id?: string;
  name: string;
  type: string;
  phone: string;
  status: string;
  lastContact?: string;
  lastContactAt?: number;
  createdAt: number;
}

