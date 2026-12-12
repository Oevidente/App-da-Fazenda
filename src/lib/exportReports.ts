import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Invoice } from '../types';

export interface ReportExportOptions {
  includeExpenses: boolean;
  includeIncome: boolean;
  isFullCashBook: boolean; // Livro Caixa Completo
  startDate?: string;
  endDate?: string;
  categoryFilter?: string;
  farmName?: string;
}

export function filterInvoicesForReport(
  invoices: Invoice[],
  options: ReportExportOptions
): Invoice[] {
  let filtered = [...invoices];

  // Filtro por escopo de tipo
  if (options.isFullCashBook) {
    // Inclui tudo
  } else {
    filtered = filtered.filter((inv) => {
      const isIncome = inv.movementType === 'Entrada' || inv.type === 'Receita';
      if (isIncome && options.includeIncome) return true;
      if (!isIncome && options.includeExpenses) return true;
      return false;
    });
  }

  // Filtro por Data Inicial
  if (options.startDate) {
    filtered = filtered.filter((inv) => {
      const dateStr = inv.paymentDate || inv.issueDate || inv.date || '';
      return dateStr >= options.startDate!;
    });
  }

  // Filtro por Data Final
  if (options.endDate) {
    filtered = filtered.filter((inv) => {
      const dateStr = inv.paymentDate || inv.issueDate || inv.date || '';
      return dateStr <= options.endDate!;
    });
  }

  // Filtro por Categoria
  if (options.categoryFilter && options.categoryFilter !== 'todas') {
    filtered = filtered.filter((inv) => inv.category === options.categoryFilter);
  }

  // Ordenação Cronológica (Data Crescente) para o Livro Caixa
  filtered.sort((a, b) => {
    const dateA = a.paymentDate || a.issueDate || a.date || '';
    const dateB = b.paymentDate || b.issueDate || b.date || '';
    return dateA.localeCompare(dateB);
  });

  return filtered;
}

/**
 * Exporta os dados filtrados em formato CSV/Excel otimizado para Contabilidade e Receita Federal.
 */
export function exportToCSV(invoices: Invoice[], options: ReportExportOptions): void {
  const data = filterInvoicesForReport(invoices, options);

  let csvContent = '\uFEFF'; // UTF-8 BOM para acentuação correta no Excel no Brasil
  const sep = ';'; // Separador padrão de CSV para Excel em Português

  // Cabeçalho da Empresa / Fazenda
  const farmTitle = options.farmName?.trim() || 'App da Fazenda - Gestão Agrícola';
  const reportTypeStr = options.isFullCashBook
    ? 'LIVRO CAIXA COMPLETO'
    : `${options.includeIncome ? 'RECEITAS ' : ''}${options.includeExpenses ? 'DESPESAS' : ''}`.trim();

  csvContent += `"${farmTitle}"${sep}"RELATÓRIO CONTÁBIL E FISCAL"${sep}"${reportTypeStr}"\n`;
  csvContent += `"Gerado em:"${sep}"${new Date().toLocaleDateString('pt-BR')} ${new Date().toLocaleTimeString('pt-BR')}"\n`;
  if (options.startDate || options.endDate) {
    csvContent += `"Período:"${sep}"${options.startDate || 'Início'} até ${options.endDate || 'Atual'}"\n`;
  }
  csvContent += '\n';

  // Cabeçalho das Colunas
  const headers = [
    'Data de Pagamento/Recebimento',
    'Data de Emissão',
    'Tipo de Movimentação',
    'Número do Documento (NF-e)',
    'Origem / Destino (Fornecedor/Cliente)',
    'Categoria (Centro de Custo)',
    'Forma de Pagamento',
    'Valor Entrada (R$)',
    'Valor Saída (R$)',
    'Saldo Acumulado (R$)',
    'Observações'
  ];
  csvContent += headers.map((h) => `"${h}"`).join(sep) + '\n';

  // Linhas do Relatório
  let runningBalance = 0;
  let totalIncome = 0;
  let totalExpense = 0;

  data.forEach((inv) => {
    const isIncome = inv.movementType === 'Entrada' || inv.type === 'Receita';
    const amount = Number(inv.totalAmount ?? inv.value ?? 0);

    let inVal = 0;
    let outVal = 0;

    if (isIncome) {
      inVal = amount;
      totalIncome += amount;
      runningBalance += amount;
    } else {
      outVal = amount;
      totalExpense += amount;
      runningBalance -= amount;
    }

    const row = [
      inv.paymentDate || inv.date || '',
      inv.issueDate || inv.paymentDate || '',
      isIncome ? 'Entrada (Receita)' : 'Saída (Despesa)',
      inv.documentNumber || 'N/A',
      (inv.partyName || inv.description || '').replace(/"/g, '""'),
      (inv.category || '').replace(/"/g, '""'),
      inv.paymentMethod || 'Pix',
      inVal > 0 ? inVal.toFixed(2).replace('.', ',') : '0,00',
      outVal > 0 ? outVal.toFixed(2).replace('.', ',') : '0,00',
      runningBalance.toFixed(2).replace('.', ','),
      (inv.notes || '').replace(/"/g, '""')
    ];

    csvContent += row.map((field) => `"${field}"`).join(sep) + '\n';
  });

  // Linha de Totais
  csvContent += '\n';
  csvContent += `"TOTAIS DO PERÍODO"${sep}""${sep}""${sep}""${sep}""${sep}""${sep}""${sep}`;
  csvContent += `"${totalIncome.toFixed(2).replace('.', ',')}"${sep}`;
  csvContent += `"${totalExpense.toFixed(2).replace('.', ',')}"${sep}`;
  csvContent += `"${(totalIncome - totalExpense).toFixed(2).replace('.', ',')}"${sep}""\n`;

  // Baixa o arquivo CSV
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  const fileName = `Livro_Caixa_${options.isFullCashBook ? 'Completo' : 'Filtrado'}_${new Date().toISOString().split('T')[0]}.csv`;
  link.setAttribute('download', fileName);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/**
 * Exporta o Relatório Fiscal / Livro Caixa em PDF formatado para entrega contábil e Receita Federal.
 */
export function exportToPDF(invoices: Invoice[], options: ReportExportOptions): void {
  const data = filterInvoicesForReport(invoices, options);

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const farmTitle = options.farmName?.trim() || 'APP DA FAZENDA - GESTÃO AGRÍCOLA';
  const reportTypeStr = options.isFullCashBook
    ? 'LIVRO CAIXA DO PRODUTOR RURAL (BALANÇO COMPLETO)'
    : `DEMONSTRATIVO FISCAL DE ${options.includeIncome ? 'RECEITAS ' : ''}${options.includeExpenses ? 'E DESPESAS' : ''}`.trim();

  // Cabeçalho Principal
  doc.setFillColor(15, 42, 28); // Verde Escuro Agrícola
  doc.rect(0, 0, 297, 24, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(farmTitle, 14, 11);

  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(reportTypeStr, 14, 18);

  doc.setFontSize(8);
  doc.text(`Emissão: ${new Date().toLocaleDateString('pt-BR')} ${new Date().toLocaleTimeString('pt-BR')}`, 220, 11);
  doc.text(`Doc. Fiscal / Contábil`, 220, 18);

  // Filtros aplicados no topo
  doc.setTextColor(40, 40, 40);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  let filterText = `Período: ${options.startDate || 'Todo o histórico'} até ${options.endDate || 'Atual'}`;
  if (options.categoryFilter && options.categoryFilter !== 'todas') {
    filterText += ` | Categoria: ${options.categoryFilter}`;
  }
  doc.text(filterText, 14, 30);

  // Totais Resumidos
  let totalIncome = 0;
  let totalExpense = 0;
  data.forEach((inv) => {
    const isIncome = inv.movementType === 'Entrada' || inv.type === 'Receita';
    const amount = Number(inv.totalAmount ?? inv.value ?? 0);
    if (isIncome) totalIncome += amount;
    else totalExpense += amount;
  });

  const netBalance = totalIncome - totalExpense;

  // Box de Resumo
  doc.setFillColor(245, 247, 245);
  doc.setDrawColor(200, 215, 205);
  doc.roundedRect(14, 33, 269, 14, 2, 2, 'FD');

  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(34, 120, 70);
  doc.text(`TOTAL ENTRADAS: R$ ${totalIncome.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`, 20, 42);

  doc.setTextColor(190, 40, 40);
  doc.text(`TOTAL SAÍDAS: R$ ${totalExpense.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`, 105, 42);

  doc.setTextColor(netBalance >= 0 ? 34 : 190, netBalance >= 0 ? 120 : 40, netBalance >= 0 ? 70 : 40);
  doc.text(`SALDO LÍQUIDO: R$ ${netBalance.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`, 190, 42);

  // Tabela de Dados
  let runningBalance = 0;
  const tableRows: any[] = [];

  data.forEach((inv) => {
    const isIncome = inv.movementType === 'Entrada' || inv.type === 'Receita';
    const amount = Number(inv.totalAmount ?? inv.value ?? 0);

    let inStr = '-';
    let outStr = '-';

    if (isIncome) {
      runningBalance += amount;
      inStr = `R$ ${amount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`;
    } else {
      runningBalance -= amount;
      outStr = `R$ ${amount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`;
    }

    tableRows.push([
      inv.paymentDate || inv.issueDate || inv.date || '-',
      inv.documentNumber || 'N/A',
      inv.partyName || inv.description || '-',
      inv.category || '-',
      inv.paymentMethod || 'Pix',
      inStr,
      outStr,
      `R$ ${runningBalance.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`
    ]);
  });

  autoTable(doc, {
    startY: 51,
    head: [[
      'Data Pagamento',
      'Nº Nota/Doc',
      'Fornecedor / Cliente',
      'Categoria / C. Custo',
      'Forma Pag.',
      'Entrada (R$)',
      'Saída (R$)',
      'Saldo Acum. (R$)'
    ]],
    body: tableRows,
    theme: 'grid',
    styles: {
      fontSize: 7.5,
      cellPadding: 2,
    },
    headStyles: {
      fillColor: [30, 70, 50],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      halign: 'center',
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 26 },
      1: { halign: 'center', cellWidth: 28 },
      2: { halign: 'left', cellWidth: 65 },
      3: { halign: 'left', cellWidth: 42 },
      4: { halign: 'center', cellWidth: 24 },
      5: { halign: 'right', textColor: [34, 120, 70], cellWidth: 28 },
      6: { halign: 'right', textColor: [180, 40, 40], cellWidth: 28 },
      7: { halign: 'right', fontStyle: 'bold', cellWidth: 28 },
    },
    didDrawPage: (data) => {
      // Rodapé em todas as páginas
      const pageCount = (doc as any).internal.getNumberOfPages();
      doc.setFontSize(7);
      doc.setTextColor(120, 120, 120);
      doc.text(
        `Livro Caixa Agrícola - Documento Gerado em conformidade com as diretrizes da Receita Federal do Brasil | Página ${data.pageNumber} de ${pageCount}`,
        14,
        202
      );
    },
  });

  // Linhas de Assinatura no final da última página
  const finalY = (doc as any).lastAutoTable.finalY + 15;
  if (finalY < 180) {
    doc.setDrawColor(150, 150, 150);
    doc.line(30, finalY + 12, 110, finalY + 12);
    doc.line(180, finalY + 12, 260, finalY + 12);

    doc.setFontSize(8);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(60, 60, 60);
    doc.text('Produtor Rural / Responsável Técnico', 40, finalY + 16);
    doc.text('Contador / Responsável Contábil', 195, finalY + 16);
  }

  // Baixa o arquivo PDF
  doc.save(`Livro_Caixa_${options.isFullCashBook ? 'Completo' : 'Relatorio'}_${new Date().toISOString().split('T')[0]}.pdf`);
}

export interface TableExportOptions {
  titulo: string;
  subtitulo?: string;
  farmName?: string;
  colunas: string[];
  linhas: Array<Array<string | number>>;
  fileName?: string;
}

function slugifyFileName(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'Relatorio';
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  return `"${str.replace(/"/g, '""')}"`;
}

export function exportTableCSV(options: TableExportOptions): void {
  const sep = ';';
  const farmTitle = options.farmName?.trim() || 'App da Fazenda - Gestão Agrícola';
  let csvContent = '\uFEFF';

  csvContent += `${escapeCsvCell(farmTitle)}${sep}${escapeCsvCell(options.titulo)}\n`;
  csvContent += `${escapeCsvCell('Gerado em:')}${sep}${escapeCsvCell(`${new Date().toLocaleDateString('pt-BR')} ${new Date().toLocaleTimeString('pt-BR')}`)}\n`;
  if (options.subtitulo?.trim()) {
    csvContent += `${escapeCsvCell('Resumo:')}${sep}${escapeCsvCell(options.subtitulo.trim())}\n`;
  }
  csvContent += '\n';

  csvContent += options.colunas.map((col) => escapeCsvCell(col)).join(sep) + '\n';

  options.linhas.forEach((row) => {
    csvContent += row.map((cell) => escapeCsvCell(cell)).join(sep) + '\n';
  });

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const today = new Date().toISOString().split('T')[0];
  const fileName = options.fileName || `${slugifyFileName(options.titulo)}_${today}.csv`;
  link.setAttribute('href', url);
  link.setAttribute('download', fileName);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportTablePDF(options: TableExportOptions): void {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const farmTitle = options.farmName?.trim() || 'APP DA FAZENDA - GESTÃO AGRÍCOLA';
  const generatedAt = `${new Date().toLocaleDateString('pt-BR')} ${new Date().toLocaleTimeString('pt-BR')}`;

  // Cabeçalho Principal
  doc.setFillColor(15, 42, 28);
  doc.rect(0, 0, 297, 24, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(farmTitle, 14, 11);

  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(options.titulo, 14, 18);

  doc.setFontSize(8);
  doc.text(`Emissão: ${generatedAt}`, 220, 11);
  doc.text(`Total: ${options.linhas.length} registro(s)`, 220, 18);

  let startY = 30;
  if (options.subtitulo?.trim()) {
    doc.setTextColor(40, 40, 40);
    doc.setFontSize(8.5);
    doc.setFont('helvetica', 'bold');
    doc.text(options.subtitulo.trim(), 14, 30);
    startY = 35;
  }

  autoTable(doc, {
    startY,
    head: [options.colunas],
    body: options.linhas.map((row) => row.map((cell) => String(cell ?? ''))),
    theme: 'grid',
    styles: {
      fontSize: 8,
      cellPadding: 2.5,
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [30, 70, 50],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [246, 249, 247],
    },
    didDrawPage: (data) => {
      const pageCount = (doc as any).internal.getNumberOfPages();
      doc.setFontSize(7);
      doc.setTextColor(120, 120, 120);
      doc.text(
        `${farmTitle} — ${options.titulo} | Página ${data.pageNumber} de ${pageCount}`,
        14,
        202
      );
    },
  });

  const today = new Date().toISOString().split('T')[0];
  const fileName = options.fileName || `${slugifyFileName(options.titulo)}_${today}.pdf`;
  doc.save(fileName);
}

