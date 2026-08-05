# 🌾 App da Fazenda - Gestão Agrícola e Pecuária Integrada

O **App da Fazenda** é uma plataforma completa e inteligente para gestão de propriedades rurais, desenvolvida para simplificar a administração financeira, produtiva, operacional e logística de fazendas e sítios de todos os portes.

---

## 🚀 Propósito do Projeto

O objetivo do sistema é centralizar todas as operações do agronegócio em uma única interface intuitiva, dinâmica e em tempo real. Desde a medição de talhões e monitoramento de safras até o controle de custos com diárias de trabalhadores e manejo sanitário do rebanho, o aplicativo oferece visão estratégica para tomada de decisões no campo.

---

## ✨ Módulos e Funcionalidades

- 📊 **Visão Geral (Dashboard)**: Métricas consolidadas, resumo produtivo, alertas operacionais e indicadores em tempo real.
- 🗺️ **Unidades Rurais**: Mapeamento, cadastro e gestão de áreas, talhões e divisões da propriedade.
- 🌱 **Lavouras & Safras**: Acompanhamento do ciclo produtivo, épocas de plantio, manejo de insumos, colheita e rendimento.
- 🐄 **Animais & Rebanho**: Controle zootécnico completo (vacinação, engorda, nascimentos, pesagem e manejos sanitários).
- 🚜 **Máquinas & Frotas**: Gestão de tratores e implementos, histórico de manutenções, consumo de combustível e custos operacionais.
- 📦 **Estoque & Insumos**: Controle de sementes, fertilizantes, defensivos, rações e ferramentas com alertas de estoque mínimo.
- 💰 **Financeiro & Scanner de NFs**: Controle de caixa, fluxo de contas a pagar/receber, categorias de receita/despesa e leitor inteligente de notas fiscais/comprovantes via IA.
- 👷 **Diárias & Mão de Obra**: Gestão de diárias de trabalhadores rurais, controle de prestadores de serviço, histórico de pagamentos e presenças.
- 📝 **Tarefas & Equipe**: Distribuição de atividades diárias no campo e acompanhamento de status por colaboradores.
- 🌾 **Vendas & Comercialização**: Registro de contratos de venda de safras, animais ou derivados, integrando cotações e histórico de compradores.
- ☀️ **Clima & Meteorologia**: Monitoramento pluviométrico, previsão do tempo local e alertas agrícolas estratégicos.
- 📄 **Central de Relatórios**: Geração e exportação em PDF de balanços financeiros, inventários e relatórios gerenciais.
- 📓 **Diário de Campo / Notas**: Registro de observações técnicas, ocorrências do dia a dia e fotos da propriedade.

---

## 🛠️ Tecnologias Utilizadas

- **Frontend**: [React 19](https://react.dev/), [TypeScript](https://www.typescriptlang.org/), [Vite](https://vitejs.dev/)
- **Estilização & Animações**: [Tailwind CSS](https://tailwindcss.com/), [Motion (Framer Motion)](https://motion.dev/), [Lucide React](https://lucide.dev/) (ícones)
- **Visualização de Dados**: [Recharts](https://recharts.org/) & [D3.js](https://d3js.org/)
- **Inteligência Artificial & Leitura de Documentos**: [@google/genai](https://www.npmjs.com/package/@google/genai) (Google Gemini API) & [jsQR](https://github.com/cozmo/jsQR)
- **Geração de Documentos**: [jsPDF](https://github.com/parallax/jsPDF) & [jsPDF-AutoTable](https://github.com/simonbengtsson/jsPDF-AutoTable)
- **Backend & Banco de Dados**: Node.js (Express), [Firebase Firestore](https://firebase.google.com/)

---

## 💻 Como Executar o Projeto Localmente

### Pré-requisitos

- **Node.js** (versão 18 ou superior)
- **npm** ou **yarn**

### Passo a Passo

1. **Clonar/Abrir o repositório**:
   ```bash
   cd App-da-Fazenda
   ```

2. **Instalar as dependências**:
   ```bash
   npm install
   ```

3. **Configurar as Variáveis de Ambiente**:
   Crie ou edite o arquivo `.env.local` na raiz do projeto e configure suas chaves de API:
   ```env
   GEMINI_API_KEY=sua_chave_gemini_aqui
   ```

4. **Iniciar o ambiente de desenvolvimento**:
   ```bash
   npm run dev
   ```
   O aplicativo estará acessível no navegador pelo endereço indicado no terminal (geralmente `http://localhost:3000` ou similar).

---

## 📜 Licença e Suporte

Projeto desenvolvido para otimização da gestão do agronegócio brasileiro. Para mais informações ou personalizações, consulte as configurações do sistema.
