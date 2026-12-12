# Plano 08 — Formatos, rótulos e destaque do submenu

## Regras (valem pra este plano)
- Alterar só o que este plano descreve. Nada de refatorar fora do escopo.
- Texto de interface em pt-BR. Manter o visual atual.
- No fim, rodar `npm run lint` e corrigir erros.

## Passos

### 1. Formatos (`src/lib/format.ts`, arquivo novo)
- `formatCurrency(valor)`: `Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })`. Negativo sai como `-R$ 900,00`, sempre com o mesmo padrão.
- `formatDate(iso)`: recebe `YYYY-MM-DD` e devolve `dd/mm/aaaa` **quebrando a string**, sem `new Date(iso)`.
- `formatDateTime(timestamp)`.
- **Bug real a corrigir:** `Tasks.tsx` usa `new Date(task.dueDate).toLocaleDateString('pt-BR')`. `new Date('2026-08-10')` é meia-noite UTC e, no Brasil (UTC−3), aparece como dia 09. Mesmo cuidado na comparação de atraso (`new Date(task.dueDate) < new Date()`): comparar `YYYY-MM-DD` com a data local de hoje no mesmo formato.
- Mesma correção em `Crops.tsx` (`startDate`), `Overview.tsx` (prazo das atividades aparece cru) e onde mais houver `new Date(<YYYY-MM-DD>)`.

### 2. Aplicar nos módulos
Trocar `R$ {x.toFixed(2)}` e variações por `formatCurrency` em: `Finance.tsx`, `FinanceDashboard.tsx`, `ReportsCenter.tsx`, `DailyRatesSection.tsx`, `Machinery.tsx`, `Overview.tsx`, `Sales.tsx` (se tiver valores). Mostrar datas cruas (`2026-08-10`) com `formatDate`. No PDF/CSV de `exportReports.ts`, manter o formato do CSV com vírgula decimal e sem símbolo.

### 3. Ações só com ícone
- Todo botão de ação com ícone (editar, excluir, copiar, ver) ganha:
  - texto visível a partir de `sm` (ícone + "Editar"/"Excluir");
  - `title` e `aria-label` sempre.
- Lugares conhecidos: `Tasks.tsx`, `Units.tsx`, `Crops.tsx`, `Team.tsx`, `Inventory.tsx`, `Machinery.tsx`, `Finance.tsx`, `Logistics.tsx`, `PlanningSection.tsx`, `DailyRatesSection.tsx`. Botões que só aparecem no hover em telas grandes (`md:opacity-0 md:group-hover:opacity-100`) ficam sempre visíveis.

### 4. Destaque errado do submenu (Máquinas e Financeiro)
Não deu pra apontar a causa exata só lendo o código. Reproduzir antes de mexer:
- Máquinas: trocar de aba pelas abas internas, pelo submenu e pelas ações ("Nova Máquina", "Novo Produto"); ver se o realce acompanha.
- Financeiro: mesmo teste com as abas, as ações ("Escaneamento Rápido", "Fechar Caixa Hoje") e a troca de módulo.

Causas prováveis a verificar em `App.tsx`:
- `panelItemRefs` nunca é limpo ao trocar de módulo; ids de subseção iguais em módulos diferentes (ex.: `overview`) podem apontar pro elemento do módulo anterior.
- A animação do realce dura 850 ms (`slideFill`), o que dá sensação de atraso. Usar ~250 ms nas subseções (deixar 850 só na troca de módulo, se quiser).
- Fonte única da verdade: o item ativo é sempre `activeSub`; as telas só chamam `onTabChange`, nunca guardam um estado separado que possa divergir.

## Pronto quando
- [ ] Valores em R$ e datas aparecem no mesmo formato em todo o app.
- [ ] Tarefa com vencimento 10/08 aparece como 10/08 (e não 09/08).
- [ ] Todo botão de ação tem texto ou rótulo.
- [ ] O destaque do submenu acompanha a aba em Máquinas e Financeiro sem atraso perceptível.
- [ ] `npm run lint` sem erros.
