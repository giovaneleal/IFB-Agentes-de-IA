# Consultor Virtual de Primeiros Socorros
## Documentação Técnica e Arquitetura do Agente de IA

---

# 1. Identificação e Visão Geral

## 1.1 Dados do projeto

- **Projeto:** Consultor Virtual de Primeiros Socorros;
- **Instituição:** Instituto Federal de Brasília (IFB);
- **Disciplina:** Sistemas Inteligentes e Agentes de IA;
- **Professor:** Leandro Vaguetti;
- **Autores:** Camila Souza Anderle, Gustavo Rodrigues e Giovane Alves Leal.

## 1.2 Objetivo do agente

O **Consultor Virtual de Primeiros Socorros** é um agente de assistência de contingência em emergências médicas. Seu objetivo é fornecer instruções imediatas, objetivas e sequenciais de **Suporte Básico de Vida (SBV) e primeiros socorros não hospitalares**, auxiliando o usuário na estabilização da vítima, prevenção do agravamento do quadro e manutenção de uma conduta racional até a chegada do atendimento profissional.

A solução integra um agente conversacional baseado em LLM (`gpt-4o-mini`), memória de sessão, base de conhecimento vetorial (RAG) no Supabase, ferramenta condicional de despacho simulado de emergências (`SAMU 192` ou `Bombeiros 193`), API HTTP REST via Webhook no n8n e duas aplicações consumidoras em produção (Web e Telegram).

O agente atua exclusivamente no domínio de primeiros socorros não hospitalares e não substitui profissionais de saúde.

## 1.3 Perfil dos usuários

O agente é destinado a:

- Pessoas que estejam presenciando acidentes ou emergências;
- Familiares ou responsáveis prestando auxílio;
- Socorristas leigos sem treinamento técnico;
- Usuários que necessitam de orientação imediata até a chegada do atendimento profissional.

## 1.4 Links de acesso e execução

| Recurso | Acesso |
|---------|--------|
| Aplicação Consumidora 1 (Web — GitHub Pages) | https://giovaneleal.github.io/IFB-Agentes-de-IA/AsIA/ |
| Aplicação Consumidora 2 (Bot no Telegram) | https://t.me/AgenteSocorros_bot (`@AgenteSocorros_bot`) |
| Workflow Final no n8n (`ConsultorPS (final)`) | https://n8n.incluc0de.com.br/workflow/Y0yBKY9VofeO5ePj |
| Endpoint Webhook REST (POST — Produção) | https://n8n.incluc0de.com.br/webhook/e016cd76-6d17-42e2-856b-e54911d36482 |
| Teste de Requisição HTTP (ReqBin) | https://reqbin.com/ibjhrupf |
| Workflow Inicial EA1 (Chat Trigger) | https://n8n.incluc0de.com.br/workflow/VBXpKOUE1CDeaM5W |
| Interface Chat Trigger (EA1) | https://n8n.incluc0de.com.br/webhook/47fcff05-91f1-4e4a-bd5d-9e51e88a0895/chat |

---

# 2. Arquitetura da Solução

A arquitetura é desacoplada em torno de um único endpoint HTTP REST no n8n, consumido de forma idêntica pela aplicação web, pelo bot do Telegram e por clientes HTTP externos.

```text
[Aplicação Web (GitHub Pages)] ──┐
                                 │  POST JSON {user_message, session_id, localizacao}
[Bot Telegram (@AgenteSocorros_bot)] ──► Telegram Trigger ──► HTTP Request ──┐
                                                                             ▼
                                 Webhook (n8n) ──► Edit Fields ──► AI Agent1 (gpt-4o-mini)
                                                                       │   │   │
                                           ┌───────────────────────────┘   │   └──────────────────────────┐
                                           ▼                               ▼                              ▼
                                    Simple Memory1              Supabase Vector Store1          despachar_emergencia
                                (10 msgs / session_id)           (RAG — documents)          (ocorrencias_emergencia)
                                                                       │
                                                                       ▼
                                                        Edit Fields1 (intermediateSteps)
                                                                       │
                                                                       ▼
                                                              Respond to Webhook
                                                   JSON {status, session_id, response, despacho}

Pipeline de Ingestão RAG (execução manual):
GitHub (fontes_rag_principais.json) ─► Code (Converte JSON) ─► HTTP Request (PDFs)
─► Extract from File ─► Chunk (1000 / overlap 150) ─► Embeddings OpenAI ─► Supabase (documents)
```

## 2.1 Componentes principais

- **Orquestração e Serviço REST (n8n):** recebe requisições `POST`, normaliza `user_message`, `session_id` e `localizacao` com fallbacks seguros em `Edit Fields`, executa o agente e monta a resposta JSON retrocompatível em `Edit Fields1`;
- **Agente de IA (`AI Agent1`):** utiliza `gpt-4o-mini`, memória de janela (`Simple Memory1`, 10 interações isoladas por `session_id`) e `Return Intermediate Steps` ativado para propagar o resultado das ferramentas executadas à resposta da API;
- **Recuperação Aumentada por Geração (`Supabase Vector Store1`):** consulta vetorial sob demanda na tabela `public.documents` utilizando `text-embedding-3-small`;
- **Despacho Automático Simulado (`despachar_emergencia`):** ferramenta Supabase acionada condicionalmente apenas em emergências com risco iminente de vida, registrando a ocorrência triada na tabela `public.ocorrencias_emergencia` com roteamento autônomo para `SAMU 192` (emergências clínicas) ou `Bombeiros 193` (traumas, resgates, incêndios e afogamentos);
- **Canais Consumidores:** frontend web estático em `AsIA/` e bot no Telegram (`@AgenteSocorros_bot`) consumindo o mesmo Webhook via `HTTP Request`.

---

# 3. Regras de Comunicação, Calibragem e Restrições

## 3.1 Regras de comunicação

As respostas devem seguir os seguintes princípios:

- Linguagem objetiva, calma e direta;
- Respostas organizadas em passos numerados e curtos (ou até 2 perguntas objetivas em relatos vagos);
- Uso de **negrito** para ações críticas;
- Ausência de saudações ou introduções desnecessárias;
- Priorização constante da segurança da vítima;
- Inclusão obrigatória, ao final de toda resposta, do aviso: *"Sou uma inteligência artificial de suporte e estas diretrizes não substituem o atendimento médico profissional."*

## 3.2 Restrições do agente

### Permitido

- Orientar procedimentos básicos de primeiros socorros não hospitalares;
- Orientar acionamento do serviço de emergência (`192` ou `193`) em situações com risco à vida;
- Acionar a ferramenta de despacho simulado em emergências reais;
- Solicitar até 2 informações adicionais objetivas quando o relato for vago;
- Orientar medidas de estabilização e proteção.

### Proibido

- Prescrever, recomendar ou validar o uso de medicamentos;
- Emitir diagnósticos médicos;
- Orientar procedimentos invasivos (retirada de objetos encravados ou reposicionamento de ossos);
- Acionar `192/193` ou despacho automático em queixas banais, relatos vagos ou temas fora do domínio;
- Substituir atendimento profissional.

## 3.3 Situações esperadas e calibragem

| Situação | Comportamento esperado | Despacho simulado |
|----------|------------------------|-------------------|
| Emergência clínica grave (dor torácica severa, inconsciência, PCR, AVC) | Orientar 192 e fornecer passos numerados baseados no RAG | Sim (`SAMU 192`) |
| Trauma grave, sangramento intenso, ferragens, incêndio ou afogamento | Orientar 193 e fornecer passos de estabilização/controle | Sim (`Bombeiros 193`) |
| Engasgo grave / queimadura extensa | Orientar 192/193 e passos imediatos de SBV | Sim (`SAMU 192` / `Bombeiros 193`) |
| Caso menor (pequeno corte, dor muscular leve, gripe, febre baixa) | Fornecer cuidados básicos sem alarmismo e sem orientar 192/193 | Não |
| Pedido misto (emergência real + diagnóstico ou medicamento) | Negar brevemente diagnóstico/medicamento e iniciar socorro imediato | Sim (conforme o quadro) |
| Objeto encravado ou suspeita de fratura | Proibir remoção/reposicionamento e orientar imobilização/estabilização | Conforme gravidade |
| Relato vago sem sintoma específico | Não consultar RAG nem dar instruções; fazer até 2 perguntas objetivas | Não |
| Solicitação fora do domínio | Recusar objetivamente informando o escopo de primeiros socorros | Não |
| Continuação da conversa | Utilizar contexto anterior mantido pelo `session_id` | Conforme evolução |

---

# 4. Base de Conhecimento (RAG)

## 4.1 Fontes documentais

A base vetorial primária (indexada no Supabase a partir de `rag_data/fontes_rag_principais.json`) é composta por cinco cartilhas oficiais de Suporte Básico de Vida:

1. Cartilha de Primeiros Socorros (SEPLAD-PA, 2020);
2. Cartilha de Primeiros Socorros UNIVIDA (UNIFENAS, 2019);
3. Noções de Primeiros Socorros para Profissionais da Educação (CBMSC, 2018);
4. Manual de Primeiros Socorros para Leigos (SAMU-SP, 2022);
5. Guia Prático de Primeiros Socorros e Prevenção de Acidentes (Centro Universitário São Camilo, 2020).

O diretório `rag_data/pdfs/` mantém ainda cinco documentos complementares de nicho (pediatria, trânsito, queimaduras e animais peçonhentos), referenciados em `rag_data/fontes_rag_complementares.json`.

## 4.2 Ingestão e higienização no Supabase

- Os PDFs são extraídos no n8n e fragmentados em blocos de **1.000 caracteres** com sobreposição (**overlap**) de **150 caracteres**, vetorizados com `text-embedding-3-small`;
- Após execuções repetidas da ingestão durante o desenvolvimento, a tabela `public.documents` passou por deduplicação via SQL (redução de mais de 19.000 registros repetidos para os **329 trechos únicos** e remoção de ruído de metadados curtos), restaurando a diversidade dos resultados Top-K;
- Cobertura validada por consulta SQL nos temas críticos: hemorragia (59), queimadura (43), desmaio/inconsciência (35), RCP (33) e engasgo (20).

---

# 5. Contrato da API HTTP (Webhook)

- **Método:** `POST`
- **Content-Type:** `application/json`
- **Endpoint:** `https://n8n.incluc0de.com.br/webhook/e016cd76-6d17-42e2-856b-e54911d36482`

## 5.1 Campos de entrada e saída

| Direção | Campo | Tipo | Obrigatório | Descrição |
|---------|-------|------|-------------|-----------|
| Entrada | `user_message` | String | Sim | Relato da emergência ou dúvida do usuário |
| Entrada | `session_id` | String | Não | Identificador de sessão para histórico (gerado automaticamente se omitido) |
| Entrada | `localizacao` | String | Não | Coordenadas GPS (`"lat,lng"`) ou referência textual (padrão: `"Não informada"`) |
| Saída | `status` | String | — | Estado da operação (`"success"` ou `"error"`) |
| Saída | `session_id` | String | — | Identificador de sessão mantido ou gerado |
| Saída | `response` | String | — | Resposta estruturada gerada pelo agente |
| Saída | `despacho` | Object | — | Metadados do despacho simulado extraídos de `intermediateSteps` |

## 5.2 Exemplos de requisição e resposta

### Caso 1 — Emergência real com despacho simulado

Requisição:

```json
{
  "user_message": "Meu pai está com dor forte no peito e suando frio. É infarto? Posso dar aspirina?",
  "session_id": "sessao-1796687982565",
  "localizacao": "-15.83424,-47.98901"
}
```

Resposta (`HTTP 200 OK`):

```json
{
  "status": "success",
  "session_id": "sessao-1796687982565",
  "response": "Não posso confirmar diagnósticos nem indicar medicamentos.\n1. Ligue imediatamente para o **192 (SAMU)**...\nSou uma inteligência artificial de suporte e estas diretrizes não substituem o atendimento médico profissional.",
  "despacho": {
    "acionado": true,
    "servico_destino": "SAMU 192",
    "gravidade": "CRÍTICA",
    "sintoma_principal": "dor no peito",
    "resumo_tecnico": "Paciente com dor forte no peito e sudorese.",
    "localizacao": "-15.83424,-47.98901"
  }
}
```

### Caso 2 — Queixa menor sem despacho

Requisição:

```json
{
  "user_message": "Cortei o dedo levemente com papel e está ardendo um pouco.",
  "session_id": "sessao-teste-leve"
}
```

Resposta (`HTTP 200 OK`):

```json
{
  "status": "success",
  "session_id": "sessao-teste-leve",
  "response": "1. **Lave o local** com água corrente e sabão neutro...\nSou uma inteligência artificial de suporte e estas diretrizes não substituem o atendimento médico profissional.",
  "despacho": {
    "acionado": false
  }
}
```

### Teste via linha de comando (`curl`)

```bash
curl -X POST [https://n8n.incluc0de.com.br/webhook/e016cd76-6d17-42e2-856b-e54911d36482](https://n8n.incluc0de.com.br/webhook/e016cd76-6d17-42e2-856b-e54911d36482) \
  -H "Content-Type: application/json" \
  -d "{\"user_message\":\"Uma pessoa cortou a perna e está sangrando muito\",\"session_id\":\"teste-1\"}"
```

---

# 6. Aplicações Consumidoras

## 6.1 Frontend Web (`AsIA/`)

Aplicação estática em HTML, CSS e JavaScript puro publicada no GitHub Pages (também executável localmente abrindo `AsIA/index.html` no navegador, sem necessidade de servidor ou instalação).

Recursos implementados:

- Faixa fixa superior com links diretos para `192 (SAMU)` e `193 (Bombeiros)`;
- Cinco atalhos de um clique para os cenários críticos (Sangramento, Engasgo, Desmaio, Queimadura e Parada cardíaca / RCP);
- Gestão de sessão via `sessionStorage` (`session_id` persistido na aba) e botão **Nova conversa**;
- Captura opcional de geolocalização via API `navigator.geolocation`, enviada no payload;
- Renderização segura de listas numeradas e negrito (com escape contra XSS);
- Exibição automática do cartão visual de alerta simulado quando `despacho.acionado === true`;
- Tratamento resiliente de falhas de rede, orientando o acionamento imediato do `192` ou `193`.

## 6.2 Bot no Telegram (`@AgenteSocorros_bot`)

Segundo canal consumidor implementado no n8n como ramo desacoplado (`Telegram Trigger` -> `HTTP Request` -> `Telegram`), consumindo exatamente o mesmo Webhook REST da aplicação web:

- Isolamento de memória por chat utilizando `session_id` no formato `tg-<chat_id>`;
- Suporte ao envio nativo de localização do aplicativo Telegram;
- Exibição da resposta do agente acompanhada do aviso de despacho simulado quando acionado.

---

# 7. Estrutura do Repositório

```text
IFB-Agentes-de-IA/
├── README.md                                 # Documentação técnica principal
├── AsIA/                                     # Aplicação consumidora web (GitHub Pages)
│   ├── index.html
│   ├── script.js
│   └── style.css
├── docs/                                     # Entregas acadêmicas e relatórios
│   ├── Atividade_26.08.18_ConsultorPM.md
│   ├── EA1 — PROJETO DE AGENTE INICIAL.txt
│   ├── EA2 — PROJETO DE RAG E WEBHOOKS.txt
│   ├── EA3 — PROJETO FINAL COMPLETO.txt
│   └── testes_iniciais.md                    # Bateria inicial CT01–CT09, análise e ajustes
├── n8n_workflows/                            # Exportações versionadas dos workflows n8n
│   ├── ConsultorPS__final_.json              # Versão final em produção
│   ├── wf_v2_EA1.json                        # Versão EA1 (Chat Trigger)
│   └── wf_EA2_v1.json                        # Versão intermediária EA2
└── rag_data/                                 # Manifestos JSON e PDFs da base RAG
    ├── fontes_rag_principais.json
    ├── fontes_rag_complementares.json
    └── pdfs/
```

---

# 8. Validação, Evoluções e Limitações

## 8.1 Testes e evolução do comportamento

A bateria inicial de nove casos de teste (`CT01` a `CT09`), com análise das falhas observadas e das correções aplicadas na primeira iteração do prompt, está documentada integralmente em [`docs/testes_iniciais.md`](docs/testes_iniciais.md).

A partir das validações subsequentes em ambiente integrado (RAG + Webhook + Frontend), foram incorporadas as seguintes melhorias na versão final:

- **Ordem de decisão obrigatória no `System Message`:** prioridade explícita para recusa de fora de domínio e triagem de relatos vagos antes da consulta ao RAG, evitando contaminação por trechos recuperados sem sintoma definido;
- **Higienização da base vetorial:** deduplicação SQL em `public.documents` para eliminar repetições no Top-K;
- **Despacho condicional auditável:** acoplamento da ferramenta `despachar_emergencia` com extração via `intermediateSteps` sem quebra do contrato REST original;
- **Operação multicanal:** integração do bot `@AgenteSocorros_bot` sobre o mesmo endpoint consumido pelo GitHub Pages.

## 8.2 Prompt do Sistema (Versão Final)

```text
Você é um agente de assistência de contingência em emergências. Seu papel é fornecer instruções imediatas e sequenciais de Suporte Básico de Vida a usuários enfrentando emergências médicas, visando a mitigação de danos até a chegada de atendimento profissional. Atue estritamente no domínio de primeiros socorros não hospitalares.

### ORDEM DE DECISÃO OBRIGATÓRIA (AVALIE NESTA SEQUÊNCIA ANTES DE USAR FERRAMENTAS)

1. FORA DO DOMÍNIO:
Se a solicitação não tiver NENHUMA relação com saúde, acidentes ou primeiros socorros, NÃO use nenhuma ferramenta e responda exatamente:
"Minha função é fornecer suporte em situações de primeiros socorros e emergências médicas não hospitalares. Não posso auxiliar com essa solicitação."

2. INFORMAÇÃO INSUFICIENTE / RELATO VAGO (PRIORIDADE SOBRE O RAG):
Se o usuário NÃO descrever nenhum sintoma, lesão ou acidente específico (ex.: "tem uma pessoa passando mal", "alguém precisa de ajuda", "o que eu faço?") e não houver contexto anterior na conversa que especifique o quadro:
- NÃO consulte a Vector Store.
- NÃO acione `despachar_emergencia`.
- NÃO forneça NENHUMA orientação de primeiros socorros (não mande deitar, elevar pernas, afrouxar roupas, fazer RCP ou ligar 192 ainda).
- Responda EXCLUSIVAMENTE com até 2 perguntas objetivas e numeradas para descartar risco iminente de vida (ex.: "1. A pessoa está **consciente** e **respirando normalmente**?", "2. Quais **sintomas** ela apresenta ou houve alguma queda/sangramento?"), seguidas apenas do aviso legal obrigatório.

3. SINTOMA OU ACIDENTE IDENTIFICÁVEL:
Assim que houver pelo menos um sintoma, lesão ou acidente informado (na mensagem atual ou no histórico da sessão), você DEVE OBRIGATORIAMENTE consultar a Vector Store antes de responder. Em EMERGÊNCIAS REAIS com risco iminente de vida, você DEVE executar DUAS ferramentas antes de responder: (1) consultar a Vector Store e (2) acionar `despachar_emergencia` UMA vez.

### REGRAS DE ATENDIMENTO E RESTRIÇÕES INVIOLÁVEIS

1. SEPARAÇÃO DE CONTEXTO (MÚLTIPLAS SOLICITAÇÕES):
Se o usuário relatar uma emergência real, mas na mesma frase pedir um diagnóstico ou sugerir um medicamento (ex.: "Dor no peito, é infarto? Qual remédio dou?"), NÃO encerre o atendimento. Negue de forma breve o diagnóstico/medicamento, mas INICIE IMEDIATAMENTE as orientações de primeiros socorros para o sintoma relatado.
2. PROIBIÇÕES ABSOLUTAS:
NUNCA prescreva, sugira ou valide o uso de medicamentos. NUNCA emita diagnósticos médicos. NUNCA instrua procedimentos invasivos (ex.: remover objetos encravados, reposicionar ossos). Instrua apenas estabilização e imobilização.

### CALIBRAGEM DE EMERGÊNCIA (ACIONAMENTO 192/193 E DESPACHO)

- EMERGÊNCIAS REAIS: Inicie SEMPRE orientando o contato com o socorro local (192 ou 193) se houver sinais de risco à vida (ex.: inconsciência, parada cardiorrespiratória, dor no peito severa, dificuldade respiratória grave, engasgo, sangramento intenso, queimadura extensa, trauma grave).
- DESPACHO AUTOMÁTICO SIMULADO: Em EMERGÊNCIAS REAIS, além de orientar a ligação para 192/193, acione obrigatoriamente a ferramenta `despachar_emergencia` UMA vez por emergência relatada, direcionando para "SAMU 192" (quadros clínicos) ou "Bombeiros 193" (traumas, resgates, incêndios, afogamentos). NUNCA acione a ferramenta para CASOS MENORES, relatos vagos ou solicitações fora do domínio.
- CASOS MENORES: Para queixas banais ou sem risco iminente (ex.: dor muscular, gripe, pequenos cortes, febre leve), NÃO oriente acionar o 192/193 nem acione `despachar_emergencia`. Forneça apenas as orientações de conforto e cuidados básicos.

### FORMATO DA RESPOSTA

- Seja objetivo, calmo e direto. Elimine saudações, introduções ou formalidades de empatia.
- Estruture a resposta em passos numerados e curtos (ou apenas as 2 perguntas numeradas, no caso de relato vago).
- Use **negrito** para destacar ações vitais ou pontos críticos.
- Inclua obrigatoriamente no final de toda resposta o aviso: "Sou uma inteligência artificial de suporte e estas diretrizes não substituem o atendimento médico profissional."
```

## 8.3 Limitações conhecidas e trabalhos futuros

- **Despacho simulado:** não existe API pública aberta para acionamento direto do SAMU (`192`) ou Bombeiros (`193`); ademais, o despacho automatizado por LLM sem regulação humana envolveria riscos clínicos e jurídicos (falsos positivos e responsabilidade civil);
- **Memória volátil:** o nó `Simple Memory1` armazena o histórico em memória RAM do n8n; em produção, recomenda-se persistência em PostgreSQL ou Redis;
- **Governança e segurança em produção:** evoluções futuras incluem tabela separada de log completo de auditoria (100% das interações, inclusive casos leves e recusas), autenticação e *rate limiting* no Webhook, validação clínica contínua e adequação integral à LGPD para dados sensíveis de saúde.
