# Plano 02 — Padronizar editar + confirmação de exclusão

## Regras (valem pra este plano)
- Alterar só o que este plano descreve. Nada de refatorar fora do escopo.
- Texto de interface em pt-BR. Manter o visual atual (Tailwind, tema claro/escuro, paleta #00843D / #C7E995 / #FF8C2E).
- Exclusão sempre com `ConfirmModal`.
- No fim, rodar `npm run lint` e corrigir erros.
- Não mexer em `firestore.rules`.

## Escopo
Módulos que **já usam Firestore**: Lavouras, Máquinas (frota e compras), Financeiro (notas e fechamentos de caixa), Vendas, Logística, Agenda (PlanningSection).
**Fora deste plano:** Tarefas, Unidades, Estoque e Equipe. Eles gravam em localStorage e serão reescritos no Plano 03, que já inclui o editar deles. Não mexer neles aqui.
(Animais já foi no Plano 01. Diárias, Logística e Anotações já têm editar.)

## Padrão de edição (seguir em todos)
- Estado `editingId: string | null`.
- O mesmo formulário/modal do cadastro serve pra editar. Ao clicar em **Editar**, preenche os campos; título e botão mudam ("Editar …" / "Salvar alterações").
- Salvar usa `updateDoc`. Cancelar limpa `editingId` e o formulário.
- Botão **Editar** com texto visível, ao lado do **Excluir**.

## Passos por módulo

### Lavouras (`Crops.tsx`)
- Editar ciclo (todos os campos). Além disso, um botão rápido **Avançar fase** que passa o `stage` pro próximo da lista (Preparo de Solo → Plantio → Emergência → Desenvolvimento → Floração → Colheita → Finalizado).
- Manter o campo `status` igual ao `stage` ao salvar (compatibilidade já existente).

### Máquinas (`Machinery.tsx`)
- Editar máquina (nome, status, próxima manutenção). Hoje só dá pra agendar manutenção ou excluir.
- Editar produto/compra (nome, preço, link, status).
- `handleDeleteMachine` e `handleDeletePurchase` hoje excluem direto: passar por `ConfirmModal`.

### Financeiro (`Finance.tsx`)
- Editar nota fiscal (todos os campos do formulário). Ao salvar, atualizar também os campos de compatibilidade: `description`, `value`, `type` (`'Receita'`/`'Despesa'`), `date`.
- **Bloquear edição e exclusão** de notas que tenham `workerPaymentId` (vêm das Diárias). Mostrar texto: "Lançamento gerado pelas Diárias Rurais. Altere pela tela de Diárias."
- Editar fechamento de caixa (data, entradas, saídas, observações; recalcular `balance`).
- Trocar o modal de exclusão inline por `ConfirmModal` (hoje tem um bloco `deleteConfirmModal` copiado). Fazer o mesmo em `DailyRatesSection.tsx`.

### Vendas (`Sales.tsx`)
- Editar comprador (nome, telefone, tipo).
- Campo **Status** editável (Novo Contato / Aguardando / Confirmado). Hoje o status nasce "Novo Contato" e nunca muda.
- Adicionar **Excluir** com confirmação (hoje não existe).

### Logística (`Logistics.tsx`)
- Já edita viagem. Passar por `ConfirmModal` a exclusão de viagem (que apaga o checklist junto; avisar isso na descrição) e a de item do checklist.

### Agenda (`PlanningSection.tsx`)
- `handleDelete` exclui direto: passar por `ConfirmModal`.

## Pronto quando
- [ ] Todos os módulos acima têm editar com o mesmo comportamento.
- [ ] Nenhuma exclusão acontece sem confirmação nesses módulos.
- [ ] Nota vinda de Diária não pode ser editada nem excluída pela tela de Notas Fiscais.
- [ ] `npm run lint` sem erros.
