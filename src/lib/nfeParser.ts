// Parser local e 100% gratuito de QR Code e Chave de Acesso de Notas Fiscais Eletrônicas (NFC-e / NF-e) no Brasil

const UF_CODES: Record<string, string> = {
  '11': 'RO', '12': 'AC', '13': 'AM', '14': 'RR', '15': 'PA', '16': 'AP', '17': 'TO',
  '21': 'MA', '22': 'PI', '23': 'CE', '24': 'RN', '25': 'PB', '26': 'PE', '27': 'AL', '28': 'SE', '29': 'BA',
  '31': 'MG', '32': 'ES', '33': 'RJ', '35': 'SP',
  '41': 'PR', '42': 'SC', '43': 'RS',
  '50': 'MS', '51': 'MT', '52': 'GO', '53': 'DF',
};

export interface ParsedNFeData {
  movementType: 'Entrada' | 'Saída';
  issueDate: string;
  paymentDate: string;
  documentNumber: string;
  partyName: string;
  category: string;
  totalAmount: number;
  paymentMethod: 'Dinheiro' | 'Pix' | 'Boleto' | 'Cartão' | 'Transferência' | 'Cheque';
  notes: string;
  receiptUrl?: string;
  cnpjRaw?: string;
}

export async function parseNFeQRCode(qrInput: string): Promise<ParsedNFeData> {
  const todayStr = new Date().toISOString().split('T')[0];
  let input = qrInput ? decodeURIComponent(qrInput.trim()) : '';

  // Procura por sequência de 44 dígitos (Chave de Acesso da NFe/NFCe)
  const keyMatch = input.match(/\b([0-9]{44})\b/) || input.match(/(?:chNFe|p|chave)=([0-9]{44})/i);

  let documentNumber = '';
  let partyName = '';
  let issueDate = todayStr;
  let totalAmount = 0;
  let category = 'Outras Entradas/Saídas';
  let paymentMethod: 'Dinheiro' | 'Pix' | 'Boleto' | 'Cartão' | 'Transferência' | 'Cheque' = 'Pix';
  let notes = '';
  let cnpjRaw = '';

  if (keyMatch) {
    const key = keyMatch[1];
    const ufCode = key.substring(0, 2);
    const ufName = UF_CODES[ufCode] || 'BR';
    const year = '20' + key.substring(2, 4);
    const month = key.substring(4, 6);
    cnpjRaw = key.substring(6, 20);
    const model = key.substring(20, 22); // 55 = NFe, 65 = NFCe
    const serie = key.substring(22, 25);
    const numberRaw = key.substring(25, 34);

    const formattedCnpj = `${cnpjRaw.substring(0, 2)}.${cnpjRaw.substring(2, 5)}.${cnpjRaw.substring(5, 8)}/${cnpjRaw.substring(8, 12)}-${cnpjRaw.substring(12, 14)}`;
    const nfNumberFormatted = parseInt(numberRaw, 10).toString();

    const modelName = model === '65' ? 'NFC-e' : 'NF-e';
    documentNumber = `${modelName} Nº ${nfNumberFormatted}`;
    partyName = `Empresa CNPJ ${formattedCnpj} (${ufName})`;
    
    // Tenta formatar data aproximada de emissão (Ano e Mês da chave)
    const currentYearMonth = todayStr.substring(0, 7);
    const keyYearMonth = `${year}-${month}`;
    if (keyYearMonth === currentYearMonth) {
      issueDate = todayStr;
    } else {
      issueDate = `${keyYearMonth}-01`;
    }

    notes = `Chave: ${key} (${ufName})`;

    // Consulta gratuita na BrasilAPI (Gratuito, sem chave, dados reais da Receita Federal)
    try {
      const cnpjResp = await fetch(`https://brasilapi.com.br/api/cnpj/v1/${cnpjRaw}`, {
        method: 'GET',
        headers: { 'Accept': 'application/json' },
      });
      if (cnpjResp.ok) {
        const cnpjData = await cnpjResp.json();
        const realName = cnpjData.nome_fantasia || cnpjData.razao_social;
        if (realName) {
          partyName = realName.trim();
          
          // Categorização inteligente por ramo da empresa (CNAE / Razão Social)
          const lowerName = realName.toLowerCase();
          if (lowerName.includes('posto') || lowerName.includes('combustiv') || lowerName.includes('petro')) {
            category = 'Combustível & Lubrificantes';
          } else if (lowerName.includes('raca') || lowerName.includes('nutri') || lowerName.includes('agrovit') || lowerName.includes('agropecuaria')) {
            category = 'Ração & Nutrição';
          } else if (lowerName.includes('farmacia') || lowerName.includes('vet') || lowerName.includes('medicam')) {
            category = 'Medicamentos & Vacinas';
          } else if (lowerName.includes('ferrag') || lowerName.includes('maquin') || lowerName.includes('peca')) {
            category = 'Manutenção & Peças';
          } else if (lowerName.includes('adubo') || lowerName.includes('fertiliz')) {
            category = 'Adubos & Fertilizantes';
          } else if (lowerName.includes('cooperativ') || lowerName.includes('leite')) {
            category = 'Venda de Leite';
          }
        }
      }
    } catch (e) {
      console.warn('Consulta CNPJ na BrasilAPI falhou ou sem internet, usando CNPJ formatado:', e);
    }
  }

  // Tenta extrair valor total da URL SEFAZ
  // Padrão SEFAZ v2.0 em parâmetro p: p=CHAVE|2|TP_AMB|cDest|vNF|vICMS|digVal|...
  const pMatch = input.match(/[?&]p=([^&]+)/i);
  const pString = pMatch ? pMatch[1] : input;
  const pipeParts = pString.split('|');

  if (pipeParts.length >= 5) {
    const rawVal = pipeParts[4];
    if (rawVal) {
      // Pode vir em decimal (123.45) ou float com vírgula
      const parsedFloat = parseFloat(rawVal.replace(',', '.'));
      if (!isNaN(parsedFloat) && parsedFloat > 0) {
        totalAmount = parsedFloat;
      }
    }
  }

  if (totalAmount === 0) {
    // Procura padrões comuns de valor em URLs SEFAZ (vNF=120.00, valor=120.00, v=120.00, total=120.00)
    const valMatch = input.match(/(?:vNF|valor|val|v|total)=([0-9]+(?:[\.,][0-9]{1,2})?)/i);
    if (valMatch) {
      const parsedVal = parseFloat(valMatch[1].replace(',', '.'));
      if (!isNaN(parsedVal) && parsedVal > 0) {
        totalAmount = parsedVal;
      }
    }
  }

  // Se houver valor explícito no texto (ex: R$ 350,00)
  if (totalAmount === 0) {
    const rsMatch = input.match(/R\$\s*([0-9]+(?:[\.,][0-9]{2})?)/i);
    if (rsMatch) {
      const parsedRs = parseFloat(rsMatch[1].replace('.', '').replace(',', '.'));
      if (!isNaN(parsedRs) && parsedRs > 0) {
        totalAmount = parsedRs;
      }
    }
  }

  // Tenta identificar forma de pagamento no texto
  if (input.toLowerCase().includes('pix')) {
    paymentMethod = 'Pix';
  } else if (input.toLowerCase().includes('boleto')) {
    paymentMethod = 'Boleto';
  } else if (input.toLowerCase().includes('cartao') || input.toLowerCase().includes('card') || input.toLowerCase().includes('credito') || input.toLowerCase().includes('debito')) {
    paymentMethod = 'Cartão';
  } else if (input.toLowerCase().includes('dinheiro')) {
    paymentMethod = 'Dinheiro';
  }

  return {
    movementType: 'Saída',
    issueDate,
    paymentDate: issueDate,
    documentNumber,
    partyName,
    category,
    totalAmount: Number(totalAmount.toFixed(2)),
    paymentMethod,
    notes,
    cnpjRaw,
  };
}

