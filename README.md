# Diagnóstico do Líder

Diagnóstico de carreira para líderes: o líder abre um link, responde um questionário curto
(pensado para o celular) e recebe o resultado na tela e em PDF por e-mail. O resultado
posiciona o líder na **curva da carreira** (subida, platô, queda).

## Stack

| Camada    | Tecnologia                                                                        |
|-----------|-----------------------------------------------------------------------------------|
| Backend   | Java 27 · Spring Boot 4.2 (Web MVC, Data JPA, Validation, Thymeleaf, Actuator)    |
| Banco     | PostgreSQL 18 · Flyway                                                            |
| Frontend  | Angular 22 (zoneless, signals, Signal Forms, `@Service`) · Tailwind CSS 4.3       |
| PDF       | HTML (Thymeleaf, ou a página do navegador limpa pelo jsoup) → Chromium: Gotenberg 9 em produção, Chrome local em dev |
| E-mail    | Resend (API HTTP) em produção, log em dev                                         |
| Arquivos  | Railway Bucket (S3, AWS SDK v2) para as logomarcas; disco local em dev            |
| Deploy    | Railway, via `Dockerfile` (uma imagem com o Angular embutido no Spring Boot)      |

## Estrutura

```
backend/   Spring Boot (pacote por funcionalidade)
  campanha/      links de diagnóstico (geral ou vinculado a uma empresa)
  questionario/  questionário versionado: dimensões, perguntas, opções e faixas de resultado
  diagnostico/   respostas, cálculo do índice (0–100) e API pública
  relatorio/     PDF (template Thymeleaf + Chromium), o PDF de uma página do navegador (HtmlSeguro,
                 PdfDaPagina) e a geometria da curva
  notificacao/   envio do PDF por e-mail após a conclusão (assíncrono)
  acompanhamento/ relatórios automáticos ao gestor e lembretes aos líderes (agendador de 5 em 5 min)
                 e o resultado da empresa em "fotos" anônimas (ResultadoDaEmpresa, RegraDaFoto)
  rh/            Portal do Gestor (/portal-gestor): a API (em /api/acompanhar) e a entrada com a conta
  portal/        contas do Portal do Líder (a mesma do Portal do Gestor): código no e-mail, senha,
                 sessão, o que a pessoa faz no portal (lista, avaliações, onde parou), o uso medido e
                 as tentativas das avaliações dos módulos (corrigidas aqui, com o gabarito)
  empresa/       empresa, paleta de cores, logomarca e cargos
  apresentador/  a marca de quem apresenta o resultado para a diretoria (nome e logo)
  palco/         Modo Palco: o questionário relâmpago e anônimo da palestra, o telão ao vivo e o resumo da sala
  arquivos/      onde ficam os arquivos: bucket S3 ou disco local
  db/migration/  Flyway (V2 traz o questionário de exemplo)
frontend/  Angular
  diagnostico/   questionário: uma etapa por tela, progresso salvo no aparelho
  resultado/     resultado com a curva, dimensões, próximos passos e download do PDF
  acompanhar/    Portal do Gestor (/portal-gestor): participação ao vivo e resultado do grupo (marca da empresa)
  admin/         painel; em apresentacao/ e resultado/, a apresentação para a diretoria
  palco/         Modo Palco: a página da plateia (/p/{codigo}) e o telão (/telao/{chave})
  portal/        Portal do Líder: /portal-lider, trilhas e palestras no formato de streaming; em conta/,
                 entrar, criar o acesso e trocar a senha (o fluxo também serve ao Portal do Gestor)
Dockerfile Build único para o Railway
```

### Decisões de modelagem

- **Questionário orientado a dados e versionado.** Mudar perguntas é criar uma nova versão.
  Cada diagnóstico aponta para a versão respondida, então resultados antigos continuam corretos.
- **Campanha = link.** Sem empresa é o link geral (`/`); com empresa (`/c/{codigo}`), os
  diagnósticos entram no relatório consolidado daquela empresa (`diagnostico.empresa_id`).
  O líder nunca digita a empresa: no link de empresa ela vem do próprio link; no geral, não há.
- **Empresa nasce com o link.** Cadastrar uma empresa no painel cria a campanha `/c/{codigo}`
  (o código sai do nome, sem acento; a regra está em `CodigoCampanha.java` e `codigo-campanha.ts`).
- **Resultado gravado na conclusão** (`pontuacao`, `faixa_id`, `diagnostico_dimensao`):
  o consolidado por empresa é um `AVG ... GROUP BY`.
- **Sem login.** O id do diagnóstico é um UUID aleatório e funciona como chave de acesso ao resultado.

## Rodando localmente

Pré-requisitos: JDK 27, Node 26, PostgreSQL com o banco `diagnostico_lider`
(padrão `localhost:5432`, usuário `postgres`, senha `root`, ajustável pelas variáveis `PG*`).

```powershell
cd backend; ./mvnw spring-boot:run
```

```powershell
cd frontend; npm install; npm start
```

Abra http://localhost:4200. O Angular faz proxy de `/api` para `localhost:8080`.
O PDF local usa o Chrome/Edge instalado (`CHROME_PATH` para outro caminho).
O e-mail em dev sai de verdade pelo Resend, como em produção, mas desviado: com estas linhas no
`backend/.env`, todo e-mail (convite, lembrete, resultado, relatório do gestor) vai para um endereço
só, com o destinatário original no assunto ("[Teste → ana@empresa.com.br] ..."). Assim os testes
não escrevem para os endereços de teste do banco, que voltariam e pesariam na reputação do domínio.
A linha do tempo do painel continua mostrando o destinatário original.

```properties
EMAIL_PROVEDOR=resend
EMAIL_DESVIAR_PARA=voce@gmail.com
```

Sem `EMAIL_PROVEDOR`, o e-mail não sai: o log mostra o que seria enviado e o caminho do HTML gerado
(`%TEMP%\diagnostico-lider\ultimo-email.html`), para abrir no navegador.

Todo arquivo da plataforma (imagens, fotos, logomarcas, materiais das aulas) vai para o bucket S3, nunca
para o banco nem para o disco. Sem as credenciais do bucket em `backend/.env` (o arquivo já é lido na
subida), a aplicação não sobe:

```properties
S3_ENDPOINT=https://...
S3_BUCKET=...
S3_ACCESS_KEY_ID=...
S3_SECRET_ACCESS_KEY=...
S3_REGION=auto
ARMAZENAMENTO_PREFIXO=desenvolvimento
```

Na subida, o log diz onde os arquivos estão ("Arquivos em: ...").

Links de exemplo: `/` (link geral) e `/c/demo` (vinculado à "Empresa Demonstração").

## API pública

| Método | Caminho                                              | O que faz                                   |
|--------|------------------------------------------------------|---------------------------------------------|
| GET    | `/api/public/campanhas/{codigo}`                     | Campanha + questionário (sem pesos)         |
| POST   | `/api/public/campanhas/{codigo}/diagnosticos`        | Inicia com nome, e-mail e WhatsApp (e cargo e tempo no cargo, se o link pedir) |
| GET    | `/api/public/diagnosticos/{id}`                      | Estado para retomar                         |
| PUT    | `/api/public/diagnosticos/{id}/respondente`          | Corrige os dados do líder                   |
| PUT    | `/api/public/diagnosticos/{id}/respostas/{pergunta}` | Grava a resposta                            |
| POST   | `/api/public/diagnosticos/{id}/finalizar`            | Calcula o resultado (idempotente)           |
| GET    | `/api/public/diagnosticos/{id}/resultado`            | Resultado                                   |
| GET    | `/api/public/diagnosticos/{id}/relatorio.pdf`        | PDF (`?visualizar=true` abre no navegador)  |
| GET    | `/api/public/campanhas/{codigo}/previa-{versao}.jpg` | Imagem da prévia do link (1200×630)         |
| GET    | `/api/public/convites/{token}`                       | Link pessoal: dados para confirmar, link da empresa e diagnóstico |
| POST   | `/api/public/convites/{token}/acesso`                | A página abriu no aparelho do líder (auditoria) |
| POST   | `/api/public/convites/{token}/diagnosticos`          | Confirma (ou corrige) os dados e começa/atualiza o diagnóstico |
| GET    | `/api/public/palcos/{codigo}`                         | Modo Palco: o palco e as perguntas (sem pesos) |
| POST   | `/api/public/palcos/{codigo}/respostas`               | Responde anônimo (`{ respostas, substitui }`); devolve a faixa. 409 encerrado |
| GET    | `/api/public/palcos/{codigo}/respostas/{id}`          | O resultado guardado no aparelho             |
| GET    | `/api/public/telao/{chave}`                           | O telão: marcas, link do QR Code, faixas e perguntas |
| GET    | `/api/public/telao/{chave}/ao-vivo`                   | O que muda a cada 3 s: total, faixas, pontos, escolhas e quantos chegaram no último minuto |

Erros seguem `application/problem+json` (RFC 9457); validação traz o mapa `campos`.

## Painel administrativo

O login abre a **carteira de empresas** (`/administrador` → `/administrador/empresas`): os
totais de todas as empresas (avaliações abertas, líderes, quantos responderam, índice médio
ponderado pelos concluídos) e um cartão por empresa com o prazo, o progresso ("24 de 29
responderam") e o índice médio. As que encerram antes vêm primeiro; as encerradas ficam à parte.

Tudo de uma empresa fica na tela dela (`/administrador/empresas/:id`, `EmpresaLayout`): o
cabeçalho (marca, prazo, progresso, copiar o link) fica parado e as abas trocam embaixo:

| Aba | Endereço | O que tem |
|---|---|---|
| Visão geral | `/empresas/:id` | Link, mensagem de convite, QR Code (só o código, PNG/SVG, e o cartão 1080 × 1350, gerados no navegador com `lean-qr`) e resumos que levam às outras abas |
| Diagnóstico | `/empresas/:id/diagnostico` | Indicadores (o índice comparado à média geral), a curva, faixas, filtro por cargo, o relatório consolidado e a lista de respostas com a origem de cada líder (planilha, cadastro manual, link) |
| Líderes | `/empresas/:id/lideres` | O cadastro de líderes, convites, participação e o acompanhamento do gestor (`/convites` redireciona para cá) |
| Resultado | `/empresas/:id/resultado` | O resultado do grupo com as ações e a apresentação para a diretoria |
| Palco | `/empresas/:id/palco` | As palestras na empresa (Modo Palco) |
| Marca e cargos | `/empresas/:id/editar` | Nome, logo, cores, cargos, encerramento e gestores |

O desenvolvimento dos líderes no Portal do Líder não fica em cada empresa: desde 20/12/2026 é um item do menu do
painel, **Desenvolvimento** (`/administrador/desenvolvimento`), com todos os líderes juntos (ver **Desenvolvimento no
painel**). O endereço antigo `/empresas/:id/desenvolvimento` abre essa tela já filtrada na empresa.

O **Diagnóstico Geral** (`/administrador/geral`) mostra só quem respondeu pelo link geral, sem
empresa. A busca de lá avisa quando a pessoa aparece numa empresa ("também aparece em: Empresa X")
e leva à aba Diagnóstico dela já filtrada. Um link antigo da lista com `?campanha=` de empresa
vai para essa aba. Nas duas listas: busca (atalho `/`), situação e faixa na URL, exportação em
PDF e Excel e o detalhe de cada diagnóstico (o "voltar" leva à lista de onde ele é). Na tabela de
respostas, o cabeçalho das colunas fica preso embaixo do cabeçalho do painel (e das abas da empresa)
ao rolar.

### Largura das páginas no computador

O painel do administrador e o Portal do Gestor usam até **1.440 px** no computador: o token
`--container-pagina: 90rem` (`styles.css`) vira a classe `max-w-pagina`, com as margens por dentro
(`mx-auto max-w-pagina px-4 sm:px-6 lg:px-8`; no Portal do Gestor, `max-w-3xl px-5 sm:px-8 lg:max-w-pagina`,
estreito no celular e no tablet). Os painéis que abrem por cima (cada líder, cada conteúdo) vão até
1.376 px, a largura do conteúdo. O que aproveita a largura:

- **Visão geral da empresa:** a partir de 1.280 px, os cartões em duas colunas e o QR Code numa terceira.
  As colunas são `columns-2`: cada uma empilha por conta própria (um cartão baixo não deixa buraco ao
  lado do vizinho) e a ordem de leitura continua a do HTML. O QR Code só gruda no alto quando a tela
  tem pelo menos 52rem de altura (num notebook de 768 px, os botões do kit ficariam fora da tela).
- **Empresas:** quatro por linha a partir de 1.280 px.
- **Curva do grupo e do líder:** no computador ela é desenhada com 640 de largura (`[largura]` do
  `app-curva`), em vez de crescer junto com a coluna: fica com uns 250 px de altura, e o cartão ao lado
  (faixas, índice) tem a mesma altura. No celular continua com 360.
- **Cada líder (Desenvolvimento):** a partir de 1.280 px, a coluna Cargo; a busca e a ordem ficam na
  mesma linha dos filtros quando cabem.
- **Desenvolvimento, a partir de 1.280 px:** os conteúdos, os obrigatórios, a nota por conteúdo do
  Impacto e as competências do líder em duas colunas; relatos, lembretes automáticos e conquistas em
  três; o PDI e 1:1 com dois líderes por linha (na mesma ordem, da esquerda para a direita). A matriz
  "Cada líder, cada competência" vira duas tabelas lado a lado a partir de 1.408 px (antes disso, cada
  metade ficaria mais estreita que os 620 px da tabela e rolaria de lado). A escada do Impacto é
  desenhada com 1.320 de largura; a linha da pesquisa com a equipe mede o cartão (`ResizeObserver`) e
  só é desenhada depois disso, com o texto dos meses no tamanho certo.
- **Painel de cada líder:** de 1.024 a 1.279 px, as abas usam o nome curto ("Ficha", "Ritmo"), letra de
  14 px e menos folga (`--recuo`, a mesma do traço da aba escolhida), para as 7 caberem sem rolar.
- **Líderes da avaliação:** no computador, a lista tem a linha de títulos das colunas (Líder, Cargo,
  Última atividade, Situação).
- **Conteúdos:** quatro cartões por linha a partir de 1.280 px; temas também em quatro. No editor, o
  formulário vai até 56rem e a coluna da capa fica ao lado, com 340 px.
- **Usuários:** a lista numa coluna de até 56rem, com as ações de cada pessoa na mesma linha, à direita.
- **Formulários com prévia** (nova empresa, marca e cargos): o formulário vai até 48rem e a prévia
  fica ao lado, com 340 px.
- **Textos longos** (avisos, textos de apoio, o resumo do copiloto) têm largura máxima (até 72
  caracteres por linha), para não virarem uma linha de 1.300 px.

### Toque, textos e erros (painel e Portal do Gestor)

- **Alvos de toque de 48 px no celular:** nos templates, `min-h-12 lg:min-h-11`; nas folhas de estilo,
  `@media (width < 64rem) { min-height: 48px }` depois da regra do próprio componente (antes dela,
  perde). Onde o desenho é pequeno de propósito (fechar um aviso, o interruptor, Copiar, os links de
  prazo, as abas de Conteúdos), a área de toque cresce com um `::before` invisível.
- **Verbos para os dois aparelhos:** "Escolha", "Abra" e "Clique ou toque" em vez de "Toque".
- **Erro com saída:** o resultado (gestor e painel), a vitrine do portal, a lista de diagnósticos e o
  acompanhamento do gestor mostram "Tentar de novo", que recarrega só o que falhou.
- **Pílulas de escolha dos editores de conteúdo:** classe `.pilula`, para não herdarem o estilo da
  `.opcao` global do questionário.

### Login e usuários do painel

`/administrador` e `/api/admin/**` exigem login (Spring Security). Sem perfis por enquanto:
todo usuário acessa tudo, inclusive a gestão de usuários em `/administrador/usuarios`.

- **Sessão** em cookie `SESSAO_PAINEL` HttpOnly, SameSite=Lax (Secure em HTTPS), 12 h sem uso.
  As chamadas que alteram dados levam o token CSRF (cookie `XSRF-TOKEN` → cabeçalho
  `X-XSRF-TOKEN`, enviado sozinho pelo Angular). O questionário público continua sem login.
- **Senhas** com BCrypt (`{bcrypt}` do `DelegatingPasswordEncoder`), mínimo de 8 caracteres.
- **Limite de tentativas:** 5 erros no mesmo e-mail (ou 20 no mesmo IP) em 15 min bloqueiam o
  login até a janela passar (HTTP 429).
- **Desativar ou trocar a senha** de alguém derruba as sessões abertas dessa pessoa na hora
  (`usuario.credenciais_em`, conferido a cada chamada). Ninguém desativa o próprio acesso.
- **Primeiro acesso:** criado na subida a partir de `ADMIN_EMAIL` e `ADMIN_SENHA` (e `ADMIN_NOME`),
  só se ainda não houver nenhum usuário. Localmente essas variáveis ficam em `backend/.env`
  (fora do Git). Não existe tela pública de primeiro cadastro.

| Método | Caminho                                   | O que faz                                              |
|--------|-------------------------------------------|--------------------------------------------------------|
| GET    | `/api/auth/sessao`                        | Quem está logado (`{ usuario }`) e entrega o cookie CSRF |
| POST   | `/api/auth/entrar`                        | Login (`{ email, senha }`)                              |
| POST   | `/api/auth/sair`                          | Encerra a sessão                                        |
| PUT    | `/api/auth/senha`                         | Troca a própria senha (`{ senhaAtual, novaSenha }`)     |
| GET    | `/api/admin/usuarios`                     | Usuários do painel                                      |
| POST   | `/api/admin/usuarios`                     | Cria (`{ nome, email, senha, whatsapp }`)               |
| PUT    | `/api/admin/usuarios/{id}`                | Edita nome, e-mail e WhatsApp (e-mail novo de outra pessoa derruba as sessões dela) |
| PUT    | `/api/admin/usuarios/{id}/senha`          | Define nova senha (derruba as sessões da pessoa)        |
| PUT    | `/api/admin/usuarios/{id}/situacao`       | Desativa ou reativa (`{ ativo }`); os dois começam credenciais novas (as sessões abertas antes caem) |

### API do painel

| Método | Caminho                                         | O que faz                                                   |
|--------|-------------------------------------------------|-------------------------------------------------------------|
| GET    | `/api/admin/painel?campanha=&cargo=`            | Indicadores, pontos da curva, totais por link, os cargos do link e a média geral (`referencia`, no link de empresa) |
| GET    | `/api/admin/diagnosticos?busca=&status=&faixa=&campanha=&cargo=&inativos=&pagina=&tamanho=` | Lista paginada (mais recentes primeiro); `inativos=true` mostra só os inativados |
| GET    | `/api/admin/diagnosticos/nas-empresas?busca=`    | Em quais empresas a busca encontra alguém, com quantos (o "também aparece em" do Diagnóstico Geral) |
| GET    | `/api/admin/diagnosticos/exportacao.xlsx?busca=&status=&faixa=&campanha=&cargo=&inativos=` | A lista inteira com os filtros da tela, em Excel (resumo com fórmulas, uma coluna por dimensão) |
| GET    | `/api/admin/diagnosticos/exportacao.pdf?…`      | A mesma lista em PDF (indicadores, curva e uma linha por líder; até 1.000) |
| GET    | `/api/admin/diagnosticos/exportacao.html?…`     | O PDF em HTML, para ajustar o layout                        |
| GET    | `/api/admin/diagnosticos/{id}`                  | Detalhe completo: líder, origem, resultado, todas as respostas |
| GET    | `/api/admin/diagnosticos/{id}/relatorio.pdf`    | PDF do diagnóstico                                          |
| GET    | `/api/admin/empresas`                           | A carteira: cada empresa com o link, diagnósticos, líderes do cadastro, quantos concluíram e o índice médio |
| POST   | `/api/admin/empresas`                           | Cadastra a empresa e cria o link (`{ nome, codigo?, cores, cargos }`) |
| GET    | `/api/admin/empresas/{id}`                      | Empresa, link e indicadores                                 |
| GET    | `/api/admin/empresas/disponibilidade?codigo=`   | Confere se o endereço do link está livre (e sugere outro)   |
| GET    | `/api/admin/empresas/{id}/relatorio.pdf`        | Relatório consolidado sem nomes (`?visualizar=true` abre no navegador) |
| GET    | `/api/admin/empresas/{id}/relatorio.html`       | O mesmo relatório em HTML, para ajustar o layout            |
| GET    | `/api/admin/empresas/{id}/convites`             | Convites da empresa, o funil e se o e-mail está ligado      |
| GET    | `/api/admin/empresas/{id}/convites/modelo.xlsx` | Planilha modelo com os cargos da empresa                    |
| POST   | `/api/admin/empresas/{id}/convites/importar`    | Lê a planilha (`arquivo`, .xlsx ou .csv) para revisão; não grava |
| POST   | `/api/admin/empresas/{id}/convites`             | Cria os convites revisados (`{ convites: [...] }`; erros por linha) |
| POST   | `/api/admin/empresas/{id}/convites/enviar`      | Dispara os e-mails (`{ ids }`; vazio: os não enviados). 409 sem e-mail ou encerrada |
| GET    | `/api/admin/empresas/{id}/convites/email-previa`| O e-mail de convite em HTML                                 |
| PUT    | `/api/admin/convites/{id}`                      | Corrige os dados de um convite (vai para a auditoria)       |
| POST   | `/api/admin/convites/{id}/enviar`               | Envia o convite de um líder na hora (`{ para }`); 409 com o motivo se não sair |
| POST   | `/api/admin/convites/{id}/inativar`             | Inativa o líder: o link fecha e ele sai dos cálculos        |
| POST   | `/api/admin/convites/{id}/reativar`             | Reativa o líder (link e cálculos de volta)                  |
| POST   | `/api/admin/diagnosticos/{id}/inativar`         | Tira o diagnóstico dos cálculos (e inativa o convite dele)  |
| POST   | `/api/admin/diagnosticos/{id}/reativar`         | Devolve o diagnóstico aos cálculos                          |
| GET    | `/api/admin/convites/{id}/eventos`              | Linha do tempo (auditoria) do convite                       |
| GET    | `/api/admin/empresas/{id}/convites/participacao.pdf`  | Relatório de participação (quem falta, com o link pessoal) |
| GET    | `/api/admin/empresas/{id}/convites/participacao.xlsx` | A participação em Excel, com filtro e resumo             |
| GET    | `/api/admin/empresas/{id}/convites/participacao.html` | O PDF em HTML, para ajustar o layout                     |
| GET    | `/api/admin/empresas/{id}/convites/lembrete-previa`   | O lembrete aos líderes em HTML                           |
| GET    | `/api/admin/empresas/{id}/acompanhamento`             | Relatórios ao gestor: situação, lembretes e histórico    |
| POST   | `/api/admin/empresas/{id}/acompanhamento/enviar`      | "Enviar agora" (o do dia, ou o final). 409 sem gestor/e-mail |
| PUT    | `/api/admin/empresas/{id}/acompanhamento/pausa`       | Pausa ou retoma o diário (`{ pausado }`)                 |
| GET    | `/api/admin/empresas/{id}/acompanhamento/email-previa`| O e-mail que sairia agora, em HTML                       |
| GET    | `/api/admin/empresas/{id}/acesso-rh`                  | Cada gestor: último acesso à página do RH e acesso mandado |
| POST   | `/api/admin/empresas/{id}/acesso-rh/convite`          | "Mandar acesso" (`{ email }`): botão que entra direto, 7 dias, uma vez |
| GET    | `/api/admin/empresas/{id}/acesso-rh/convite-previa`   | Esse e-mail em HTML                                      |
| GET    | `/api/admin/empresas/{id}/resultado`                  | O resultado do grupo (o do gestor, com as ações)         |
| GET    | `/api/admin/empresas/{id}/painel-rh`                  | O topo da página do RH: marca, prazo e participação      |
| GET    | `/api/admin/empresas/{id}/lideres/portal`             | Quem da empresa já criou o acesso ao Portal do Líder (a aba Líderes) |
| GET    | `/api/admin/todos/painel-rh`                          | O topo do Desenvolvimento: todos os líderes que responderam, cada um com a empresa de onde veio (`empresaId`, `empresa`; null: sem empresa) |
| GET    | `/api/admin/todos/dimensoes`                          | A média de cada dimensão em todos os líderes (o ponto mais frágil) |
| GET    | `/api/admin/todos/desenvolvimento`                    | A ficha de cada líder: diagnóstico e Portal do Líder (só o painel) |
| GET    | `/api/admin/todos/desenvolvimento/uso`                | O uso do Portal do Líder de todos os líderes (só o painel vê) |
| POST   | `/api/admin/todos/indicacoes`                         | Indica um conteúdo (`{ lideres, conteudo }`; 204)        |
| DELETE | `/api/admin/todos/indicacoes/{lider}/{conteudo}`      | Tira a indicação (204)                                   |
| POST   | `/api/admin/todos/desenvolvimento/relatorio.pdf`      | O relatório de um líder em PDF                           |
| GET    | `/api/admin/todos/desenvolvimento/lideres/{lider}/historico` | O histórico do líder (semanas, horas e conteúdos)  |
| GET    | `/api/admin/todos/desenvolvimento/lideres/{lider}/avaliacoes` | As tentativas das avaliações dos módulos com as respostas, pergunta a pergunta e com o gabarito (só o painel) |
| GET    | `/api/admin/todos/desenvolvimento/conteudos/{conteudo}` | Um conteúdo entre os líderes, para o painel do conteúdo, com as respostas da 1ª tentativa de cada módulo |
| GET    | `/api/admin/todos/desenvolvimento/ranking` · `/ranking/lideres/{lider}` · `/store` · `/comunidade` | O ranking, a Loja e os números da comunidade de todos os líderes |
| GET    | `/api/admin/apresentador`                             | A marca de quem apresenta (nome e logo)                  |
| PUT    | `/api/admin/apresentador`                             | Muda o nome e o site (`{ nome, site }`)                  |
| PUT    | `/api/admin/apresentador/logo`                        | Envia a logo (PNG já preparado pelo painel)              |
| DELETE | `/api/admin/apresentador/logo`                        | Tira a logo                                              |

### Cores da marca por empresa

Cada empresa pode ter **cor principal** (botões, monograma, destaques) e **cor secundária**
opcional (a curva da carreira). Elas valem no questionário e no resultado do link da empresa, no
PDF individual, no e-mail do líder, no relatório consolidado e no QR Code/cartão. O painel e o
link geral continuam com a identidade do Diagnóstico.

- `PaletaMarca.java` gera a paleta em OKLCH a partir das duas cores e confere o contraste do WCAG
  (texto 4,5:1, curva e foco 3:1). Cor clara ganha texto escuro nos botões; cor que some no fundo
  é escurecida na curva; cor parecida com o vermelho, o âmbar ou o verde das faixas gera aviso.
  As cores das faixas nunca mudam.
- O front só aplica a paleta pronta como variáveis de CSS (`tema-marca.ts`); os componentes leem
  `--color-acao`, `--color-abeto`, `--color-brasa` etc.
- Sem logo, o **monograma** (iniciais da empresa) faz esse papel. Com ou sem logo, a marca do
  Diagnóstico aparece discreta ("por Diagnóstico do Líder").
- `GET /api/admin/empresas/tema?primaria=&secundaria=` devolve a prévia (paleta e avisos);
  `PUT /api/admin/empresas/{id}` edita nome e cores. O link (`/c/{codigo}`) não muda na edição.

### Logomarca da empresa

Enviada no cadastro ou na edição da empresa. Aparece no questionário e no resultado do link da
empresa, no PDF individual, no e-mail do líder, no relatório consolidado e no QR Code/cartão.

- **Preparada no navegador** (`admin/logo/preparar-logo.ts`): aceita PNG, JPG, WebP e SVG
  (até 8 MB); SVG vira PNG; o fundo branco liso é removido (opcional, ligado por padrão); as
  sobras de borda são cortadas; o lado maior fica com até 1000 px. O backend só recebe PNG
  (até 2,5 MB, de 8 a 2400 px) e confere a assinatura do arquivo.
- **Cores do logo:** o painel sugere a cor principal e a secundária a partir da logo
  ("Usar estas cores"); a paleta continua passando pelos ajustes de contraste.
- **Proporção decide o layout:** logo quase quadrada (só o símbolo) mostra o nome da empresa ao
  lado e entra no centro do QR Code; logo larga já traz o nome e fica fora do código.
- **Arquivos versionados:** `{prefixo}/empresas/{id}/logo-v{versao}.png`. Trocar a logo grava
  uma versão nova e apaga a anterior depois do commit; o endereço muda junto, então o cache pode
  ser de um ano (`immutable`).
- **A imagem não passa pelo Java:** o bucket do Railway é privado, então a API entrega nas telas
  um **endereço assinado** e o navegador baixa a logo direto do bucket. A assinatura vale 7 dias
  e o mesmo endereço é reaproveitado por 6, para o cache do navegador funcionar
  (`S3Armazenamento.urlDireta`). Na subida, o app garante no bucket uma regra de CORS só de
  leitura (GET/HEAD), para o painel desenhar a logo no QR Code.
- **Onde o backend ainda lê a logo:** os PDFs embutem a imagem (data URI, com cache em memória).
  O e-mail também leva a logo dentro dele (imagem embutida, `cid:`, em `LogoEmbutida`), na hora
  de enviar: o Outlook corporativo bloqueia imagem de fora até o leitor clicar em "Baixar
  imagens", e o Gmail não alcança o localhost do dev. Os templates e as prévias do painel usam o
  endereço permanente do backend, que também fica de reserva se a logo não puder ser lida no
  envio. Em dev sem bucket, o backend serve tudo.
- **Armazenamento** (`arquivos/`): `S3Armazenamento` quando há credenciais do bucket,
  `DiscoArmazenamento` em dev. O prefixo separa os ambientes (`desenvolvimento`, `producao`).

| Método | Rota                                              | O que faz                                   |
|--------|---------------------------------------------------|---------------------------------------------|
| PUT    | `/api/admin/empresas/{id}/logo`                   | Envia a logo (multipart, campo `arquivo`, PNG) |
| DELETE | `/api/admin/empresas/{id}/logo`                   | Remove a logo                               |
| GET    | `/api/public/empresas/{id}/logo-v{versao}.png`    | Endereço permanente da versão atual (e-mail e dev sem bucket; versão antiga: 404) |

### Fotos da página do RH (entrada e topo)

Enviadas pelo administrador em Marca e cargos (só ele troca), cada uma com o seu campo, o tamanho
ideal (com "Copiar o pedido para o cliente") e as prévias do corte real:

| Foto | Onde aparece | Tamanho ideal | Mínimo (aviso) | Mínimo (recusa) |
|------|--------------|---------------|----------------|-----------------|
| **Da entrada** (`fundo`) | Metade esquerda da entrada no computador (de 0,85 a 1,25 de proporção) | 2000 × 2000 px, quadrada (ou 1600 × 2000 em pé) | 1200 × 1200 | 640 × 400 |
| **Do topo** (`capa`) | Topo da página depois de entrar (6 por 1 no computador, 2,4 por 1 no celular) e faixa da entrada no celular | 2400 × 800 px, deitada (3 por 1) | 1600 × 530 | 1000 × 250 |

Sem uma das duas, as telas usam a outra (`fotoDaEntrada` / `fotoDoTopo` em `tema-marca.ts`); sem
nenhuma, tudo fica nas cores da marca.

- **Preparada no navegador** (`admin/fundo/preparar-fundo.ts`): JPG, PNG ou WebP (até 25 MB), com a
  orientação da câmera aplicada, reduzida para até 2400 px de largura e comprimida em JPEG. O backend
  (`FotoDeFundoService`, com `Tipo.FUNDO` e `Tipo.CAPA`) só aceita JPEG até 3200 px e 2,5 MB.
- **Ponto de foco:** o administrador clica ou arrasta na foto no que precisa ficar sempre à vista (ou
  usa as setas); vira o `object-position` do corte (`empresa.fundo_foco_x/y` e `capa_foco_x/y`, de 0 a
  100; as duas fotos são o `@Embeddable` `FotoDaEmpresa`).
- **Véu na cor da marca** (`compartilhado/foto-fundo.ts`): um gradiente da tinta do tema por cima da
  foto, mais forte onde há texto, para o branco continuar legível com qualquer foto.
- **Arquivos versionados**, como a logo: `{prefixo}/empresas/{id}/fundo-v{versao}.jpg` e
  `capa-v{versao}.jpg`, endereço assinado direto do bucket nas telas (vêm em `MarcaEmpresa.fundo` e
  `.capa`). Trocar só o foco não regrava o arquivo.

| Método | Rota                                              | O que faz                                   |
|--------|---------------------------------------------------|---------------------------------------------|
| PUT    | `/api/admin/empresas/{id}/{fundo\|capa}`          | Envia a foto (multipart `arquivo`, JPEG, mais `focoX` e `focoY`) |
| PUT    | `/api/admin/empresas/{id}/{fundo\|capa}/foco`     | Só o ponto de foco (`{ x, y }`)             |
| DELETE | `/api/admin/empresas/{id}/{fundo\|capa}`          | Remove a foto                               |
| GET    | `/api/public/empresas/{id}/{fundo\|capa}-v{versao}.jpg` | A versão atual (dev sem bucket; versão antiga: 404) |

### Cargos dos líderes

Cada empresa pode ter uma lista de cargos de liderança, **em ordem hierárquica** (do primeiro
nível ao mais alto). No link da empresa, o líder escolhe o cargo e há quanto tempo está nele; o
relatório consolidado mostra em que nível a carreira mais trava.

- **No cadastro**, a lista já vem com Supervisor, Coordenador, Gerente e Diretor para editar.
  Até 12 cargos (`CargoService.MAXIMO`); setas reordenam, Enter cria a próxima linha. O painel
  mostra a lista como uma escada (nível mais alto em cima); nos dados e na API a ordem vai do
  primeiro nível (ordem 0) ao mais alto.
- **Para o líder:** duas telas depois do WhatsApp, "Qual é o seu cargo hoje?" (com "Meu cargo não
  está na lista" e o nome opcional) e "Há quanto tempo você está nesse cargo?" (menos de 1 ano,
  1 a 2, 3 a 5, mais de 5). Obrigatórias quando a empresa tem cargos; sem cargos, não aparecem.
  O diagnóstico é criado na última delas.
- **Remover um cargo** que já tem diagnósticos só o arquiva (sai da lista do líder, continua nos
  relatórios e no painel); sem diagnósticos, ele é apagado. Cadastrar de novo um nome arquivado
  traz o cargo de volta, com o histórico.
- **Anonimato no relatório:** um cargo só aparece sozinho com pelo menos 3 líderes. Os menores
  entram em "Outros cargos", junto com quem escolheu "Outro cargo"; se nem assim chegar a 3, fica
  de fora (com aviso). Faixa de tempo no cargo com menos de 3 líderes aparece sem números.
  A regra está em `AnaliseCargos.java` (com testes).
- **No relatório:** duas páginas depois do resumo executivo: a "escada" (cada cargo com a
  distribuição nas faixas e o índice médio, o mais travado em destaque) e o mapa cargo × dimensão
  com o tempo no cargo. O cargo mais travado também entra no resumo executivo.
- **No painel:** o cargo aparece na lista e no detalhe do diagnóstico, e dá para filtrar o painel
  por cargo quando um link de empresa está selecionado (`cargo=` com o id ou `outro`).

### Relatório consolidado da empresa

PDF para enviar à empresa, só com números agregados: o grupo na curva da carreira (cada líder é
um ponto, sem identificação), distribuição por faixa, índice médio, mediana e extremos, comparação
com a média geral, participação, cada dimensão (média, amplitude, % em alerta e % forte), cada
pergunta (quantos escolheram cada alternativa) e o que a empresa pode fazer por faixa. A versão do gestor
(página do RH e e-mail final) sai sem as ações: a página das faixas explica o que cada uma quer dizer, e o
plano fica para a reunião com a diretoria (ver "Apresentação para a diretoria").

- **Resultado em fotos:** o que a empresa recebe (este PDF, o e-mail final e a página do RH) sai da última
  foto do resultado, que só muda com 3 respostas novas (ver "Acesso do RH"). Enquanto a avaliação está
  aberta, o relatório sai sem a análise por cargo e por pergunta.
- **Anonimato:** só é gerado com pelo menos 3 diagnósticos concluídos
  (`RelatorioEmpresaService.MINIMO_LIDERES`). Abaixo disso, o painel mostra quantos faltam.
- **Textos para a empresa** ficam no banco, junto da versão do questionário (V4): `leitura_empresa`
  e `faixa_acao_empresa` por faixa, `acao_empresa` por dimensão. Os textos atuais são de exemplo.
- Template: `templates/relatorio/empresa.html` (páginas A4 de tamanho fixo; perguntas e dimensões
  são paginadas no `RelatorioEmpresaService`).

#### O grupo na curva

Em todo lugar que mostra vários líderes na curva (painel, página e resultado do RH, aba Desenvolvimento,
apresentação para a diretoria e os PDFs), o índice é dividido em **10 trechos** (de 0 a 9, de 10 a 19, … e de
90 a 100) e cada trecho vira **uma bolinha em cima do traço**, no meio do trecho, com a **área proporcional à
quantidade de líderes** e o **número ao lado**. Funciona igual com 5 ou com 10 mil líderes: são no máximo 10
bolinhas. Antes, cada líder era um ponto; com milhares, a curva virava mancha e o painel cortava em 400.

- **Dados somados:** o painel (`AdminDtos.PontoCurva`) e o RH (`RelatorioEmpresaService.LideresNoIndice`)
  mandam quantos líderes há em cada índice e faixa, em ordem de índice (no máximo 101 × 3 linhas), sem
  corte e sem identificar ninguém. A tela soma por trecho; a cor da bolinha é a da faixa de quem é maioria
  no trecho (com as faixas de hoje, de 10 em 10, cada trecho tem uma faixa só).
- **Tamanho:** a maior bolinha fica com o maior raio que couber sem encostar nas vizinhas, até um teto que é
  o mesmo para 5 ou 5 mil líderes (um grupo pequeno não ganha bolinhas gigantes); nenhuma fica menor que o
  mínimo, para continuar visível (o número diz quantos são). Tudo é proporcional à distância entre dois
  trechos vizinhos (`medidasDasBolinhas`). Na tela, o mínimo é também de 4,5 px de raio, medido no desenho
  como ele aparece (no celular o desenho encolhe). O anel em volta de cada bolinha, da cor do fundo, é
  desenhado por fora (`paint-order: stroke`) na tela, na apresentação e nos PDFs, para não comer a cor das
  pequenas.
- **O número:** colado na bolinha, do lado de fora da curva; se esbarrar em outro número, numa bolinha, no
  traço ou na borda, vai para o lado de dentro e depois um pouco mais longe. Com números largos (milhares),
  eles se alternam em cima e embaixo do traço. Na tela ele tem sempre 12 px (o componente mede a largura do
  desenho na tela); na apresentação e no PDF, cresce junto com o desenho. Formato brasileiro: "1.250".
- **Código duplo, como a curva:** `bolinhasNaCurva` e `rotularBolinhas` em
  `frontend/src/app/compartilhado/curva-carreira.ts`, e `CurvaCarreira.bolinhas` e `CurvaCarreira.rotular` no
  backend. Mude os dois juntos. No PDF, a etiqueta da média fica embaixo das bolinhas e os números desviam
  dela e da linha dela. `CurvaCapaTest` cobre o PDF de 1 a 120 mil líderes: bolinhas proporcionais, sem
  encostar e dentro do desenho; números colados na própria bolinha, sem cobrir nada.
- **Na tela:** as bolinhas brotam da esquerda para a direita depois do traço e o número aparece em seguida.
  Passando o mouse, aparece "12 líderes com índice de 40 a 49 (23%)". Para leitor de tela, um texto conta
  quantos líderes há em cada trecho, da subida para a queda.
- **Modo Palco:** o telão da palestra continua com um ponto por pessoa (ver "Modo Palco"), porque a
  coreografia depende disso.

### Encerramento da avaliação

No cadastro da empresa, "Encerramento da avaliação" (data e hora, com atalhos de 7, 15 e 30 dias)
fecha tudo de uma vez quando chega: os links da empresa e os links pessoais deixam de aceitar
respostas (`CampanhaService.exigirAberta`, erro 409 com `encerrada: true`), os convites e lembretes
param de sair e o relatório consolidado passa a dizer "resultado final" (antes: "resultado parcial").
Quem já concluiu continua vendo o próprio resultado. Sem data, a avaliação fica aberta.

### Convites nominais e o cadastro de líderes

O RH manda a lista de líderes numa planilha e cada um recebe por e-mail um link pessoal
(`/i/{token}`, 10 caracteres aleatórios), já com os dados preenchidos.

**Todo líder da avaliação é um cadastro** (tabela `convite`, tela "Líderes da avaliação"), com a
origem (`OrigemLider`): Planilha, Cadastro manual ou Link da empresa. Assim o painel, a página do RH
e o relatório de participação contam as mesmas pessoas.

- **Link aberto da empresa:** quem começa por `/c/{codigo}` entra no cadastro na hora (evento
  `DiagnosticoIniciadoPeloLink`), com um link pessoal para continuar de onde parou. Se o e-mail já é de
  um líder da empresa (o convidado que respondeu pelo link aberto), a resposta entra no cadastro dele,
  em vez de ele seguir como "não abriu". Os diagnósticos de antes desta regra entram na subida do app
  (`LideresDoLink`). O link da empresa avisa o líder: "a empresa vê que você participou, nunca o seu
  resultado nem as suas respostas".
- **Respondeu de novo:** vale uma resposta por líder. A concluída vence a que ficou pela metade, e
  entre duas concluídas vale a mais recente; a outra sai dos cálculos (`diagnostico.substituido_por`,
  com aviso no detalhe do diagnóstico). Quem já tinha concluído e começa de novo só troca de resposta
  ao terminar. Regra em `ConviteService.entrarNoCadastro` (com testes).
- **No painel:** o funil (enviados, abriram, começaram, concluíram) é dos convidados; quem veio pelo
  link aparece à parte, com filtro por origem e a etiqueta "pelo link". A página da empresa mostra
  líderes, convidados e pelo link. Os lembretes automáticos também vão para quem começou pelo link e
  não terminou. O Excel de participação ganhou a coluna "Origem".

- **Planilha:** o painel gera o modelo com os cargos da empresa numa lista suspensa
  (`PlanilhaConvites`, Apache POI). Na importação, as colunas são achadas pelo cabeçalho (aceita
  .xlsx e .csv com ponto e vírgula ou vírgula); a linha de exemplo do modelo é ignorada.
- **Revisão:** antes de gravar, uma janela mostra todas as linhas: e-mail inválido ou repetido,
  WhatsApp errado, cargo fora da lista (com a sugestão mais parecida, ex.: "Gerente Comercial"
  → Gerente) e quem já tem convite. Dá para editar e remover ali mesmo.
- **Link pessoal:** a primeira tela é "Confira seus dados" (um toque em "Está tudo certo" ou
  corrigir ali). Depois vêm o tempo no cargo e as perguntas. Os convites entram no link principal
  da empresa, então os diagnósticos aparecem no relatório dela como os do link aberto.
- **Adicionar e corrigir:** quem ficou de fora da planilha entra por "Adicionar líder" (mesmas
  regras da importação). Corrigir os dados de quem já respondeu vale também no diagnóstico dele,
  então o cargo certo entra nos relatórios (as respostas e o resultado não mudam).
- **Inativar:** tira o líder da lista e de todos os cálculos (painel, funil, relatório da empresa
  e média geral; `diagnostico.inativado_em`), fecha o link pessoal e não apaga nada. Dá para
  reativar. Também vale para quem respondeu pelo link aberto, no detalhe do diagnóstico.
- **Auditoria:** cada convite guarda a linha do tempo: criado, editado, enviado (ou falha), abriu
  (com o aparelho), confirmou ou corrigiu os dados (com o que mudou), concluiu, inativado e reativado. O
  "abriu" é registrado pela própria página: o WhatsApp também abre o link para montar a prévia,
  mas não roda o JavaScript.
- **WhatsApp:** máscara `(11) 98765-4321` em todos os campos (no máximo 11 números; o 55 do país
  é aceito e descartado) e uma regra só, no front (`entrada-telefone.ts`) e no servidor
  (`Telefones.java`): DDD que existe, celular com o 9 depois do DDD, 10 ou 11 números. Mude as
  duas juntas. No painel o erro aparece ao sair do campo (DDD inexistente, já durante a digitação).
- **Relatório de participação** (PDF e Excel), para a empresa cobrar quem falta, já que ela não
  acessa o painel. Separa os líderes em "começaram e não terminaram", "abriram e não começaram",
  "ainda não abriram" e "já responderam", com o contato e o link pessoal de quem falta; nenhuma
  resposta individual, e os inativos ficam de fora. O PDF leva a marca da empresa e é paginado no
  servidor (`ParticipacaoService.paginar`, peças de altura fixa em `participacao.html`); o Excel
  (`PlanilhaParticipacao`) traz filtro, datas de verdade e um resumo com fórmulas já calculadas.
  No celular, o painel abre a folha de compartilhar com o PDF.
- **Exportar a lista de respostas** (PDF e Excel, ao lado dos filtros do painel): leva todos os
  diagnósticos com os filtros da tela (link, cargo, situação, faixa e busca), não só a página
  aberta (`ExportacaoDiagnosticos`). Documento interno: tem o nome e o resultado de cada líder,
  por isso sai com a marca do Diagnóstico do Líder, não a da empresa. O PDF (`diagnosticos.html`)
  é paginado no servidor como o de participação e vai até 1.000 diagnósticos; acima disso, o Excel
  (`PlanilhaDiagnosticos`), com datas de verdade, a pontuação de cada dimensão e o resumo com fórmulas.
- **E-mail:** o disparo usa o mesmo `EmailSender` do diagnóstico. Enquanto `EMAIL_PROVEDOR=log`,
  ele fica desligado no painel ("Envio por e-mail desligado neste servidor"), e nada é marcado
  como enviado.
- **Falhas de envio:** o `ResendEmailSender` repete o que é passageiro (limite por segundo,
  Resend instável, rede) com a mesma `Idempotency-Key`, para o líder não receber dois e-mails,
  e traduz o resto em `FalhaEnvio` com o motivo em português. Cota do plano, chave inválida ou
  domínio não verificado valem para todos: o lote para e os que faltam ficam com o motivo, sem
  chamar a Resend de novo. O painel mostra "N convites não saíram", o motivo e "Enviar de novo".

### Relatórios ao gestor e lembretes aos líderes

A empresa tem uma lista de gestores (nenhum, um ou vários; cadastro e edição). O pacote
`acompanhamento` roda a cada 5 minutos e a `Agenda` decide o que sai, sem repetir:

- **Diário:** dias úteis, a partir das 8h (Brasília), um por dia, para todos os gestores num
  e-mail só, com o relatório de participação em PDF e Excel anexos. O corpo traz o placar, o
  que mudou desde o último relatório e quem ainda não respondeu (os 15 primeiros). Começa
  quando sai o primeiro convite e sai mesmo sem novidade. O administrador pode pausar.
- **Final:** assim que todos os convidados respondem ou o prazo vence (mesmo pausado e em
  qualquer dia/hora), com o consolidado, a participação e o Excel. Com menos de
  `MINIMO_LIDERES` concluídos, vai só a participação e o aviso. Se a avaliação reabrir (prazo
  novo, líder novo), o diário volta e o final sai de novo no fim. A empresa que só usa o link
  geral recebe o consolidado no prazo.
- **Lembretes aos líderes:** 3 dias e 1 dia antes do prazo, a partir das 8h, para quem recebeu
  o convite e não concluiu (o mesmo template do convite, com a chamada do prazo). Zeram se o
  prazo mudar.
- Nada sai depois das 20h, e um envio ao gestor que falha é tentado até 3 vezes no dia.
  O histórico (`envio_acompanhamento`) mostra o que saiu, quando e para quem.

### Portal do Gestor (a página do RH)

Os gestores da empresa (a mesma lista que recebe os relatórios) acompanham a avaliação no painel do
gestor, `/portal-gestor/{codigo}` (o mesmo código do link dos líderes, `/c/{codigo}`), no celular ou
no computador, com a marca da empresa, e cuidam da lista de líderes (veja "Gestão dos líderes").
O resultado continua só leitura. O endereço antigo, `/acompanhar/...`, leva ao novo com a aba e o
resto (os e-mails já enviados continuam valendo); a API ficou em `/api/acompanhar`.

- **A entrada** segue a do painel do administrador: no computador, a metade esquerda é da empresa
  de ponta a ponta (a foto de fundo, quando há, ou as cores da marca, com a prévia da página) e a
  entrada fica à direita; em monitor largo o conteúdo fica centrado em cada metade.
- **Uma página por empresa:** o endereço abre direto nela, mesmo para quem acompanha mais de uma. O
  endereço sozinho não dá acesso: é preciso entrar, e só os gestores daquela empresa veem. Quem chega
  sem ter entrado entra ali mesmo, com a logo e as cores da empresa (`GET /api/acompanhar/marca/{codigo}`,
  a mesma marca pública do link dos líderes). Quem entrou com um e-mail que não acompanha a empresa vê o
  aviso e "Entrar com outro e-mail". O endereço antigo pelo número (`/portal-gestor/1`) leva ao código.
  `/portal-gestor` sozinho continua: entra e, com mais de uma empresa, pergunta qual.
- **Entrada com e-mail e senha, a conta do Portal do Líder** (conta única, veja "Portal do Líder"):
  quem entra no painel já entra no portal, e o menu da conta tem o atalho "Portal do Líder"; do portal,
  o menu do perfil volta ao "Portal do Gestor · {empresa}". "Sair deste aparelho" sai dos dois.
  - **Primeiro acesso:** "Crie a sua senha" pede nome, e-mail e senha e confirma com o código de 6
    números do e-mail (o mesmo do portal: vale 10 minutos, 5 tentativas, uma vez). Para quem não tem
    acesso, a tela responde igual e não manda nada.
  - **Esqueci a senha:** o código e a senha nova; os outros aparelhos saem da conta.
  - A tela é a mesma lógica do portal (`portal/conta/fluxo-de-acesso.ts`), no visual do painel.
  - Tirar o e-mail da lista de gestores tira o acesso ao painel na hora (a conta continua no portal só
    se a pessoa tiver outro motivo para ter acesso).
- **A equipe do painel vê todas as empresas** (os usuários ativos de Usuários), para conferir o que
  cada RH vê. Ela entra com o e-mail e a senha do painel, pela conta do Portal do Líder, e
  `/portal-gestor` lista todas (com busca a partir de 8, sem acento nem caixa); no portal, o menu do
  perfil mostra "Portal do Gestor · todas as empresas". Ela não entra pelo código nem pelo botão do
  e-mail, porque o e-mail sozinho não pode abrir todas as empresas: o código não sai, o "Mandar acesso"
  responde 409, o botão responde 403 e um acesso antigo por código deixa de valer. As visitas dela não
  entram no último acesso dos gestores; o que ela faz fica na auditoria como `RH · {e-mail}`, como o RH.
- **No painel**, o cartão "Relatórios para o gestor" mostra cada gestor com o último acesso e o
  "Mandar acesso" (botão que entra direto, vale 7 dias, uma vez, sem senha). O token do botão vai depois
  do `#` (`/portal-gestor/entrar?empresa={codigo}#…`): não passa pelo servidor nem por quem pré-visualiza
  links, e `?empresa=` abre a empresa do e-mail depois de entrar. O aparelho que entrou assim fica
  lembrado por 30 dias desde o último uso (cookie `ACESSO_RH` HttpOnly, só para `/api/acompanhar`; o hash
  do token fica no banco, então publicar uma versão nova não desloga ninguém). O e-mail diário e o final
  ao gestor trazem o botão "Acompanhar ao vivo", para a página da empresa. A Visão geral da empresa no
  painel mostra o endereço, para copiar.
- **Participação ao vivo** (atualiza a cada minuto com a tela aberta): o placar, quem falta em grupos
  (começou, abriu, não abriu) com o WhatsApp do líder já com a mensagem e o link pessoal, copiar o link,
  quem já respondeu (só o nome) e o relatório de participação em PDF e Excel.
- **Linha do tempo de cada líder:** clicar no nome abre um painel (pela direita no computador, do rodapé
  no celular; `?lider=` no endereço, então o "voltar" fecha) com a situação, o próximo passo, os botões
  de contato e o que aconteceu: entrou na lista, convite e lembretes com a entrega (Resend), devolução,
  abriu, começou, respondeu. Só a participação: ficam de fora ver, baixar e compartilhar o próprio
  resultado, o que é do painel (edições, PDF baixado pelo administrador, quem fez) e os dados que o líder
  corrigiu (`ConviteService.linhaDoTempoRh`). As setas ← → passam de líder. O que o próprio RH fez
  (cadastro, edição, retirada, devolução, envio) aparece com "por {e-mail do gestor}".
- **Gestão dos líderes:** todo gestor da empresa cadastra um líder, importa a planilha (o mesmo modelo e
  a mesma revisão linha a linha do painel), envia os convites de quem ainda não recebeu (confirmação
  com a prévia do e-mail; quem já recebeu não recebe de novo) e, no painel do líder, edita os dados
  e retira da avaliação (com "Desfazer"; quem foi retirado
  e não tinha respondido volta pela lista "líderes retirados"). **Quem já respondeu fica travado**
  (`ConviteService.travarQuemRespondeu`, 409): retirar tiraria as respostas do resultado e deixaria a
  empresa "melhorar" a própria nota; correções assim são com o administrador. Cargos e prazo também
  ficam com o administrador. As mesmas proteções de envio do painel valem aqui (e-mail que voltou ou
  foi para o spam não sai de novo, nada sai depois do prazo). Cada ação fica na auditoria com o autor
  `RH · {e-mail}` (`QuemEsta`, pelo atributo que o `RhWebConfig` grava ao reconhecer o cookie).
- **"Por e-mail" sempre pergunta por onde sai** (`acompanhar/email-rh.ts`), na lista e no painel do
  líder, e o mesmo modal serve ao **"Lembrar os N que faltam"**:
  - *Pela plataforma*: a mensagem da situação de cada um (quem começou e parou recebe o lembrete
    "Falta pouco para terminar", com o botão para continuar; os outros, o convite), com a marca da
    empresa e a entrega rastreada (`ConviteService.cobrarPeloRh` e `lembrarTodosPeloRh`, em segundo
    plano no lote). Prévia do e-mail no modal. As travas de sempre: e-mail que voltou ou foi para o
    spam fica de fora (com "Corrigir o e-mail"), nada sai depois do prazo ou com o envio desligado.
  - *Pelo e-mail do RH*: Outlook na web, Gmail na web ou o programa do computador (no celular, o app de
    e-mail primeiro), com destinatário, assunto e mensagem prontos (`mensagens-rh.ts`), mais "Copiar a
    mensagem". No lote, o e-mail vai para o próprio gestor com os líderes em cópia oculta.
  - **Registro na linha do tempo:** abrir o e-mail do RH ou o WhatsApp vira "Mensagem pelo e-mail do
    RH" / "Mensagem pelo WhatsApp do RH", com quem e quando (`CONTATO_EMAIL`, `CONTATO_WHATSAPP`; sem
    confirmação de envio, e o texto diz isso). Repetir em menos de 10 minutos não duplica.
- **Resultado do grupo, anônimo:** o RH vê quem acabou de responder, então se a média mudasse a cada
  resposta uma conta mostraria o índice dessa pessoa (antes 10 com média 50, depois 11 com 52: quem
  entrou tem 72). Por isso o resultado é uma foto (`resultado_foto`, regra em `RegraDaFoto`, com testes):
  abre com 3 concluídos e só muda quando chegam pelo menos 3 respostas novas. No fim da avaliação, se só
  1 ou 2 responderam depois da última foto, eles ficam de fora do resultado final, com aviso. A média
  geral de referência fica congelada na foto. Cargos e perguntas só aparecem no resultado final (um cargo
  pode ganhar uma pessoa só entre duas fotos). Os pontos da curva vão em ordem de índice, nunca na
  ordem de chegada. Limite que continua valendo: se as 3 respostas novas caem todas na mesma faixa, quem
  sabe quem foram as 3 sabe a faixa delas.

| Método | Caminho                                          | O que faz                                               |
|--------|--------------------------------------------------|---------------------------------------------------------|
| GET    | `/api/acompanhar/sessao`                         | Quem está neste aparelho (`{ gestor }`, também pela conta do portal) e o cookie CSRF |
| POST   | `/api/acompanhar/entrar-com-senha`               | `{ email, senha }`: entra com a conta e já entra no portal; 403 para quem não acompanha empresa (a equipe do painel usa a senha do painel e vê todas) |
| POST   | `/api/acompanhar/codigo`                         | Entrada antiga por código (a tela não usa mais); 204 sempre (para a equipe do painel, não manda nada) |
| GET    | `/api/acompanhar/marca/{codigo}`                 | Marca da empresa para a tela de entrada (pública)       |
| POST   | `/api/acompanhar/entrar`                         | `{ link }` (o "Mandar acesso" do painel) ou o código antigo; 403 para a equipe do painel |
| POST   | `/api/acompanhar/sair`                           | Sai deste aparelho, no painel e no portal               |
| GET    | `/api/acompanhar/empresas/{id}`                  | Marca, prazo e participação ao vivo                     |
| POST   | `/api/acompanhar/empresas/{id}/visita`           | A página abriu (último acesso no painel)                |
| GET    | `/api/acompanhar/empresas/{id}/lideres/{lider}/linha-do-tempo` | A linha do tempo de um líder (só a participação) |
| GET    | `/api/acompanhar/empresas/{id}/gestao`           | Cargos, e-mail ligado, quantos sem convite e os retirados |
| POST   | `/api/acompanhar/empresas/{id}/lideres`          | Cadastra (`{ convites, origem }`, como no painel)       |
| POST   | `/api/acompanhar/empresas/{id}/lideres/importar` | Lê a planilha para a revisão (multipart `arquivo`)      |
| GET    | `/api/acompanhar/empresas/{id}/lideres/modelo.xlsx` | A planilha modelo, com os cargos da empresa          |
| GET    | `/api/acompanhar/empresas/{id}/lideres/email-previa` | O e-mail de convite como o líder recebe (HTML)       |
| POST   | `/api/acompanhar/empresas/{id}/lideres/enviar`   | Convite para todos que ainda não receberam              |
| GET    | `/api/acompanhar/empresas/{id}/lideres/{lider}`  | Os dados do líder para editar (`respondeu`)             |
| PUT    | `/api/acompanhar/empresas/{id}/lideres/{lider}`  | Edita (409 se já respondeu)                             |
| POST   | `/api/acompanhar/empresas/{id}/lideres/{lider}/enviar` | E-mail da plataforma agora: convite ou lembrete, pela situação (`{ para, tipo }`) |
| GET    | `/api/acompanhar/empresas/{id}/lideres/{lider}/email-previa` | O e-mail que esse líder receberia (HTML) |
| POST   | `/api/acompanhar/empresas/{id}/lideres/lembrar`  | Lembrar todos que faltam (`{ convites, lembretes, deFora }`) |
| POST   | `/api/acompanhar/empresas/{id}/lideres/contato`  | O RH abriu e-mail ou WhatsApp (`{ ids, canal, via }`; 204) |
| POST   | `/api/acompanhar/empresas/{id}/lideres/{lider}/retirar` | Retira da avaliação (409 se já respondeu)        |
| POST   | `/api/acompanhar/empresas/{id}/lideres/{lider}/devolver` | Devolve à lista (409 se já respondeu)           |
| GET    | `/api/acompanhar/empresas/{id}/resultado`        | A foto do resultado (AGUARDANDO, PARCIAL ou FINAL)      |
| GET    | `/api/acompanhar/empresas/{id}/resultado.pdf`    | O consolidado da foto em PDF                            |
| GET    | `/api/acompanhar/empresas/{id}/participacao.pdf` | Participação em PDF (também `.xlsx`)                    |

### Desenvolvimento dos líderes (os componentes da aba)

> **Desde 19/12/2026 a aba saiu do Portal do Gestor:** o gestor não vê mais o uso do Portal do Líder, e as rotas
> `/api/acompanhar/empresas/{id}/desenvolvimento...` e `/indicacoes` foram apagadas (`?aba=desenvolvimento` volta
> para a Participação). Os componentes de `acompanhar/desenvolvimento/` seguem vivos para a aba Desenvolvimento do
> painel do administrador (ver **Desenvolvimento no painel**); o que abaixo fala do gestor descreve o desenho antigo.

A terceira aba do Portal do Gestor (`?aba=desenvolvimento`) mostra como os líderes da empresa se
desenvolvem no Portal do Líder. **O uso do portal é de verdade** (o que o player mede, ver **O uso de
verdade**, abaixo). Ainda são de exemplo, sempre com o selo "Exemplo": Metas e PDI, Engajamento, Impacto,
o plano indicado pelo diagnóstico, o novo diagnóstico, as abas PDI, Competências e Conquistas do líder e
o copiloto (escrito por regras a partir dos números da aba). A aba e o catálogo do portal só carregam
quando ela abre (`@defer`). Pasta `acompanhar/desenvolvimento/`:

- `uso-real.ts`: a evolução de cada líder a partir do uso do servidor (minutos por dia, as 12 semanas, a
  situação, as trilhas e palestras, o horário, o risco de parar) e as contas de Conteúdos.
- `dados-exemplo.ts` (os tipos e as somas do time; o sorteio fixo por líder só preenche o plano e o novo
  diagnóstico), `dados-lider.ts` (competências, avaliações, desafio, PDI, pesquisa, mentorias,
  obrigatórias, pontos e medalhas, de exemplo), `dados-time.ts` (as somas do time e as datas, sempre em
  volta de hoje) e `copiloto.ts` (o resumo, as próximas ações e as perguntas).
- `dados-da-aba.ts`: o estado compartilhado da aba (o uso lido do servidor, filtro, seções, folhas abertas,
  escolhas do gestor). `mensagens-portal.ts`: as mensagens prontas e as indicações (`IndicacoesRh`).
- `escolhas-rh.ts`: o que o gestor escolhe nas partes de exemplo (regras dos lembretes, meta, obrigatórias,
  ações do PDI, check-ins, desafios validados), guardado neste aparelho por empresa.

Seis seções (`?secao=`), numa barra presa embaixo do cabeçalho, com um filtro de período (7, 30 ou 90
dias) e de cargo que vale para todas:

- **Visão geral:** o copiloto (o mês em três frases, as próximas ações da mais urgente, cada uma com o
  botão, e perguntas prontas), a janela escura do portal (quem entrou no período, horas com a variação,
  conteúdos concluídos e o funil: responderam, criaram o acesso, assistiram a alguma aula, concluíram um
  conteúdo e, de exemplo, refizeram o diagnóstico) e um atalho com o número de cada seção.
- **Líderes:** cada líder com a situação, as 12 semanas, o tempo no período, o plano (exemplo) e o sinal
  "Pode parar" quando o risco é alto. Filtros (precisam de atenção = parou ou desacelerou; podem parar =
  risco alto; sem acesso; em ritmo; acelerando), busca, ordem, planilha e PDF (com Imprimir, Abrir e
  Baixar; ver **O PDF da lista de líderes**). O painel do líder
  (`?lider=`) tem as ações (lembrar, parabenizar, convidar, indicar, a pauta do 1:1 e o relatório em PDF) e
  seis abas, cada uma com o seu assunto: **Conteúdos** (de verdade: no topo, o relatório do líder em PDF
  e em Excel, ver **O relatório do líder**; horas, dias no portal, semanas seguidas, os conteúdos em
  andamento e os concluídos, de qualquer categoria (o concluído que ele voltou a ver continua concluído,
  com a data da primeira vez e "Reviu há…"), quando costuma estudar e os indicados pelo gestor com o
  andamento), **Avaliações** (de verdade: as notas das avaliações dos módulos, tentativa a tentativa, com
  PDF e Excel; no painel do administrador, também as respostas; ver **As avaliações dos módulos**), **Ritmo de estudo** ("Ritmo" no celular; de verdade:
  o tempo de vídeo por semana, mês, semestre e ano, dia a dia e por horário, com PDF e Excel, ver
  **O ritmo de estudo**),
  **PDI** (marcar ações, registrar o check-in, validar o desafio, as obrigatórias), **Competências** (nível
  contra o esperado, avaliações, pesquisa com a equipe) e **Conquistas** (nível, pontos, ranking, medalhas,
  mentorias). No painel do administrador, a **Ficha do painel** vem antes delas (ver **Desenvolvimento
  no painel**).
- **Conteúdos** (de verdade): onde os líderes param em cada conteúdo (começaram, concluíram, quantos
  pararam e em qual aula, com 14 dias ou mais sem aula, e a parte que gostou, pelas curtidas do portal), os
  mais assistidos, o que o time assistiu por dimensão, os líderes por semana, os horários de estudo (dia ×
  horário) e onde assistem (celular × computador, a duração média da visita). Cada cartão (e cada um dos
  mais assistidos) abre o **painel do conteúdo** (`?conteudo=`, ver **O painel do conteúdo**).
- **Metas e PDI** (exemplo): a meta de estudo do mês (o gestor escolhe), as trilhas obrigatórias com prazo (atrasados
  primeiro; adicionar e tirar, para todos ou um cargo), o PDI de cada líder (90 dias, 70-20-10, check-ins a
  cada 2 semanas, a pauta do 1:1 a um toque) e o mapa de competências (média do time contra o esperado, as
  maiores lacunas com a trilha que fecha e a matriz líder × competência).
- **Engajamento** (exemplo): o ranking do período (só o gestor vê; para os líderes, se ligar, só os vizinhos), níveis e
  medalhas, as mentorias ao vivo (próxima, agenda, presença e gravação) e os lembretes automáticos (cada regra
  liga e desliga; a prévia do resumo semanal do gestor). Nada sai daqui enquanto é demonstração.
- **Impacto** (exemplo): a escada do aprendizado ao resultado, desenhada sobre a subida da curva da carreira:
  aprenderam (avaliações), aplicaram (desafios práticos com a validação do gestor), a equipe sentiu (pesquisa
  mensal anônima, média de um líder só com 3 respostas), a carreira andou (novo diagnóstico, só do grupo,
  abre com 3 que refizeram) e o negócio sentiu (saída das equipes e a comparação com outras empresas).

- **Privacidade:** desde 19/12/2026 nenhuma empresa vê o uso do portal: só o painel do administrador vê o uso
  de cada líder, as notas e as respostas das avaliações dos módulos; o gestor vê o diagnóstico só do grupo. A
  tela de criar acesso, o menu do perfil, a Minha jornada ("Quem vê o quê") e o aviso único da mudança dizem
  isso ao líder.
- **Ações:** mensagens prontas pelo WhatsApp ou pelo e-mail do gestor (lembrar, parabenizar, convidar,
  indicar, prazo, mentoria e a pauta do 1:1; vários de uma vez vão em cópia oculta); indicar e tirar a
  indicação de uma trilha (no servidor: o líder vê no topo do portal); a planilha do time (CSV para o
  Excel; as colunas de exemplo dizem "(exemplo)") e o resumo do time em PDF (pela impressão); cada líder
  tem o seu relatório (abaixo). Cada escolha mostra um aviso com "Desfazer". Com uma folha aberta (o painel
  do líder, a pauta, a mensagem...), o aviso aparece dentro da de cima (`aviso-da-aba.ts`, como popover),
  porque a folha deixa a página por baixo e sem toque; nas folhas que sobem do rodapé no celular, ele fica
  no alto da tela, para não cobrir os botões.

#### O uso de verdade

- **Medição:** o Portal do Líder manda o tempo realmente assistido e as visitas (ver **O uso é medido**, em
  Portal do Líder). `portal/UsoNoPortal` grava o tempo por hora, conteúdo, aula e aparelho (`portal_uso`; no
  máximo 120 s por aviso e 3.600 s por hora) e as visitas (`portal_visita`: 30 min sem sinal começam outra).
  Tabelas da `V27`. A aula entrou na `V30`: o tempo gravado antes fica com a aula vazia e conta só no
  conteúdo.
- **A aba:** `GET /api/admin/todos/desenvolvimento/uso` (`rh/UsoDosLideres`) traz cada líder que respondeu o
  diagnóstico (o id é o do convite; nos sem empresa, o número do diagnóstico negativo), a conta do portal pelo e-mail do diagnóstico, os minutos de cada um dos últimos 91 dias,
  as horas por dia, hora e aparelho, os dias com acesso, onde parou em cada conteúdo, as curtidas e as
  indicações. Período, cargo, situação e horários são contas do front.
- **Situação:** **sem acesso** (sem conta no portal); **parou** (21 dias ou mais sem assistir, ou nunca
  assistiu); **desacelerou** (as 2 últimas semanas abaixo da metade do ritmo das 6 anteriores);
  **acelerando** (30% ou mais acima desse ritmo, com pelo menos 1 h nas 2 semanas); **em ritmo** (o resto).
- **Risco de parar** (`riscoPeloUso`), só de quem tem acesso e não parou: dias sem entrar (7 ou mais),
  queda do tempo no mês (25% ou mais), sequência de semanas quebrada e trilha parada (10 dias ou mais).
  Alto a partir de 60 pontos ("Pode parar"), médio a partir de 30 (só na ficha).
- **Indicações:** `POST /api/admin/empresas/{id}/indicacoes` (`{ lideres, conteudo }`) e
  `DELETE .../indicacoes/{lider}/{conteudo}` (`portal/IndicacoesDoPortal`, tabela `portal_indicacao`). Ficam
  no e-mail do líder, então a indicação espera ele criar a conta; quem indicou fica gravado (as 26 de demonstração
  em produção vieram dos gestores, antes de 19/12/2026).

#### O relatório do líder

- **Onde:** no topo da aba Conteúdos do painel do líder ("PDF" e "Baixar Excel", no painel do
  administrador e no Portal do Gestor) e na ação "Relatório PDF" (só do gestor). Só o uso de verdade: nada
  do diagnóstico do líder nem do que é exemplo. Os dados são os que a aba já tem: o Excel e a impressão
  saem do navegador; o PDF de abrir e de baixar, do servidor, com a página que o navegador montou.
- **Os dados:** `acompanhar/desenvolvimento/relatorio-do-lider.ts` (`montarRelatorio`) monta uma vez o que
  os dois formatos mostram: situação, risco de parar com os motivos, os números (último acesso, 30 dias
  contra os 30 anteriores, dias com acesso, semanas seguidas, conteúdos concluídos e quando mais assiste),
  **o que fazer agora** (até 5 passos, cada um com a prioridade: Agir já, Esta semana, Quando puder ou
  Reconhecer), cada conteúdo e os conteúdos indicados. Cada aba tem o seu relatório: as semanas, o dia a
  dia e os horários ficam no **ritmo de estudo**; as notas, nas **avaliações dos módulos** (abaixo).
- **PDF:** um botão só, que abre um menu com **Imprimir**, **Abrir** e **Baixar** (`menu-do-pdf.ts`: o
  botão leva a diretiva `appAbreMenuDoPdf`; o menu é um popover na camada de cima, por cima do painel,
  embaixo do botão ou, sem espaço, em cima; setas, Esc e toque fora). O mesmo relatório
  (`relatorio-impresso.ts`, A4, com a base `impresso-base.css` que o PDF do ritmo também usa) nos três,
  com o líder, a empresa e "Página X de Y" no rodapé de cada folha:
  - **Imprimir:** a impressão do navegador (`impressao-do-relatorio.ts`). O relatório entra no fim da
    página e só ele imprime (`html.imprimindo-relatorio` em `styles.css`); o nome sugerido do arquivo é
    "Relatório - {nome} - {data}". No computador a página volta ao normal quando a impressão fecha; no
    celular, onde a impressão não segura a página, o relatório fica escondido até a próxima impressão ou
    até fechar o painel.
  - **Abrir** (numa aba nova) e **Baixar** (`relatorio-{nome}-{data}.pdf`): o PDF de verdade, gerado no
    servidor. O navegador desenha o relatório fora da tela e manda o HTML, o CSS do componente e as cores
    do tema (`POST .../desenvolvimento/relatorio.pdf`, do gestor ou do painel). O servidor limpa tudo com o
    jsoup (`relatorio/HtmlSeguro`: só tags de texto e de tabela, sem link, imagem nem script; CSS sem
    `url(`, `@import` nem `@font-face`), põe as fontes, o papel A4 e o rodapé (`relatorio/PdfDaPagina`) e
    gera pelo motor dos outros PDFs (Chrome em dev, Gotenberg em produção).
  - Ao abrir o menu, o PDF já começa a ser gerado, para Abrir e Baixar saírem na hora. Fica guardado
    enquanto o relatório não muda (pelo conteúdo, então as atualizações automáticas do Portal do Gestor
    não o descartam) e por até 5 minutos, para o "gerado às" continuar certo. Abrir com o PDF ainda
    gerando abre a aba na hora, com "Gerando o relatório…", e o PDF entra quando chega; se o navegador
    bloquear a aba, o PDF baixa, com um aviso.
- **Excel:** `planilha-do-lider.ts`, gravada sem biblioteca por `compartilhado/xlsx.ts` (zip sem compressão,
  estilos, cabeçalho fixo, filtros, fórmulas com o valor já calculado e escala de cor). Abas: **Resumo**
  (com "Como ler"), **Conteúdos** e **Indicações** (quando há). Sem acesso ao portal, só o Resumo. O
  arquivo: `relatorio-{nome}-{data}.xlsx`.

#### O ritmo de estudo

- **Onde:** a aba **Ritmo de estudo** do painel do líder, no Portal do Gestor e no painel. Só o uso de
  verdade, do dia em que o líder criou o acesso até hoje (no máximo 3 anos).
- **Os dados:** `GET .../desenvolvimento/lideres/{lider}/historico` (`/api/acompanhar/empresas/{id}` do
  gestor, `/api/admin/empresas/{id}` do painel; `rh/UsoDosLideres.historico`, até 1.096 dias): os segundos
  por dia, hora, aparelho e conteúdo, e as visitas. Só carrega quando a aba abre.
  `historico-do-lider.ts` monta os períodos (semanas de 7 dias que terminam hoje; mês, semestre e ano do
  calendário, no horário de Brasília) e `ritmo-do-lider.ts`, o que a aba mostra.
- **A tela:** Semana, Mês, Semestre e Ano, com setas para andar no tempo (trocar o jeito mantém a data);
  o total do período com a comparação com o anterior (o de hoje, até o mesmo ponto do anterior) e, nos
  períodos inteiros dos últimos 91 dias com 5 líderes ou mais, a posição na empresa (mediana e quartis,
  sem ranking); os números (dias com acesso, semanas seguidas ou com vídeo, média, visitas, celular e
  conteúdos concluídos); as barras dos últimos 12 períodos (6 semestres, 4 anos), com o de hoje listrado;
  o dia a dia (a semana, o mês em calendário ou os meses pequenos do semestre e do ano, que abrem o mês
  ao toque), em faixas fixas de minutos, com o detalhe do dia ao tocar; o mapa de calor dia da semana ×
  faixa de horário; o que assistiu no período; a constância (semanas seguidas, o recorde e os últimos 3
  meses contra o ano) e o "Como ler" (os números servem para combinar a rotina, não para avaliar).
- **PDF:** o período da tela (`ritmo-impresso.ts`, A4), pelo mesmo menu e pelo mesmo caminho do relatório
  do líder (imprimir no navegador; abrir e baixar gerados no servidor), com a tabela dos mesmos períodos
  das barras, do mais recente para o mais antigo. O arquivo: `ritmo-{nome}-{período}.pdf` (`2026-08`,
  `2026-2o-semestre`, `semana-…`).
- **Excel:** o histórico inteiro (`planilha-do-ritmo.ts`): **Resumo** (quem é, agora e desde o começo,
  "Como ler"), **Semanas**, **Meses**, **Semestres**, **Anos**, **Dia a dia**, **Horários** e
  **Por conteúdo**. Os números dos períodos são fórmulas (`SUMIFS`/`COUNTIFS`) sobre a aba Dia a dia, com
  os minutos de cada dia inteiros (um dia com vídeo vale ao menos 1 min): os totais batem entre as abas, e
  os horários e os conteúdos repartem o mesmo total. A comparação com o anterior é a da tela. O arquivo:
  `ritmo-{nome}-{data}.xlsx`.

#### As avaliações dos módulos

- **Onde:** a aba **Avaliações** do painel do líder, no Portal do Gestor e no painel. O servidor corrige
  cada tentativa e guarda as respostas. No Portal do Gestor, só as notas; o líder vê só a nota no fim, sem
  saber quais acertou ou errou. Só o painel do administrador (o dono da plataforma) vê também as respostas
  de cada tentativa, pergunta a pergunta e com o gabarito, na tela, no PDF e no Excel.
- **Os dados:** ao terminar a avaliação de um módulo, o portal manda as respostas
  (`POST /api/portal/tentativas`, ver **Avaliação do módulo** no Portal do Líder). `portal/TentativasNoPortal`
  corrige com o gabarito do conteúdo e grava a tentativa em `portal_tentativa` (`V29`): acertos e total,
  começo e fim (o tempo conta até 2 h por tentativa e 30 min por pergunta), o aparelho e as respostas,
  com a chave que o portal gera (mandar de novo, se a rede cair, não duplica). Cada resposta guarda o
  retrato da pergunta na hora (o enunciado, as alternativas com a certa e a explicação): se o conteúdo
  mudar depois, o painel mostra o que o líder viu. Tentativas gravadas antes desse retrato ganham o texto de
  hoje na leitura, sem mudar a correção da época. Refazer é outra tentativa; nenhuma é apagada (só com a
  conta). A aba pede `GET .../desenvolvimento/lideres/{lider}/avaliacoes` quando abre: o do gestor
  (`/api/acompanhar/empresas/{id}`, `rh/UsoDosLideres.avaliacoes`) traz todas as tentativas, numeradas
  módulo a módulo, só com a nota, o tempo e o aparelho (um teste garante que nenhuma resposta sai por
  ali); o do painel (`/api/admin/empresas/{id}`, `rh/UsoDosLideres.avaliacoesNoDetalhe`) traz também as
  `respostas` de cada tentativa (o enunciado, as alternativas, a marcada, a certa, os segundos e a
  explicação). `avaliacoes-do-lider.ts` (`montarAvaliacoes`) monta o que a tela, o PDF e o Excel mostram.
- **A nota:** de 0 a 10, com uma casa (acertos × 10 ÷ perguntas), e passa com 7,0. Em cada módulo, a
  **1ª tentativa** (o que o líder sabia ao terminar as aulas) ao lado da **melhor** (se passou), com a
  última e o número de tentativas. Situação: passou de primeira, passou depois de refazer, abaixo de 7,0
  ou não fez (assistiu às aulas do módulo, pelo ponto em que parou, e não fez a avaliação).
- **A tela:** o PDF e o Excel no topo; a frase do resumo e os números (média na 1ª tentativa e na melhor,
  passou de primeira, avaliações feitas com os módulos assistidos sem fazer, tentativas com o tempo médio
  e o celular); os **pontos de atenção**; e, conteúdo a conteúdo (a atividade mais recente antes), cada
  módulo com a 1ª e a melhor nota, a trilha das tentativas e, ao tocar, cada tentativa com a data, o tempo
  e o aparelho. Datas de outro ano levam o ano.
- **Pergunta a pergunta** (só no painel do administrador, `perguntas-do-modulo.ts`): em cada módulo, o
  resumo ("errou a 2 e a 5", "na última, acertou todas") e cada pergunta com a marca de cada tentativa
  (acertou, errou, não respondeu); ao tocar, as alternativas com a letra do portal, a certa em verde, a
  marcada errada em vermelho e em qual tentativa marcou, o tempo até responder e a explicação. A ordem e
  os textos vêm da tentativa mais recente; pergunta que saiu do conteúdo vai para o fim.
- **Pontos de atenção:** convites para conversar, nunca um rótulo (nota de avaliação mede o que ficou do
  conteúdo, não a competência). No máximo um por módulo, o mais importante, agrupados por tipo, nesta
  ordem: abaixo de 7,0 e sem refazer há 7 dias ou mais; 3 tentativas ou mais e ainda abaixo; assistiu às
  aulas e não fez a avaliação; precisou de 3 tentativas ou mais para passar; e respondeu rápido demais na
  1ª tentativa (menos de 5 s por pergunta). Cada tipo traz uma vez a sugestão "Para a conversa" e os
  módulos, os mais recentes antes; na tela, 3 por tipo e "Ver os outros".
- **PDF:** `avaliacoes-impresso.ts` (A4), pelo mesmo menu e pelo mesmo caminho do relatório do líder
  (imprimir no navegador; abrir e baixar gerados no servidor): o resumo, os pontos de atenção, módulo a
  módulo, todas as tentativas e o "Como ler". No painel do administrador, o título diz "com as respostas"
  e entra a seção **Pergunta a pergunta**, em página própria e com o aviso do gabarito: por módulo, cada
  pergunta com a certa e as marcadas erradas, e a letra de cada tentativa com o tempo. Os sinais de certo e
  errado são desenhados em CSS (`respostas-impresso.css`), porque o PDF do servidor não leva SVG. O
  arquivo: `avaliacoes-{nome}-{data}.pdf`.
- **Excel:** `planilha-das-avaliacoes.ts`: **Resumo** (quem é, os números ligados às outras abas e o
  "Como ler"), **Pontos de atenção**, **Por módulo** (a 1ª nota, a melhor e a última, as tentativas, em
  qual passou e as datas) e **Tentativas** (todas, com a nota e o "Passou" em fórmula sobre os acertos, o
  tempo, os segundos por pergunta e o aparelho). No painel do administrador, o aviso do gabarito no Resumo
  e a aba **Respostas**: uma linha por resposta (conteúdo, módulo, tentativa, data e hora, a pergunta, a
  letra e o texto da marcada e da certa, se acertou, os segundos e a explicação). O arquivo:
  `avaliacoes-{nome}-{data}.xlsx`.

#### O PDF da lista de líderes

- **Onde:** o botão **PDF** ao lado de **Planilha** na seção **Líderes** ("Cada líder"), no Portal do
  Gestor e no painel. Abre o mesmo menu dos relatórios de cada líder (**Imprimir**, **Abrir** e
  **Baixar**, `menu-do-pdf.ts`), com "Gerando…" e "Baixado" no botão. Os dois botões têm 48 px.
- **O que sai:** a lista que está na tela (`relatorio-do-time.ts`): o período, o cargo, o filtro, a busca e
  a ordem viram selos no topo; os números são só de quem está na lista (quantos, quantos entraram no
  período, o tempo assistido e quantos podem parar); e cada líder numa linha, com o cargo, a situação e o
  último acesso, as 12 semanas desenhadas em CSS (na escala do próprio líder, a atual mais forte), o tempo
  no período, o plano (exemplo) e o risco de parar com o motivo principal (o baixo fica discreto; quem
  parou ou não tem acesso fica sem risco). No fim, quantos ainda não responderam o diagnóstico e o
  "Como ler".
- **Como sai:** o componente A4 `time-impresso.ts` (`impresso-base.css` + `time-impresso.css`), pelo mesmo
  caminho dos outros relatórios (`impressao-do-relatorio.ts` e `pdf-do-relatorio.ts`; Abrir e Baixar pelo
  `POST .../desenvolvimento/relatorio.pdf` do gestor ou do painel). O arquivo:
  `lideres-{empresa}-{data}.pdf`. A antiga impressão do navegador só com a tabela (`html.imprimindo`)
  saiu.

#### O painel do conteúdo

- **Onde:** na seção **Conteúdos**, cada cartão de "Onde os líderes param" e cada um dos mais assistidos
  abre o painel do conteúdo, no Portal do Gestor e no painel do administrador (`conteudo-portal-rh.ts`, um
  `<dialog>` como o painel do líder). O endereço leva `?conteudo={conteúdo}`: abrir empilha no histórico
  (o voltar do navegador fecha) e passar de conteúdo troca sem empilhar. As setas da tela e ← → do
  teclado passam ao anterior e ao próximo, na ordem dos cartões ("3 de 12"); Esc fecha. No celular ocupa a
  tela inteira; do tablet em diante abre no meio, grande; no computador (a partir de 1024 px) se divide em
  dois, com o resumo sempre à vista à esquerda e as abas à direita. Tudo respeita o cargo escolhido na aba.
- **O resumo:** a frase do conteúdo (quantos concluíram, onde param e quanto gostaram); a barra de quem
  concluiu, está em andamento, parou ou não começou (tocar num estado abre a aba Líderes só com eles; quem
  não tem acesso ao portal fica fora da barra, num link embaixo); as ações e os números.
- **Os estados:** **parou** (começou, não concluiu e não avança há 14 dias ou mais, `PAROU_HA`), **em
  andamento**, **concluiu** (todas as aulas; rever não tira a conclusão), **não começou** e **sem acesso ao
  portal**.
- **As abas:**
  - **Visão geral:** o relatório em PDF e Excel, a comparação com os outros conteúdos que o time começou
    (concluíram e gostaram, em pontos), as 12 semanas (quantos começaram e concluíram) e quando e onde
    assistem (dia × horário e aparelho, com o período de 7, 30 ou 90 dias da aba).
  - **Aula a aula** ("Aulas" no celular; **Onde param** no conteúdo de um vídeo só): até que aula os líderes
    chegam, quem parou em cada uma e em que ponto do vídeo, o tempo em cada aula e quem reviu (o tempo na
    aula passou da duração em 15%, e em pelo menos 30 s). O tempo por aula vem da `V30` em diante.
  - **Líderes:** um por linha, quem precisa de atenção primeiro (os que pararam, há mais tempo primeiro;
    em andamento; concluíram; não começaram; sem acesso), com filtro por estado, busca e ordem. Tocar abre o
    painel do líder por cima, e as setas dele andam pela lista de onde ele saiu.
  - **Avaliações** (só quando o conteúdo tem): as faixas da melhor nota e cada módulo com a 1ª e a melhor
    nota. No painel do administrador, também cada pergunta pela 1ª tentativa de cada líder (quantos
    acertaram e as alternativas, com a certa), com o aviso do gabarito.
- **Ações** (só o gestor; o painel do administrador só olha): a mais urgente primeiro, cada uma com a
  mensagem pronta pelo WhatsApp ou pelo e-mail: lembrar quem parou, indicar aos que não começaram (grava a
  indicação, como o Indicar da aba), parabenizar quem concluiu e convidar quem não tem acesso ao portal. A
  aba Líderes filtrada tem a ação da lista.
- **Os dados:** a aba já tem o andamento de cada líder, as curtidas, as indicações e o tempo dos últimos 91
  dias. Quando o painel abre, `GET .../desenvolvimento/conteudos/{conteudo}` (`rh/UsoDosLideres.doConteudo`)
  traz, de cada líder que respondeu, quando começou e a última vez, o tempo no total e em cada aula desde
  sempre (`portal/UsoNoPortal.noConteudo`) e as tentativas das avaliações, só com a nota. A rota do painel
  (`/api/admin/empresas/{id}`) traz também as respostas da 1ª tentativa de cada módulo e as perguntas como
  os líderes viram; a do gestor (`/api/acompanhar/empresas/{id}`) manda `respostas` e `perguntas` nulos. A
  resposta fica guardada por 2 minutos. `conteudo-na-equipe.ts` (`painelDoConteudo`) junta tudo, e as
  mesmas contas servem a tela, o PDF e o Excel.
- **PDF:** o botão do relatório (e a ação "Relatório PDF" do gestor) abre o menu dos outros relatórios
  (**Imprimir**, **Abrir** e **Baixar**; Abrir e Baixar gerados no servidor pelo
  `POST .../desenvolvimento/relatorio.pdf`). `relatorio-do-conteudo.ts` (`montarRelatorioDoConteudo`) e
  `conteudo-impresso.ts` (A4): os números, aula a aula (ou o vídeo), quem parou, cada líder (na tabela, só
  quem começou; quem não começou ou não tem acesso vem só pelo nome, no fim), as avaliações dos módulos, a
  seção **Pergunta a pergunta · 1ª tentativa** (só no painel, com o aviso do gabarito), semana a semana e o
  "Como ler" (que muda no conteúdo de um vídeo só e sem avaliação). O título de cada seção nunca fica
  sozinho no pé da folha: `.cabeca` em `conteudo-impresso.css` reserva o espaço do cabeçalho da tabela e da
  primeira linha. O arquivo: `conteudo-{nome}-{data}.pdf`.
- **Excel:** `planilha-do-conteudo.ts`: **Resumo** (o conteúdo, a frase, os números ligados à aba Líderes
  e o "Como ler"), **Aula a aula** (**O vídeo** no conteúdo de um vídeo só), **Líderes**, **Avaliações**
  (quando há), **Perguntas** (só no painel, com o aviso do gabarito no Resumo) e **Semanas**. O arquivo:
  `conteudo-{nome}-{data}.xlsx`.
- **Fora, por decisão:** o comentário opcional ao avaliar o conteúdo no portal e a comparação com o portal
  inteiro (todas as empresas juntas). O prazo nas indicações (o líder vê a data e o painel mostra quem está
  atrasado) fica para outra entrega.

#### Dados de teste (só no banco local)

`scripts/dados-de-teste/popular.mjs` cria a empresa **Vale Norte Logística (teste)**
(`/portal-gestor/valenorte`) com 60 líderes fictícios (`@valenorte.example`, sem WhatsApp de verdade):
52 responderam, cada um com o diagnóstico, a conta no portal (com senha inutilizável) e 13 semanas de uso
que terminam ontem (aula a aula, com a aula mais revista de cada conteúdo, como o player grava desde a
`V30`, e com as tentativas das avaliações dos módulos que terminaram, em `portal_tentativa`:
quem fica abaixo de 7,0 costuma refazer, e os apressados respondem em segundos), cobrindo todas as situações,
e 8 ainda não responderam. Cinco veteranos já usavam o portal há mais de um ano (o primeiro, há mais de
dois), com férias em janeiro e julho e meses mais fortes e mais fracos, para o ritmo de estudo ter mês,
semestre e ano: de preferência Helena Bittencourt, Raquel Siqueira, Bruno Cavalcanti, Mariana Esteves e
Gustavo Rezende, quando o sorteio do perfil deixa (o script lista os da vez). Quem vê o catálogo inteiro
revê um concluído, que continua concluído (com a data da primeira vez) e guarda o ponto da revisão, como no
portal. O script fica fora das
migrações; rodar de novo apaga a empresa de teste e cria tudo com as datas de hoje (e ids novos).

```bash
node scripts/dados-de-teste/popular.mjs --seu-email voce@exemplo.com   # cria (ou recria)
node scripts/dados-de-teste/popular.mjs --limpar                       # só apaga
node scripts/dados-de-teste/popular.mjs --sql                          # mostra o SQL, sem rodar
```

Com `--seu-email`, você entra como um dos líderes: o diagnóstico copia as suas respostas e o gestor deixa
duas indicações para você. Assista no seu Portal do Líder e o uso aparece na aba (o script não mexe na sua
conta). A empresa não tem gestor nem prazo, então nenhum e-mail sai para ela. Para ver a aba, entre no
Portal do Gestor com o e-mail e a senha do painel (a equipe vê todas as empresas) ou abra a empresa no
painel.

Para ver a **Minha jornada** cheia, o script cria também a **Clara Vasconcelos**, a líder de demonstração
(além dos 60, com um sorteio à parte: os outros líderes saem iguais com ou sem ela). Ela está no portal há
mais de um ano. Tem meta da semana (15 min e, depois de três meses, 30 min), férias em dezembro e julho e
uma semana de folga há seis semanas, todas em pausa, e uma semana abaixo da meta no gráfico das últimas
12. Tem também horário agendado (segundas e quartas, às 7h30), dois conteúdos em andamento e a Minha
lista. Nas avaliações, refez algumas, tem um módulo abaixo de 7,0 e uma avaliação por fazer. Dos
certificados, a maioria já foi emitida, dois estão prontos para abrir e dois esperam a avaliação. São três
diagnósticos (Travada, Platô e Ascensão, com a Visibilidade de foco), os dois primeiros pelo link aberto.
O gestor fez quatro indicações. A **Priscila Moraes** (a primeira que chegou há pouco ao portal) mostra os
primeiros passos. As duas entram com senha em `/portal-lider/entrar`. O e-mail e a senha ficam em
`scripts/dados-de-teste/acesso-de-teste.txt`, fora do git; o script troca as senhas a cada rodada e apaga
o arquivo com `--limpar`.

### Desenvolvimento no painel (a ficha de cada líder)

O **Desenvolvimento** do painel (`/administrador/desenvolvimento`, no menu do painel) é, desde 19/12/2026, o único
lugar que acompanha o uso do Portal do Líder e, desde 20/12/2026, uma tela só com todos os líderes: os das empresas e
os que vieram sem empresa juntos, para a equipe não precisar entrar empresa por empresa. `DesenvolvimentoRh` mostra
só as seções de verdade e deixa o painel agir por todos (lembrar, parabenizar, convidar e indicar), com a API em
`/api/admin/todos` (`rh/AdminTodosController`). Cada líder leva o selo da empresa de onde veio ("Sem empresa", só
com o contorno, para quem fez pelo link geral; no painel do líder, também a empresa que ele digitou). O filtro
"Empresa de onde o líder veio" (todas, cada empresa ou sem empresa) fica no endereço (`?empresa=`: o id; `0`: sem
empresa) junto com `?secao=`, `?lider=` e `?conteudo=`; "De onde eles vêm", na visão geral, conta cada empresa e
leva ao filtro. Na lista de todos, um e-mail aparece uma vez só, com o diagnóstico concluído mais recente
(`ParticipacaoService.deTodos`), e a equipe do painel fica de fora; o id do líder é o do convite e, nos sem empresa,
o número do diagnóstico negativo (`idNaListaDeTodos`). Os endereços antigos (`/administrador/empresas/{id}/desenvolvimento`
e `/administrador/geral/desenvolvimento`) abrem esta tela já filtrada. No menu do painel, o celular mostra Empresas e
Desenvolvimento (Diagnóstico Geral, Conteúdos, Loja e Comunidade ficam no menu da conta até caberem).
As chaves de ranking e de Loja de cada empresa saíram: o ranking é um só para todos e a Loja segue a chave geral.
Na aba Avaliações de cada líder,
o painel recebe também as respostas, pergunta a pergunta (ver **As avaliações dos módulos**).
Na barra das seções, a barra prende logo embaixo do cabeçalho do painel, no celular e no computador (variáveis
`--secoes-*` em `navegacao.css` e `secoes.css`).

No painel de cada líder vem, antes de "Como o gestor vê", a **Ficha do painel** (`admin/desenvolvimento/`),
com dados de verdade, para acompanhar o líder e para a SDR ligar oferecendo o portal quando a empresa não
compra: WhatsApp, ligar e e-mail; o diagnóstico individual (faixa, pontuação, dimensões, a mais fraca e o
link para o diagnóstico completo); e o Portal do Líder (conta desde, último acesso, cada conteúdo com a parte
feita e onde parou, desafio, Minha lista e do que gostou; as notas ficam na aba Avaliações). O gestor nunca vê.

- `GET /api/admin/todos/desenvolvimento` (`rh/FichasDosLideres`) junta os líderes que responderam
  (`ParticipacaoService.responderam`, o mesmo id do líder na aba), a conta ativa do portal pelo e-mail do
  diagnóstico com o estado guardado (`portal/AtividadeNoPortal`) e os nomes dos conteúdos e aulas
  (`CatalogoService.mapa()`). A parte feita conta as aulas antes da atual mais o pedaço visto dela; 100%
  só com o conteúdo concluído, que continua 100% quando o líder revê. A data é a da conclusão
  (`concluidoEm`; nos registros de antes, o `quando`) e, se ele voltou depois, vem também a "Última
  atividade".
- **LGPD:** a ficha avisa que o líder só autorizou o uso dos dados para gerar e enviar o diagnóstico. Antes
  da SDR ligar oferecendo, é preciso um consentimento para ofertas.

### Apresentação para a diretoria (painel)

A reunião com a diretoria da empresa é de quem administra o painel: é ali que o resultado vira a conversa
sobre o que a empresa pode fazer. Na aba **Resultado** da empresa (`/administrador/empresas/{id}/resultado`),
o cartão "Reunião com a diretoria" mostra a capa de verdade, "Começar a apresentação", o PDF do painel (com
as ações) e quem assina as telas (com o link para Sua marca); embaixo vem o mesmo resultado que o gestor vê,
com as ações. A apresentação só existe com o resultado aberto (3 respostas ou mais). Pasta
`admin/apresentacao/` (as telas), `admin/resultado/` (a aba e as notas) e `admin/sua-marca/` (a página da
marca dona do diagnóstico).

- **O gestor recebe só o diagnóstico.** A página do RH, o PDF do resultado e o PDF anexo ao e-mail final não
  trazem as ações por faixa nem a ação de cada dimensão (`RelatorioEmpresaDados.semAcoes()`): o plano fica
  para a reunião. No PDF do gestor, a página das faixas vira "O que cada faixa quer dizer". O painel usa
  `/api/admin/empresas/{id}/resultado` e `/painel-rh` (com as ações); `relatorio.html?paraGestor=true`
  mostra a versão do gestor.
- **Visual de sala de conselho:** todas as telas são escuras, no fundo da tinta da empresa misturada com preto,
  com luz suave de um canto e grão de filme. Números grandes, finos e estreitos (Bricolage em peso 300 e
  largura 75%), legendas pequenas em caixa-alta espaçada e linhas finas no lugar de etiquetas e cartões. O
  destaque que a paleta garante legível sobre a tinta (`destaqueSobreTinta`, em `--ap-destaque`) vai na
  curva e nos números de capítulo. Movimento lento e calmo; a foto da capa se move devagar (efeito Ken Burns).
- **As duas marcas:** a da empresa cliente (logo, foto da entrada e paleta, aplicada só nas telas) e a de quem
  apresenta: a marca dona do diagnóstico, uma só para o painel, configurada na página **Sua marca**
  (`/administrador/sua-marca`, na navegação do painel e no menu da conta). Ali ficam o nome, a logo e o
  site, com a prévia da capa, do rodapé e do encerramento ao lado, mudando enquanto você edita; vale para
  todas as apresentações (tabela `apresentador`, linha única; logo no bucket em
  `apresentador/logo-v{n}.png`; `/api/admin/apresentador`).
- **Quem apresenta é o usuário logado:** o encerramento traz "Fale com" com o nome, o e-mail e o WhatsApp de
  quem está no painel (é quem a diretoria procura depois), mais o site da marca. Cada usuário cadastra o
  próprio WhatsApp em Usuários (`usuario.whatsapp`, só os dígitos, com a regra de `Telefones`); a sessão
  (`/api/auth/sessao`) já devolve o contato. A aba Resultado e a página Sua marca mostram qual contato vai
  aparecer e avisam quando falta o WhatsApp. Na capa, "Apresentado por" no canto; no rodapé de cada tela, a logo pequena ao
  lado do número. Sem nome e sem logo, as telas levam só a marca da empresa. Cada logo é lida no navegador
  (`compartilhado/logo-no-escuro.ts`): vazada e de uma cor só, vira branca sobre o escuro; senão, vai numa
  placa clara (uma logo de duas cores viraria um borrão branco).
- **Endereço:** `?apresentar=3` é a tela 3 (o "voltar" do navegador fecha; recarregar volta para a mesma
  tela). Os números são os da foto aberta ao começar: a página continua atualizando por trás, mas nada muda
  no meio da reunião.
- **Roteiro** (`roteiro.ts`): cada tela tem um título que já diz a conclusão ("Na média, o grupo está no
  platô", "Quase metade dos líderes está em ascensão") e as notas do que dizer, na voz de quem apresenta de
  fora ("A carreira dos seus líderes"). Capa ("Confidencial", preparado para a diretoria, a data da reunião e
  a base de respostas), agenda e quatro capítulos, cada um com a sua tela de abertura (número grande vazado):
  01 O retrato do grupo (participação, com uma pessoa por líder ou, acima de 240, um anel; índice médio, com a
  régua de 0 a 100), 02 A curva da carreira (os líderes caindo em ordem de índice, nunca na de chegada; o que
  cada faixa quer dizer), 03 Onde a carreira trava (dimensões e, no resultado final, cargos) e 04 O que fazer
  (uma tela por faixa com líderes, a travada primeiro). Capítulo sem telas sai da agenda e a numeração se
  ajusta. Fecham o resumo e o encerramento ("Obrigado.", a sua marca e o contato). Nada identifica um líder,
  mesmo o painel sabendo quem respondeu.
- **Comandos:** setas, PageUp/PageDown e Espaço (o passador de slides manda essas teclas), número + Enter vai
  direto para a tela, Home/End, B ou ponto escurece a tela, G mostra todas as telas (miniaturas de verdade), F
  liga a tela cheia e Esc fecha o que estiver por cima (ou sai). Clique ou toque à direita avança e à esquerda
  volta; no celular, deslizar também. Aberta por um clique no computador, já entra em tela cheia, e a tela do
  notebook não apaga durante a apresentação (Wake Lock). Os comandos somem com o mouse parado.
- **Tamanhos:** um palco 16:9 que cabe em qualquer tela, com tudo medido em `--u` (1% da largura do palco):
  a mesma tela serve à TV, ao notebook, ao celular deitado e às miniaturas. No celular em pé, o palco ocupa a
  tela toda e as colunas viram uma pilha.
- **Notas do apresentador** (`/administrador/empresas/{id}/notas?apresentar=3`, botão "Notas", só no
  computador): outra janela, sem o cabeçalho do painel, com a tela de agora, a próxima, o que dizer e o tempo.
  As duas janelas andam juntas pelo `BroadcastChannel` (`diagnostico-lider:apresentacao:{empresaId}`), sem
  passar pelo servidor: o passador funciona em qualquer uma. Abrir a janela das notas pode tirar a TV da tela
  cheia: aperte F de novo na janela da TV.
- **Estilos:** as telas usam CSS global com o prefixo `ap-`, em quatro arquivos (`tela-base.css`,
  `tela-graficos.css`, `tela-blocos.css` e `tela-celular.css`, por causa do limite de 12 kB por folha de
  estilo). O de celular vem por último porque sobrepõe os outros. A paleta da empresa entra por `variaveisDoTema()` no `[style]` das
  telas, da apresentação e das notas, sem pintar o painel em volta.

### Modo Palco (a curva da plateia ao vivo)

Para o meio da palestra, quando a empresa não mandou o diagnóstico completo antes (ou além dele). Todo
palco é de uma empresa cadastrada (aba **Palco** da empresa no painel). É anônimo de ponta a ponta: ninguém
digita nome, e-mail ou WhatsApp, e o palco não cria líderes, contatos nem eventos na linha do tempo.

- **Na plateia** (`/p/{codigo}`, o código curto vai no QR Code): abertura ("Anônimo: você não precisa se
  identificar"), 3 perguntas (um toque escolhe e avança) e o resultado: a própria faixa, o índice, o ponto
  na curva e um primeiro passo. O aparelho guarda a resposta (`palco:{codigo}` no `localStorage`):
  recarregar mostra o resultado de novo, e "Responder de novo" troca a resposta em vez de somar outra (o
  POST manda `substitui` com o id anterior; a coluna `vezes` conta as trocas). Sem identificação, quem conta
  é o aparelho: outro navegador vira outra resposta.
- **Questionário relâmpago** separado do completo (`palco-relampago`, V19): começou com as mesmas 3
  perguntas, dimensões e faixas da versão 1 do diagnóstico. As perguntas definitivas entram numa versão 2.
  Cada palco guarda a versão de quando foi criado; a conta é a mesma do diagnóstico (`CalculadoraResultado`).
- **O telão** (`/telao/{chave}`): abre em qualquer computador só com o link (a chave é longa e aleatória),
  sem login no painel, e busca as respostas a cada 3 segundos. Quatro momentos, trocados pelo passador de
  slides ou pelo teclado (→ e ← também; C volta à coleta, R vai à revelação, D ao diagnóstico, F tela cheia):
  - **coleta:** QR Code, o endereço para digitar, o contador e um ponto por pessoa, solto num lugar
    sorteado só pelo id da resposta e flutuando devagar: enquanto a sala responde, ninguém vê a faixa de
    ninguém (nem a da primeira pessoa). Embaixo, o ritmo da sala: "+N chegaram no último minuto" (ou, antes
    de alguém chegar, "aponte a câmera para o QR Code"). O QR Code pulsa devagar enquanto recebe respostas;
  - **revelação:** cada ponto voa até o seu lugar na curva (espalhado na faixa e em volta do traço, porque
    3 perguntas dão poucas notas), ganha a cor da faixa numa varredura da esquerda para a direita, e só então
    vêm os percentuais de cada faixa e a frase sobre a sala ("A maioria desta sala está no platô"), com a
    leitura da faixa escrita para a empresa. Voltar para a coleta solta os pontos de novo;
  - **cada pergunta:** barras com o percentual de cada opção, da que mais trava (rosa) à que mais move (verde);
  - **diagnóstico da sala** (o fecho, tecla D): entra em três tempos. Primeiro a sala em 10 pessoas e o
    veredito ("8 em cada 10 líderes desta sala estão com a carreira parada", juntando travada e platô; com a
    maioria em ascensão, o veredito vira o risco de perdê-los). Depois uma prova por pergunta: o percentual
    de quem escolheu as respostas da metade de baixo da escala, com a frase de alerta da pergunta
    (`pergunta.alerta`, V19; as mais fortes em destaque). Por último, o recado para a empresa: "O líder direto
    responde por pelo menos 70% da variação no engajamento da equipe (Gallup). Cada carreira parada leva um
    time junto." As perguntas definitivas do palco trazem os seus alertas.
- **A festa de cada chegada** (`telao-efeitos.css`): a cada resposta nova, o ponto cai com um quique e
  estoura em duas ondas e dez faíscas, o contador conta até o número novo e pula com um "+N", e a curva
  acende por um instante. O brilho embaixo da curva cresce com a sala (escala logarítmica, no máximo com
  300 pessoas). Ao passar de 10, 25, 50, 75, 100, 150, 200, 250, 300, 400, 500, 750 e 1.000 respostas
  durante a coleta, o número toma a tela com confetes ("líderes já responderam!"). Quem já estava na sala
  quando o telão abriu não é comemorado de novo, e com o "reduzir movimento" do sistema ligado nada anima.
- **Detalhes do telão:** o id inteiro da resposta nunca vai para o telão (ele abre o resultado da pessoa):
  vão só os 8 primeiros caracteres. Mantém a tela acesa (Wake Lock). Tudo é medido em `--u` (1% da largura,
  limitado pela altura): numa tela mais larga que 16:9 (janela comum do navegador, monitor ultralargo), o
  conteúdo fica num palco 16:9 no meio, e a legenda da revelação nunca passa de três linhas, para não
  encostar nos percentuais.
- **No painel:** criar (o QR Code e o link do telão saem na hora), renomear, encerrar e reabrir as respostas,
  o kit do QR Code para o slide e **a sala até agora** (respostas, índice médio e quantas pessoas em cada
  faixa), que se atualiza sozinha a cada 10 segundos enquanto o palco recebe respostas. A planilha Excel traz
  as respostas anônimas (quando, faixa, índice, a escolha de cada pergunta e quantas vezes o aparelho
  respondeu). **Zerar respostas** apaga os testes de antes da palestra sem trocar o QR Code nem o link do
  telão; **Excluir** apaga o palco e as respostas.
- **Proteção:** até 600 respostas por IP a cada 10 minutos (o Wi-Fi do evento pode juntar a plateia toda no
  mesmo IP).

| Método | Caminho                                                   | O que faz                                      |
|--------|-----------------------------------------------------------|------------------------------------------------|
| GET    | `/api/admin/empresas/{id}/palcos`                         | Os palcos da empresa, com o resumo da sala (respostas, índice médio e faixas) |
| POST   | `/api/admin/empresas/{id}/palcos`                         | Cria (`{ titulo }`)                            |
| PUT    | `/api/admin/empresas/{id}/palcos/{palco}`                 | Renomeia (`{ titulo }`)                        |
| POST   | `/api/admin/empresas/{id}/palcos/{palco}/encerrar`        | Para de receber respostas (`/reabrir` volta)   |
| DELETE | `/api/admin/empresas/{id}/palcos/{palco}`                 | Exclui o palco e as respostas                  |
| DELETE | `/api/admin/empresas/{id}/palcos/{palco}/respostas`       | Zera as respostas (mantém o QR Code e o telão) |
| GET    | `/api/admin/empresas/{id}/palcos/{palco}/respostas.xlsx`  | As respostas anônimas em Excel                 |

### Portal do Líder

**Um portal só para todos os líderes (desde 19/12/2026).** A comunidade, o ranking e a Loja juntam os líderes de
todas as empresas e os que vieram sem empresa (migração V46). A empresa de onde o líder veio é a do diagnóstico mais
recente e aparece ao lado do nome na comunidade (posts, respostas, perfil, busca) e no Top 10, quando o nome está
ligado; o líder esconde em Meu perfil, "Mostrar minha empresa" (`portal_conta.empresa_visivel`,
`PUT /api/portal/perfil/empresa`). No Top 10, quem não ligou o nome aparece só como "Líder", sem empresa, e a V46
zerou `nome_no_ranking` (o público mudou, cada um escolhe de novo). Nenhuma empresa vê o uso do portal: o Portal do
Gestor ficou só com o diagnóstico (participação e resultado do grupo) e o Desenvolvimento existe só no painel do
administrador (uma tela só com todos os líderes), que vê e age por todos os líderes (lembrar, parabenizar, convidar e indicar). As indicações aparecem
como "Indicados para você". A comunidade é uma só (`comunidade = 'aberta'`, `RegrasDaComunidade.ABERTA`, título
"Comunidade do Portal do Líder"); `comunidade_membro.empresa_id` guarda de onde o líder veio e acompanha a empresa a
cada acesso. As regras e o Escrever lembram que salários, reajustes, benefícios e planos da empresa ficam fora (há
líderes de várias empresas lendo). O ranking é um só (`PontoPortalRepository.colocados`), sem gestores de nenhuma
empresa e sem a equipe; as chaves de ranking e de Loja de cada empresa saíram (`empresa.ranking_ligado` e
`empresa.trocas_ligadas` apagadas): a Loja segue só a chave geral. Na primeira visita depois da mudança, o líder vê
uma vez o aviso "Agora o portal junta os líderes de todas as empresas" (chave `portal-unico` no estado da conta).

A plataforma de desenvolvimento para quem fez o diagnóstico, com as trilhas e palestras da Alê Prates e
de mentores, no formato de streaming, em `/portal-lider`. Os conteúdos vêm do painel (ver **Conteúdos do
portal**, logo abaixo): o portal lê os publicados e os "em breve" em `GET /api/portal/catalogo`, todos
liberados. O catálogo de exemplo (`portal/catalogo-exemplo.ts`, mentores fictícios menos a Alê Prates)
só serve para entrar no painel como rascunho. O desktop veio primeiro; o celular é a próxima etapa (as
telas de entrada, o player e a avaliação já nasceram para o celular).

- **Quem tem acesso:** o e-mail de quem concluiu um diagnóstico, dos gestores das empresas (a lista que
  recebe os relatórios) e da equipe do painel. É a mesma conta do Portal do Gestor (conta única).
- **A equipe do painel** (os usuários ativos de Usuários) entra com o e-mail e a senha do painel, sem
  criar acesso: a conta do portal nasce no primeiro acesso, com o nome do painel e uma senha aleatória
  que não vale para nada. Para ela vale só a senha do painel (uma conta do portal criada antes passa a
  usar a do painel). Trocar a senha no painel, desativar ou reativar a pessoa, ou trocar o e-mail dela
  (feito por outra pessoa), derruba os aparelhos dela no portal (`usuario.credenciais_em` depois do
  início da sessão): uma sessão aberta com a senha do próprio portal nunca passa a valer como equipe. Ela não recebe código: pedir um (criar
  o acesso ou esqueci a senha) manda o e-mail `acesso-portal-equipe`, que explica o caminho (a tela
  responde igual a todos, para não revelar quem é da equipe), e o cadastro e a troca de senha com
  código respondem 409. Os erros de senha no portal contam no mesmo e-mail do freio do painel
  (`ProtecaoLogin`: 5 por e-mail, somando as duas portas); o IP do portal tem o freio do próprio
  portal, para líderes na mesma rede não travarem o painel. A conferência é uma só, do mesmo custo,
  para quem é e para quem não é da equipe. O menu da conta do painel tem "Abrir o Portal do Líder".
- **Contas** (`portal/`, tabelas `portal_conta`, `portal_codigo`, `portal_acesso` e `portal_estado`):
  - **Criar acesso** (`/portal-lider/criar-acesso`): nome, e-mail e senha (8 caracteres ou mais),
    confirmados com um código de 6 números no e-mail (vale 10 minutos, 5 tentativas, uma vez; o hash
    SHA-256 fica no banco). Para quem não tem acesso, responde igual e não manda nada. Quem já tem conta
    é avisado e vai para Entrar.
  - **Entrar** (`/portal-lider/entrar`) e **Esqueci a senha** (`/portal-lider/esqueci-a-senha`: o código
    e a senha nova; trocar a senha derruba as sessões dos outros aparelhos).
  - **Sessão:** cookie `ACESSO_PORTAL` HttpOnly em `/api` (vale também no Portal do Gestor), 30 dias
    desde o último uso, com o hash do token no banco. Limites: 3 códigos por e-mail e 10 por IP, e
    5 erros por e-mail e 20 por IP, a cada 15 minutos. O e-mail ou a senha errados têm a mesma resposta
    (e o mesmo tempo) para conta que existe e que não existe.
  - **Guardas:** as páginas pedem a conta (`exigeConta`) e voltam para onde a pessoa ia depois de entrar
    (`?volta=`, só endereços de dentro do site). Se a sessão cai no meio do uso (saiu em outro aparelho,
    trocou a senha), a pessoa volta para Entrar com o aviso.
  - **A tela de entrada:** um mural de capas do catálogo passando devagar ao fundo (no celular, uma faixa
    no alto), com o formulário por cima; rótulos dentro dos campos, mostrar a senha, o código em seis
    casas que o celular preenche sozinho e o reenvio depois de 30 s.
- **O que a pessoa faz fica na conta** (`GET`/`PUT /api/portal/estado`): Minha lista, avaliações, onde
  parou e lembretes acompanham a pessoa no celular e no computador.
- **Personalizado pelo diagnóstico:** a faixa e a dimensão mais fraca do diagnóstico mais recente montam
  o destaque e as fileiras ("Indicados para quem está no platô", "Porque o seu diagnóstico mostrou:
  Direção") e o "Indicado para você" dos títulos. A fileira da dimensão junta os conteúdos dos temas que o
  painel ligou a ela (aba Temas), pelo código da dimensão (`dimensaoFracaCodigo`), que não muda quando o
  nome muda. Sem nenhum tema ligado à dimensão, a fileira não aparece. Quem não fez o diagnóstico (o
  gestor, a equipe) vê primeiro "Para quem lidera líderes".
- **Indicados para você:** os conteúdos que o painel indicou (aba Desenvolvimento; os antigos, dos gestores) abrem o Início,
  antes de qualquer fileira, sem os que a pessoa já concluiu (o campo `indicados` da pessoa na sessão).
- **O uso é medido** para a aba Desenvolvimento do painel (`portal/uso-do-portal.ts`): só o tempo com o
  vídeo tocando (entre dois sinais do Vimeo conta no máximo 5 s; pular para a frente não conta), enviado em
  `POST /api/portal/uso` a cada 30 s assistidos, ao pausar, trocar de aula, sair do player e esconder a
  página (`keepalive`), com o conteúdo, a aula e o aparelho (celular: tela de toque com o lado menor abaixo de 600 px;
  o tablet conta como computador). Abrir o portal e mudar de página mantêm a visita (no máximo um aviso a
  cada 5 min). Quem fez o diagnóstico por uma empresa vê uma vez o aviso "{empresa} acompanha o seu uso do
  portal" (o que assiste, por quanto tempo e as notas das avaliações; o resultado individual, não), que some com o "Entendi"
  (guardado na conta), e a mesma frase fica no menu do perfil.
- **Convites:** o fim do resultado (`/resultado/{id}`) tem a chamada "Continue no Portal do Líder"
  (`/portal-lider/criar-acesso?diagnostico={id}`, com o nome e o e-mail já preenchidos; quem já tem conta
  vê "Entrar no portal"), e o e-mail do diagnóstico traz o mesmo convite.
- **Páginas:** Início, uma por categoria (`/portal-lider/{slug}`: Trilhas, Palestras…, com seletor de temas), Em alta, Minha jornada
  (ver **Minha jornada**, logo abaixo), Navegar por
  tema (filtros na URL: `?tema=`, `?categoria=`, `?ordem=`), Mentores (`/mentores` e
  `/mentores/{id}-{nome}`), a busca (`/busca?q=`, os resultados aparecem enquanto a pessoa digita; os
  mentores, pelo nome ou pela especialidade, vêm antes dos títulos), o player (`/assistir/{id}?aula=`) e
  a avaliação do módulo (`/avaliacao/{id}/{módulo}`).
- **Mentores** (`portal/paginas/mentores-pagina.ts`; só aparecem os que ensinam em algum conteúdo à mostra):
  - no topo, o carrossel (`mentores-carrossel.ts`): todos os mentores, na ordem do painel, um por vez
    num banner grande. O título "Mentores" fica só para os leitores de tela (o menu de cima já mostra a
    aba marcada): na vista, o banner é só o mentor, com o alto limpo para a imagem. A imagem é a capa
    enviada no painel; sem ela, a capa montada com a foto; sem foto, as iniciais (`portal/mentor-midia`,
    a mesma da página do mentor), com um zoom lento;
  - no banner, numa pilha só, embaixo e à esquerda, longe do rosto (`mentores-carrossel-texto.css`):
    "Mentoria · N conteúdos", o nome, a especialidade, a frase (até 2 linhas), os conteúdos dele (no
    computador) e um botão só, o "Conhecer mais" (branco, abre a página do mentor; no celular, na largura
    toda). Um toque no banner, fora do botão e dos conteúdos, também abre a página do mentor;
  - no computador (a partir de 1100 px), "Conteúdos com {nome}": até 3 conteúdos dele entre a frase e o botão
    (`mentores-carrossel-conteudos.css`). O vão nasce com a altura natural deles e é o único que encolhe
    quando a coluna do texto aperta: primeiro o respiro de cima, depois os cartões (de 184 até 128 px,
    pelo container query do vão), e eles saem quando nem isso cabe; os conteúdos continuam a um toque no
    "Conhecer mais". Nas telas baixas (até 880 px de altura, como os notebooks), o nome segue também a
    altura e os respiros encolhem: mesmo com o perfil completo (especialidade e frase), os conteúdos cabem
    junto. O cartão é o das fileiras (`PortalCartao`): o mouse parado abre a prévia (com o Assistir), o
    clique abre os detalhes, e o nome do conteúdo diminui pela variável `--pl-capa-nome-tamanho` do
    `PortalCapa`;
  - troca a cada 7 s: o anel verde enche em volta do rosto da vez, e os rostos embaixo escolhem o
    mentor (no teclado, setas, Home e End, como abas). Tem pausa e setas; no celular, o dedo arrasta o
    banner para os lados. Para de trocar com o mouse em cima, o foco do teclado dentro, o dedo no
    banner, a janela de detalhes ou a prévia aberta, a aba escondida ou o banner fora da tela; com
    "menos movimento" no aparelho, começa parado e sem zoom;
  - cada visita começa no mentor seguinte ao da anterior (`localStorage`), e o voltar do navegador
    reabre no que estava no topo (`sessionStorage`);
  - embaixo, "Todos os mentores": um cartão em pé por mentor, na ordem do painel, com a foto (sem ela,
    as iniciais), o nome, a especialidade e quantos conteúdos ele tem.
- **Página do mentor** (`portal/paginas/mentor-pagina.ts`, `/mentores/{id}-{nome}`; vale o id, e um
  endereço com o nome antigo vira o de agora):
  - a capa de ponta a ponta (`portal/mentor-midia`, a mesma do carrossel da tela Mentores): a enviada
    no painel; sem ela, uma montada com a foto (a própria foto desfocada ao fundo e a foto nítida à
    direita, em cima no celular); sem foto, o fundo desenhado com as iniciais;
  - os trailers dos conteúdos dele passam na capa (`mentor-trailers.ts` e `.css`): o rosto abre a página
    e, depois de 2,5 s, os trailers entram sem som, um por vez (o do conteúdo principal primeiro: o que a
    pessoa começou; senão, o mais visto), com o rosto de volta entre um e outro e no fim. No canto de
    cima ficam a pausa (no fim, "Ver os trailers de novo") e o som. Param com a janela de detalhes ou a
    prévia de um conteúdo aberta, com a capa fora da tela e com a aba escondida. No celular passa só o do
    conteúdo principal (poupa o plano de dados); com "menos movimento" no aparelho, nenhum;
  - o botão de assistir só existe com um trailer na tela, e é o do conteúdo dele: "Assistir" (ou
    "Continuar", no conteúdo que a pessoa começou) em cima e o nome do conteúdo embaixo. Com o rosto (antes
    do primeiro trailer, entre um e outro, no fim, sem conteúdo com trailer ou com "menos movimento"), a
    capa fica só com o "Sobre {nome}". A vaga do botão abre e fecha devagar (na largura; no celular, na
    altura), e o "Sobre" desliza junto em vez de pular. Com o mouse ou o foco do teclado em cima, o
    botão não troca nem some, para o clique ir ao conteúdo que a pessoa leu. Os nomes dos conteúdos ficam
    todos na mesma célula, então a largura do botão é a do maior; no celular, o nome comprido quebra em
    duas linhas;
  - a capa corta com `overflow: clip` (e não só `hidden`): assim, um "rolar até" num botão não desliza
    o fundo ampliado. O mesmo vale para o carrossel da tela Mentores;
  - o nome, a especialidade e a frase (com as aspas verdes) e o "Sobre {nome}", que rola até a bio;
  - os conteúdos com ele, uma grade por categoria, na ordem do painel (os mais vistos antes, os em breve no fim);
  - o "Sobre": a bio completa (sem ela, a mini bio), em parágrafos, e os links (LinkedIn, Instagram e
    site, em outra aba).
- **Mentor clicável:** o nome da fileira "Com {nome}" (com o "Ver tudo" que aparece com o mouse; no
  toque, só a seta), o "Quem ensina" e a linha "Mentoria" da janela de detalhes levam à página do
  mentor. Um nome sem cadastro no painel fica sem link.
- **Destaque:** a foto e, depois de 2,5 s, o vídeo sem som (pausa com a janela de detalhes aberta).
- **Fileiras:** andam de página em página pelas setas (de 2 a 7 cartões por página, conforme a
  largura). Há fileiras de Top 10 (o número grande ao lado do cartaz) e de Continuar assistindo (com o
  progresso), e as fileiras pessoais usam a faixa e a dimensão mais fraca do diagnóstico ("Indicados
  para quem está no platô", "Porque o seu diagnóstico mostrou: Visibilidade").
- **Rever um concluído:** continua concluído (em Concluídos, com o certificado e os 100% do
  painel), e o ponto da revisão fica guardado à parte: o título volta a Continuar assistindo, com
  "revendo", até a pessoa chegar ao fim da última aula. No progresso (`portal/portal-estado.ts`), o
  `concluido` nunca sai, o `concluidoEm` é a primeira vez (nos registros de antes, vale o `quando`) e o
  `quando` passa a ser a última vez que assistiu (`revendo()` diz se o concluído está no meio).
- **Fileiras personalizadas** (montadas no painel): os conteúdos escolhidos, na ordem de lá, para todos os
  líderes. O `{nome}` no título vira o primeiro nome de quem vê ("Ana, comece por aqui"); sem nome, o
  marcador sai com a vírgula ("Comece por aqui") ou vira "você" no meio da frase (`comNome`, em
  `portal/catalogo.ts`). A frase aparece embaixo do nome, e a numerada usa o desenho do Top 10 (até 10;
  o leitor de tela ouve "1º", não "1º lugar"). Sem nenhum conteúdo publicado ou em breve, a fileira some.
- **Fileira de um mentor** (`MENTOR:{id}`, escolhida no painel): "Com {nome}", com os conteúdos em que ele
  ensina (os mais vistos primeiro) e a foto redonda dele antes do nome (40 px; 32 no celular). Sem foto,
  as iniciais (`iniciais`, em `portal/catalogo.ts`, as mesmas do "Quem ensina" dos detalhes). O rosto
  fica fora do que o leitor de tela ouve. "Conteúdos originais" (`ORIGINAIS`) é outra coisa: os conteúdos
  marcados como Original, ensine quem ensinar.
- **Fileira de um tema** (`TEMA:{nome}`, escolhida no painel): os conteúdos do tema, os mais vistos
  primeiro, com o título que o tema tem na home ("Carreira: as próximas cadeiras") ou, sem título, o
  nome do tema.
- **Coleção em destaque** (`portal/colecao`, dados em `COLECOES`): uma faixa no meio do Início.
  - **Fundo:** a imagem que o painel enviou para a coleção, no ponto de foco escolhido, com um véu na cor
    da página por cima (escuro atrás do nome e da descrição, para o branco ficar legível em qualquer
    foto, e leve atrás dos cartões). Sem imagem, o fundo desenhado para o portal, com ondas de luz na
    paleta da marca e a curva verde subindo até o ponto. Os dois passam um pouco das bordas e somem nelas.
  - **Painel à esquerda:** o nome desenhado, o selo, a descrição e o "Ver tudo". Ocupa duas vagas de
    cartão.
  - **Cartões à direita:** têm o tamanho das outras fileiras e somem na borda do painel ao deslizar.
  - **"Ver tudo":** abre `/temas?colecao={id}`, com os títulos na ordem da coleção.
  - **Telas estreitas:** o painel fica em cima dos cartões.
- **Prévia:** com o mouse parado 420 ms num cartão, ele cresce 1,5 vez por cima, com o vídeo sem som,
  Assistir, Minha lista, a avaliação (não é para mim, gostei, amei) e a seta dos detalhes.
- **Janela de detalhes** (`?t={id}` em qualquer página, o link pode ser compartilhado):
  - o vídeo e o Assistir, o Continuar (também na revisão) ou, no concluído, o Ver de novo (recomeça da
    primeira aula);
  - o nível (N1 a N3);
  - as aulas por módulo, com o progresso de cada uma e a avaliação do módulo (a última nota e o
    Refazer);
  - o desafio prático (marcar como feito), os materiais de apoio e quem ensina (cada um leva à página
    do mentor);
  - os títulos semelhantes;
  - o "Sobre".

  Fecha no X, no Esc, no clique fora ou no voltar do navegador, sem mexer na rolagem da página.
- **Player** (`portal/player`): o vídeo toca no player do Vimeo embutido, sem a barra dele, com os
  controles do portal por cima.
  - Os controles somem com o vídeo rodando e voltam ao mexer o mouse; no celular, um toque mostra ou
    esconde, e o play e os 10 s ficam no meio da tela, ao alcance do polegar.
  - Tem linha do tempo, volume, aulas da trilha, materiais de apoio (abrem em outra aba e pausam o
    vídeo), legendas, velocidade e tela cheia. Atalhos: espaço/K, ← →, ↑ ↓, M e F.
  - Guarda onde a pessoa parou a cada 15 s, ao pausar e ao sair, e volta ao mesmo ponto.
  - No fim da aula, um destes:
    - a próxima aula, com contagem de 8 s (Ficar aqui ou Esc cancela);
    - no fim do módulo, o convite para a avaliação;
    - no fim do título, a conclusão com o desafio prático.
  - Se o vídeo não carrega, o aviso diz o motivo (vídeo fora do domínio, não encontrado, com senha ou
    sem conexão) e o Tentar de novo volta ao mesmo ponto; se o Vimeo se recupera sozinho, o aviso sai.
- **Avaliação do módulo** (`portal/prova`):
  - uma pergunta por vez, sem dizer se acertou (dá para voltar e trocar a resposta);
  - no fim, só a nota, que o servidor dá (`POST /api/portal/tentativas`: o portal não recebe o gabarito
    nem a explicação). As respostas certas não aparecem em momento nenhum, para a avaliação continuar
    valendo para os colegas. Até a nota chegar, a tentativa fica guardada na aba do navegador
    (`tentativas-do-portal.ts`): se a rede cair ou a sessão vencer, vai de novo com a mesma chave;
  - a última nota fica na conta (nos detalhes do conteúdo e no player), com o Refazer e o caminho para o
    próximo módulo; o gestor vê a nota de cada tentativa na aba Avaliações do painel do líder, e só o
    painel do administrador vê também as respostas;
  - no último módulo, o desafio prático aparece no resultado;
  - no celular, o botão fica no pé da tela, perto do polegar.
- **Identidade:** a experiência segue o padrão dos serviços de streaming, com a marca da Alê Prates:
  - o logo de uma cor, branco no escuro;
  - Bricolage condensada nos nomes, Instrument Sans no texto e o verde ascensão como destaque;
  - ícones próprios.

  Nada vem do Netflix: nem fonte, nem vermelho, nem ícones, nem imagens. As cores e fontes ficam em
  variáveis (`--pl-*` em `portal-layout.css`), para o white label trocar depois.
- **Fotos e vídeos de exemplo:** vêm direto do Unsplash e do Pexels (licenças livres), sem arquivos no
  repositório. As fotos passam por um carregador do `NgOptimizedImage` (`portal/imagens.ts`), que pede
  cada uma no tamanho da tela. Pessoas de banco de imagens não podem aparecer como mentores reais na
  versão publicada.

| Método | Caminho                          | O que faz                                                          |
|--------|----------------------------------|--------------------------------------------------------------------|
| GET    | `/api/portal/sessao`             | Quem está conectado (`{ pessoa }`: papéis, faixa, dimensão mais fraca com o nome e o código, empresas, a empresa de onde veio e os conteúdos indicados para ela) e o cookie CSRF |
| POST   | `/api/portal/codigo`             | Manda o código (`{ email, finalidade: CADASTRO \| SENHA }`); 204, 409 se a conta já existe; para a equipe do painel, o e-mail que explica que ela entra com a senha do painel |
| POST   | `/api/portal/cadastro`           | `{ email, codigo, senha, nome }`: cria a conta e já entra (409 para a equipe do painel) |
| POST   | `/api/portal/entrar`             | `{ email, senha }` (a equipe do painel usa a senha do painel; a conta nasce no primeiro acesso) |
| POST   | `/api/portal/senha`              | `{ email, codigo, senha }`: troca a senha e entra (409 para a equipe do painel: troca no painel) |
| POST   | `/api/portal/sair`               | Sai deste aparelho                                                 |
| GET    | `/api/portal/estado`             | Minha lista, avaliações, onde parou e lembretes (`{ dados }`)      |
| PUT    | `/api/portal/estado`             | Guarda o mesmo (até 60 mil caracteres)                             |
| POST   | `/api/portal/uso`                | O tempo assistido e a visita (`{ conteudo, aula, segundos, aparelho }`; sem conteúdo, só a visita); 204 |
| POST   | `/api/portal/tentativas`         | Corrige a avaliação de um módulo (`{ chave, conteudo, modulo, duracao, aparelho, respostas }`) e devolve `{ acertos, total, numero }` |
| GET    | `/api/portal/convite/{diagnostico}` | O nome e o e-mail do diagnóstico concluído e se já tem conta (a equipe do painel já tem) |
| GET    | `/api/portal/catalogo`           | Os conteúdos publicados e em breve, as coleções, a home (com as fileiras personalizadas), as imagens, os mentores (`{ id, nome, miniBio, especialidade, bio, frase, linkedin, instagram, site, foto, capa }`, na ordem do painel; o id liga a fileira `MENTOR:id` e a página `/mentores/{id}-{nome}`; só os que ensinam em algum conteúdo à mostra) e os temas (`{ nome, nomeNaHome, dimensao }`) (com conta) |
| GET    | `/api/public/conteudos/arquivos/**` | Capas, fundos das coleções, fotos e materiais quando o bucket não entrega direto (disco local em dev) |
| GET    | `/api/portal/jornada`            | A Minha jornada de quem está conectado (ver abaixo); não recebe id |

#### Minha jornada

`/portal-lider/minha-jornada` (`portal/jornada/`): tudo o que a pessoa fez no portal, para ela ver o mesmo
que a empresa vê (e um pouco mais). No celular, uma coluna de cartões-resumo, cada um com o "Ver…" da página
de detalhe; no computador, os cartões lado a lado. Os chips filtram só as coleções.

- **Os dados** vêm de `GET /api/portal/jornada` (`JornadaDoLider`): o uso da própria pessoa (as horas e as
  visitas dos últimos 1.096 dias, no formato do histórico do painel de cada líder), as notas das avaliações
  (só as notas), o diagnóstico mais recente com as dimensões e os de antes, as indicações do gestor com a
  data e as empresas que acompanham o uso. Só da conta conectada: a rota não recebe id. As contas ficam
  puras em `contas-da-jornada.ts` (o tempo de estudo é o das aulas somado ao das avaliações).
- **Primeiros passos** (`primeiros-passos.ts`): o roteiro de quem chegou agora (o diagnóstico já conta como
  feito), da primeira aula ao horário fixo na agenda. Some quando a pessoa fecha ou depois de tudo feito.
- **Sua semana** (`sua-semana.ts`) e o **próximo passo** (`proximo-passo.ts`): a meta da semana com os dias,
  e um passo só, grande, com a capa: continuar o que começou, a avaliação que falta (ou a de nota abaixo de
  7,0), o indicado pelo gestor, um conteúdo do foco do diagnóstico ou uma sugestão. Os dois de depois vêm
  numa lista curta.
- **Seu ritmo** (`/minha-jornada/ritmo`):
  - a meta da semana é de 15, 30 ou 60 minutos (30 enquanto a pessoa não escolhe), e cada troca vale da
    semana dela em diante;
  - as últimas 12 semanas com a linha da meta: verde na semana cumprida, neutra na que ficou abaixo (nunca
    vermelha), listrada na pausa;
  - as "semanas no ritmo", com os marcos de 1 mês, 3 meses, 6 meses, 1 ano e 2 anos. A semana que falta só
    não soma: a contagem nunca zera, não há sequência diária e nada é vendido para "recuperar" nada. A
    pessoa pode esconder a contagem;
  - a pausa declarada (férias, licença), em que as semanas não contam;
  - o horário de estudo e o mapa de quando a pessoa estuda (dias da semana × blocos do dia, os mesmos do
    mapa que a empresa vê).

  A meta, as pausas, a contagem escondida e o horário ficam no estado da conta (`jornada`, em
  `portal_estado`), e só a pessoa vê.
- **Agendar meu horário** (`agendar-dialogo.ts`, `agenda.ts`): os dias, a hora e a duração viram um evento
  semanal com aviso 10 minutos antes, no arquivo `.ics` (iPhone, Outlook e as outras) ou no link do Google
  Agenda. Só o horário vai para a conta.
- **Sua curva** (`/minha-jornada/curva`): a fase e o índice do diagnóstico mais recente, as dimensões com o
  foco de agora, os conteúdos desse foco, a evolução entre os diagnósticos e como o resultado é calculado.
- **Suas avaliações** (`/minha-jornada/avaliacoes`): as notas módulo a módulo (da 1ª tentativa à melhor), o
  que vale rever (abaixo de 7,0) e o que falta fazer. Só a nota: o gabarito fica no servidor.
- **Seus conteúdos** (`seus-conteudos.ts`): as coleções num lugar só, pelos filtros (Em andamento, Indicados,
  Minha lista, Concluídos, Curtidos), numa grade.
- **Quem vê isto** (`quem-ve.ts`): em cada cartão e numa seção própria, a verdade do que cada um recebe: o
  que fica só com a pessoa (a meta, o horário, o resultado do diagnóstico), o que a empresa acompanha (o uso,
  as notas, quais conteúdos deram certificado) e o que a equipe da plataforma vê (também as respostas das
  avaliações).
- **Sem ranking** e sem comparação com os colegas.

#### Certificados

- **A regra** (`RegraDoCertificado`): todo conteúdo concluído dá certificado, de qualquer categoria, quando a
  melhor tentativa de cada módulo com avaliação tem nota 7,0 ou mais (a mesma nota do portal). O conteúdo
  sem avaliação pede só as aulas. A carga horária é a soma da duração dos vídeos.
- **A emissão** (`CertificadosDoPortal`, tabela `portal_certificado` da `V31`): o certificado nasce na primeira
  vez que a pessoa o abre, como uma foto do momento (o nome, o conteúdo, a categoria, os mentores, a carga e
  a data da conclusão), com um código de 12 letras e números (sem vogais, 0 e 1, para não confundir), um
  por conta e conteúdo; abrir de novo devolve o mesmo. A conclusão é a do estado da conta (`concluidoEm`):
  antes de perguntar, o front grava o que está pendente (`PortalEstado.salvarAgora()`).
- **O nome:** o da conta, que a pessoa corrige em Seus certificados (de 2 a 120 letras). A correção fica na
  conta (`portal_conta.nome_no_certificado`, também da `V31`) e vale para todos, os já abertos e os
  próximos.
- **Onde aparece:**
  - o cartão "Seus certificados" da Minha jornada: os mais recentes como papel (um no celular, dois no
    tablet, três no computador) e o que falta para o próximo;
  - a página `/portal-lider/minha-jornada/certificados`: o nome nos certificados, todos os ganhos, os que
    faltam pouco (com o botão da avaliação) e como o certificado funciona;
  - o fim do player (o certificado pronto ou o que falta) e o resultado da avaliação que fecha o conteúdo.
- **A verificação pública** (`certificado/`, sem login):
  - `/certificado/{código}`: o selo "Certificado verificado" com o código no topo, o certificado como
    papel e quem emitiu e quando. Nunca mostra o e-mail;
  - para a dona (a sessão do portal no aparelho é dela), também "Adicionar ao LinkedIn" (o formulário de
    certificação do perfil, já preenchido), "Compartilhar o link" (a folha do sistema no celular; sem
    ela, copia o link) e o PDF;
  - o código vale com ou sem traços, em maiúsculas ou minúsculas. Sem código (`/certificado`) ou com um
    que não existe, a página mostra o campo para digitar o código impresso. No "não encontramos", o campo
    já vem com o código, para corrigir só a letra errada.
- **O PDF** (`templates/relatorio/certificado.html`, A4 deitado): a marca, o nome, a curva, o conteúdo, a
  categoria, a carga, a mentoria, a data, a aprovação, o QR Code com o endereço e o código, e o emissor. O
  QR é um SVG gerado no servidor (`QrDoCertificado`, com `io.nayuki:qrcodegen`). A assinatura e o CNPJ só
  saem quando configurados.
- **A prévia do link** (`/certificado/{código}` servido pelo backend, `PaginaDoLink`): "Certificado:
  {conteúdo}" e "{nome} concluiu {conteúdo} no Portal do Líder em {data}" no WhatsApp e no LinkedIn.
- **O gestor** vê, na ficha de cada líder (aba Conteúdos), "· certificado" nos concluídos que deram
  certificado e quantos são (`certificados` em `UsoDoLider`). Só isso: o PDF e o link ficam com o líder.
- **Freio** (`ProtecaoCertificados`): 300 consultas e 40 PDFs por IP a cada 10 minutos; depois, 429.
- **Configuração** (`app.certificado`, ver **Deploy no Railway**): o emissor (padrão "Alê Prates"), o CNPJ,
  a assinatura com o cargo e o id da página da empresa no LinkedIn.

| Método | Caminho                                              | O que faz |
|--------|------------------------------------------------------|-----------|
| GET    | `/api/portal/certificados`                           | O nome nos certificados, os ganhos (com o código dos já abertos) e os que faltam pouco (`{ nome, certificados, pendentes }`) |
| POST   | `/api/portal/certificados/{conteudo}`                | Emite o certificado do conteúdo (ou devolve o já emitido); 409 com o que falta |
| PUT    | `/api/portal/certificados/nome`                      | `{ nome }`: corrige o nome em todos os certificados, os de agora e os próximos |
| GET    | `/api/public/certificados/{codigo}`                  | A verificação: o que o certificado diz, o emissor e se quem abriu é a dona (`seu`); 404 se não existe |
| GET    | `/api/public/certificados/{codigo}/certificado.pdf`  | O PDF (`?visualizar=true` abre na aba, sem baixar) |
| GET    | `/api/public/certificados/{codigo}/certificado.html` | O mesmo certificado em HTML, para conferir o desenho |
| GET    | `/certificado` e `/certificado/{codigo}`              | A página do Angular com a prévia do link (404 em dev, onde o `ng serve` serve a página) |

#### Avisos e o resumo semanal ("Sua semana")

O sino do cabeçalho é pessoal: só a própria pessoa vê o que chega para ela (a empresa não vê os avisos, a
meta nem as pausas). Os avisos são montados no servidor (`ProdutoresDeAvisos`), guardados em `portal_aviso`
e conferidos de novo a cada 5 minutos por conta, ou logo depois de algo mudar (progresso, avaliação,
certificado). Um produtor com problema não derruba os outros nem dá os avisos dele por resolvidos.

- **No computador**, o sino abre um painel (não modal) com os 8 mais recentes, o filtro "Não lidos",
  "Marcar todos como lidos" e os links para a página e as preferências. **No celular**, o sino é um link
  para `/portal-lider/avisos`, com os grupos Hoje, Ontem, Esta semana e Antes (30 por página).
- **O número do sino** conta só os avisos para você que chegaram desde a última vez que a pessoa abriu a
  lista (as novidades do portal não contam) e zera quando ela abre. Visto (o número) e lido (a bolinha) são
  coisas diferentes: o aviso continua não lido até ser aberto ou marcado.
- **Cada aviso sai sozinho quando deixa de valer** (a tabela abaixo). Os removidos e os vencidos somem do
  sino e são apagados 90 dias depois (faxina às 3h20).
- **Ações** (os três pontos, alvo de 48 px): marcar como lido ou não lido, lembrar amanhã ou na segunda (só
  o que é para a pessoa fazer), lembrar a estreia e remover, com "Desfazer" por 8 segundos (o tempo para
  enquanto o foco ou o mouse estão na mensagem).
- **Acessibilidade**: o botão diz "Avisos, 3 novos" e o número desenhado fica escondido do leitor de tela;
  a chegada de avisos não é anunciada, só o resultado do que a pessoa fez (região `status`); depois de cada
  ação o foco vai para um lugar que faz sentido; Esc fecha o painel e devolve o foco ao sino; com movimento
  reduzido, nada anima.
- **Várias abas**: o portal pergunta o número a cada 2 minutos com a aba à vista (e ao voltar para ela) e
  avisa as outras abas pelo `BroadcastChannel`.
- **Preferências** (`/portal-lider/avisos/preferencias`, também no menu do perfil em "Avisos e e-mails"):
  liga e desliga o resumo semanal, mostra quando chega o próximo, "Ver como chega" (a prévia do e-mail numa
  moldura isolada, sem enviar nada) e as categorias do sino. As essenciais aparecem sempre.

| Tipo          | Quando chega | Categoria | Quando sai |
|---------------|--------------|-----------|------------|
| `CERTIFICADO` | o certificado ficou pronto e a pessoa ainda não abriu | Essenciais | abriu: fica lido |
| `INDICACAO`   | a empresa indicou um conteúdo (até 60 dias) | Essenciais | começou: fica lido |
| `ESTREIA`     | estreou o que a pessoa pediu para lembrar | Essenciais | começou: fica lido |
| `REVISAO`     | revisão sugerida: 2 dias depois da última tentativa de um módulo com nota abaixo de 8,0 | Revisões | uma tentativa nova no módulo |
| `SEMANA`      | segunda às 7h: a semana que acabou, como no e-mail (as semanas no ritmo contam até o domingo) | Seu ritmo | a da semana seguinte toma o lugar |
| `MARCO`       | 4, 12, 26, 52 e 104 semanas no ritmo (com a contagem à mostra) | Seu ritmo | 30 dias |
| `MEDIR`       | 3 meses depois do diagnóstico: medir a curva de novo | Seu ritmo | 90 dias |
| `NOVIDADE`    | os 5 conteúdos mais novos (30 dias) que a pessoa não começou nem guardou; o texto diz "Indicado para o seu diagnóstico" quando combina com a faixa dela | Novidades | começou, guardou ou saiu dos 5 |
| `NOVO_MODULO` | módulo novo num conteúdo que a pessoa começou ou guardou | Novidades | o selo "Novo módulo" saiu |
| `EM_BREVE`    | o que estreia em breve, com "Lembrar-me da estreia" | Novidades | estreou |
| `CHECK_IN`    | reservado para os check-ins do PDI, que ainda não existe | Seu ritmo | |

Duas escolhas provisórias: a **revisão sugerida** é uma só, até a revisão espaçada existir; e o
**check-in** da semana é o próprio `SEMANA`, até o PDI trazer o `CHECK_IN`.

**O e-mail "Sua semana"** (`ResumoSemanal`, `templates/email/sua-semana.html`, cerca de 13 KB):

- Sai às segundas a partir das 7h de Brasília (`RESUMO_SEMANAL_DIA`, `RESUMO_SEMANAL_HORA`). Segunda de
  feriado nacional passa para o dia útil seguinte (`DiaDoResumo`: os feriados fixos, Carnaval, Sexta-feira
  Santa e Corpus Christi). A janela vai até o fim do dia seguinte, e no segundo dia só a partir da mesma
  hora. Sai em lotes de 100 a cada 10 minutos, com 600 ms entre um e-mail e outro.
- Fala da semana anterior e compara a pessoa só com ela mesma: tempo de estudo e meta, os dias, as semanas
  no ritmo, o que concluiu e avaliou (sem nota), até 3 avisos não lidos e um único próximo passo.
- **Não leva nota nem nada que revele o diagnóstico** (a caixa corporativa é da empresa). O rodapé diz o que
  a empresa vê e o que não vê.
- **Não sai** em semana sem estudo e sem novidade, durante a pausa, com o resumo desligado, para conta
  inativa nem para endereço que devolveu ou marcou spam (`portal_resumo_semanal` guarda o motivo). Depois de
  4 semanas sem entrar no portal, fica mensal; com 8, pergunta "Ainda quer receber?"
  (`/portal-lider/descadastro?t=…&continuar=1`); com 12, para. A primeira semana e a volta da pausa têm
  texto próprio.
- **Descadastro**: o link "Parar de receber" leva a `/portal-lider/descadastro?t=…`, que só mostra o estado
  (abrir o link nunca muda nada, porque os filtros das empresas abrem links); quem para é o botão (POST). Os
  cabeçalhos `List-Unsubscribe` e `List-Unsubscribe-Post: List-Unsubscribe=One-Click` (RFC 8058) dão o botão
  de descadastro do Gmail e do Yahoo, e o `List-Id` agrupa o resumo. Devolução ou spam (webhook da Resend)
  desliga o resumo da conta.
- **Proteção da cota**: se a Resend recusa por um motivo que vale para todos (a cota acabou, a chave caiu),
  a rodada para, a tentativa não conta e o envio espera 1 hora. Com `RESUMO_SEMANAL_TETO`, saem no máximo
  tantos resumos por dia, e o resto sai no dia seguinte.
- Cada envio leva uma chave de idempotência (conta e semana) e uma reserva no banco: duas instâncias não
  mandam o mesmo resumo.

**Antes de ligar em produção** (`RESUMO_SEMANAL_ATIVO=true` só no Railway):

1. **A cota da Resend.** No plano gratuito (100 e-mails por dia), o resumo come a cota do código de acesso
   e dos PDFs. Assine um plano pago ou use `RESUMO_SEMANAL_TETO` (por exemplo, 60).
2. **Um remetente só para o resumo.** A lista de supressão da Resend vale para a conta inteira: uma marcação
   de spam no resumo pode bloquear o código de acesso da mesma pessoa. O mais seguro é mandar o resumo por
   um subdomínio próprio (ou uma conta separada da Resend), com o DMARC do domínio indo de `p=none` para
   `quarantine` depois de algumas semanas no Google Postmaster Tools.
3. **Texto jurídico.** As frases sobre o que a empresa vê precisam passar pelo jurídico (LGPD).
4. **Medir de verdade.** Um grupo de comparação que não recebe o resumo por algumas semanas mostra se ele
   aumenta o estudo.

Ainda não existe: fuso de cada líder (tudo em Brasília), descadastro respondendo "SAIR" e notificação push
ou WhatsApp.

| Método | Caminho                                         | O que faz |
|--------|-------------------------------------------------|-----------|
| GET    | `/api/portal/avisos?pagina=0&naoLidos=false`    | Uma página do sino com a contagem (`{ contagem, avisos, mais }`) |
| GET    | `/api/portal/avisos/contagem`                   | `{ novos, naoLidos }` |
| POST   | `/api/portal/avisos/vistos`                     | Abriu a lista: zera o número |
| POST   | `/api/portal/avisos/{id}/lido`                  | `{ lido }`: marca como lido ou não lido |
| POST   | `/api/portal/avisos/lidos`                      | Marca todos como lidos |
| POST   | `/api/portal/avisos/{id}/remover` e `/restaurar` | Tira do sino e desfaz |
| POST   | `/api/portal/avisos/{id}/adiar`                 | `{ para: AMANHA \| SEGUNDA }` |
| GET    | `/api/portal/avisos/preferencias`               | O resumo ligado, o próximo envio e as categorias desligadas |
| PUT    | `/api/portal/avisos/preferencias`               | `{ resumoSemanal, sinoSem }` |
| GET    | `/api/portal/avisos/resumo-semanal`             | A prévia do e-mail da própria pessoa (HTML; nada é enviado) |
| GET    | `/api/public/avisos/descadastro?t=…`            | O estado (e-mail mascarado e se recebe); 404 com link que não vale |
| POST   | `/api/public/avisos/descadastro?t=…`            | Para de receber (também o um clique dos provedores) |
| POST   | `/api/public/avisos/descadastro/desfazer?t=…` e `/continuar?t=…` | Volta a receber; "Sim, quero continuar" |

### Conteúdos do portal (painel)

Os administradores montam os conteúdos do Portal do Líder no painel, em **Conteúdos**
(`/administrador/conteudos`). Backend no pacote `conteudos/` (migrações `V21__conteudos_do_portal.sql`,
`V22__fundo_da_colecao.sql`, `V23__ordem_das_colecoes.sql`, `V24__fileiras_personalizadas.sql`,
`V25__temas_do_portal.sql` e `V26__perfil_e_capa_do_mentor.sql`), front
em `admin/conteudos/`. Nas listas ordenadas (conteúdos da coleção e da fileira personalizada), a chave é a
posição e o par lista + conteúdo é único só no fim da transação: trocar dois conteúdos de lugar não esbarra
na regra no meio do caminho.

- **Começo:** com a lista vazia, "Trazer o catálogo de exemplo" cria os 23 conteúdos de exemplo como
  rascunho, com módulos, aulas, mentores e a coleção "Rota da Ascensão". Nada aparece para os líderes
  antes de publicar.
- **Editor do conteúdo** (`/administrador/conteudos/{id}`):
  - **dados:**
    - nome e endereço (`/assistir/{endereço}`, que não muda depois de publicado), resumo e ano;
    - para quem (o nível N1 a N3: lidera há pouco, já lidera um time ou lidera líderes), temas (até 6,
      os da aba Temas), clima, faixas do diagnóstico, prêmios, selo, Original e popularidade;
    - até 4 mentores, o trailer e o desafio prático (a missão da trilha);
  - **capa:** o navegador prepara os JPEGs em 640, 1280 e 1920 px, e a pessoa marca o ponto de foco;
  - **módulos e aulas:** o link do Vimeo de cada aula. O painel busca o título, a duração e a miniatura
    no oEmbed do Vimeo e aceita o link da página, o do player ou o código de incorporação inteiro;
  - **materiais de apoio** por aula: PDF, Word, Excel ou PowerPoint até 20 MB (o tipo é conferido pelo
    conteúdo do arquivo, não só pela extensão);
  - **avaliação** por módulo: perguntas de 2 a 5 alternativas, uma certa, e a explicação (opcional, só a
    equipe vê: o líder recebe só a nota).
- **Publicação:**
  - Rascunho: só o painel vê.
  - Em breve: aparece no portal com a data de estreia (depois de hoje), sem assistir.
  - Publicado: aparece para assistir.

  O painel diz o que falta. Para anunciar como Em breve, o resumo, a capa e a estreia; para publicar, o
  resumo, a capa, o vídeo de cada aula e aulas em todos os módulos.
- **Mentores** (`/administrador/conteudos/mentores`):
  - a lista na ordem da página Mentores do portal, mudada pelas setas (a lista muda na hora e a ordem
    vai ao servidor um pouco depois do último toque; o foco segue o mentor). Mentor novo entra no fim;
  - nome, especialidade (até 80), mini bio (400, a de "Quem ensina") e foto (240 e 640 px);
  - a página no portal: a frase em destaque (200, sem as aspas, que o portal põe), a bio completa (2000,
    parágrafos separados por linha em branco) e os links (`LinksDoMentor`): o LinkedIn vira
    `https://www.linkedin.com/…` sem o resto do endereço depois do `?`, o Instagram aceita o `@perfil` e
    vira `https://www.instagram.com/{perfil}/` (o de um post é recusado), e o site ganha o `https://`;
  - a capa da página (`admin/conteudos/mentor-capa.ts`): uma foto deitada de pelo menos 1280 × 720, que o
    navegador prepara em 640, 1280 e 1920 px, com o ponto de foco e as prévias no computador e no
    celular (sem ela, as prévias mostram a capa montada com a foto). Salva na hora; apagar o mentor
    apaga a capa. É também a imagem do mentor no carrossel da tela Mentores.
- **Temas** (`/administrador/conteudos/temas`, `TemaAdminService`, tabela `conteudo_tema`):
  - cada tema tem o nome (até 40 caracteres, sem repetir, nem com outras maiúsculas), a dimensão do
    diagnóstico que ele trabalha (ou nenhuma) e, se quiser, o título da fileira dele na home;
  - a tela agrupa os temas por dimensão, na ordem do questionário, com os sem dimensão no fim, e avisa
    quando uma dimensão fica sem tema (quem foi pior nela fica sem a fileira do diagnóstico);
  - renomear troca o nome nos conteúdos e na fileira da home; apagar tira o tema dos conteúdos e a fileira da
    home, depois de confirmar;
  - os conteúdos, o catálogo de exemplo e a home só guardam temas que existem, escritos como no painel. A
    migração criou os 8 temas que eram fixos no código, com as mesmas dimensões e títulos.
- **Home do portal** (`/administrador/conteudos/home`):
  - o conteúdo em destaque no topo (ou, sem escolha, o publicado mais popular) e a frase dele;
  - a ordem das fileiras (uma fileira sem conteúdos para o líder não aparece): as prontas (automáticas,
    mentores, coleções e temas, em grupos no "Adicionar uma fileira pronta") e as personalizadas. Tocar
    numa personalizada ou numa coleção abre para editar. A de um mentor diz quantos conteúdos publicados ele
    tem, e apagar o mentor tira a fileira dele da home. A de um tema diz o título com que aparece e
    quantos conteúdos publicados tem. No celular, os botões de subir, descer e tirar
    ficam numa segunda linha;
  - as fileiras personalizadas ("Criar fileira personalizada", `admin/conteudos/fileira-dialogo.ts`):
    - o nome, com o botão "Inserir o nome do líder", que põe `{nome}` onde está o cursor;
    - a frase embaixo do nome (opcional);
    - o estilo: cartões (até 30 conteúdos) ou numerada, como o Top 10 (até 10);
    - os conteúdos na ordem, com busca (sem acento) e a prévia de como o líder vê, com uma líder chamada Ana.

    A janela não salva sozinha: a fileira volta para a lista e vai ao servidor com o "Salvar" da home.
    Tirar uma fileira já salva da lista pede confirmação, e ela é apagada ao salvar. Apagar um conteúdo
    tira ele das coleções e das fileiras sem deixar buraco na ordem;
  - as coleções, cada uma com a imagem de fundo da faixa, se quiserem (`admin/conteudos/colecao-fundo.ts`):
    uma foto deitada de pelo menos 1280 × 720 (o ideal é 1920 × 1080), que o navegador prepara em 640,
    1280 e 1920 px, com o ponto de foco e as prévias da faixa no computador e no celular. Ela é salva na
    hora (a coleção precisa existir: uma coleção nova fica com a janela aberta depois de salvar). Tirar a
    imagem volta ao fundo desenhado; apagar a coleção apaga a imagem.
- **Arquivos:** capas, fundos, fotos e materiais vão para onde vão as logomarcas: o bucket, na pasta do
  ambiente (`producao`, `desenvolvimento`), ou o disco, em dev sem as credenciais do bucket. A versão
  vai no nome, então um endereço nunca muda de conteúdo. O navegador baixa direto do bucket por um
  endereço assinado (vale 7 dias e vem novo a cada leitura do catálogo); sem bucket, os arquivos
  passam por `/api/public/conteudos/arquivos/…`.
- **Vídeo que não incorpora:** o oEmbed do Vimeo responde 200 mesmo assim, só com o player (sem
  título nem duração) ou com `domain_status_code` 403. O painel recusa o link com o aviso de
  liberar o domínio do portal (`VimeoService.montar`).
- **Vimeo** (conta ainda a contratar). Em cada vídeo:
  - privacidade: esconder do Vimeo (ou não listado) e incorporar só nos domínios do portal, o de
    produção e `localhost:4200` para testar;
  - a tela do fim em branco, porque o portal mostra a próxima aula.

  Esconder a barra do Vimeo (`controls=0`) e mudar a velocidade dependem do plano: confira no plano
  contratado. Sem a velocidade, o botão some do player.

| Método | Caminho | O que faz |
|--------|---------|-----------|
| GET    | `/api/admin/conteudos` | A lista, com quantas aulas estão sem vídeo |
| POST   | `/api/admin/conteudos` | Cria (`{ categoria, nome }`, com o id da categoria), como rascunho |
| GET    | `/api/admin/conteudos/{id}` | O conteúdo inteiro, com o que falta para publicar |
| PUT    | `/api/admin/conteudos/{id}` | Os dados |
| DELETE | `/api/admin/conteudos/{id}` | Apaga o conteúdo e os arquivos dele |
| PUT    | `/api/admin/conteudos/{id}/estrutura` | Módulos, aulas e perguntas, de uma vez |
| PUT    | `/api/admin/conteudos/{id}/publicacao` | `{ estado: RASCUNHO \| EM_BREVE \| PUBLICADO, estreia }` |
| PUT    | `/api/admin/conteudos/{id}/capa` | A capa (multipart: `tamanho640`, `tamanho1280`, `tamanho1920`, `focoX`, `focoY`) |
| PUT    | `/api/admin/conteudos/{id}/capa/foco` | Só o ponto de foco (`{ x, y }`) |
| DELETE | `/api/admin/conteudos/{id}/capa` | Tira a capa (fora do rascunho, só se a capa de exemplo fica no lugar) |
| POST   | `/api/admin/conteudos/{id}/aulas/{aulaId}/materiais` | Envia um material (multipart: `arquivo`) |
| PUT    | `/api/admin/conteudos/{id}/materiais/{materialId}` | Renomeia (`{ nome }`) |
| DELETE | `/api/admin/conteudos/{id}/materiais/{materialId}` | Apaga |
| GET    | `/api/admin/vimeo?link=` | O que o Vimeo diz do vídeo: título, duração e miniatura |
| POST   | `/api/admin/conteudos/importar-exemplo` | Grava como rascunho o catálogo de exemplo que o painel envia (`{ conteudos, colecoes }`) |
| GET, POST, PUT, DELETE | `/api/admin/mentores`, `/api/admin/mentores/{id}` | Os mentores, na ordem da página Mentores (`{ nome, miniBio, especialidade, bio, frase, linkedin, instagram, site }`; um link que não dá para entender dá 422 com o motivo) |
| PUT    | `/api/admin/mentores/ordem` | A ordem da página Mentores (`{ ids }`; os que ficam de fora vão para o fim, na ordem de antes) |
| PUT, DELETE | `/api/admin/mentores/{id}/foto` | A foto (multipart: `tamanho240`, `tamanho640`, `focoX`, `focoY`) |
| PUT, DELETE | `/api/admin/mentores/{id}/capa` | A capa da página do mentor (multipart: `tamanho640`, `tamanho1280`, `tamanho1920`, `focoX`, `focoY`) |
| PUT    | `/api/admin/mentores/{id}/capa/foco` | Só o ponto de foco da capa (`{ x, y }`) |
| GET, POST, PUT, DELETE | `/api/admin/colecoes`, `/api/admin/colecoes/{id}` | As coleções |
| PUT, DELETE | `/api/admin/colecoes/{id}/fundo` | A imagem de fundo da faixa (multipart: `tamanho640`, `tamanho1280`, `tamanho1920`, `focoX`, `focoY`) |
| PUT    | `/api/admin/colecoes/{id}/fundo/foco` | Só o ponto de foco do fundo (`{ x, y }`) |
| GET, POST, PUT, DELETE | `/api/admin/temas`, `/api/admin/temas/{id}` | Os temas (`{ nome, nomeNaHome, dimensao }`; o GET traz também quantos conteúdos usam cada um e as dimensões do diagnóstico). Nome repetido dá 409; renomear troca o nome nos conteúdos e na home; apagar tira dos dois |
| GET, PUT | `/api/admin/vitrine` | A home do portal: destaque, frase, fileiras (`TOP10`, `COLECAO:slug`, `TEMA:nome`, `MENTOR:id`, `FILEIRA:id`…; um tema ou mentor que não existe dá 422) e as personalizadas (`personalizadas`: `{ chave, nome, frase, numerada, conteudos }`; a chave é o id, ou `nova-N` para criar, com `FILEIRA:nova-N` na lista). As que saem da lista são apagadas |

### Auditoria (linha do tempo do líder)

Todo e-mail sai pelo `Correio` e fica em `email_enviado` com o id do Resend. O Resend avisa o
que aconteceu em `POST /api/public/webhooks/resend` (assinatura Svix conferida com
`RESEND_WEBHOOK_SECRET`; aviso repetido ou com mais de 5 min é ignorado): entregue, atrasado,
devolvido, spam, bloqueado ou falhou. **Sem pixel de abertura nem rastreio de clique**: e-mail
corporativo entrega melhor sem rastreio. O "abriu o link" já mostra o engajamento.

Na linha do tempo de cada convite: quem fez cada ação no painel (criar, editar com o antes e
depois, enviar, inativar, reativar, baixar o PDF individual), cada e-mail com a entrega, as
visitas ao link (com o aparelho), quantas perguntas respondeu, se viu o resultado e se
compartilhou ou baixou o PDF. Passos que se repetem atualizam a mesma linha, com a contagem.
E-mail devolvido ou marcado como spam aparece em vermelho na lista, no relatório diário ao
gestor e no PDF/Excel de participação ("O e-mail voltou: mande o link por WhatsApp"). A planilha
de participação traz a aba **Auditoria** com tudo de todos os líderes.

**Sem insistir no endereço que falhou** (`BloqueioDeEnvio`): se o último convite ou lembrete
voltou, foi marcado como spam ou o Resend bloqueou, nenhum envio sai de novo para o mesmo
e-mail (botão do detalhe, "Enviar de novo" da lista e lembretes automáticos). Outra devolução
ou outra queixa de spam derruba a reputação do domínio. Corrigir o e-mail do líder libera o
envio para o endereço novo. O envio em lote pede confirmação antes de sair.

No Resend: Webhooks → Add endpoint com a URL de produção e os eventos `email.delivered`,
`email.delivery_delayed`, `email.bounced`, `email.complained`, `email.failed` e `email.suppressed`.

### Prévia do link no WhatsApp

Quando o RH manda o link (`/c/{codigo}` ou `/`), o WhatsApp, o LinkedIn, o Telegram e o iMessage
mostram uma prévia com imagem: a curva da carreira com "Você está aqui?", a pergunta do
diagnóstico e, no link de uma empresa, a logo (ou o monograma) e as cores dela.

- **Por que o backend serve o `index.html` desses links:** quem monta a prévia não roda
  JavaScript, só lê as tags Open Graph do HTML. O `PreviaLinkController` devolve o mesmo
  `index.html` do Angular, trocando as tags `og:*`, `twitter:*` e `description` pelas do link
  (convite com o nome da empresa e o endereço absoluto da imagem). As outras rotas do front seguem
  pelo `SpaWebConfig`.
- **A imagem** sai do template `templates/previa/link.html` pelo mesmo motor do PDF (Chrome local
  ou rota de screenshot do Gotenberg) e é convertida em JPEG (~80 KB; o WhatsApp não mostra
  imagens grandes). Fica em memória por versão: o endereço muda quando o nome, as cores ou a logo
  da empresa mudam (ou `PreviaLinkService.DESENHO`, quando o desenho muda), e o app busca a nova.
- **Testar localmente:** o `ng serve` (porta 4200) não passa por aqui. Gere o front
  (`npm --prefix frontend run build`), copie `frontend/dist/frontend/browser/*` para
  `backend/target/classes/static/` e abra `http://localhost:8080/c/demo`.
- **O WhatsApp guarda a prévia** de cada endereço por um tempo. Para ver uma mudança no celular,
  mande o link com um parâmetro novo (ex.: `/c/demo?v=2`).

## Deploy no Railway

Quatro serviços no mesmo projeto:

1. **Postgres**: banco gerenciado do Railway.
2. **gotenberg**: imagem `gotenberg/gotenberg:9.9.3-chromium`, só na rede privada (porta 3000).
3. **logomarcas**: Railway Bucket (S3), região US West, a mesma do app.
4. **app**: este repositório (o Railway usa o `Dockerfile` da raiz). Health check: `/actuator/health`.

Variáveis do serviço **app**:

| Variável           | Valor                                         |
|--------------------|-----------------------------------------------|
| `PGHOST` … `PGPASSWORD`, `PGPORT`, `PGDATABASE`, `PGUSER` | referências ao serviço Postgres (`${{Postgres.PGHOST}}` etc.) |
| `PORT`             | `8080`                                        |
| `GOTENBERG_URL`    | `http://gotenberg.railway.internal:3000`      |
| `APP_URL_PUBLICA`  | domínio público do app (links do e-mail)      |
| `EMAIL_PROVEDOR`   | `log` (padrão) ou `resend`                    |
| `RESEND_API_KEY`   | chave da Resend, quando `EMAIL_PROVEDOR=resend` |
| `EMAIL_REMETENTE`  | padrão `Diagnóstico do Líder <diagnostico@terasoftware.com.br>` |
| `RESEND_WEBHOOK_SECRET` | segredo do webhook do Resend (`whsec_…`): entrega, devolução e spam de cada e-mail |
| `EMAIL_RESPONDER_PARA` | para onde vão as respostas dos líderes (reply-to; o remetente não tem caixa de entrada) |
| `EMAIL_DESVIAR_PARA` | **só em desenvolvimento** (`backend/.env`): todo e-mail vai para este endereço. Nunca no Railway |
| `ADMIN_EMAIL`      | e-mail do primeiro acesso ao painel (só vale enquanto não houver usuários) |
| `ADMIN_SENHA`      | senha desse primeiro acesso (8+ caracteres); depois, troque em "Trocar minha senha" |
| `ADMIN_NOME`       | nome exibido (opcional, padrão "Administrador") |
| `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_REGION` | referências ao bucket (`${{logomarcas.ENDPOINT}}`, `${{logomarcas.BUCKET}}`, `${{logomarcas.ACCESS_KEY_ID}}`, `${{logomarcas.SECRET_ACCESS_KEY}}`, `${{logomarcas.REGION}}`) |
| `ARMAZENAMENTO_PREFIXO` | `producao` (pasta do ambiente dentro do bucket) |
| `CERTIFICADO_EMISSOR` | quem emite os certificados do Portal do Líder (padrão `Alê Prates`) |
| `CERTIFICADO_CNPJ` | CNPJ do emissor (opcional; sem ele, o certificado não mostra CNPJ) |
| `CERTIFICADO_ASSINATURA`, `CERTIFICADO_CARGO` | nome e cargo de quem assina (opcionais; sem o nome, o certificado sai sem a linha da assinatura) |
| `CERTIFICADO_LINKEDIN_ORGANIZACAO` | id (o número) da página da empresa no LinkedIn (opcional; sem ele, o "Adicionar ao LinkedIn" leva só o nome do emissor) |
| `RESUMO_SEMANAL_ATIVO` | `true` liga o e-mail semanal "Sua semana" (padrão `false`; localmente, fica desligado) |
| `RESUMO_SEMANAL_DIA`, `RESUMO_SEMANAL_HORA` | quando começa a sair, no horário de Brasília (padrão `MONDAY` e `7`) |
| `RESUMO_SEMANAL_LOTE`, `RESUMO_SEMANAL_PAUSA` | e-mails por rodada de 10 minutos e a pausa entre eles (padrão `100` e `600ms`) |
| `RESUMO_SEMANAL_TETO` | resumos por dia, no máximo (padrão `0`, sem teto); no plano gratuito da Resend, use um teto para sobrar cota |

O Railway só libera SMTP no plano Pro, por isso o e-mail usa a API HTTP da Resend.

O domínio `terasoftware.com.br` está na Resend (região São Paulo) e no DNS do Registro.br em
modo avançado: TXT `resend._domainkey` (DKIM), CNAME `send` e `rsend` (envio) e TXT `_dmarc`
(`v=DMARC1; p=none;`). No plano gratuito da Resend a cota é de 100 e-mails por dia e 3.000 por mês.
