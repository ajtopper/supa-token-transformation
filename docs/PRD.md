# PRD — Supa Token Transformation (Foundry VTT v14)

**Status:** Aprovado para Implementação  
**Versão Alvo:** `1.0.0`  
**Plataforma:** Foundry VTT v14 (`minimum: "14"`, `verified: "14"`)  
**Glossário Canônico:** [GLOSSARY.md](../GLOSSARY.md)

---

## 1. Visão Geral & Problema

Durante sessões de RPG no Foundry VTT, GMs frequentemente criam chefões, vilões ou NPCs marcantes que possuem múltiplas fases ou transformações ao longo de um combate (por exemplo, um vilão que entra em fúria dracônica, desperta uma forma demoníaca ou escala para uma forma apocalíptica quando perde vida — inclusive como ferramenta de improviso para ajustar o ritmo da luta).

Hoje, executar uma transformação em tempo real no Foundry exige manipular manualmente imagens de token, retrato do Actor, nome, tamanho, efeitos ativos na ficha, animações e áudio — algo lento, propenso a erros e impossível de improvisar com agilidade no meio do combate.

O **Supa Token Transformation** resolve isso oferecendo um fluxo de preparação rápida (ou improviso imediato) integrado ao **Scene Controls**, permitindo configurar `Transformation Profile`s com múltiplos `Stage`s (3 por padrão, até 10) e ativá-los ou revertê-los ao `Base State` em **1 clique** (via janela gerenciadora, **Token HUD** ou **Macros**), acompanhados de `Transition Choreography` audiovisual e movimento opcional de câmera.

---

## 2. Objetivos & Princípios da v1

1. **Disparo em 1 Clique em Combate:** Ativar qualquer `Stage` ou reverter ao `Base State` sem modais de confirmação e sem quebrar o ritmo da sessão.
2. **Preparação e Improviso Sem Atrito:** Pesquisar qualquer `Actor` do mundo diretamente pelo botão no **Scene Controls**, criar um `Transformation Profile` pré-populado com 3 `Stage`s e personalizar apenas o necessário (campos em branco herdam o `Base State`).
3. **Reversão Limpa e Segura:** Preservar sempre o `Base State` (aparência, nome e efeitos originais), garantindo retorno exato de qualquer `Stage` tanto para tokens não-linkados quanto para tokens linkados.
4. **System-Agnostic:** Funcionar em qualquer sistema de RPG do Foundry v14 (D&D 5e, Tormenta20, PF2e, Daggerheart, etc.) usando `ActiveEffect`s nativos com autocomplete dinâmico do schema do `Actor`.
5. **Impacto Audiovisual Opcional e Seguro:** Orquestrar animações em camada (`aboveTokens`/`belowTokens`), áudio e zoom lento de câmera via `Sequencer` e `socketlib`, degradando graciosamente caso alguma mídia ou dependência falhe.

---

## 3. Público-Alvo, Permissões e Escopo de Sistemas

- **Usuário Primário (v1):** Exclusivamente o **GM** (criação, edição, ativação, reversão, exportação e geração de macros).
- **Jogadores (v1):** Não possuem controles de criação/disparo; apenas assistem às mudanças no canvas, efeitos do `Sequencer`, áudio e coreografia de câmera sincronizada.
- **Sistemas Suportados:** Qualquer sistema compatível com Foundry VTT v14 (arquitetura 100% system-agnostic).

---

## 4. Escopo v1 vs. Fora de Escopo

### Dentro do Escopo (v1)
- Botão GM-only no **Scene Controls** (`tokens`) abrindo o Gerenciador Inteligente (`ApplicationV2`).
- Múltiplos `Transformation Profile`s por `Actor`, cada um com `1` a `10` `Stage`s independentes (3 por padrão).
- Alterações visuais (`texture.src`, `img`, `width`/`height`/`scale`, Dynamic Token Ring), regras de nome (`Manter`, `Substituir`, `Prefixo/Sufixo`), bônus de ficha (`ActiveEffect#system.changes` + efeitos vinculados + ação pontual de Recurso/HP + gancho opcional de `Macro`).
- Comportamento distinto e seguro para `actorLink: false` (por instância de `TokenDocument`) e `actorLink: true` (World `Actor` + tokens linkados da cena atual).
- Disparo em 1 clique na janela principal, no **Token HUD** (opcional), atalho no cabeçalho da ficha do `Actor` (opcional), **Compêndio LevelDB** de macros genéricas e geração em 1 clique / automática de Macros do Mundo.
- `Transition Choreography` via `Sequencer` + `socketlib`: burst de transição (com `swapDelayMs`), aura persistente, SFX + áudio ambiente em loop, e animação de câmera opt-in por `Stage`.
- Exportação/Importação JSON de `Transformation Profile`s, cópia de perfil para outro `Actor` e versionamento de flags (`schemaVersion: 1`).
- Localização completa em **Inglês (`en`)** e **Português do Brasil (`pt-BR`)**.

### Fora de Escopo (v1)
- Gatilhos automáticos baseados em % de HP, turno de combate ou condições de status (ativação exclusivamente manual na v1).
- Interface ou permissão de criação/ativação para jogadores (ex.: Wild Shape autônomo).
- Construtores de bônus específicos por ficha/sistema além de `ActiveEffect`s e paths de dados genéricos.
- Editor procedural de shaders WebGL ou presets de Token Magic FX (efeitos visuais usam ativos de mídia via `Sequencer`).

---

## 5. Requisitos Funcionais

### RF-01 — Gerenciador no Scene Controls & Busca de Actors
- Um botão exclusivo para GM em `controls.tokens.tools` abre o `TransformationManagerApp` (`ApplicationV2`, layout validado **Variant A**).
- **Abertura sensível ao contexto:**
  - Com Token selecionado no canvas: abre pré-focado no `Actor` correspondente, exibindo na faixa superior os botões de disparo em 1 clique para aquele Token.
  - Sem Token selecionado: exibe a barra lateral esquerda com busca textual instantânea por nome, filtros (`Todos` / `Com Perfis`) e metadados (pasta, contagem de perfis e badge de `Active Stage`).
- **Múltiplos Perfis & Stages:**
  - Um `Actor` pode possuir múltiplos `Transformation Profile`s (ex.: `"Ascensão Abissal"`, `"Forma Espectral"`), com no máximo 1 `Active Stage` ativo por vez.
  - Ao criar um `Transformation Profile`, são inicializados `defaultStageCount` Stages (padrão `3`), com botões para adicionar até `10`, duplicar, reordenar e remover Stages.

### RF-02 — Payload Visual e Regras de Nome por Stage
- Todos os campos de um `Stage` são opcionais; campos vazios preservam o `Base State`.
- **Visuais:**
  - Principais: Imagem do Token (`TokenDocument#texture.src`) e Avatar/Retrato do Actor (`Actor#img`), via `FilePicker`.
  - Avançados (opcionais): Dimensões no grid (`width`, `height`), escala (`scaleX`/`scaleY`) e Dynamic Token Ring (`ring.enabled`, cores, efeitos, `subject.texture`, `subject.scale`).
- **Regras de Nome:**
  - Modo por Stage: `Manter Base State` | `Substituir Nome Completo` | `Prefixo / Sufixo` (aplicado sobre o nome do `Base State`).
  - Aplica-se ao nameplate do `TokenDocument` por padrão, com checkbox opcional `"Também renomear o Actor"`.

### RF-03 — Bônus na Ficha (System-Agnostic) & Ações de Transição
- **Active Effects Gerenciados:** Lista de regras (`key`, `mode`, `value`, `priority`) gravadas em `ActiveEffect#system.changes` (Foundry v14 Active Effects V2). O campo `key` oferece autocomplete/seletor dinâmico extraído do schema `system` real do `Actor` alvo.
- **Active Effects Vinculados:** Seletor para ativar/desativar `ActiveEffect`s já existentes no `Actor` enquanto estiver naquele `Stage` (restaurando o estado `disabled` do `Base State` ao reverter).
- **Ação Opcional de Recurso/HP:** Ação pontual executada na entrada do `Stage` (ex.: restaurar `value` para `max` ou somar delta numérico em um path como HP), não revertida automaticamente ao sair do Stage (enquanto bônus de máximo via Active Effect revertem naturalmente).
- **Gancho Opcional de Macro:** Referência a uma `Macro` existente executada ao entrar no `Stage`.

### RF-04 — Semântica de Progressão & Tokens Linkados vs. Não-Linkados
- **Snapshots Independentes:** Cada `Stage` substitui integralmente o `Stage` anterior sobre o `Base State` capturado, permitindo pular direto para qualquer `Stage`, avançar, retroceder ou reverter ao `Base State` sem acúmulo indesejado.
- **Unlinked (`actorLink: false`):** Altera apenas o `TokenDocument` selecionado e seu `Actor` sintético (`delta`), gravando `Base State` e `Active Stage` nas flags do `TokenDocument`. Múltiplas cópias do mesmo `Actor` em cena transformam de forma independente.
- **Linked (`actorLink: true`):** Altera o World `Actor` e sincroniza o visual de todos os tokens linkados daquele `Actor` na cena atual (`Base State` e `Active Stage` salvos nas flags do World `Actor`), executando a `Transition Choreography` apenas no token acionado.

### RF-05 — Superfícies de Disparo em 1 Clique (UX Variant A)
- **Faixa Superior de Combate (Janela Principal):** Seletor de Perfil, botões `[Base] [1] [2] [3]...` e `▶ Próximo Stage`, sem modais de confirmação.
- **Botão no Token HUD (configurável, ativo por padrão):** Ao clicar com o botão direito em um Token cujo `Actor` tenha ao menos 1 `Transformation Profile`, exibe um ícone abrindo um mini-popover de 1 clique (`Base` / `Stage 1..N`).
- **Atalho na Ficha do Actor (configurável, ativo por padrão):** Botão discreto `"Transformations"` no cabeçalho da ficha do `Actor` abrindo o gerenciador já focado nele.

### RF-06 — Macros & Compêndio
- **Compêndio do Módulo (`packs/transformation-macros`):** Pacote LevelDB contendo macros utilitárias genéricas prontas para uso em tokens selecionados (`Próximo Stage`, `Stage Anterior`, `Reverter Base State`, `Seletor de Stage`, `Ativar Stage N`).
- **Geração de Macros Específicas:** Botão em 1 clique no Perfil (e opção nas configurações para auto-geração) que cria Macros em uma `Folder` dedicada do diretório de Macros do Mundo (`Supa Token Transformations/<Actor>`), podendo gerar:
  - 1 Macro inteligente do Perfil (avançar/escolher Stage), ou
  - Conjunto de Macros individuais por `Stage` (`Stage 1..N` + `Reverter Base`).
- **Resolução de Alvo & Sincronização:** Ao clicar na hotbar, a Macro atua nos tokens selecionados do `Actor`, ou resolve automaticamente se houver um único token (ou token linkado) na cena atual. As Macros chamam a API pública por IDs estáveis (`actorUuid`, `profileId`, `stageIndex`), sincronizam `name`/`img` ao editar o Perfil e oferecem limpeza vinculada ao excluir Stages/Perfis.

### RF-07 — `Transition Choreography` (Animação, Áudio e Câmera)
- **Animações Visuais (`Sequencer 4.x`):**
  - Suporta opcionalmente por `Stage`: **Burst de Transição** (one-shot com `swapDelayMs` configurável para trocar a arte do token no auge da explosão) e/ou **Aura Persistente** (`.persist()` ativa até sair do `Stage` ou reverter).
  - Configuração de camada (`Acima do Token` / `Abaixo do Token` + opção `.aboveLighting()`) e multiplicador de escala relativo ao token (`considerTokenScale: true`).
  - **Orientação de Formato:** A UI recomenda **`.webm` (VP8/VP9 com alpha)** e exibe um aviso não-bloqueante quando `.gif` ou `.webp` são escolhidos, alertando sobre a limitação do pipeline PIXI nativo do Foundry (renderização estática do frame 0 sem módulos extras de animação).
- **Áudio:**
  - SFX de transição (one-shot) com volume (`0.0–1.0`) e delay opcionais + opção de áudio ambiente em loop (`.persist()`), transmitido para os clientes da cena.
- **Coreografia de Câmera (`socketlib` + `canvas.animatePan`):**
  - Toggle opt-in por `Stage` (`"Animar Câmera"`) com: `Duração (ms)`, `Zoom alvo (scale)`, `Público` (`Todos na Cena` | `Apenas Jogadores`) e `Pós-animação` (`Manter no Token` | `Voltar à posição anterior após pausa`).
  - Config global de cliente (`disableCameraChoreography`) permite que qualquer usuário desative movimentos de câmera no próprio cliente.

### RF-08 — Portabilidade, Configurações e Localização
- Todas as flags utilizam `schemaVersion: 1`.
- A UI do Perfil oferece **Exportar JSON**, **Importar JSON** e **Copiar Perfil para outro Actor**.
- Configurações (`game.settings`):
  - World: `enableTokenHudButton`, `enableActorSheetButton`, `autoGenerateMacros`, `defaultStageCount`, `defaultCameraDuration`, `defaultCameraScale`.
  - Client: `theme` (`obsidian` padrão / `parchment`), `disableCameraChoreography`, `sfxVolumeMultiplier`.
- Traduções completas em `lang/en.json` e `lang/pt-BR.json` (paridade 100% de chaves) sob o namespace `SUPA_TRANSFORM.*`.
- Licença gratuita e aberta (**MIT**), sem bloqueio/proteção (`protected`).

---

## 6. Requisitos Não-Funcionais & Resiliência

1. **Degradação Graciosa em Combate:** Caminhos de mídia inválidos (`.webm`, áudio, imagem) nunca abortam uma transformação em jogo — executam as demais atualizações e exibem `ui.notifications.warn` apenas para o GM. Se `Sequencer` ou `socketlib` estiverem desativados, o módulo avisa o GM no `ready` e segue operando as transformações de token/ficha (com fallback nativo de `AudioHelper` para SFX).
2. **Limpeza de Ciclo de Vida:** O hook `deleteToken` encerra automaticamente quaisquer auras/áudios persistentes do Sequencer vinculados ao token removido. Em `actorLink: true`, o `Base State` permanece salvo no World `Actor` mesmo se todos os tokens forem removidos da cena.
3. **Atomicidade Best-Effort:** Falhas parciais ao aplicar mutações em cadeia disparam rollback best-effort para evitar estados intermediários inconsistentes.
4. **Conformidade Foundry v14:** Zero uso de APIs legadas removidas/depreciadas na v14 (`onClick` em Scene Controls, `ActiveEffect#changes` direto, `Application` v1 / jQuery).

---

## 7. Critérios de Aceitação (Checklist de Release v1)

- [ ] GM abre o gerenciador pelo botão do **Scene Controls**, busca um `Actor`, cria um `Transformation Profile` (3 Stages padrão, expansível até 10) e configura imagem, nome, bônus de ficha, `.webm`, áudio e câmera.
- [ ] Ativar qualquer `Stage` em 1 clique (Janela, Token HUD ou Macro) atualiza token/ficha em tokens `actorLink: false` (isolados) e `actorLink: true` (World Actor + tokens linkados da cena) e reverte com 100% de fidelidade ao `Base State`.
- [ ] `ActiveEffect#system.changes` da v14 funciona corretamente em pelo menos 2 sistemas distintos (ex.: D&D 5e e Tormenta20/PF2e).
- [ ] `Transition Choreography` sincroniza animações, áudio e zoom lento opcional de câmera entre GM e jogadores via `Sequencer` + `socketlib`, respeitando `disableCameraChoreography` e falhas de mídia sem travar o combate.
- [ ] Exportar/Importar JSON e Copiar Perfil preservam todos os dados com `schemaVersion: 1`.
