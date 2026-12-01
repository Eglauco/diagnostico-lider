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
| PDF       | HTML (Thymeleaf) → Chromium: Gotenberg 9 em produção, Chrome local em dev         |
| E-mail    | Resend (API HTTP) em produção, log em dev                                         |
| Arquivos  | Railway Bucket (S3, AWS SDK v2) para as logomarcas; disco local em dev            |
| Deploy    | Railway, via `Dockerfile` (uma imagem com o Angular embutido no Spring Boot)      |

## Estrutura

```
backend/   Spring Boot (pacote por funcionalidade)
  campanha/      links de diagnóstico (geral ou vinculado a uma empresa)
  questionario/  questionário versionado: dimensões, perguntas, opções e faixas de resultado
  diagnostico/   respostas, cálculo do índice (0–100) e API pública
  relatorio/     PDF (template Thymeleaf + Chromium) e a geometria da curva
  notificacao/   envio do PDF por e-mail após a conclusão (assíncrono)
  acompanhamento/ relatórios automáticos ao gestor e lembretes aos líderes (agendador de 5 em 5 min)
                 e o resultado da empresa em "fotos" anônimas (ResultadoDaEmpresa, RegraDaFoto)
  rh/            Portal do Gestor (/portal-gestor): a API (em /api/acompanhar) e a entrada com a conta
  portal/        contas do Portal do Líder (a mesma do Portal do Gestor): código no e-mail, senha,
                 sessão e o que a pessoa faz no portal (lista, avaliações, onde parou)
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

As logomarcas vão para o disco (`backend/.arquivos/desenvolvimento`, fora do git) até você
colocar as credenciais do bucket em `backend/.env` (o arquivo já é lido na subida):

```properties
S3_ENDPOINT=https://...
S3_BUCKET=...
S3_ACCESS_KEY_ID=...
S3_SECRET_ACCESS_KEY=...
S3_REGION=auto
ARMAZENAMENTO_PREFIXO=desenvolvimento
```

Na subida, o log diz onde os arquivos estão ("Arquivos (logomarcas) em: ...").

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
| Marca e cargos | `/empresas/:id/editar` | Nome, logo, cores, cargos, encerramento e gestores |

O **Diagnóstico Geral** (`/administrador/geral`) mostra só quem respondeu pelo link geral, sem
empresa. A busca de lá avisa quando a pessoa aparece numa empresa ("também aparece em: Empresa X")
e leva à aba Diagnóstico dela já filtrada. Um link antigo da lista com `?campanha=` de empresa
vai para essa aba. Nas duas listas: busca (atalho `/`), situação e faixa na URL, exportação em
PDF e Excel e o detalhe de cada diagnóstico (o "voltar" leva à lista de onde ele é).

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
| PUT    | `/api/admin/usuarios/{id}`                | Edita nome, e-mail e WhatsApp                           |
| PUT    | `/api/admin/usuarios/{id}/senha`          | Define nova senha (derruba as sessões da pessoa)        |
| PUT    | `/api/admin/usuarios/{id}/situacao`       | Desativa ou reativa (`{ ativo }`)                       |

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
| POST   | `/api/acompanhar/entrar-com-senha`               | `{ email, senha }`: entra com a conta e já entra no portal; 403 para quem não acompanha empresa |
| POST   | `/api/acompanhar/codigo`                         | Entrada antiga por código (a tela não usa mais); 204 sempre |
| GET    | `/api/acompanhar/marca/{codigo}`                 | Marca da empresa para a tela de entrada (pública)       |
| POST   | `/api/acompanhar/entrar`                         | `{ link }` (o "Mandar acesso" do painel) ou o código antigo |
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

### Desenvolvimento dos líderes (aba do Portal do Gestor)

A terceira aba do Portal do Gestor (`?aba=desenvolvimento`) mostra como os líderes da empresa se
desenvolvem no Portal do Líder. Por enquanto os números são de exemplo, porque o portal ainda não mede as
aulas: cada líder real da empresa ganha um uso inventado, fixo e coerente, com o selo "Dados de exemplo".
Quando o portal medir, os mesmos tipos vêm do servidor. A aba e o catálogo do portal só carregam quando
ela abre (`@defer`). Pasta `acompanhar/desenvolvimento/`:

- `dados-exemplo.ts` (o uso de cada líder), `dados-lider.ts` (competências, avaliações, desafio, PDI,
  pesquisa, horários, mentorias, obrigatórias, pontos, medalhas e risco), `dados-time.ts` (as somas do
  time e as datas, sempre em volta de hoje) e `copiloto.ts` (o resumo, as próximas ações e as perguntas).
- `dados-da-aba.ts`: o estado compartilhado da aba (filtro, seções, folhas abertas, escolhas do gestor).
- `escolhas-rh.ts`: o que o gestor escolhe enquanto é exemplo (regras dos lembretes, meta, obrigatórias,
  ações do PDI, check-ins, desafios validados), guardado neste aparelho por empresa.

Seis seções (`?secao=`), numa barra presa embaixo do cabeçalho, com um filtro de período (7, 30 ou 90
dias) e de cargo que vale para todas:

- **Visão geral:** o copiloto (o mês em três frases, as próximas ações da mais urgente, cada uma com o
  botão, e perguntas prontas), a janela escura do portal (quem entrou no período, horas, trilhas e o funil
  do diagnóstico à evolução) e um atalho com o número de cada seção.
- **Líderes:** cada líder com a situação, as 12 semanas, o tempo no período, o plano e um sinal só quando há
  o que fazer (pode parar, prazo atrasado, desafio para validar, PDI atrasado). Filtros, busca, ordem,
  planilha e PDF. O painel do líder (`?lider=`) tem as ações (lembrar, parabenizar, convidar, indicar, a
  pauta do 1:1 e o PDF) e quatro abas: **Uso**, **PDI** (marcar ações, registrar o check-in, validar o
  desafio, as obrigatórias), **Competências** (nível contra o esperado, avaliações, pesquisa com a equipe) e
  **Conquistas** (nível, pontos, ranking, medalhas, mentorias).
- **Conteúdos:** onde os líderes param em cada trilha (conclusão, quantos chegaram a cada aula, a aula com a
  maior queda e a nota dos líderes), os mais assistidos, o que o time assistiu por dimensão, os líderes por
  semana e os horários de estudo (dia × horário, celular × computador).
- **Metas e PDI:** a meta de estudo do mês (o gestor escolhe), as trilhas obrigatórias com prazo (atrasados
  primeiro; adicionar e tirar, para todos ou um cargo), o PDI de cada líder (90 dias, 70-20-10, check-ins a
  cada 2 semanas, a pauta do 1:1 a um toque) e o mapa de competências (média do time contra o esperado, as
  maiores lacunas com a trilha que fecha e a matriz líder × competência).
- **Engajamento:** o ranking do período (só o gestor vê; para os líderes, se ligar, só os vizinhos), níveis e
  medalhas, as mentorias ao vivo (próxima, agenda, presença e gravação) e os lembretes automáticos (cada regra
  liga e desliga; a prévia do resumo semanal do gestor). Nada sai daqui enquanto é demonstração.
- **Impacto:** a escada do aprendizado ao resultado, desenhada sobre a subida da curva da carreira:
  aprenderam (avaliações), aplicaram (desafios práticos com a validação do gestor), a equipe sentiu (pesquisa
  mensal anônima, média de um líder só com 3 respostas), a carreira andou (novo diagnóstico, só do grupo,
  abre com 3 que refizeram) e o negócio sentiu (saída das equipes e a comparação com outras empresas).

- **Privacidade:** o gestor vê o uso de cada líder; o diagnóstico, só do grupo. O plano indicado pelo
  diagnóstico aparece só em porcentagem e o novo diagnóstico, só o fato de ter refeito. As competências vêm
  das avaliações das trilhas, não do diagnóstico. A tela de criar acesso do portal avisa o líder disso.
- **Ações:** mensagens prontas pelo WhatsApp ou pelo e-mail do gestor (lembrar, parabenizar, convidar,
  indicar, prazo, mentoria e a pauta do 1:1; vários de uma vez vão em cópia oculta); indicar trilha (neste
  aparelho, por enquanto); planilha (CSV para o Excel, com risco, pontos, PDI e avaliações) e resumo em PDF
  (pela impressão), do time e de cada líder. Cada escolha mostra um aviso com "Desfazer".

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

A plataforma de desenvolvimento para quem fez o diagnóstico, com as trilhas e palestras da Alê Prates e
de mentores, no formato de streaming, em `/portal-lider`. O catálogo ainda é de exemplo
(`portal/catalogo.ts`, mentores fictícios menos a Alê Prates), todo liberado. O desktop veio primeiro;
o celular é a próxima etapa (as telas de entrada já nasceram para o celular).

- **Quem tem acesso:** o e-mail de quem concluiu um diagnóstico, dos gestores das empresas (a lista que
  recebe os relatórios) e da equipe do painel. É a mesma conta do Portal do Gestor (conta única).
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
  Direção") e o "Indicado para você" dos títulos. Quem não fez o diagnóstico (o gestor, a equipe) vê
  primeiro "Para quem lidera líderes".
- **Convites:** o fim do resultado (`/resultado/{id}`) tem a chamada "Continue no Portal do Líder"
  (`/portal-lider/criar-acesso?diagnostico={id}`, com o nome e o e-mail já preenchidos; quem já tem conta
  vê "Entrar no portal"), e o e-mail do diagnóstico traz o mesmo convite.
- **Páginas:** Início, Trilhas, Palestras (com seletor de temas), Em alta, Minha jornada, Navegar por
  tema (filtros na URL: `?tema=`, `?tipo=`, `?ordem=`), a busca (`/busca?q=`, os resultados aparecem
  enquanto a pessoa digita) e o player (`/assistir/{id}?aula=`).
- **Destaque:** a foto e, depois de 2,5 s, o vídeo sem som (pausa com a janela de detalhes aberta).
- **Fileiras:** andam de página em página pelas setas (de 2 a 7 cartões por página, conforme a
  largura). Há fileiras de Top 10 (o número grande ao lado do cartaz) e de Continuar assistindo (com o
  progresso), e as fileiras pessoais usam a faixa e a dimensão mais fraca do diagnóstico ("Indicados
  para quem está no platô", "Porque o seu diagnóstico mostrou: Visibilidade").
- **Coleção em destaque** (`portal/colecao`, dados em `COLECOES`): uma faixa no meio do Início.
  - **Fundo:** desenhado para o portal, com ondas de luz na paleta da marca e a curva verde subindo até o
    ponto; passa um pouco das bordas e some nelas.
  - **Painel à esquerda:** o nome desenhado, o selo, a descrição e o "Ver tudo". Ocupa duas vagas de
    cartão.
  - **Cartões à direita:** têm o tamanho das outras fileiras e somem na borda do painel ao deslizar.
  - **"Ver tudo":** abre `/temas?colecao={id}`, com os títulos na ordem da coleção.
  - **Telas estreitas:** o painel fica em cima dos cartões.
- **Prévia:** com o mouse parado 420 ms num cartão, ele cresce 1,5 vez por cima, com o vídeo sem som,
  Assistir, Minha lista, a avaliação (não é para mim, gostei, amei) e a seta dos detalhes.
- **Janela de detalhes** (`?t={id}` em qualquer página, o link pode ser compartilhado):
  - o vídeo e o Assistir/Continuar;
  - o nível (N1 a N3);
  - as aulas por módulo, com o progresso de cada uma;
  - os títulos semelhantes;
  - o "Sobre".

  Fecha no X, no Esc, no clique fora ou no voltar do navegador, sem mexer na rolagem da página.
- **Player:**
  - os controles somem com o mouse parado e voltam ao mexer;
  - tem linha do tempo, volume, aulas, legendas, velocidade, próxima aula (com contagem no fim) e tela
    cheia;
  - atalhos: espaço/K, ← →, ↑ ↓, M e F;
  - guarda onde parou a cada 5 s.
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
| GET    | `/api/portal/sessao`             | Quem está conectado (`{ pessoa }`: papéis, faixa, dimensão mais fraca, empresas) e o cookie CSRF |
| POST   | `/api/portal/codigo`             | Manda o código (`{ email, finalidade: CADASTRO \| SENHA }`); 204, 409 se a conta já existe |
| POST   | `/api/portal/cadastro`           | `{ email, codigo, senha, nome }`: cria a conta e já entra          |
| POST   | `/api/portal/entrar`             | `{ email, senha }`                                                 |
| POST   | `/api/portal/senha`              | `{ email, codigo, senha }`: troca a senha e entra                  |
| POST   | `/api/portal/sair`               | Sai deste aparelho                                                 |
| GET    | `/api/portal/estado`             | Minha lista, avaliações, onde parou e lembretes (`{ dados }`)      |
| PUT    | `/api/portal/estado`             | Guarda o mesmo (até 60 mil caracteres)                             |
| GET    | `/api/portal/convite/{diagnostico}` | O nome e o e-mail do diagnóstico concluído e se já tem conta    |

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

O Railway só libera SMTP no plano Pro, por isso o e-mail usa a API HTTP da Resend.

O domínio `terasoftware.com.br` está na Resend (região São Paulo) e no DNS do Registro.br em
modo avançado: TXT `resend._domainkey` (DKIM), CNAME `send` e `rsend` (envio) e TXT `_dmarc`
(`v=DMARC1; p=none;`). No plano gratuito da Resend a cota é de 100 e-mails por dia e 3.000 por mês.
