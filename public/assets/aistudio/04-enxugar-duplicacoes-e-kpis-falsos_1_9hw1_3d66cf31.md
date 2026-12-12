# Plano 04 — Enxugar duplicações e tirar indicadores falsos

## Regras (valem pra este plano)
- Alterar só o que este plano descreve. Nada de refatorar fora do escopo.
- Texto de interface em pt-BR. Manter o visual atual.
- No fim, rodar `npm run lint` e corrigir erros.
- Antes de remover qualquer dependência ou arquivo, confirmar com busca (`grep`) que não é importado em lugar nenhum.

## Decisões deste plano (se quiser mudar, avisar antes de executar)
- Controles **dentro da tela** ficam. O submenu lateral fica só pra navegação entre abas reais.
- Livro-caixa: **um** lugar pra Relatórios (o módulo "Relatórios"). O Dashboard financeiro continua, porque é de indicadores, não de lançamentos.
- Agenda fica só em Tarefas.

## Passos

### 1. Submenu lateral (`App.tsx`)
- Manter subseções só onde elas trocam de aba/visão de verdade: **Financeiro** (Dashboard, Notas Fiscais, Diárias, Fechamento), **Máquinas** (Frota, Ferramentas), **Anotações** (Notas, Mapa) e **Relatórios** (Completo, Receitas, Despesas).
- Remover as subseções que só repetem filtros já presentes na tela: **Tarefas** (urgente e por categoria), **Estoque** (por categoria) e **Animais** (visão geral/formulários).
- Remover o painel "Ações do módulo" quando a ação já tem botão na própria tela. Manter só ações que levam a outro módulo ou abrem um fluxo que não tem botão visível.
- Remover o aviso "Este módulo possui tela única, sem subseções internas" dos 8 módulos que o mostram. Nesses, o painel lateral mostra só o nome do módulo e a busca.
- Ajustar `Tasks`, `Inventory` e `Animals` pra não dependerem mais de `activeSubOverride`/`onSubChange` (remover as props e os efeitos que sobrarem).

### 2. Livro-caixa em três telas
- Em `Finance.tsx`, remover a aba **Central de Relatórios** (renderiza `ReportsCenter`). Remover também do submenu e do tipo `activeTabOverride`.
- O módulo "Relatórios" fica como único lugar de exportação. Colocar um link "Ir para Relatórios" no Dashboard financeiro.

### 3. Agenda repetida
- Remover `<PlanningSection />` do rodapé de Animais, Vendas e Logística.
- Montar uma vez em **Tarefas**, numa seção "Agenda", com `moduleName="tasks"`. Os planos antigos salvos em outros módulos continuam no Firestore; não apagar.

### 4. Indicadores falsos (trocar por dado real ou remover)
- `Overview.tsx`:
  - Cards "Produtividade Soja 62 sc/ha", "Milho 118 sc/ha", "Taxa de Lotação 2,8 UA/ha", "Conversão Alimentar 6,2 kg/kg" e os textos "+5,2%", "+3,1%", "+2,3%", "-1,2%": remover a seção inteira "Indicadores de Produtividade". Se quiser manter a soja/milho, usar a média de `expectedYield` das lavouras da cultura, sem percentual de comparação.
  - "+8,3% vs anterior" e "+5,7% vs anterior" no card Financeiro: remover, ou calcular com `calculatePeriodComparison` de `src/lib/financialCalculations.ts`.
  - O gráfico de linhas do card Financeiro usa curvas SVG fixas. Desenhar a partir de `monthlyFinancials`.
  - `monthlyFinancials` só cobre jan–mai (`monthIdx < 5`). Mudar pra últimos 6 meses a partir de hoje, com rótulos gerados.
  - Umidade do clima fixa em 64: usar `relative_humidity_2m` da API.
  - "Ver todos os alertas" leva pra Estoque: apontar pro destino certo (Animais) e incluir itens abaixo do mínimo do estoque na lista de alertas.
- `Crops.tsx`: remover "+2.5% vs ano anterior", "+1 nova lavoura", "Nível Excelente" e o card "Semiciclo Produtivo / Acompanhado / Tecnologia VerdeVale". Trocar o último por "Lavouras finalizadas" (contagem real).
- `Inventory.tsx`: card "Recomposição de Estoque: Recomendada" é fixo. Trocar por "Itens zerados" (quantidade 0).
- Procurar no projeto o texto "Saúde Financeira" / "Excelente" (a auditoria viu com saldo −R$ 900) e fazer o rótulo depender do saldo real (positivo, zerado, negativo) ou remover.

### 5. Ferramentas & Compras x Estoque
- Em `Machinery.tsx`, a aba "Ferramentas & Compras" é lista de desejo com preço, não estoque. Renomear pra "Lista de Compras" e adicionar o botão **Marcar como comprado → enviar pro Estoque** (cria item no Estoque com quantidade 1 e remove da lista após confirmação). Isso depende do Plano 03 estar feito (Estoque no Firestore). Se o 03 ainda não foi feito, só renomear.

### 6. Lixo na raiz do projeto
Apagar: `fix_fonts.py`, `fix_hover.py`, `fix_settings.py`, `fix_styles.py`, `fix_styles2.py`, `fix_styles3.py`, `fix_tailwind_dark.py`, `find_hovers.py`, `output.txt`, `revert.sh`.
(`revert.sh` roda `git checkout .` e descarta tudo que não foi commitado: apagar de vez.)
- Verificar com busca se `recharts`, `@google/genai`, `motion` e `dotenv` são usados. Os não usados saem do `package.json`. Não remover `express`/`tsx` sem checar `server.ts`.
- `README.md`: ajustar a parte que diz que o leitor de notas usa IA/Gemini. Hoje ele é local (jsQR + BrasilAPI).

## Pronto quando
- [ ] Nenhum número de indicador aparece sem vir de dado cadastrado.
- [ ] Livro-caixa tem um só lugar de exportação.
- [ ] Agenda aparece só em Tarefas.
- [ ] Submenu lateral não repete filtros que já estão na tela.
- [ ] Raiz do projeto sem os scripts e arquivos soltos.
- [ ] `npm run lint` e `npm run build` passam.
