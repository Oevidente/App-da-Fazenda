# Plano 06 — Clima com cidade manual + busca textual

## Regras (valem pra este plano)
- Alterar só o que este plano descreve. Nada de refatorar fora do escopo.
- Texto de interface em pt-BR. Manter o visual atual.
- No fim, rodar `npm run lint` e corrigir erros.

## Parte A — Clima

### Problema
`Weather.tsx` depende só do GPS do aparelho. Negou a permissão, acabou: tela de erro sem saída. O card de clima da Visão Geral tem o mesmo problema e cai num "São Gabriel - RS" fixo.

### Passos
1. Criar `src/lib/weather.ts` com: `searchCity(nome)` usando `https://geocoding-api.open-meteo.com/v1/search?name=<nome>&count=5&language=pt` (devolve nome, estado, lat, lon) e `fetchWeather(lat, lon)` com a consulta que o `Weather.tsx` já usa, mais `relative_humidity_2m` pro uso da Visão Geral.
2. Local escolhido guardado como `{ name, lat, lon }`:
   - localStorage `agro_weather_location` (cache) e, quando o Plano 03 estiver feito, em `settings/farm` no Firestore.
3. Ordem de decisão ao abrir o Clima: local salvo → senão GPS → senão mostrar a busca de cidade.
4. `Weather.tsx`:
   - Campo "Buscar cidade" com lista de resultados clicáveis.
   - Botão **Usar minha localização** (GPS).
   - Se o GPS for negado, mostrar a busca em vez da tela de erro vermelha.
   - Mostrar de onde vem o local ("Local da fazenda" ou "Sua localização").
5. `Overview.tsx`: usar o mesmo local salvo e `fetchWeather`, com a umidade real. Sem local salvo nem GPS, mostrar "Defina o local no Clima" em vez de inventar cidade.
6. `Settings.tsx`: campo "Cidade da propriedade" que escolhe e salva o local (o GPS do celular nem sempre é onde a fazenda fica).

## Parte B — Busca textual

### Passos
1. Mover `normalizeSearchText` de `App.tsx` pra `src/lib/text.ts` e importar nos dois lados.
2. Criar `src/components/SearchInput.tsx` (ícone de lupa, botão limpar, mesmo estilo dos inputs atuais).
3. Aplicar busca (sem acento, sem diferenciar maiúscula) em:
   - **Unidades**: nome, responsável, descrição.
   - **Lavouras**: nome, cultura.
   - **Máquinas**: nome.
   - **Tarefas**: título, responsável.
   - **Estoque**: nome, localização.
   - **Equipe**: nome, cargo.
   - (Animais já recebe no Plano 01; Vendas, Notas e Financeiro já têm.)
4. Estado vazio da busca: "Nada encontrado pra '<texto>'" com botão limpar.

## Pronto quando
- [ ] Nego o GPS e ainda consigo ver o clima digitando a cidade.
- [ ] A Visão Geral usa o mesmo local e a umidade real.
- [ ] Busca funciona nos módulos listados.
- [ ] `npm run lint` sem erros.
