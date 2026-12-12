# Plano 03 — Migrar Tarefas, Estoque, Equipe e Unidades pro Firestore

## Regras (valem pra este plano)
- Alterar só o que este plano descreve. Nada de refatorar fora do escopo.
- Texto de interface em pt-BR. Manter o visual atual.
- Exclusão sempre com `ConfirmModal`.
- No fim, rodar `npm run lint` e corrigir erros.
- Este plano **precisa** alterar `firestore.rules` e `firebase-blueprint.json` (passo 1).

## Objetivo
Hoje Tarefas, Estoque, Equipe **e Unidades** (a auditoria só citou três, mas `Units.tsx` também usa localStorage) gravam só no navegador e não sincronizam entre aparelhos. Mover tudo pro Firestore sem perder o que já foi cadastrado, e aproveitar pra dar **editar** nesses quatro módulos (que ficaram fora do Plano 02).

Bug junto: `Overview.tsx` lê as lavouras de `localStorage 'agro_crops'`, mas `Crops.tsx` grava no Firestore. Por isso "Lavouras Ativas" e o gráfico de lavouras da Visão Geral ficam sempre zerados. Corrigir aqui.

## Passos

### 1. Regras e blueprint
- `firestore.rules`: adicionar blocos `match` pras coleções `tasks`, `inventory`, `team`, `units` e `settings` (mesmo formato dos existentes).
- `firebase-blueprint.json`: adicionar as entidades e as entradas em `firestore`.
- Avisar no fim da resposta que as regras precisam ser publicadas no Firebase pra valer.

### 2. Camada de dados (`src/lib/`)
- Criar `useFirestoreCollection.ts`: hook genérico `useFirestoreCollection<T>(nome, { orderField = 'createdAt', max = 300 })` com `onSnapshot`, devolvendo `{ items, loading, add, update, remove }`.
- `add` grava `createdAt: Date.now()`.
- Erros passam por `handleFirestoreError`.

### 3. Migração única do que já existe no navegador
- Criar `migrateLocal.ts` com `migrateLocalKey(chaveLocal, colecao)`:
  - Só roda se a chave existir no localStorage **e** `agro_migrated_<chave>` não estiver definida.
  - Pra cada item, `setDoc(doc(db, colecao, item.id), item)`. Usar o mesmo `id` deixa a migração segura pra repetir.
  - Ao terminar sem erro: salvar `agro_migrated_<chave> = '1'` e copiar o valor antigo pra `agro_backup_<chave>`. Não apagar o original.
- Chamar no `App.tsx` ao iniciar, pras chaves `agro_tasks`, `agro_inventory`, `agro_team`, `agro_units`.
- Dados de exemplo (`INITIAL_TASKS` em `Tasks.tsx` e em `Machinery.tsx`, `INITIAL_UNITS` em `Units.tsx`) **não** viram dados reais: se a chave não existe no navegador, não migra nada e a lista começa vazia. Remover esses arrays de exemplo.

### 4. Módulos
- `Tasks.tsx`, `Inventory.tsx`, `Team.tsx`, `Units.tsx`: trocar `useState + localStorage` pelo hook.
- Em cada um: **editar** (padrão do Plano 02) e exclusão com `ConfirmModal`. `Tasks.tsx` hoje exclui direto, sem confirmação.
- Em Tarefas, o rótulo "Concluídas hoje" mostra o total de concluídas (não só as de hoje). Trocar pra "Concluídas".
- Em Equipe, `tasksCount` é campo digitado e fica sempre 0. Calcular a partir das tarefas pendentes com `assignedTo` igual ao nome do integrante e parar de gravar o campo.

### 5. Quem lê esses dados
- `App.tsx`: os selos do submenu (Tarefas, Estoque) hoje leem localStorage. Usar uma assinatura única pra tarefas e outra pra estoque, calcular as contagens e passar adiante. Remover os eventos `agro_tasks_changed` e `agro_inventory_changed` e o `localCountsVersion`.
- `Overview.tsx`: tarefas e **lavouras** passam a vir do Firestore (`tasks` e `crops`), sem localStorage.
- `Machinery.tsx` (`scheduleTask`): criar a tarefa com `add` na coleção `tasks` em vez de mexer no localStorage.
- `DailyRatesSection.tsx`: ler e gravar o time na coleção `team`. Ao salvar uma diária, procurar o integrante por `teamMemberId` e, se não achar, por nome. Gravar `teamMemberId` no `financeWorkers`. Ao escolher alguém da equipe no passo 1 da calculadora, guardar o `id`. Isso liga Equipe e Diárias.
- `Settings.tsx` e `src/lib` (nome da fazenda, administrador, área total): guardar em `settings/farm` (um documento) e manter o localStorage só como cache de leitura rápida. O evento `agro_settings_changed` continua existindo.
- Área total: se houver Unidades cadastradas, mostrar a soma das áreas na Visão Geral e usar o valor das Configurações só quando não houver unidade.

### 6. Limpar o botão "Limpar Cache Local"
- `handleConfirmReset` hoje apaga as chaves que acabaram de migrar. Depois do plano, deve limpar só preferências de tela (`verdevane-theme`, `agro_sidebar_expanded`) e as flags `agro_migrated_*`. Ajustar o texto do modal pra isso, sem prometer apagar tarefas/estoque.

## Pronto quando
- [ ] Abro o app em outro aparelho e vejo as mesmas tarefas, estoque, equipe e unidades.
- [ ] O que eu tinha no navegador antes aparece no Firestore (sem duplicar se eu recarregar).
- [ ] Tarefas, Unidades, Estoque e Equipe têm editar e exclusão com confirmação.
- [ ] "Lavouras Ativas" na Visão Geral mostra o número real.
- [ ] Nenhum `localStorage.getItem('agro_tasks' | 'agro_inventory' | 'agro_team' | 'agro_units' | 'agro_crops')` sobrou fora do `migrateLocal.ts`.
- [ ] `npm run lint` sem erros.
