# Plano 07 — Relatórios operacionais, nome da fazenda e backup

## Regras (valem pra este plano)
- Alterar só o que este plano descreve. Nada de refatorar fora do escopo.
- Texto de interface em pt-BR. Manter o visual atual.
- Operações destrutivas (restaurar backup) com `ConfirmModal`.
- No fim, rodar `npm run lint` e corrigir erros.
- Recomendado rodar depois do Plano 03 (tarefas, estoque e equipe no Firestore).

## Passos

### 1. Nome da fazenda nos relatórios
- `ReportsCenter.tsx` começa com `useState('Fazenda Boa Vista')`. Receber `farmName` por prop (já existe no `App.tsx`) e usar como valor inicial. O campo continua editável só pra aquela exportação.
- `DailyRatesSection.tsx` e o recibo impresso usam "Fazenda Principal" / "App da Fazenda" fixo: trocar pelo nome das Configurações.
- `exportReports.ts`: o fallback `'App da Fazenda - Gestão Agrícola'` fica só se o nome vier vazio.

### 2. Limite de 100 notas
- `App.tsx` e `Finance.tsx` carregam `limit(100)` e o PDF diz que "conterá todos os N registros". Passa de 100 lançamentos e o relatório fica incompleto sem avisar.
- No módulo Relatórios, carregar as notas com `getDocs` (uma vez ao abrir, sem `onSnapshot`), sem limite, e guardar em estado.
- Em `Finance.tsx`, subir o limite pra 500 e mostrar aviso "Exibindo os 500 lançamentos mais recentes" quando atingir.

### 3. Relatórios operacionais
- `ReportsCenter.tsx`: seletor **Tipo de relatório**: Financeiro (atual), Rebanho, Estoque, Tarefas, Lavouras.
- Cada tipo busca seus dados sob demanda (`getDocs`) ao ser selecionado:
  - **Rebanho**: animais (situação, mãe, nascimento), tratamentos em andamento, baixas no período.
  - **Estoque**: itens, quantidade, mínimo, situação (OK / Crítico / Zerado).
  - **Tarefas**: pendentes e concluídas, por categoria e responsável, com atrasadas destacadas.
  - **Lavouras**: ciclo, cultura, área, fase, produtividade prevista.
- `exportReports.ts`: criar `exportTablePDF({ titulo, subtitulo, colunas, linhas })` e `exportTableCSV(...)` genéricos (mesmo cabeçalho da fazenda, rodapé e CSV com BOM e `;` que já existem). Os relatórios novos usam essas duas funções. O financeiro continua como está.
- Pré-visualização das primeiras 15 linhas, como no financeiro.
- Remover do submenu lateral do módulo Relatórios as subseções que só valem pro financeiro quando outro tipo estiver selecionado (ou escondê-las).

### 4. Backup e restauração (`Settings.tsx`)
- **Exportar backup (JSON)**: lê todas as coleções (`animals`, `animalHealthRecords`, `animalAlerts`, `tasks`, `inventory`, `team`, `units`, `crops`, `machines`, `toolPurchases`, `invoices`, `financeWorkers`, `farmRoles`, `cashClosings`, `salesContacts`, `sales`, `logisticsTrips`, `logisticsChecklist`, `notes`, `plans`, `settings`) com `getDocs`, e baixa `backup-fazenda-AAAA-MM-DD.json` com `{ versao, geradoEm, colecoes: { nome: [{id, ...dados}] } }`. Coleção que ainda não existir é ignorada.
- **Restaurar backup**: escolher o JSON, mostrar a contagem por coleção, pedir confirmação, e gravar com `setDoc(..., { merge: true })` usando o `id` original. Nunca apagar nada na restauração.
- Mostrar progresso e resumo ("X documentos restaurados").

### 5. Botão "Limpar Cache Local"
- Texto do modal alinhado com o que ele realmente apaga hoje (ver Plano 03, passo 6). Hoje ele remove a chave `agro_settings_changed`, que nem é gravada, e não remove `agro_farm_name` nem `agro_manager_name`.

## Fora do escopo
Usuários/permissões dependem de login: ver Plano 09.

## Pronto quando
- [ ] Relatórios mostram o nome da fazenda das Configurações.
- [ ] Posso exportar PDF e CSV de Rebanho, Estoque, Tarefas e Lavouras.
- [ ] Relatório financeiro inclui todos os lançamentos, não só 100.
- [ ] Exporto e restauro um backup JSON.
- [ ] `npm run lint` sem erros.
