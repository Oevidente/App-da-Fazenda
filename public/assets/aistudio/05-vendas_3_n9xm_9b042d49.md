# Plano 05 — Vendas & Clientes

## Regras (valem pra este plano)
- Alterar só o que este plano descreve. Nada de refatorar fora do escopo.
- Texto de interface em pt-BR. Manter o visual atual.
- Exclusão sempre com `ConfirmModal`.
- No fim, rodar `npm run lint` e corrigir erros.
- Este plano altera `firestore.rules` e `firebase-blueprint.json` (nova coleção `sales`).

## DECISÃO PENDENTE (André escolhe antes de rodar)
- **Opção A (padrão deste arquivo):** o módulo passa a registrar vendas de verdade.
- **Opção B:** renomear pra "Contatos" e parar por aí. Se for B, executar só o item "Contatos" do passo 4 e o passo 5.

## Objetivo (Opção A)
Hoje "Vendas & Clientes" é só agenda de compradores. Passar a registrar vendas, ligadas ao comprador e ao Financeiro.

## Passos

### 1. Coleção `sales`
Campos: `date` (YYYY-MM-DD), `buyerId?`, `buyerName`, `product` ('Soja' | 'Milho' | 'Algodão' | 'Leite' | 'Gado' | 'Outro'), `description`, `quantity`, `unit` ('sc' | 'kg' | 'ton' | 'L' | 'cab'), `unitPrice`, `total` (quantidade × preço), `paymentMethod`, `status` ('Pendente' | 'Recebido'), `receivedDate?`, `invoiceId?`, `createdAt`.
Adicionar em `firestore.rules` e `firebase-blueprint.json`.

### 2. Tela com duas abas
- **Vendas**: lista (mais recentes primeiro), formulário de nova venda (comprador escolhido da lista de contatos ou digitado), editar e excluir com confirmação.
- **Compradores**: a tela atual (com editar/status/excluir do Plano 02).
- Topo com resumo do mês: total vendido, total a receber (Pendente), quantidade de vendas. Calcular dos dados, sem número fixo.

### 3. Ligação com o Financeiro
- Ao marcar a venda como **Recebido**: criar em `invoices` uma Entrada (`movementType: 'Entrada'`, categoria por produto: Leite → 'Venda de Leite', Gado → 'Venda de Gado', Soja/Milho/Algodão → 'Venda de Grãos', senão 'Outras Entradas/Saídas'), `partyName` = comprador, `totalAmount` = total, datas = `receivedDate`, mais os campos de compatibilidade (`description`, `value`, `type: 'Receita'`, `date`, `createdAt`). Guardar o id em `invoiceId`.
- Voltar pra **Pendente**: apagar a nota ligada (com confirmação).
- Excluir venda recebida: avisar que a entrada do Financeiro também será apagada.
- Venda de animal feita pela baixa (Plano 01) já cria a entrada direto; não duplicar aqui.

### 4. Contatos
- "Último contato" hoje é o texto fixo "Agora". Gravar `lastContactAt` (timestamp) e mostrar relativo ("hoje", "há 3 dias").
- Botão **Zap** abre `https://wa.me/55<somente dígitos>` (adicionar 55 se faltar). Botão **Ligar** usa `tel:`. Hoje os dois não fazem nada.
- Ao clicar em Zap ou Ligar, atualizar `lastContactAt`.

### 5. Textos
- Subtítulo "Gestão de contatos e escoamento da safra de melancia" fala de melancia: trocar pra texto neutro ("Compradores e vendas da propriedade").
- Telefone do formulário com placeholder `(88) 99999-0000`: manter só como exemplo.

## Pronto quando
- [ ] Consigo registrar, editar e excluir uma venda.
- [ ] Marcar como Recebido gera a entrada no Financeiro; desmarcar apaga.
- [ ] Resumo do mês bate com as vendas cadastradas.
- [ ] Zap e Ligar funcionam.
- [ ] `npm run lint` sem erros.
