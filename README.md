# Diagnóstico do Líder

Diagnóstico de carreira para líderes: o líder abre o link da empresa dele, responde um questionário curto
(pensado para o celular) e recebe o resultado na tela e em PDF por e-mail. O resultado
posiciona o líder na **curva da carreira** (subida, platô, queda).

Desde 24/12/2026 o site abre com a página da **Liderança Adulta**, o nome definitivo da marca, e convida para o **Portal do Líder**, no
site e em app. Ver **Site público**. O diagnóstico individual, o de quem não responde por uma empresa, está desligado desde 30/12/2026:
ver **O diagnóstico individual está desligado**, logo abaixo.

## Stack

| Camada    | Tecnologia                                                                        |
|-----------|-----------------------------------------------------------------------------------|
| Backend   | Java 27 · Spring Boot 4.2 (Web MVC, Data JPA, Validation, Thymeleaf, Actuator)    |
| Banco     | PostgreSQL 18 · Flyway                                                            |
| Frontend  | Angular 22 (zoneless, signals, Signal Forms, `@Service`) · Tailwind CSS 4.3       |
| App       | Expo SDK 58 · React Native 0.88 · React 19.3 (Android e iOS), em `app/`           |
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
  acompanhamento/ os dois e-mails ao gestor e os lembretes aos líderes (agendador de 5 em 5 min)
                 e o resultado da empresa em "fotos" anônimas (ResultadoDaEmpresa, RegraDaFoto)
  admin/         a API do painel (/api/admin): diagnósticos, empresas, o resultado do grupo
                 (AdminResultadoController) e o Desenvolvimento de todos os líderes (AdminTodosController,
                 UsoDosLideres, FichasDosLideres)
  portal/        contas do Portal do Líder: código no e-mail, senha,
                 sessão, o que a pessoa faz no portal (lista, avaliações, onde parou), o uso medido e
                 as tentativas das avaliações dos módulos (corrigidas aqui, com o gabarito)
  empresa/       empresa, paleta de cores, logomarca, foto da apresentação e cargos
  apresentador/  a marca de quem apresenta o resultado para a diretoria (nome e logo)
  palco/         Modo Palco: o questionário relâmpago e anônimo da palestra, o telão ao vivo e o resumo da sala
  site/          os dois endereços da marca, a cópia de reserva da página inicial e da política, o robots.txt e o sitemap.xml
  comunidade/    a comunidade: o mural, os perfis, as perguntas das aulas, as denúncias, os bloqueios e as suspensões
  mensagens/     Mensagens entre líderes: pedidos, conversas (cifradas), combinados, dois olhares e denúncias
  suporte/       o atendimento ao vivo: a fila, a mesa da equipe, o registro que só acrescenta, os números e os ajustes
  loja/          a Loja: os itens, os pedidos com créditos, os encontros ao vivo e o ranking
  planos/        o plano gratuito e o pago: quem assiste a quê, as assinaturas, as cortesias e o painel
  pagamentos/    quem cobra: o contrato de um provedor, o Asaas (no site), as duas lojas de aplicativos e o de mentira
  revisores/     a conta de demonstração com que os revisores da App Store e do Google Play entram, com os dados dela
  temporeal/     as linhas ao vivo (WebSocket), que só avisam o que mudou: a do portal e do app, e a da mesa do Suporte
  arquivos/      onde ficam os arquivos (o bucket S3) e o ArquivosAApagar, que tira da S3 na subida o que
                 uma migração deixou de usar
  db/migration/  Flyway (V2 traz o questionário de exemplo)
frontend/  Angular
  inicio/        a página inicial, da Liderança Adulta: a sala com as nove crianças, a dinâmica e a semana no portal
  privacidade/   a política de privacidade, do site e do app
  termos/        os Termos de uso, com as regras da comunidade
  suporte/       a página de ajuda do site, que as lojas pedem (o atendimento ao vivo fica em portal/suporte/)
  diagnostico/   questionário: uma etapa por tela, progresso salvo no aparelho
  resultado/     resultado com a curva, dimensões, próximos passos e download do PDF
  admin/         painel; em apresentacao/ e resultado/, a apresentação para a diretoria; em
                 desenvolvimento/, o Desenvolvimento dos líderes; em suporte/, a central do Suporte; em planos/, os
                 planos, os preços e quem assina
  palco/         Modo Palco: a página da plateia (/p/{codigo}) e o telão (/telao/{chave})
  portal/        Portal do Líder: /portal-lider, trilhas e palestras no formato de streaming; em conta/,
                 entrar, criar o acesso e trocar a senha; em planos/, a tela do Premium e o Meu plano
app/       Liderança Adulta: o Portal do Líder em app para Android e iOS (ver app/README.md)
scripts/   site/ monta o pacote da página inicial e da política para a hospedagem; marca/ tem o desenho da logomarca e gera tudo
           o que sai dele; os outros criam dados de teste
Dockerfile Build único para o Railway
```

### Decisões de modelagem

- **Questionário orientado a dados e versionado.** Mudar perguntas é criar uma nova versão.
  Cada diagnóstico aponta para a versão respondida, então resultados antigos continuam corretos.
- **Campanha = link.** Sem empresa é o link geral (`/diagnostico`, desligado); com empresa (`/c/{codigo}`), os
  diagnósticos entram no relatório consolidado daquela empresa (`diagnostico.empresa_id`).
  O líder nunca digita a empresa: no link de empresa ela vem do próprio link; no geral, não há.
- **Empresa nasce com o link.** Cadastrar uma empresa no painel cria a campanha `/c/{codigo}`
  (o código sai do nome, sem acento; a regra está em `CodigoCampanha.java` e `codigo-campanha.ts`).
- **Resultado gravado na conclusão** (`pontuacao`, `faixa_id`, `diagnostico_dimensao`):
  o consolidado por empresa é um `AVG ... GROUP BY`.
- **Sem login.** O id do diagnóstico é um UUID aleatório e funciona como chave de acesso ao resultado.

### O diagnóstico individual está desligado

Decisão do dono de 30/12/2026, "por enquanto": quem não responde por uma empresa vai direto para o Portal do Líder e cria a conta sem responder nada
antes. **O diagnóstico das empresas não mudou em nada:** é feito pelo link (`/c/{codigo}`) ou pelo convite (`/i/{token}`) de cada uma, no navegador,
fora do app.

- **O que a pessoa vê:** `/diagnostico` e o link geral levam ao portal, o site convida a "Criar minha conta", o cadastro é direto (como já era no
  app) e nenhuma tela do site, do portal ou do app fala do diagnóstico individual. Ficam de fora a cena dos três passos da página inicial, as
  fileiras e o "Indicado para você" que vinham dele, a "Sua curva" e o aviso de medir de novo. No painel, o Desenvolvimento não mostra a faixa, as
  dimensões nem o plano.
- **O que não se perdeu:** nada foi apagado do banco. As respostas antigas estão no painel (menu da conta, "Respostas do Diagnóstico Geral"), cada
  resultado abre pelo link que a pessoa recebeu por e-mail, e quem estava com um aberto termina.
- **A chave está em três lugares, que mudam juntos** (o `TextosIguaisTest` compara):

  | Onde | O quê |
  |------|-------|
  | o servidor | `app.diagnostico-individual`, no `application.yml`, lida por `diagnostico/DiagnosticoIndividual` |
  | o site, o portal e o painel | `DIAGNOSTICO_INDIVIDUAL`, em `frontend/src/app/compartilhado/nomes.ts` |
  | o app | `DIAGNOSTICO_NO_APP`, em `app/src/dominio/diagnostico.ts`: vale no build, então um app que já está nas lojas não muda sozinho |

- **Um texto novo que fale dele fica atrás da chave.** O que o servidor não manda some sozinho das telas; o que está escrito à mão, não. Para ver
  ligado num ensaio: `APP_DIAGNOSTICO_INDIVIDUAL=true` no servidor e as duas constantes em `true`.
- **Para ligar de novo,** numa entrega só: as três chaves; os Termos e a política, com uma versão nova (a data em que ele foi desligado está no
  histórico dos dois, na ficha "Diagnóstico de carreira" da política e em `admin/admin-lista.html`); o sistema e o site publicados juntos; e, no app,
  uma versão nova, com a ficha das lojas revista.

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

As Mensagens entre líderes e as conversas do Suporte ficam cifradas no banco. A chave também vai no `backend/.env`, e sem ela a
aplicação não sobe:

```properties
MENSAGENS_CHAVE=...
```

São 32 bytes em base64. Para gerar uma: `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`.
Trocou ou perdeu a chave, as conversas já gravadas não abrem mais.

Link de exemplo: `/c/demo` (vinculado à "Empresa Demonstração"). O link geral, `/diagnostico`, leva ao portal enquanto o diagnóstico
individual estiver desligado.

## A logomarca

O L sobre o A forma a cadeira de quem lidera: o L é o encosto e o assento; o A, de Adulta, é o que sustenta, e leva a luz. Vale desde
26/12/2026 no site, no portal, no painel, nos e-mails, nos PDFs, no app e nas lojas.

O desenho existe uma vez só, em `scripts/marca/desenho.mjs`, com as medidas no comentário do alto. O gerador refaz tudo o que sai dele
(precisa do Chrome instalado), e os arquivos gerados vão para o Git, porque o build não o roda:

```powershell
node scripts/marca/gerar.mjs
```

| O que sai | Quem usa |
|---|---|
| `frontend/src/app/compartilhado/desenho-da-marca.ts` | O site, o portal e o painel, por `app-marca-da-lideranca` e `app-icone-da-marca` (`marca-da-lideranca.ts`) |
| `frontend/public/favicon.svg` e `frontend/public/icones/` | A aba do navegador, a tela inicial do celular e o Google |
| `backend/src/main/resources/templates/marca/desenho.html` | Os PDFs e a imagem da prévia do link |
| `backend/src/main/resources/marca/` e, igual, `frontend/public/marca/` | O alto dos e-mails (`templates/marca/no-email.html`): a imagem vai embutida (`LogoEmbutida`), porque o Gmail não mostra SVG |
| `app/src/ui/desenho-da-marca.ts` e `app/assets/marca/` | A marca nas telas do app, os ícones das lojas, a abertura e o ícone do aviso |

- **A marca assina solta; um produto dela leva o ícone.** Solta: o símbolo com "Liderança Adulta" em duas linhas. O ícone: o quadrado de
  cantos redondos com o símbolo dentro, ao lado de "Diagnóstico do Líder". Nos conteúdos originais, só o símbolo.
- **As cores:** no claro, abeto `#0F2B26` com o A em cobre `#C37022`; no escuro, névoa `#EDF2EF` com o A em luz `#F2A65A`. Sobre uma foto e
  no que tem as cores de uma empresa cliente, uma cor só.
- **Os cortes:** abaixo de 40 px de altura o traço engrossa, e dentro de um ícone pequeno engrossa mais (`corteEm()`). O símbolo sozinho sai
  em 16, 24 ou 32 px, ou de 40 para cima; o ícone, em múltiplos de 16; o conjunto com o nome, a partir de 40. É a grade de pixels.
- **O nome** são contornos da Instrument Sans 500: não troque por texto. As letras redondas passam meio ponto da linha de base, e um arquivo
  solto precisa dessa folga embaixo (`arquivoDaAssinatura()`).
- **Mudou o desenho?** Além do gerador: some 1 a `PreviaLinkService.DESENHO` (o WhatsApp guarda a prévia antiga), publique também o site e
  gere um app novo. O ícone da ficha do Google Play é enviado à mão, no console.

A logo de cada empresa cliente é outra coisa: "Logomarca da empresa", mais abaixo.

## API pública

| Método | Caminho                                              | O que faz                                   |
|--------|------------------------------------------------------|---------------------------------------------|
| GET    | `/api/public/campanhas/{codigo}`                     | Campanha + questionário (sem pesos)         |
| POST   | `/api/public/campanhas/{codigo}/diagnosticos`        | Inicia com nome e e-mail, o WhatsApp só no link geral (e cargo e tempo no cargo, se o link pedir) |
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

## Site público

### Os dois endereços

Desde 26/12/2026, a página inicial e o sistema moram em lugares diferentes, com o mesmo código:

| Endereço | O que é | Onde fica | Como vai para o ar |
|----------|---------|-----------|--------------------|
| `https://liderancaadulta.com.br` | o site: a página inicial, a política de privacidade, os Termos de uso e a página de Suporte | Turbo Cloud, no Brasil: a hospedagem de sites, com as caixas de e-mail do domínio | `node scripts/site/montar.mjs` e o envio do pacote (abaixo) |
| `https://app.liderancaadulta.com.br` | o sistema: o portal, o diagnóstico, o painel e a API do app | Railway | `git push` na `main` |

- **Quem abre um endereço do sistema no site** (`/diagnostico`, `/portal-lider`, `/c/{codigo}`…) é levado ao mesmo endereço no
  sistema. No sentido contrário, `/privacidade`, `/termos` e `/suporte` levam às páginas do site, e `/`, ao portal.
- **Um link entre os dois** é um `[href]` com `SISTEMA` ou `SITE` na frente (`compartilhado/enderecos.ts`), nunca um `routerLink`:
  a rota existe só de um lado. Em desenvolvimento os dois são vazios, e tudo abre no `ng serve`.
- **Os dois saem do mesmo projeto do Angular.** O site é a configuração `site` do `angular.json`: troca `enderecos.ts`,
  `app.config.ts`, `app.routes.ts` e `app.routes.server.ts` pelas versões `*.site.ts` e usa o `tsconfig.site.json`. Uma página nova do
  site entra nas rotas dos dois (`app.routes.ts` e `app.routes.site.ts`), em `app.routes.server.ts` e `app.routes.server.site.ts`, em
  `PaginasPublicasController` e `SpaWebConfig.ROTAS_DO_SITE`, no servidor, e em `PAGINAS` do `montar.mjs`.
- **O clique em "Criar minha conta" atravessa de um servidor para o outro.** No Chrome e no Edge, a página do sistema é buscada quando a
  pessoa chega perto do botão (`adiantarOSistema`, em `compartilhado/tags-da-pagina.ts`).
- **A tela do diagnóstico de uma empresa** (`/c/{codigo}`) abre rápido em todos os navegadores porque o HTML dela já avisa os arquivos que ela
  usa (`ArquivosDoDiagnostico`, no servidor), para virem de uma vez. Se um build novo mudar de forma, o log diz "Não achei os arquivos da
  tela do diagnóstico", e a página abre só mais devagar.

**Publicar uma mudança no site:**

1. `node scripts/site/montar.mjs` gera o build, o `.htaccess`, o `robots.txt` e o `sitemap.xml`, confere tudo e escreve
   `frontend/dist/site.zip` (uns 20 MB). Com `--partes`, são vários arquivos de até 9 MB; com `--sem-build`, vale o último build;
2. no cPanel da Turbo Cloud, em Gerenciador de Arquivos, envie o zip para dentro de `public_html`, extraia ali e apague o zip. Em
   partes, extraia na ordem dos números: as páginas vão na última, depois de tudo o que elas pedem. A pasta `.well-known` fica como
   está, porque é por ela que o certificado se renova. O `.htaccess` só aparece com "Mostrar arquivos ocultos" ligado;
3. abra o endereço e confira. Quem está com a página aberta não perde nada: os arquivos antigos têm outro nome e continuam lá. De tempos
   em tempos, apague de `public_html` os que sobraram.

Mudou a página inicial **e** o sistema? Publique o sistema primeiro: é ele que recebe os cliques. Com os Termos de uso é na mesma hora: o
portal e o app abrem a página `/termos` do site para a pessoa ler o que vai aceitar.

**O site não abre só para você?** A proteção da hospedagem recusa pedidos com nome de robô suspeito e, se eles se repetem, fecha o site
por uns 5 minutos para a rede de quem pediu (o cPanel e o e-mail continuam abrindo). Ao conferir com um programa, como o `curl`, use o
nome inteiro de um navegador e poucos pedidos. As prévias do WhatsApp, do LinkedIn e do iMessage e a busca do Google passam (conferido
pelo nome de cada um, em 26/12/2026).

**A conta da hospedagem é só da Liderança Adulta,** com o `liderancaadulta.com.br` como domínio principal, desde 26/12/2026. O
`.htaccess` responde 410 a quem chega por qualquer outro nome, como o IP do servidor.

**Se a hospedagem cair,** o Railway tem uma cópia das páginas do site (`site/EnderecosPublicos`, com `SITE_URL_PUBLICO`), a da última
publicação do sistema. No Cloudflare, troque o `@` por um CNAME para o destino que o Railway mostra no domínio (ele continua cadastrado
lá), com a nuvem cinza e a validade de 1 minuto. O `www` acompanha. Os e-mails não passam por ali.

**Se um dia a conta tiver de ser criada de novo,** o site quase não sai do ar (em 26/12/2026 foram uns 30 segundos), mas o que escreverem
para a `contato@` é recusado até a caixa existir outra vez:

1. leve o site para o Railway, como acima, e espere 5 minutos, que é a validade do endereço antigo;
2. exclua a conta no WHM e crie a outra. A hospedagem instala nela, sozinha, um WordPress vazio: remova-o com o banco de dados e apague os
   arquivos dele de `public_html`;
3. envie o pacote do site e crie as caixas de e-mail;
4. no Cloudflare, troque o TXT `default._domainkey` pela chave nova, que o cPanel mostra em Email Deliverability: cada conta tem a sua, e
   com a antiga os e-mails escritos na caixa podem ser recusados;
5. volte o `@` para o registro A da hospedagem e, na mesma hora, peça o certificado: enquanto ele não sai, o site não abre. O painel não tem
   um botão para isso; numa aba do cPanel aberta, o console do navegador (F12) aceita a função dele:
   `fetch('/' + location.pathname.split('/')[1] + '/execute/SSL/start_autossl_check')`. Em 26/12/2026 o certificado saiu em 16 segundos.
   Ele aparece em SSL/TLS Certificates, na aba Status.

### Página inicial (Liderança Adulta)

O endereço `/` é a página da Liderança Adulta (`frontend/src/app/inicio/`), desde 24/12/2026. Até esse dia ali ficava o diagnóstico
geral, que passou para `/diagnostico`; um endereço antigo (`/?passo=2`) é levado para lá e, com o individual desligado, os dois levam ao
portal. Os links das empresas (`/c/{codigo}`), os convites (`/i/{token}`) e os resultados não mudaram.

A página é um filme numa sala só, de uma noite até a manhã, e ele anda com a rolagem da pessoa. Às 22:47, há um urso de pelúcia na
cadeira do presidente; no fim, as portas se abrem para a mesma sala, com a cadeira de quem lidera esperando quem lê.

| Parte | Pasta | Do que é feita |
|-------|-------|----------------|
| A noite, e a câmera que entra no olho do urso | `noite/` | foto com relevo e filme da rolagem, desenhados em WebGL |
| Os três cuidados que não cuidam (o sanduíche, a meta, o resgate) e a pesquisa | `cuidados/` | fotos recortadas, um filme e um vídeo curto sem som |
| Quantas crianças há na sua sala? | `roda/` | nove objetos, cada um fotografado de 40 lados, numa roda em WebGL |
| O amanhecer e a mesa do jeito adulto | `manha/` | um filme e a mesma mesa, com a sombra das janelas |
| Uma semana no portal | `portal/` (o aparelho está em `telefone/`) | HTML e CSS em 3D, sem imagem de tela |
| A curva da carreira e os três passos | `comece/` | a curva em WebGL; os passos em HTML e CSS |
| O Alê, as empresas e as dúvidas | `quem/`, `empresas/`, `duvidas/` | fotos de verdade dele, em camadas |
| As portas e o rodapé | `fim/`, `rodape/` | um filme; no rodapé, o urso, do lado de fora, vira para quem chegou |

- **O motor** (`motor/`) é nosso, sem biblioteca de animação nem de 3D: `rolagem.ts` (uma conta por quadro para todas as cenas),
  `filme.ts` (o filme que anda com o dedo), `video-de-fundo.ts`, `gl.ts` (o pouco de WebGL que a página usa), `ciclo.ts` (o que se
  mexe sozinho só anda enquanto aparece), `escritor.ts` e `aos-poucos.ts`. A rolagem é a do navegador: nada a prende nem muda a
  velocidade dela.
- **Para quem pede menos movimento** (`motor/aparelho.ts`), a página é a mesma, parada: cada cena tem a composição final em HTML, na
  ordem de leitura. É também o que sai pronto do build. A classe `anda` liga o movimento de uma cena.
- **Com a economia de dados ligada ou a rede lenta,** as cenas andam com fotos no lugar dos filmes, e a roda mostra uma criança por vez:
  1,4 MB na página inteira do celular, contra 10 MB. Sem WebGL, também ficam as fotos.
- **Leitor de tela e teclado:** o que uma cena mostra aos poucos está sempre na página, só com a opacidade em zero. Com
  `visibility: hidden`, ou com `content-visibility` na cena, o leitor de tela não encontra o texto e o Tab pula o botão. O botão que só
  aparece num ponto da cena leva `[appApareceEm]` (`motor/aparece-em.ts`): quando o foco chega nele, a página vai até lá.
- **Os tamanhos:** quem manda nas cenas é a posição da tela. Deitada, a partir de 700 px de largura, é a composição do computador, com
  um ajuste para o celular deitado (até 500 px de altura); em pé, é a do celular, maior no tablet. `--u`, em `pagina.css`, vale um pixel
  de uma tela de 1.920 x 1.080, e todo limite de tamanho da composição deitada é um múltiplo dele: numa tela de 2.560 px, o desenho é o
  mesmo, maior. As partes de texto (empresas, dúvidas e rodapé) mudam em 1.024 px.
- **O começo é leve de propósito:** só a abertura é calculada ao abrir. As outras partes nascem com uma altura estimada (a classe
  `depois` e `--altura`, em `inicio-pagina.ts`) e entram nas folgas do navegador (`aos-poucos.ts`). Mudou a altura de uma parte?
  Acerte a estimativa dela: com 100 px de erro, a barra de rolagem pula e quem volta do portal cai fora do lugar. O
  `marca/pagina-inicial/scripts/alturas-todas.cjs` mede as partes em várias telas, e o `ajuste.cjs` calcula a conta.
- **As imagens** ficam em `inicio/imagens/` e entram por `import … with { loader: 'file' }`: saem em `media/` com o resumo do conteúdo
  no nome e valem um ano no navegador. Cada cena tem a versão deitada e a em pé. Um `.filme` é um arquivo só: 4 bytes com o tamanho do
  cabeçalho, o cabeçalho em JSON (`l`, `a`, `tipo`, `ordem`, `tam`) e os quadros em AVIF, na ordem em que servem mais cedo.
- **O som** (`som/`) nasce desligado, e nada dele é baixado antes de a pessoa tocar no alto-falante do cabeçalho: são 14 arquivos, 0,9 MB
  no total. Três ambientes ficam ao fundo (a cidade à noite, a manhã e uma nota grave) e onze sons curtos marcam um ponto da cena ou um
  toque na roda. O roteiro, com o que toca em cada cena e em que altura dela, é `ROTEIRO`, em `som/trilha.ts`; os volumes são `VOLUME`
  e `VOLUME_DOS_CURTOS`, no mesmo arquivo. Mudou o tempo de uma cena? Confira os `marcos` dela. A escolha não é guardada, e o botão não
  aparece para quem pede menos movimento nem com a economia de dados. Os sons foram gerados por IA, e nenhum deles tem voz.
- **Girar o celular ou recarregar não perde o lugar:** `motor/mesmo-lugar.ts` devolve a pessoa ao mesmo ponto da mesma cena quando a
  largura muda, porque a altura das cenas depende da tela. Ao recarregar, quem devolve é o navegador (`compartilhado/rolagem.ts`), e isso
  só vale para as páginas que saem prontas do build. Um link com âncora (`/#empresas`) desce até a parte dela.
- **O botão principal** (`CONVITE`, em `inicio/convite.ts`), "Criar minha conta", está na abertura, no fim da roda, no fim do portal e nas
  portas. No cabeçalho, ele aparece depois que o da abertura sai da tela, e o cabeçalho volta quando a pessoa sobe um pouco. Com o
  diagnóstico individual ligado, ele vira "Fazer meu diagnóstico", e a cena dos três passos (`comece/passos.ts`) volta com ele.
- **Os originais** (os quadros, os filmes e os sons gerados, as fotos do Alê em alta e os scripts que recortam, tratam e exportam) ficam em
  `marca/pagina-inicial/`, fora do Git. As salas e os objetos foram gerados por IA; **as fotos do Alê são todas de verdade**, só com
  corte, cor, luz e fundo tratados aqui. Nenhuma imagem, voz ou vídeo dele é gerado.
- **As nove crianças** ficam em `roda/criancas.ts` (o nome, a descrição e a atitude adulta que entra no lugar): a roda e "Escolha uma
  para esta semana" leem dali. Nada do que a pessoa marca sai da página.
- **Todo número tem a fonte ao lado:** Gartner 2026 (a pesquisa), Levine e Cohen 2018 (a mesa) e ABTD 2025/2026 (o portal).
- **Escrito à mão, e precisa mudar junto:**
  - o horário do Suporte (`portal/portal.html`), quando ele mudar nos Ajustes do Suporte;
  - "3 perguntas" (na abertura, na roda, nos passos e nas portas) e "uns 2 minutos" (nos passos), quando o questionário do link geral mudar
    (só aparecem com o diagnóstico individual ligado);
  - as abas do telefone (`abas`, em `portal/portal.ts`), quando as do app mudarem (`app/src/ui/barra-de-abas.tsx`);
  - "O aplicativo está chegando às lojas" (no portal e nas dúvidas): quando ele for público, troque pelos links das lojas;
  - "Preciso pagar alguma coisa? Hoje, não.", quando houver mensalidade.
- **Os nomes, o e-mail e os dois endereços num lugar só:** `compartilhado/nomes.ts`. O portal ainda vai mudar de nome: as páginas
  públicas usam `PORTAL`, com as formas que levam artigo ("no Portal", "na Academia").
- **O endereço oficial (canonical) e os dados para o Google** são postos por `compartilhado/tags-da-pagina.ts` quando o build escreve o
  HTML. **A imagem da prévia do link** (WhatsApp, LinkedIn) é `frontend/public/inicio/previa-1.jpg`, a abertura com o título, em
  1.200 x 630, e está escrita em `src/index.html`. Uma imagem nova leva um nome novo: eles guardam a antiga pelo endereço.

### Política de privacidade

`/privacidade` (`frontend/src/app/privacidade/`) vale para o site e para o app, que abre essa página; as lojas pedem um endereço
público. Ela só diz o que o sistema faz. Mudou um prazo, um fornecedor ou quem vê o quê? Mude a página junto, com uma versão nova
em `responsavel.ts` (`VERSOES`). Onde está cada coisa:

| O que a página diz | Onde está |
|--------------------|-----------|
| Registro de acesso: 6 meses | `portal/RegistroDeAcessos.GUARDA` |
| Sem uso, o site desconecta em 30 dias e o app, em 180 | `portal/PortalService.LEMBRAR` e `LEMBRAR_NO_APP` |
| Mensagem apagada: 14 dias; de uma conta excluída: 30 dias; denunciada: 6 meses, ou 3 anos nos casos graves | `mensagens/RegrasDasMensagens`: `APAGADA_GUARDADA_POR`, `EXCLUIDA_GUARDADA_POR`, `COPIA_GUARDADA_POR` e `COPIA_GRAVE_GUARDADA_POR` |
| Suporte: a conversa, 5 anos; as imagens, 6 meses | os Ajustes do Suporte, no painel (`guarda_da_conversa` e `guarda_das_imagens`, em meses) |
| Endereço de um pedido da Loja: 90 dias depois do fim | `loja/AgendadorDaLoja.GUARDA_DO_ENDERECO` |
| Código do aparelho: 90 dias depois de desligar os avisos | `portal/PushDoPortal.faxina` |
| Os cookies, e o que quem toca os vídeos recebe | `portal/CookiePortal`, `acesso/SegurancaConfig` (`XSRF-TOKEN`), os da Panda Video (medidos com uma aula tocando) e, enquanto houver um vídeo do Vimeo, os dele com `dnt=1`. A página diz que nenhum é para anúncios: não ponha pixel do Google nem da Meta no player, no painel da Panda |
| O que a empresa recebe | `convite/ParticipacaoService` e os dois e-mails de `acompanhamento/` |
| O que sai com a conta e o que fica | `portal/` (a exclusão) e cada `AoExcluirConta`. O mesmo texto está em `/excluir-conta`, no app (`excluir-conta.tsx`) e no e-mail `conta-excluida.html` |
| O aceite dos Termos: a versão, quando e onde | `portal/AceitesDosTermos` (`termo_aceite`), que sai com a conta |
| Contestar uma decisão: 30 dias | `comunidade/DenunciaDaComunidade.JANELA_DA_CONTESTACAO` |
| Conta suspensa: o motivo e quem decidiu | `portal/ContasSuspensas` (`conta_suspensa`), que sai com a conta |
| O que fica do plano pago e de cada cobrança (só com `PLANOS_NO_AR`) | `planos/` (V65): `assinatura`, `assinatura_cobranca` e `assinatura_evento`. O que sai e o que fica com a conta, em `PlanosAoExcluirConta` |
| Os avisos de quem cobra: 90 dias | `planos/AvisosDePagamento.GUARDA_DO_CORPO` |
| Quem cobra no site | `QUEM_COBRA_NO_SITE`, em `responsavel.ts`: o Asaas. Que uma parte pode ir para outros países está no item 6.1 da [política dele](https://central.ajuda.asaas.com/hc/pt-br/articles/32098003163035-Pol%C3%ADtica-de-Privacidade) |
| O que a pessoa escreve para um encontro da Loja | `loja_pedido.escolha_texto`: a equipe vê em Encontros e passa a quem conduz |
| Os dados que o app coleta | as fichas das duas lojas (Segurança dos dados, no Google; Privacidade do app, na Apple) e `privacyManifests` de `app/app.json`: os três dizem o mesmo que a página (menos o endereço de entrega, enquanto a Loja estiver fora do app) |

- **Quem responde** está em `responsavel.ts`: a razão social e o CNPJ saem na política, nos Termos e no rodapé das páginas do site, e o
  endereço, na política e nos Termos. Os três são os do cadastro do CNPJ, com o sim do dono em 29/12/2026, e as contas de empresa na Apple
  e no Google comparam com eles: mudou um na Receita, mude aqui e nas lojas. **Falta preencher** o encarregado dos dados: o que está vazio
  não aparece, e `quem-responde.ts` monta a frase das duas páginas com o que houver.
- **Sem prazo no sistema:** o diagnóstico, os convites e o registro dos e-mails ficam até alguém pedir para apagar, e a página diz isso.

### Termos de uso

`/termos` (`frontend/src/app/termos/`) vale para o site, o portal e o app, com as regras da comunidade dentro. A App Store e o Google
Play pedem o aceite antes de alguém publicar ou conversar (V64).

- **O aceite** é uma caixa só, no cadastro do site e no do app: "Tenho 18 anos ou mais e li e aceito os Termos de uso, com as regras da
  comunidade.". Quem já tinha conta vê a mesma caixa ao entrar, no lugar de qualquer outra tela. Enquanto não aceita, a pessoa ainda chega
  aos certificados, ao Suporte, à exclusão da conta e à saída, e o servidor recusa (403) o que ela publicar ou mandar.
- **A versão** é o dia em que o texto passou a valer. Ela se repete em `portal/TermosDeUso.java`, em
  `frontend/src/app/compartilhado/termos.ts` e em `app/src/dominio/termos.ts`, e o `TextosIguaisTest` confere.
- **Mudou o texto?** Uma frase mais clara não pede versão nova. O que mexe com os direitos da pessoa pede: a versão nos três lugares, uma
  linha em `VERSOES` (`termos/textos-dos-termos.ts`) e a versão de antes em `TermosDeUso.VALEM` até a maioria dos aparelhos atualizar,
  porque o app instalado só conhece a dele.
- **O plano pago** já está escrito nos Termos, na política, no Suporte, em `/excluir-conta` e na página inicial, e só aparece quando
  `PLANOS_NO_AR` vira `true` ("Antes de ligar em produção"). A venda começa pelo site: com `PLANO_NOS_APPS` em `false`, nenhuma delas cita a
  App Store nem o Google Play para pagar, cancelar ou pedir o dinheiro de volta. Os Termos prometem avisar 15 dias antes uma mudança que mexe
  com direitos: fechar um conteúdo que era aberto é uma delas.
- **Falta preencher** o mesmo da política (razão social e endereço) e passar por um advogado.

### Como as páginas são entregues

**Na hospedagem do site,** são arquivos prontos: `index.html`, `privacidade.html`, `termos.html`, `suporte.html` e `404.html` (a de
endereço errado). O `.htaccess`,
que o `montar.mjs` escreve, leva o "www." e o `http` ao endereço oficial e os endereços do sistema ao sistema (a lista vem de
`app.routes.ts`), diz por quanto tempo cada arquivo vale e comprime o que é texto. `/.well-known/` fica fora das regras: é por ali que
o certificado de segurança é renovado.

**No sistema,** o build do Angular escreve cinco HTML: a cópia das quatro páginas do site (`index.html`, `privacidade/index.html`,
`termos/index.html` e `suporte/index.html`) e `index.csr.html` (a casca vazia em que o navegador monta as outras telas). Quem diz quais saem prontas é `app.routes.server.ts`. Em
produção não há Node: tudo é arquivo dentro do jar.

| Endereço | Quem responde |
|----------|---------------|
| `/`, `/privacidade`, `/termos` e `/suporte` | `site/PaginasPublicasController`: a primeira leva ao portal, e as outras, às páginas do site. Pelo endereço do site, ou sem `SITE_URL_PUBLICO`, saem as páginas prontas |
| `/c/{codigo}` e `/diagnostico` | `campanha/PreviaLinkController`: a casca, com o título e as tags da prévia. Com o diagnóstico individual desligado, o link geral leva ao portal |
| `/certificado` e `/certificado/{codigo}` | `portal/CertificadosController`: a casca, com as tags do certificado |
| as outras telas | `config/SpaWebConfig`: a casca. `ROTAS_DO_SITE` repete as rotas de `app.routes.ts`, e um teste confere |
| o que não existe | 404 com "Não encontramos esta página" (`ApiExceptionHandler`); a API e os arquivos respondem o 404 de sempre |
| `/robots.txt` e `/sitemap.xml` | `site/PaginasPublicasController`. Com o diagnóstico individual desligado, o sistema não tem página para a busca, e o mapa dele é 404 (o do site continua) |

- **Busca:** o que é de uma pessoa, de uma empresa ou da equipe sai com `X-Robots-Tag: noindex` (`SpaWebConfig.FORA_DA_BUSCA`). O
  `robots.txt` deixa tudo aberto de propósito: o buscador só vê o `noindex` se puder abrir o endereço.
- **Cache:** o arquivo com o resumo do conteúdo no nome (`main-…js`, `chunk-…js`, `styles-…css`, `media/`) vale por um ano. O resto
  é conferido sempre, pelo ETag, que é fraco: com o forte, o Tomcat manda o arquivo sem comprimir.
- **Para ver as páginas prontas aqui:** o `ng serve` monta tudo no navegador. Gere o build
  (`npm --prefix frontend run build`), copie `frontend/dist/frontend/browser/*` para `backend/target/classes/static/`, reinicie o
  backend (cada página é lida uma vez) e abra `http://localhost:8080`. No fim, apague essa pasta: senão a porta 8080 continua
  com o site velho. O pacote da hospedagem fica em `frontend/dist/pacote-do-site/`, com os links já apontando para produção.
- **Numa página pronta,** nada pode usar `window`, `document` ou `localStorage` ao nascer (use `afterNextRender`), e todo `@defer`
  precisa de um gatilho `hydrate`.
- **As letras:** no alto de `styles.css`, a letra do aparelho é ajustada à largura da nossa, para a página não pular quando a certa
  chega. No `body` e na classe `display`, a lista de letras fica por extenso: com a variável, o build não põe os `@font-face` no HTML.
  Os títulos da página inicial são mais largos e têm a lista e o ajuste deles (`inicio/inicio-pagina.ts`).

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
| Diagnóstico | `/empresas/:id/diagnostico` | A avaliação (prazo, envio dos convites, o funil da participação e os relatórios para o gestor), indicadores (o índice comparado à média geral), a curva, faixas, filtro por cargo, o relatório consolidado e a lista de respostas com a origem de cada líder (planilha, cadastro manual, link) |
| Líderes | `/empresas/:id/lideres` | O cadastro de líderes, convites e participação (`/convites` redireciona para cá) |
| Resultado | `/empresas/:id/resultado` | O resultado do grupo com as ações e a apresentação para a diretoria |
| Palco | `/empresas/:id/palco` | As palestras na empresa (Modo Palco) |
| Marca e cargos | `/empresas/:id/editar` | Nome, logo, cores, foto da apresentação, cargos, encerramento e gestores |

O desenvolvimento dos líderes no Portal do Líder não fica em cada empresa: desde 20/12/2026 é um item do menu do
painel, **Desenvolvimento** (`/administrador/desenvolvimento`), com todos os líderes juntos (ver **Desenvolvimento no
painel**). O endereço antigo `/empresas/:id/desenvolvimento` abre essa tela já filtrada na empresa.

O **Diagnóstico Geral** (`/administrador/geral`) mostra só quem respondeu pelo link geral, sem
empresa. Com o individual desligado, é um histórico: está no menu da conta ("Respostas do Diagnóstico Geral"), sem o
link para copiar. A busca de lá avisa quando a pessoa aparece numa empresa ("também aparece em: Empresa X")
e leva à aba Diagnóstico dela já filtrada. Um link antigo da lista com `?campanha=` de empresa
vai para essa aba. Nas duas listas: busca (atalho `/`), situação e faixa na URL, exportação em
PDF e Excel e o detalhe de cada diagnóstico (o "voltar" leva à lista de onde ele é). Na tabela de
respostas, o cabeçalho das colunas fica preso embaixo do cabeçalho do painel (e das abas da empresa)
ao rolar.

### Largura das páginas no computador

O painel do administrador usa até **1.440 px** no computador: o token
`--container-pagina: 90rem` (`styles.css`) vira a classe `max-w-pagina`, com as margens por dentro
(`mx-auto max-w-pagina px-4 sm:px-6 lg:px-8`). Os painéis que abrem por cima (cada líder, cada conteúdo) vão até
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

### Toque, textos e erros (painel)

- **Alvos de toque de 48 px no celular:** nos templates, `min-h-12 lg:min-h-11`; nas folhas de estilo,
  `@media (width < 64rem) { min-height: 48px }` depois da regra do próprio componente (antes dela,
  perde). Onde o desenho é pequeno de propósito (fechar um aviso, o interruptor, Copiar, os links de
  prazo, as abas de Conteúdos), a área de toque cresce com um `::before` invisível.
- **Verbos para os dois aparelhos:** "Escolha", "Abra" e "Clique ou toque" em vez de "Toque".
- **Erro com saída:** o resultado do grupo, a vitrine do portal, a lista de diagnósticos e os
  relatórios para o gestor mostram "Tentar de novo", que recarrega só o que falhou.
- **Pílulas de escolha dos editores de conteúdo:** classe `.pilula`, para não herdarem o estilo da
  `.opcao` global do questionário.

### Login e usuários do painel

`/administrador` e `/api/admin/**` exigem login (Spring Security). Sem perfis por enquanto:
todo usuário acessa tudo, inclusive a gestão de usuários em `/administrador/usuarios`.

- **Sessão** em cookie `SESSAO_PAINEL` HttpOnly, SameSite=Lax (Secure em HTTPS), 12 h sem uso. As leituras que a tela faz sozinha
  (quem está logado e as do Suporte) não contam como uso, senão um painel esquecido aberto nunca sairia: a lista está em
  `SessaoValidaFilter.SOZINHAS`, e uma leitura automática nova no painel entra nela.
  As chamadas que alteram dados levam o token CSRF (cookie `XSRF-TOKEN` → cabeçalho
  `X-XSRF-TOKEN`, enviado sozinho pelo Angular). O questionário público continua sem login.
- **Senhas** com BCrypt (`{bcrypt}` do `DelegatingPasswordEncoder`), mínimo de 8 caracteres.
- **Limite de tentativas:** 5 erros no mesmo e-mail (ou 20 no mesmo IP) em 15 min bloqueiam o
  login até a janela passar (HTTP 429).
- **Desativar ou trocar a senha** de alguém derruba as sessões abertas dessa pessoa na hora
  (`usuario.credenciais_em`, conferido a cada chamada). Ninguém desativa o próprio acesso.
- **Sair** só conta que saiu quando o servidor confirma. Sem internet, a conta continua aberta e a tela diz isso (no portal também).
- **Atende no Suporte:** no cadastro de cada pessoa, o nome que o líder vê, a foto e a primeira mensagem (ver "Suporte").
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
| GET, POST | `/api/admin/revisores`                | A conta dos revisores das lojas; cria (`{ senha }`)      |
| PUT    | `/api/admin/revisores/senha`              | Uma senha nova para ela (`{ senha }`)                  |
| POST   | `/api/admin/revisores/refazer`            | Refaz os dados dela com as datas de hoje                |

#### A conta dos revisores das lojas

Antes de liberar cada versão do app, a Apple e o Google entram nele e usam tudo. Os dois entram com a mesma conta de demonstração, que a
equipe cria em **Usuários › Conta dos revisores das lojas** (`revisores/`, V64; pedido do dono, 26/12/2026):
`revisor@liderancaadulta.com.br`, Alex Moreira.

- **É uma só, completa** (decisão do dono, no mesmo dia: antes eram três, uma para cada papel). É a de um líder com conteúdos concluídos,
  certificados, pontos, publicações e conversas, que também é mentor, com perguntas das aulas esperando resposta: um login abre todas as
  telas. O primeiro acesso e o aceite dos Termos, o revisor vê ao criar uma conta com o e-mail dele, e as notas da revisão dizem isso.
- **É uma conta como as outras:** as mesmas telas e as mesmas regras. O app e o site dizem "Conta de demonstração", e as notas da revisão
  contam tudo. Nunca faça uma tela, um botão ou um texto só para o revisor: esconder algo dele, ou mudar o app depois de aprovado, pode
  custar a conta de desenvolvedor.
- **A senha** tem 12 letras e números ou mais. A equipe escolhe no painel, e ela não aparece de novo: quem a perdeu troca por outra.
- **A exclusão é de verdade.** O endereço não tem caixa de e-mail: o código que confirma é um combinado de 6 números, que o painel mostra.
  A conta volta sozinha 5 minutos depois (`AcessosDosRevisores.VOLTA_EM`), com a mesma senha.
- **"Refazer os dados"** apaga a conta e os colegas inventados e monta tudo de novo com as datas de hoje. Use antes de cada envio às lojas
  e depois da virada do mês, quando o ranking recomeça.
- **Os colegas são inventados e não respondem.** Um dos perfis, Cris Amaral, também é de mentor: é de lá que vêm as respostas já dadas.
- **Os dois mentores de demonstração** (`conteudo_mentor.teste`) não ensinam em conteúdo nenhum e não têm página: respondem só as contas de
  teste, em qualquer aula. Na comunidade, aparecem com o perfil de líder, e por isso o Meu perfil não fala do cadastro de mentor
  (`cadastroDeMentor`, no site e no app).
- Os textos estão em `resources/revisores/demonstracao.json`. Os conteúdos são escolhidos na hora, entre os publicados: primeiro os que os
  textos citam (a lista `conteudos` do arquivo, na ordem), depois os outros. As perguntas dizem o número da aula: trocou os conteúdos,
  confira se cada uma ainda combina com a aula dela. Em `conta_dos_revisores`, só o papel `PRINCIPAL` é usado.

#### Contas de teste

`portal_conta.teste` (V64) marca a conta dos revisores e os líderes da demonstração, os de e-mail terminado em ".example". O que elas
fazem é gravado como o de qualquer conta, mas em separado:

- **Na comunidade,** ficam em `comunidade = 'teste'`, e os líderes de verdade, em `'aberta'`: um lado nunca vê o outro, nem nas mensagens.
- **Fora dos números:** o ranking, a Loja, o Desenvolvimento, as contas do painel, os PDFs e as planilhas não as contam. O pedido de uma
  conta de teste não gasta estoque, tiragem nem vaga.
- **No painel,** "Ver as contas de teste" (menu da conta) troca de lado em todas as telas: toda chamada leva `?teste=true`
  (`compartilhado/MundoDoPainel`). As filas em que alguém espera (denúncias, contestações, perguntas das aulas, Suporte e quem foi bloqueado)
  mostram sempre os dois lados, com a etiqueta "Teste".
- **Nenhum e-mail sai para elas** (`notificacao/QuemNaoRecebe`, conferido no `Correio`). O e-mail à equipe sai, com "Teste" no assunto.
- **Uma consulta nova** que conta, soma ou lista líderes deixa as contas de teste de fora, ou segue o lado que o painel está vendo.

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
| GET    | `/api/admin/empresas/{id}/resultado`                  | O resultado do grupo, com as ações (só o painel)         |
| GET    | `/api/admin/empresas/{id}/painel-rh`                  | O topo da empresa: marca, prazo e participação, para a apresentação |
| GET    | `/api/admin/todos/painel-rh`                          | O topo do Desenvolvimento: todos os líderes do portal (os do diagnóstico individual e, das empresas, quem já tinha conta), sem empresa nenhuma (desde a V50) |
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

### Foto da apresentação

A única foto da empresa: aparece na capa e no resumo da apresentação para a diretoria, por trás do título,
com o véu na cor da marca. O administrador envia em Marca e cargos (só ele troca), com o tamanho ideal (e
"Copiar o pedido para o cliente") e as prévias do corte real ("Capa no telão" e "No celular"). Sem foto, as
telas ficam nas cores da marca (`fotoDaApresentacao` em `tema-marca.ts`).

| Formato | Tamanho ideal | Mínimo (aviso) | Mínimo (recusa) |
|---------|---------------|----------------|-----------------|
| Deitada, 16 por 9 (como o telão) | 2400 × 1350 px | 1600 × 900 | 640 × 400 |

- **Preparada no navegador** (`admin/fundo/preparar-fundo.ts`): JPG, PNG ou WebP (até 25 MB), com a
  orientação da câmera aplicada, reduzida para até 2400 px de largura e comprimida em JPEG. O backend
  (`FotoDeFundoService`) só aceita JPEG até 3200 px e 2,5 MB.
- **Ponto de foco:** o administrador clica ou arrasta na foto no que precisa ficar sempre à vista (ou
  usa as setas); vira o `object-position` do corte (`empresa.fundo_foco_x/y`, de 0 a 100, no `@Embeddable`
  `FotoDaEmpresa`). No celular em pé, a foto é cortada pelo foco.
- **Véu na cor da marca** (`veuDaApresentacao` em `compartilhado/foto-fundo.ts`): um gradiente da tinta do
  tema por cima da foto, forte à esquerda (onde fica o título) e embaixo, para o branco continuar legível.
- **Arquivos versionados**, como a logo: `{prefixo}/empresas/{id}/fundo-v{versao}.jpg`, endereço assinado
  direto do bucket nas telas (vem em `MarcaEmpresa.fundo`). Trocar só o foco não regrava o arquivo.
- **Os nomes ficaram `fundo`** (no banco, na API e no código), de quando era a foto da entrada da página do
  RH. A imagem do topo (`capa`) saiu em 21/12/2026 com o Portal do Gestor: da tela, das rotas `/capa`, do banco
  e da S3. A **V51** (`V51__portal_do_gestor_excluido.sql`) apagou as colunas `empresa.capa_*` e anotou o arquivo
  de cada imagem na tabela nova `arquivo_a_apagar`; o `arquivos/ArquivosAApagar` apaga esses arquivos da S3 na
  subida do servidor (em segundo plano, sem segurar a subida; o que falhar tenta de novo na próxima subida).

| Método | Rota                                              | O que faz                                   |
|--------|---------------------------------------------------|---------------------------------------------|
| PUT    | `/api/admin/empresas/{id}/fundo`                  | Envia a foto (multipart `arquivo`, JPEG, mais `focoX` e `focoY`) |
| PUT    | `/api/admin/empresas/{id}/fundo/foco`             | Só o ponto de foco (`{ x, y }`)             |
| DELETE | `/api/admin/empresas/{id}/fundo`                  | Remove a foto                               |

### Cargos dos líderes

Cada empresa pode ter uma lista de cargos de liderança, **em ordem hierárquica** (do primeiro
nível ao mais alto). No link da empresa, o líder escolhe o cargo e há quanto tempo está nele; o
relatório consolidado mostra em que nível a carreira mais trava.

- **No cadastro**, a lista já vem com Supervisor, Coordenador, Gerente e Diretor para editar.
  Até 12 cargos (`CargoService.MAXIMO`); setas reordenam, Enter cria a próxima linha. O painel
  mostra a lista como uma escada (nível mais alto em cima); nos dados e na API a ordem vai do
  primeiro nível (ordem 0) ao mais alto.
- **Para o líder:** duas telas depois do e-mail, "Qual é o seu cargo hoje?" (com "Meu cargo não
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
pergunta (quantos escolheram cada alternativa) e o que a empresa pode fazer por faixa. O gestor não recebe
o resultado pela plataforma: a equipe envia por fora, e o plano fica para a reunião com a diretoria (ver
"Apresentação para a diretoria"). A versão sem as ações (`relatorio.html?paraGestor=true`) continua no painel.

- **Resultado em fotos:** o resultado do grupo (este PDF, a aba Resultado e a apresentação) sai da última
  foto do resultado (`resultado_foto`, regra em `RegraDaFoto`, com testes). A empresa sabe quem acabou de
  responder (o relatório diário mostra o que mudou e quem falta), então se a média mudasse a cada resposta
  uma conta mostraria o índice dessa pessoa (antes 10 com média 50, depois 11 com 52: quem entrou tem 72).
  Por isso a foto abre com 3 concluídos e só muda quando chegam pelo menos 3 respostas novas. No fim da
  avaliação, se só 1 ou 2 responderam depois da última foto, eles ficam de fora do resultado final, com
  aviso. A média geral de referência fica congelada na foto. Cargos e perguntas só aparecem no resultado
  final (um cargo pode ganhar uma pessoa só entre duas fotos): enquanto a avaliação está aberta, o
  relatório sai sem a análise por cargo e por pergunta. Os pontos da curva vão em ordem de índice, nunca na
  ordem de chegada. Limite que continua valendo: se as 3 respostas novas caem todas na mesma faixa, quem
  sabe quem foram as 3 sabe a faixa delas.
- **Anonimato:** só é gerado com pelo menos 3 diagnósticos concluídos
  (`RelatorioEmpresaService.MINIMO_LIDERES`). Abaixo disso, o painel mostra quantos faltam.
- **Textos para a empresa** ficam no banco, junto da versão do questionário (V4): `leitura_empresa`
  e `faixa_acao_empresa` por faixa, `acao_empresa` por dimensão. Os textos atuais são de exemplo.
- Template: `templates/relatorio/empresa.html` (páginas A4 de tamanho fixo; perguntas e dimensões
  são paginadas no `RelatorioEmpresaService`).

#### O grupo na curva

Em todo lugar que mostra vários líderes na curva (painel, aba Resultado, Desenvolvimento,
apresentação para a diretoria e os PDFs), o índice é dividido em **10 trechos** (de 0 a 9, de 10 a 19, … e de
90 a 100) e cada trecho vira **uma bolinha em cima do traço**, no meio do trecho, com a **área proporcional à
quantidade de líderes** e o **número ao lado**. Funciona igual com 5 ou com 10 mil líderes: são no máximo 10
bolinhas. Antes, cada líder era um ponto; com milhares, a curva virava mancha e o painel cortava em 400.

- **Dados somados:** o painel (`AdminDtos.PontoCurva`) e o resultado do grupo (`RelatorioEmpresaService.LideresNoIndice`)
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
origem (`OrigemLider`): Planilha, Cadastro manual ou Link da empresa. Assim o painel e o relatório de
participação contam as mesmas pessoas.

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
  cargo fora da lista (com a sugestão mais parecida, ex.: "Gerente Comercial"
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
- **WhatsApp:** só no link geral, no Meu perfil do portal e em Usuários do painel. Desde 20/12/2026 (V47) o
  diagnóstico da empresa e os convites não pedem nem guardam o número (o objetivo ali é só o diagnóstico, não captar
  contato): a V47 apagou os WhatsApps dos diagnósticos das empresas, a coluna `convite.whatsapp` e o número dos
  eventos "dados corrigidos"; a planilha de convites ficou com nome, e-mail e cargo. Máscara `(11) 98765-4321` em todos os campos (no máximo 11 números; o 55 do país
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
- **Aviso de encerramento (o antigo final):** assim que todos os convidados respondem ou o prazo vence (mesmo
  pausado e em qualquer dia/hora), com a participação final em PDF e Excel e o aviso "O resultado do grupo vem
  pela nossa equipe". **Desde 20/12/2026 o gestor não recebe o resultado** (nem o consolidado em PDF, nem os
  números do grupo no corpo, nem o botão para a página): a equipe envia o resultado por fora, depois. O "Enviar
  agora" do painel segue o mesmo caminho (depois do fim, manda o aviso). Se a avaliação reabrir (prazo novo, líder
  novo), o diário volta e o aviso sai de novo no fim. A empresa que só usa o link geral recebe o aviso no prazo. No
  banco e no código o tipo continua `FINAL` / `GESTOR_FINAL` (`textosFinais`, `AvisoDeEncerramentoTest`).
- **Lembretes aos líderes:** 3 dias e 1 dia antes do prazo, a partir das 8h, para quem recebeu
  o convite e não concluiu (o mesmo template do convite, com a chamada do prazo). Zeram se o
  prazo mudar.
- Nada sai depois das 20h, e um envio ao gestor que falha é tentado até 3 vezes no dia.
  O histórico (`envio_acompanhamento`) mostra o que saiu, quando e para quem.

### O gestor da empresa: só os e-mails

O gestor da empresa (a lista de gestores de Marca e cargos) só recebe dois e-mails (ver **Relatórios ao gestor e
lembretes aos líderes**, acima): o relatório diário de participação, todo dia útil a partir das 8h, com o PDF e o
Excel anexos, e o aviso de encerramento no fim. Sem botão para nenhuma página, sem código de acesso e sem pedir
resposta: nenhum contato. O resultado do grupo a equipe envia por fora (desde 20/12/2026). Cadastrar, importar,
convidar, lembrar, cobrar, editar, retirar e devolver líderes é só da equipe, no painel. Na Visão geral da empresa,
o cartão "E-mails para os gestores" diz quantos recebem e leva aos envios ("Ver os envios →", na aba Diagnóstico).
Lá, o cartão "Relatórios para o gestor" tem a prévia, o "Enviar agora", a pausa e o histórico do que saiu.

- **Saiu em 21/12/2026 (decisão do dono):** o Portal do Gestor, a página do RH (`/portal-gestor`, o antigo
  `/acompanhar` e a API `/api/acompanhar`), com a entrada, a participação ao vivo e a gestão dos líderes pelo RH;
  o "Mandar acesso" e o bloco "Acompanhamento ao vivo" do painel (`/api/admin/empresas/{id}/acesso-rh`); a conta
  no Portal do Líder só por ser gestor; e a imagem do topo da empresa. A V51 apagou as tabelas `rh_codigo`,
  `rh_acesso` e `rh_atividade`. O pacote `rh/` do backend acabou: o que o painel usa foi para `admin/`, com os
  mesmos nomes. No front, o que restou de `acompanhar/` foi para `admin/` (`desenvolvimento/`,
  `resultado/resultado-rh.ts`, `dados-rh.ts` e `cartoes-rh.css`).
- **Desde 21/12/2026, os links antigos** (`/portal-gestor/...` e `/acompanhar/...`) caem na página não encontrada,
  sem aviso nem redirecionamento.
- **O histórico ficou:** as ações do gestor na linha do tempo de cada líder (autor `RH · {e-mail}`, eventos
  `CONTATO_EMAIL` e `CONTATO_WHATSAPP`) e os e-mails `ACESSO_RH` já enviados. Nada novo sai assim.

### Desenvolvimento dos líderes (os componentes da aba)

Os componentes do **Desenvolvimento** do painel (ver **Desenvolvimento no painel**), que mostra como os líderes se
desenvolvem no Portal do Líder. Nenhum gestor vê o uso do portal desde 19/12/2026, e os componentes saíram de
`acompanhar/desenvolvimento/` para `admin/desenvolvimento/` em 21/12/2026, com o Portal do Gestor. **O uso do portal
é de verdade** (o que o player mede, ver **O uso de verdade**, abaixo); só o plano indicado pelo diagnóstico e o
novo diagnóstico ainda saem de um sorteio fixo por líder, e os dois ficam fora da tela com o diagnóstico individual
desligado. Na pasta:

- `uso-real.ts`: a evolução de cada líder a partir do uso do servidor (minutos por dia, as 12 semanas, a
  situação, as trilhas e palestras, o horário, o risco de parar) e as contas de Conteúdos.
- `dados-exemplo.ts` (os tipos e as somas do time; o sorteio fixo por líder só preenche o plano e o novo
  diagnóstico), `dados-lider.ts` (o horário de estudo, os pontos e o risco de parar; o horário e o risco vêm do
  uso de verdade), `dados-time.ts` (as somas do grupo e as datas, sempre em volta de hoje) e `copiloto.ts` (as
  seções, o resumo, as próximas ações e as perguntas).
- `dados-da-aba.ts`: o estado compartilhado da aba (o uso lido do servidor, filtro, seções, folhas abertas).
  `mensagens-portal.ts`: as mensagens prontas e as indicações (`IndicacoesRh`).

Seis seções (`?secao=`), numa barra presa embaixo do cabeçalho, com um filtro de período (7, 30 ou 90
dias) e de cargo que vale para as três primeiras. Metas e PDI, Engajamento e Impacto eram de exemplo e saíram em
19/12/2026: um link antigo para elas abre a visão geral (e `?secao=store` abre a Loja).

- **Visão geral:** o copiloto (o mês em três frases, as próximas ações da mais urgente, cada uma com o
  botão, e perguntas prontas) e a janela escura do portal (quem entrou no período, horas com a variação,
  conteúdos concluídos e o funil: responderam, criaram o acesso, assistiram a alguma aula, concluíram um
  conteúdo e, de exemplo, refizeram o diagnóstico).
- **Líderes:** cada líder com a situação, as 12 semanas, o tempo no período, o plano (exemplo) e o sinal
  "Pode parar" quando o risco é alto. Filtros (precisam de atenção = parou ou desacelerou; podem parar =
  risco alto; não começaram; sem acesso; em ritmo; acelerando), busca, ordem, planilha e PDF (com Imprimir, Abrir e
  Baixar; ver **O PDF da lista de líderes**). O painel do líder
  (`?lider=`) tem as ações (lembrar, parabenizar, convidar, indicar e o relatório em PDF) e
  cinco abas, cada uma com o seu assunto: a **Ficha do painel** (ver **Desenvolvimento no painel**),
  **Conteúdos** (de verdade: no topo, o relatório do líder em PDF
  e em Excel, ver **O relatório do líder**; horas, dias no portal, semanas seguidas, os conteúdos em
  andamento e os concluídos, de qualquer categoria (o concluído que ele voltou a ver continua concluído,
  com a data da primeira vez e "Reviu há…"), quando costuma estudar e os indicados com o
  andamento), **Avaliações** (de verdade: as notas das avaliações dos módulos, tentativa a tentativa, com
  as respostas, PDF e Excel; ver **As avaliações dos módulos**), **Ritmo de estudo** ("Ritmo" no celular; de verdade:
  o tempo de vídeo por semana, mês, semestre e ano, dia a dia e por horário, com PDF e Excel, ver
  **O ritmo de estudo**) e **Conquistas** (o ranking de verdade num mês: a posição no ranking de todos, os pontos
  por tipo, a curva do mês, as conquistas e o mês a mês, e os créditos com os pedidos).
- **Conteúdos** (de verdade): onde os líderes param em cada conteúdo (começaram, concluíram, quantos
  pararam e em qual aula, com 14 dias ou mais sem aula, e a parte que gostou, pelas curtidas do portal), os
  mais assistidos, o que o time assistiu por dimensão, os líderes por semana, os horários de estudo (dia ×
  horário) e onde assistem (celular × computador, a duração média da visita). Cada cartão (e cada um dos
  mais assistidos) abre o **painel do conteúdo** (`?conteudo=`, ver **O painel do conteúdo**).
- **Ranking:** os líderes no ranking de todos do mês, com o nome de todos (mesmo de quem mostra só as iniciais
  aos colegas); o mês é o filtro. Abrir um líder abre o painel dele na aba Conquistas, no mesmo mês.
- **Loja:** os créditos e os pedidos de todos os líderes, desde o início: os números, os itens mais pedidos, cada
  líder e os pedidos mais recentes, nunca o endereço, a pergunta, a dedicatória ou o destinatário.
- **Comunidade:** como os líderes usam a comunidade no mês corrente, só com números de grupos de 5 pessoas ou
  mais ("menos de 5" no lugar dos outros), nunca os textos nem quem participa.

- **Privacidade:** desde 19/12/2026 nenhuma empresa vê o uso do portal: só o painel do administrador vê o uso
  de cada líder, as notas e as respostas das avaliações dos módulos; o gestor só recebe os e-mails da
  participação (ver **O gestor da empresa: só os e-mails**). A
  tela de criar acesso, o menu do perfil, a Minha jornada ("Quem vê o quê") e o aviso único da mudança dizem
  isso ao líder.
- **Ações:** mensagens prontas pelo WhatsApp ou pelo e-mail de quem está no painel (lembrar, parabenizar,
  convidar e avisar da indicação, com o texto editável; vários de uma vez vão em cópia oculta no e-mail e um a
  um no WhatsApp); indicar e tirar a indicação de um conteúdo (no servidor: o líder vê no topo do portal); a
  planilha do grupo (CSV para o Excel); cada líder
  tem o seu relatório (abaixo). Cada escolha mostra um aviso com "Desfazer". Com uma folha aberta (o painel
  do líder, a mensagem...), o aviso aparece dentro da de cima (`aviso-da-aba.ts`, como popover),
  porque a folha deixa a página por baixo e sem toque; nas folhas que sobem do rodapé no celular, ele fica
  no alto da tela, para não cobrir os botões.

#### O uso de verdade

- **Medição:** o Portal do Líder manda o tempo realmente assistido e as visitas (ver **O uso é medido**, em
  Portal do Líder). `portal/UsoNoPortal` grava o tempo por hora, conteúdo, aula e aparelho (`portal_uso`; no
  máximo 120 s por aviso e 3.600 s por hora) e as visitas (`portal_visita`: 30 min sem sinal começam outra).
  Tabelas da `V27`. A aula entrou na `V30`: o tempo gravado antes fica com a aula vazia e conta só no
  conteúdo.
- **A aba:** `GET /api/admin/todos/desenvolvimento/uso` (`admin/UsoDosLideres`) traz cada líder da lista (quem entra nela e o id de
  cada um: **Desenvolvimento no painel**), a conta do portal pelo e-mail, os minutos de cada um dos últimos 91 dias,
  as horas por dia, hora e aparelho, os dias com acesso, onde parou em cada conteúdo, as curtidas e as
  indicações. Período, cargo, situação e horários são contas do front.
- **Situação:** **sem acesso** (sem conta no portal); **não começou** (tem a conta e ainda não assistiu a 1 minuto);
  **parou** (21 dias ou mais sem assistir); **desacelerou** (as 2 últimas semanas abaixo da metade do ritmo das 6 anteriores);
  **acelerando** (30% ou mais acima desse ritmo, com pelo menos 1 h nas 2 semanas); **em ritmo** (o resto).
- **Risco de parar** (`riscoPeloUso`), só de quem tem acesso e não parou: dias sem entrar (7 ou mais),
  queda do tempo no mês (25% ou mais), sequência de semanas quebrada e trilha parada (10 dias ou mais).
  Alto a partir de 60 pontos ("Pode parar"), médio a partir de 30 (só na ficha).
- **Indicações:** `POST /api/admin/todos/indicacoes` (`{ lideres, conteudo }`) e
  `DELETE .../indicacoes/{lider}/{conteudo}` (`portal/IndicacoesDoPortal`, tabela `portal_indicacao`, uma por
  e-mail e conteúdo desde a V50, sem empresa). Ficam no e-mail do líder, então a indicação espera ele criar a conta; quem indicou fica gravado (as 26 de demonstração
  em produção vieram dos gestores, antes de 19/12/2026).

#### O relatório do líder

- **Onde:** no topo da aba Conteúdos do painel do líder ("PDF" e "Baixar Excel") e na ação "Relatório PDF"
  das ações do líder. Só o uso de verdade: nada
  do diagnóstico do líder nem do que é exemplo. Os dados são os que a aba já tem: o Excel e a impressão
  saem do navegador; o PDF de abrir e de baixar, do servidor, com a página que o navegador montou.
- **Os dados:** `admin/desenvolvimento/relatorio-do-lider.ts` (`montarRelatorio`) monta uma vez o que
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
    do tema (`POST /api/admin/todos/desenvolvimento/relatorio.pdf`). O servidor limpa tudo com o
    jsoup (`relatorio/HtmlSeguro`: só tags de texto e de tabela, sem link, imagem nem script; CSS sem
    `url(`, `@import` nem `@font-face`), põe as fontes, o papel A4 e o rodapé (`relatorio/PdfDaPagina`) e
    gera pelo motor dos outros PDFs (Chrome em dev, Gotenberg em produção).
  - Ao abrir o menu, o PDF já começa a ser gerado, para Abrir e Baixar saírem na hora. Fica guardado
    enquanto o relatório não muda (pelo conteúdo, então reler o uso, ao voltar à aba, por exemplo, não o
    descarta) e por até 5 minutos, para o "gerado às" continuar certo. Abrir com o PDF ainda
    gerando abre a aba na hora, com "Gerando o relatório…", e o PDF entra quando chega; se o navegador
    bloquear a aba, o PDF baixa, com um aviso.
- **Excel:** `planilha-do-lider.ts`, gravada sem biblioteca por `compartilhado/xlsx.ts` (zip sem compressão,
  estilos, cabeçalho fixo, filtros, fórmulas com o valor já calculado e escala de cor). Abas: **Resumo**
  (com "Como ler"), **Conteúdos** e **Indicações** (quando há). Sem acesso ao portal, só o Resumo. O
  arquivo: `relatorio-{nome}-{data}.xlsx`.

#### O ritmo de estudo

- **Onde:** a aba **Ritmo de estudo** do painel do líder, no painel. Só o uso de
  verdade, do dia em que o líder criou o acesso até hoje (no máximo 3 anos).
- **Os dados:** `GET /api/admin/todos/desenvolvimento/lideres/{lider}/historico`
  (`admin/UsoDosLideres.historico`, até 1.096 dias): os segundos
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

- **Onde:** a aba **Avaliações** do painel do líder, no painel. O servidor corrige
  cada tentativa e guarda as respostas. O líder vê só a nota no fim, sem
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
  conta). A aba pede `GET /api/admin/todos/desenvolvimento/lideres/{lider}/avaliacoes` quando abre
  (`admin/UsoDosLideres.avaliacoesNoDetalhe`): todas as tentativas, numeradas módulo a módulo, com a nota, o
  tempo, o aparelho e as `respostas` de cada uma (o enunciado, as alternativas, a marcada, a certa, os
  segundos e a explicação). `avaliacoes-do-lider.ts` (`montarAvaliacoes`) monta o que a tela, o PDF e o Excel mostram.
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

- **Onde:** o botão **PDF** ao lado de **Planilha** na seção **Líderes** ("Cada líder"), no painel. Abre o
  mesmo menu dos relatórios de cada líder (**Imprimir**, **Abrir** e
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
  `POST /api/admin/todos/desenvolvimento/relatorio.pdf`). O arquivo:
  `lideres-{empresa}-{data}.pdf`. A antiga impressão do navegador só com a tabela (`html.imprimindo`)
  saiu.

#### O painel do conteúdo

- **Onde:** na seção **Conteúdos**, cada cartão de "Onde os líderes param" e cada um dos mais assistidos
  abre o painel do conteúdo (`conteudo-portal-rh.ts`, um `<dialog>` como o painel do líder). O endereço leva `?conteudo={conteúdo}`: abrir empilha no histórico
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
  - **Aula a aula** ("Aulas" no celular; **Onde param** no conteúdo de um vídeo só): quantos líderes chegaram a cada
    aula (os que já a viram ou estão nela), quem parou em cada uma e em que ponto do vídeo, o tempo em cada aula e quem reviu (o tempo na
    aula passou da duração em 15%, e em pelo menos 30 s). O tempo por aula vem da `V30` em diante.
  - **Líderes:** um por linha, quem precisa de atenção primeiro (os que pararam, há mais tempo primeiro;
    em andamento; concluíram; não começaram; sem acesso), com filtro por estado, busca e ordem. Tocar abre o
    painel do líder por cima, e as setas dele andam pela lista de onde ele saiu.
  - **Avaliações** (só quando o conteúdo tem): as faixas da melhor nota e cada módulo com a 1ª e a melhor
    nota, e cada pergunta pela 1ª tentativa de cada líder (quantos acertaram e as alternativas, com a
    certa), com o aviso do gabarito.
- **Ações** (o painel age por todos os líderes): a mais urgente primeiro, cada uma com a
  mensagem pronta pelo WhatsApp ou pelo e-mail: lembrar quem parou, indicar aos que não começaram (grava a
  indicação, como o Indicar da aba), parabenizar quem concluiu e convidar quem não tem acesso ao portal. A
  aba Líderes filtrada tem a ação da lista.
- **Os dados:** a aba já tem o andamento de cada líder, as curtidas, as indicações e o tempo dos últimos 91
  dias. Quando o painel abre, `GET /api/admin/todos/desenvolvimento/conteudos/{conteudo}`
  (`admin/UsoDosLideres.doConteudo`) traz, de cada líder que respondeu, quando começou e a última vez, o tempo
  no total e em cada aula desde sempre (`portal/UsoNoPortal.noConteudo`), as tentativas das avaliações com a
  nota, as respostas da 1ª tentativa de cada módulo e as perguntas como os líderes viram. Sempre com as
  respostas: a versão sem elas era só do Portal do Gestor, que saiu em 21/12/2026. A
  resposta fica guardada por 2 minutos. `conteudo-na-equipe.ts` (`painelDoConteudo`) junta tudo, e as
  mesmas contas servem a tela, o PDF e o Excel.
- **PDF:** o botão do relatório (e a ação "Relatório PDF") abre o menu dos outros relatórios
  (**Imprimir**, **Abrir** e **Baixar**; Abrir e Baixar gerados no servidor pelo
  `POST /api/admin/todos/desenvolvimento/relatorio.pdf`). `relatorio-do-conteudo.ts` (`montarRelatorioDoConteudo`) e
  `conteudo-impresso.ts` (A4): os números, aula a aula (ou o vídeo), quem parou, cada líder (na tabela, só
  quem começou; quem não começou ou não tem acesso vem só pelo nome, no fim), as avaliações dos módulos, a
  seção **Pergunta a pergunta · 1ª tentativa** (com o aviso do gabarito), semana a semana e o
  "Como ler" (que muda no conteúdo de um vídeo só e sem avaliação). O título de cada seção nunca fica
  sozinho no pé da folha: `.cabeca` em `conteudo-impresso.css` reserva o espaço do cabeçalho da tabela e da
  primeira linha. O arquivo: `conteudo-{nome}-{data}.pdf`.
- **Excel:** `planilha-do-conteudo.ts`: **Resumo** (o conteúdo, a frase, os números ligados à aba Líderes
  e o "Como ler"), **Aula a aula** (**O vídeo** no conteúdo de um vídeo só), **Líderes**, **Avaliações**
  (quando há), **Perguntas** (com o aviso do gabarito no Resumo) e **Semanas**. O arquivo:
  `conteudo-{nome}-{data}.xlsx`.
- **Fora, por decisão:** o comentário opcional ao avaliar o conteúdo no portal e a comparação com o portal
  inteiro (todas as empresas juntas). O prazo nas indicações (o líder vê a data e o painel mostra quem está
  atrasado) fica para outra entrega.

#### Dados de teste (só no banco local)

`scripts/dados-de-teste/popular.mjs` cria a empresa **Vale Norte Logística (teste)**
(`/c/valenorte`) com 60 líderes fictícios (`@valenorte.example`, sem WhatsApp de verdade):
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
conta). A empresa não tem gestor nem prazo, então nenhum e-mail sai para ela. Para ver a aba, abra o
**Desenvolvimento** do painel.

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
`/api/admin/todos` (`admin/AdminTodosController`). **Sem empresa (desde 20/12/2026, V50):** o líder do portal não tem
mais vínculo com empresa, nem no painel. Saíram o selo da empresa em cada líder, a empresa que ele digitou, o filtro
"Empresa de onde o líder veio" (`?empresa=`), o "De onde eles vêm" da visão geral, a empresa nos relatórios, PDFs e
planilhas de cada líder, da lista e de cada conteúdo (o cabeçalho diz só "Portal do Líder") e o filtro de grupo do
ranking da Loja do painel; a "mediana da empresa" do Ritmo virou "mediana dos líderes". O endereço guarda `?secao=`,
`?lider=` e `?conteudo=`. **Quem entra na lista** (`ParticipacaoService.lideresDoPortal`): quem respondeu o diagnóstico
individual; desde 30/12/2026, quem criou a conta direto, no site ou no app; e, das empresas, só quem já tinha conta antes da
separação de 20/12/2026. Um e-mail aparece uma vez só, e a equipe do painel fica de fora. O id é o do convite; nos sem
empresa, o número do diagnóstico negativo (`idNaListaDeTodos`); e, em quem criou a conta direto, o número da conta somado a
1 bilhão, negativo (`idDaConta`). Os endereços antigos (`/administrador/empresas/{id}/desenvolvimento`
e `/administrador/geral/desenvolvimento`) abrem esta tela, sem a empresa (o `?empresa=` sai do endereço). No menu do painel, o celular mostra Empresas e
Desenvolvimento (Conteúdos, Loja e Comunidade ficam no menu da conta até caberem).
As chaves de ranking e de Loja de cada empresa saíram: o ranking é um só para todos e a Loja segue a chave geral.
Na aba Avaliações de cada líder,
o painel recebe também as respostas, pergunta a pergunta (ver **As avaliações dos módulos**).
Na barra das seções, a barra prende logo embaixo do cabeçalho do painel, no celular e no computador (variáveis
`--secoes-*` em `navegacao.css` e `secoes.css`).

No painel de cada líder, a primeira aba é a **Ficha do painel** (`admin/desenvolvimento/ficha-lider.ts`),
com dados de verdade, para acompanhar o líder e para a SDR ligar oferecendo o portal quando a empresa não
compra: WhatsApp, ligar e e-mail; com o diagnóstico individual ligado, o resultado dele (faixa, pontuação, dimensões, a
mais fraca e o link para o diagnóstico completo); e o Portal do Líder (conta desde, último acesso, cada conteúdo com a parte
feita e onde parou, desafio, Minha lista e do que gostou; as notas ficam na aba Avaliações). O gestor nunca vê.

- `GET /api/admin/todos/desenvolvimento` (`admin/FichasDosLideres`) junta os líderes da lista
  (`ParticipacaoService.lideresDoPortal`, o mesmo id do líder na aba), a conta ativa do portal pelo e-mail,
  com o estado guardado (`portal/AtividadeNoPortal`), e os nomes dos conteúdos e aulas
  (`CatalogoService.mapa()`). A parte feita conta as aulas já vistas mais o pedaço visto da atual; 100%
  só com o conteúdo concluído, que continua 100% quando o líder revê. A data é a da conclusão
  (`concluidoEm`; nos registros de antes, o `quando`) e, se ele voltou depois, vem também a "Última
  atividade".
- **LGPD:** a ficha avisa que o líder só autorizou o uso dos dados para o portal funcionar (com o diagnóstico individual
  ligado, para gerar e enviar o diagnóstico). Antes da SDR ligar oferecendo, é preciso um consentimento para ofertas.

### Apresentação para a diretoria (painel)

A reunião com a diretoria da empresa é de quem administra o painel: é ali que o resultado vira a conversa
sobre o que a empresa pode fazer. Na aba **Resultado** da empresa (`/administrador/empresas/{id}/resultado`),
o cartão "Reunião com a diretoria" mostra a capa de verdade, "Começar a apresentação", o PDF do painel (com
as ações) e quem assina as telas (com o link para Sua marca); embaixo vem o resultado do grupo,
com as ações. A apresentação só existe com o resultado aberto (3 respostas ou mais). Pasta
`admin/apresentacao/` (as telas), `admin/resultado/` (a aba e as notas) e `admin/sua-marca/` (a página da
marca dona do diagnóstico).

- **A versão sem as ações.** Até 20/12/2026 a página do RH e o PDF do e-mail final traziam o resultado sem as
  ações por faixa nem a ação de cada dimensão (`RelatorioEmpresaDados.semAcoes()`), com a página das faixas como
  "O que cada faixa quer dizer". Hoje o gestor não vê o resultado (a equipe envia por fora); o painel usa
  `/api/admin/empresas/{id}/resultado` e `/painel-rh` (com as ações), e `relatorio.html?paraGestor=true` ainda
  mostra a versão sem as ações, se a equipe quiser mandar essa.
- **Visual de sala de conselho:** todas as telas são escuras, no fundo da tinta da empresa misturada com preto,
  com luz suave de um canto e grão de filme. Números grandes, finos e estreitos (Bricolage em peso 300 e
  largura 75%), legendas pequenas em caixa-alta espaçada e linhas finas no lugar de etiquetas e cartões. O
  destaque que a paleta garante legível sobre a tinta (`destaqueSobreTinta`, em `--ap-destaque`) vai na
  curva e nos números de capítulo. Movimento lento e calmo; a foto da capa se move devagar (efeito Ken Burns).
- **As duas marcas:** a da empresa cliente (logo, foto da apresentação e paleta, aplicada só nas telas) e a de quem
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

**Qualquer líder cria a conta (desde 30/12/2026).** No site, como já era no app, basta o código que vai para o e-mail: ninguém
responde nada antes (`PortalService`). O diagnóstico de uma empresa continua à parte (desde 20/12/2026, V47): o resultado e o
e-mail dele não convidam para o portal (`PortalService.convite` dá 404), a faixa dele não aparece aqui, e quem o respondeu
cria a conta como todo mundo. No painel, o Desenvolvimento lista quem criou a conta direto, quem respondeu o diagnóstico
individual e, das empresas, só quem já tinha conta (`LideresSemEmpresa`), sem a empresa ao lado; a aba Líderes de cada empresa
ficou sem a coluna e o filtro do Portal do Líder.

**Com o diagnóstico individual ligado** (ver **O diagnóstico individual está desligado**, no começo), o site só manda o código de
cadastro a quem o concluiu (`DiagnosticoRepository.concluiuIndividualComEmail`), as telas de entrar e de criar a conta explicam e
levam a ele ("Faça o seu diagnóstico para entrar"), com a mesma resposta para todos, e a faixa, a curva e as recomendações do
portal vêm dele.

**Um portal só para todos os líderes (desde 19/12/2026).** A comunidade, o ranking e a Loja são um só para todos os
líderes (migração V46). Desde a V47 ninguém aparece com a empresa ao lado do nome (a V47 apagou
`portal_conta.empresa_visivel` e o "Mostrar minha empresa" do Meu perfil) e, desde a V50 (20/12/2026, decisão do dono:
"retirar esse vínculo total"), nem o painel sabe de onde o líder veio: a V50 apagou `comunidade_membro.empresa_id`,
`loja_pedido.empresa_id` e `portal_indicacao.empresa_id` (as indicações repetidas por e-mail e conteúdo viraram uma,
a mais recente) e deixou `comunidade = 'aberta'` nas quatro tabelas da comunidade. A empresa continua só no
diagnóstico da empresa (`diagnostico.empresa_id`, campanhas, convites, gestores). No Top 10 aparecem o primeiro nome e a inicial do sobrenome ("Juliana R."), com o link para o
perfil do líder na comunidade (`/portal-lider/comunidade/lider/{codigo}`, e a foto dele, quando aceitou as regras da comunidade e
não foi ocultado pela moderação). A chave "Mostrar meu nome no ranking" (Ranking › Sua participação) vem ligada para
todos desde a V49 (20/12/2026, decisão do dono: "vamos criar essa competitividade"); quem desligar aparece só com as
iniciais ("J. R."), sem link nem foto. **Ranking do mês e do ano:** o Top 10 troca entre o mês (o que abre) e o ano do
calendário (de 1º de janeiro a 31 de dezembro, zera na virada; `anual` em `GET /api/portal/ranking`). No empate, fica à
frente quem chegou antes aos pontos, o que deixa cada posição sem dúvida para as premiações que virão (antes delas: o
regulamento e o advogado, por causa da Lei 5.768/71 e da guelta). **Créditos só na Loja (desde 20/12/2026):** o Ranking
não mostra mais o saldo, o "+N no mês" nem os itens perto do saldo, para não misturar a competição com a moeda (`GET
/api/portal/ranking` não manda mais `creditos`); o "Como funciona" do Ranking só lembra que cada 10 pontos viram 1
crédito e que o saldo fica na Loja. No "Seu saldo" da Loja, a escada dos itens aparece mesmo com os pedidos fechados
(antes só com eles abertos), para o "perto do seu saldo" que saiu do Ranking não sumir. Nenhuma empresa vê o uso do portal: o gestor
só recebe os e-mails da participação no diagnóstico (o resultado do grupo a equipe envia por fora, desde 20/12/2026) e o Desenvolvimento existe só no painel do
administrador (uma tela só com todos os líderes), que vê e age por todos os líderes (lembrar, parabenizar, convidar e indicar). As indicações aparecem
como "Indicados para você". A comunidade é uma só (`comunidade = 'aberta'`, `RegrasDaComunidade.ABERTA`, título
"Comunidade do Portal do Líder"). As regras e o Escrever lembram que salários, reajustes, benefícios e planos da empresa ficam fora (há
líderes de várias empresas lendo). O ranking é um só (`PontoPortalRepository.colocados`), sem a equipe (desde
21/12/2026, estar na lista de gestores de uma empresa não tira ninguém); as chaves de ranking e de Loja de cada empresa saíram (`empresa.ranking_ligado` e
`empresa.trocas_ligadas` apagadas): a Loja segue só a chave geral. Na primeira visita depois da mudança, o líder vê
uma vez o aviso "Seu nome agora aparece no ranking" (chave `ranking-com-nome` no estado da conta, desde 20/12/2026;
antes era "Agora o portal junta os líderes de todas as empresas", chave `portal-unico`).

A plataforma de desenvolvimento dos líderes, com as trilhas e palestras do Alê Prates e
de mentores, no formato de streaming, em `/portal-lider`. Os conteúdos vêm do painel (ver **Conteúdos do
portal**, logo abaixo): o portal lê os publicados e os "em breve" em `GET /api/portal/catalogo`, todos
liberados. O catálogo de exemplo (`portal/catalogo-exemplo.ts`, mentores fictícios menos o Alê Prates)
só serve para entrar no painel como rascunho. O desktop veio primeiro; o celular é a próxima etapa (as
telas de entrada, o player e a avaliação já nasceram para o celular).

- **Quem tem acesso:** quem cria a conta, com o código do e-mail, e a equipe do painel. Os papéis da conta são só `LIDER` e
  `EQUIPE`: desde 21/12/2026 o gestor não abre conta só por ser gestor.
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
  para quem é e para quem não é da equipe. O menu da conta do painel tem "Abrir o Portal do Líder". Ela entra
  direto, sem escolher empresa: a comunidade, o ranking e a Loja são um só para todos (a tela "Qual empresa você
  quer ver?" da V40 e a faixa "Você está vendo" saíram na V48, em 20/12/2026; `/portal-lider/ver-como` leva ao início).
- **Contas** (`portal/`, tabelas `portal_conta`, `portal_codigo`, `portal_acesso` e `portal_estado`):
  - **Criar acesso** (`/portal-lider/criar-acesso`): nome, e-mail e senha (8 caracteres ou mais),
    confirmados com um código de 6 números no e-mail (vale 10 minutos, 5 tentativas, uma vez; o hash
    SHA-256 fica no banco). Para quem não tem acesso, responde igual e não manda nada. Quem já tem conta
    é avisado e vai para Entrar.
  - **Entrar** (`/portal-lider/entrar`) e **Esqueci a senha** (`/portal-lider/esqueci-a-senha`: o código
    e a senha nova; trocar a senha derruba as sessões dos outros aparelhos).
  - **Sessão:** cookie `ACESSO_PORTAL` HttpOnly em `/api`, 30 dias
    desde o último uso, com o hash do token no banco. Limites: 3 códigos por e-mail e 10 por IP, e
    5 erros por e-mail e 20 por IP, a cada 15 minutos. O e-mail ou a senha errados têm a mesma resposta
    (e o mesmo tempo) para conta que existe e que não existe.
  - **Guardas:** as páginas pedem a conta (`exigeConta`) e voltam para onde a pessoa ia depois de entrar
    (`?volta=`, só endereços de dentro do site). Se a sessão cai no meio do uso (saiu em outro aparelho,
    trocou a senha), a pessoa volta para Entrar com o aviso.
  - **A tela de entrada:** um mural de capas do catálogo passando devagar ao fundo (no celular, uma faixa
    no alto), com o formulário por cima; rótulos dentro dos campos, mostrar a senha, o código em seis
    casas que o celular preenche sozinho e o reenvio depois de 30 s.
- **O que a pessoa faz fica na conta** (`GET`/`PATCH /api/portal/estado`): Minha lista, avaliações, onde
  parou e lembretes acompanham a pessoa no celular e no computador. Cada aparelho manda só o que mudou
  nele e recebe o estado já junto (`MudancasDoEstado`, com o registro travado), então dois aparelhos
  abertos na mesma conta não apagam o que o outro fez. Ao voltar para a aba ou para o app, ele lê de novo.
- **Personalizado pelo diagnóstico** (com o individual ligado): a faixa e a dimensão mais fraca do mais recente montam
  o destaque e as fileiras ("Indicados para quem está no platô", "Porque o seu diagnóstico mostrou:
  Direção") e o "Indicado para você" dos títulos. A fileira da dimensão junta os conteúdos dos temas que o
  painel ligou a ela (aba Temas), pelo código da dimensão (`dimensaoFracaCodigo`), que não muda quando o
  nome muda. Sem nenhum tema ligado à dimensão, a fileira não aparece. Quem não fez o diagnóstico (a
  equipe do painel) vê primeiro "Para quem lidera líderes".
- **Indicados para você:** os conteúdos que o painel indicou (aba Desenvolvimento; os antigos, dos gestores) abrem o Início,
  antes de qualquer fileira, sem os que a pessoa já concluiu (o campo `indicados` da pessoa na sessão).
- **O uso é medido** para a aba Desenvolvimento do painel (`portal/uso-do-portal.ts`): só o tempo com o
  vídeo tocando (entre dois sinais do player conta no máximo 5 s; pular para a frente não conta), enviado em
  `POST /api/portal/uso` a cada 30 s assistidos, ao pausar, trocar de aula, sair do player e esconder a
  página (`keepalive`), com o conteúdo, a aula e o aparelho (celular: tela de toque com o lado menor abaixo de 600 px;
  o tablet conta como computador). Abrir o portal e mudar de página mantêm a visita (no máximo um aviso a
  cada 5 min). Quem fez o diagnóstico por uma empresa vê uma vez o aviso "{empresa} acompanha o seu uso do
  portal" (o que assiste, por quanto tempo e as notas das avaliações; o resultado individual, não), que some com o "Entendi"
  (guardado na conta), e a mesma frase fica no menu do perfil.
- **Convites:** o fim do resultado (`/resultado/{id}`) tem a chamada "Continue no Portal do Líder"
  (`/portal-lider/criar-acesso?diagnostico={id}`, com o nome e o e-mail já preenchidos; quem já tem conta
  vê "Entrar no portal"), e o e-mail do diagnóstico traz o mesmo convite. Só no diagnóstico individual (hoje, nos
  resultados de antes): o da empresa termina sem convite.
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
  endereço com o nome antigo vira o de agora). Desde 23/12/2026 é a única página dele, com o que antes ficava no perfil da
  comunidade. De cima para baixo:
  - a capa de ponta a ponta (`portal/mentor-midia`, a mesma do carrossel da tela Mentores): a enviada
    no painel; sem ela, uma montada com a foto (a própria foto desfocada ao fundo e a foto nítida à
    direita, em cima no celular); sem foto, o fundo desenhado com as iniciais;
  - os trailers dos conteúdos dele passam na capa (`mentor-trailers.ts` e `.css`): o rosto abre a página
    e, depois de 2,5 s, os trailers entram sem som, um por vez (o do conteúdo principal primeiro: o que a
    pessoa começou; senão, o mais visto), com o rosto de volta entre um e outro e no fim. No canto de
    cima ficam a pausa (no fim, "Ver os trailers de novo") e o som. Param com a janela de detalhes ou a
    prévia de um conteúdo aberta, com a capa fora da tela e com a aba escondida. No celular passa só o do
    conteúdo principal (poupa o plano de dados); com "menos movimento" no aparelho, nenhum;
  - dois botões na capa. O de assistir ("Assistir", ou "Continuar" no que a pessoa começou, com o nome do conteúdo
    embaixo) é o do trailer que passa; com o rosto na tela, o do conteúdo principal. Com o mouse ou o foco do teclado em
    cima, ele não troca, para o clique ir ao conteúdo que a pessoa leu. O de perguntar abre a janela "Perguntar a {nome}"
    (`?perguntar=1`, `perguntar-ao-mentor.ts`): a pessoa escolhe o conteúdo e a aula e escreve no formulário das aulas;
  - a capa corta com `overflow: clip` (e não só `hidden`): assim, um "rolar até" num botão não desliza
    o fundo ampliado. O mesmo vale para o carrossel da tela Mentores;
  - o índice fixo (Conteúdos, Dúvidas, Comunidade, Sobre; `mentor-indice.ts`). Não são abas: o toque só desce até a parte, e
    tudo continua na mesma página. Uma parte sem nada não aparece, nem no índice;
  - os conteúdos com ele (`mentor-conteudos.ts`), com o caminho da pessoa: "Você concluiu 1 de 4", a barra, "faltam…" e
    "você concluiu". Os começados vêm antes e os em breve, no fim;
  - as dúvidas que ele respondeu nas aulas (`mentor-duvidas.ts`; até 30, as que mais resolveram primeiro), com "Ver na aula".
    Nunca as particulares, nem o nome de quem perguntou;
  - a comunidade (`mentor-comunidade.ts`): as conversas e as respostas dele e o "Ir para o mural";
  - o "Sobre": a bio completa (sem ela, a mini bio), em parágrafos, e os links (LinkedIn, Instagram e site, em outra aba);
  - os outros mentores (`mentor-outros.ts`).
- **Quem chega pela comunidade** cai na mesma página, já na parte dela (`#comunidade`): os links usam `paraOPerfil`
  (`portal/comunidade/para-o-perfil.ts`), e o endereço antigo do perfil do mentor é levado para cá
  (`mentorNaPaginaDele`, em `portal.routes.ts`). O perfil dos líderes continua em `/comunidade/lider/{codigo}`.
- **O que muda conforme quem vê:** o mentor sem acesso fica sem a comunidade e sem o Perguntar; a equipe do painel só lê
  (sem o Perguntar); o próprio mentor vê "Responder perguntas" e escolhe os temas do "Pergunte-me sobre" (`?editar=1`). A
  bio, a especialidade, a foto e os links são os do cadastro, e quem muda é a equipe. O "⋯" da capa denuncia o perfil; no
  app, também bloqueia: some a comunidade do mentor, e os conteúdos ficam.
- **Mentor clicável:** o nome da fileira "Com {nome}" (com o "Ver tudo" que aparece com o mouse; no
  toque, só a seta), o "Quem ensina" e a linha "Mentoria" da janela de detalhes levam à página do
  mentor. Um nome sem cadastro no painel fica sem link.
- **Destaque:** a foto e, depois de 2,5 s, o vídeo sem som (pausa com a janela de detalhes aberta). No computador, a altura dele deixa a
  primeira fileira já aparecer ao abrir (a da janela menos 250 px, de 400 a 920 px); o nome e os textos se ajustam ao tamanho dele e, numa
  janela muito baixa, o resumo sai (continua em "Mais informações"). No celular e no tablet em pé, a foto é outra, em pé, e entra inteira no
  alto: o texto começa embaixo do rosto, e o cartão cresce com ele.
- **Fileiras:** com o mouse, andam de página em página pelas setas (de 2 a 7 cartões por página, conforme a
  largura); no toque, correm com o dedo, sem setas, com um pedaço do próximo cartão à vista (a base das duas está em
  `portal/fileira/fileira-base.css` e em `paginas-da-fileira.ts`). A numerada com poucos conteúdos ocupa a linha inteira. Há fileiras de Top 10 (o número grande ao lado do cartaz) e de Continuar assistindo (com o
  progresso), e as fileiras pessoais usam a faixa e a dimensão mais fraca do diagnóstico ("Indicados
  para quem está no platô", "Porque o seu diagnóstico mostrou: Visibilidade").
- **As aulas de cada conteúdo** (`AULAS`, decisão do dono, 29/12/2026): cada conteúdo com mais de uma aula ganha a fileira dele, com as
  aulas na ordem ("Módulo 1 · aula 2"), como os episódios de uma série. Uma aula nunca aparece solta, fora do conteúdo dela.
  - No painel, é uma fileira só: ela vira até 6, e ninguém escolhe aula. A ordem é a da fileira numerada da home e, depois, os conteúdos mais
    novos: um conteúdo publicado ganha a dele sozinho. O que não abre para a pessoa vem depois do que abre, e o que ela concluiu, no fim.
  - O nome leva à página do conteúdo. Embaixo dele, o tamanho ("8 aulas · 48min") ou até onde a pessoa foi ("2 de 8 aulas vistas",
    "Concluído"). Quem começou encontra a fileira aberta na aula em que parou.
  - Sem o plano, o selo Grátis ou Premium fica ao lado do nome, porque vale para o conteúdo inteiro (numa tela de menos de 600 px, na linha
    de baixo), e o toque numa aula leva à tela do Premium. "Grátis para você" sai quando tudo o que é grátis já tem a sua fileira, e o
    convite do plano espera o fim delas.
  - As regras: `portal/aulas-na-ordem.ts`, iguais às do app (o `AulasNaOrdemTest` compara). A tela: `portal/fileira/fileira-de-aulas`.
- **Com poucos conteúdos no ar,** o Top 10 vira "Em alta" (ele só existe com mais de 10), uma categoria com menos de 8 mostra todos numa
  grade, no lugar das fileiras, e a parede do catálogo, na tela do Premium, usa capas maiores.
- **Nome comprido:** o que tem dois-pontos e passa de 40 letras vai em duas partes (`nomeEmPartes`): a primeira por cima da foto, o
  complemento embaixo do nome, onde há espaço. No cartaz, o tamanho da letra sai da palavra mais comprida, que nunca quebra.
- **Cada aula conta sozinha** (29/12/2026): uma aula conta como vista com 90% dela, em qualquer ordem, e o conteúdo só fica concluído
  com todas vistas. O progresso guarda a aula em que a pessoa está e as já vistas (`vistas`).
  - Rever uma aula não tira nenhuma das outras. Quem pulou alguma vê qual é nas listas de aulas e na fileira do conteúdo (só as vistas têm
    o sinal) e, no fim da aula e no resultado da avaliação, tem o botão que leva a ela ("Assistir à aula que falta").
  - Dois aparelhos somam o que cada um viu, no servidor (`MudancasDoEstado`). Um app antigo, que não manda as vistas, não apaga as que já
    estavam lá nem conclui um conteúdo com aula faltando.
  - Os registros de antes não têm `vistas`: valem as aulas que vêm antes do ponto em que a pessoa parou, e todas nos concluídos.
  - As regras: `portal/aulas-vistas.ts`, iguais às do app e às de `AulasVistas`, no servidor (o `AulasVistasTest` compara). O painel usa
    as do site.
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
  - a Minha lista, a avaliação e o Compartilhar (ver "Mensagens entre líderes");
  - o nível (N1 a N3);
  - as aulas por módulo, com o progresso de cada uma e a avaliação do módulo (a última nota e o
    Refazer);
  - os materiais de apoio e quem ensina (cada um leva à página do mentor);
  - os títulos semelhantes;
  - o "Sobre".

  Fecha no X, no Esc, no clique fora ou no voltar do navegador, sem mexer na rolagem da página.
- **Player** (`portal/player`): o vídeo toca no player da Panda Video embutido, sem a barra dele, com os
  controles do portal por cima (ver "Vídeos (Panda Video)").
  - Os controles somem com o vídeo rodando e voltam ao mexer o mouse; no celular, um toque mostra ou
    esconde, e o play e os 10 s ficam no meio da tela, ao alcance do polegar.
  - Tem linha do tempo, volume, aulas da trilha, materiais de apoio (abrem em outra aba e pausam o
    vídeo), legendas, velocidade e tela cheia. Atalhos: espaço/K, ← →, ↑ ↓, M e F.
  - O Compartilhar fica no alto, junto dos outros controles, e nos cartões do fim da aula. O vídeo espera a
    janela fechar e volta a tocar, a não ser que a pessoa tenha ido para outro app.
  - Guarda onde a pessoa parou a cada 15 s, ao pausar e ao sair, e volta ao mesmo ponto. Um endereço sem a aula (o do e-mail "Sua
    semana") espera a conta dizer onde ela parou: sem isso, a aula 1 seria gravada por cima.
  - No fim da aula, um destes:
    - a próxima aula que falta, com contagem de 8 s (Ficar aqui, Esc ou voltar no vídeo cancela);
    - no fim do módulo, o convite para a avaliação;
    - depois da última, a aula que ficou para trás, se houver;
    - com todas vistas, a conclusão.
  - Se o vídeo não carrega, o aviso diz se é a conexão ou se só a equipe resolve (o vídeo foi apagado ou não está
    liberado para o site), e o Tentar de novo volta ao mesmo ponto; se ele se recupera sozinho, o aviso sai. A internet que
    cai no meio da aula não leva ninguém ao começo: ela volta sozinha ao mesmo ponto.
- **Avaliação do módulo** (`portal/prova`):
  - uma pergunta por vez, sem dizer se acertou (dá para voltar e trocar a resposta);
  - no fim, só a nota, que o servidor dá (`POST /api/portal/tentativas`: o portal não recebe o gabarito
    nem a explicação). As respostas certas não aparecem em momento nenhum, para a avaliação continuar
    valendo para os colegas. Até a nota chegar, a tentativa fica guardada na aba do navegador
    (`tentativas-do-portal.ts`): se a rede cair ou a sessão vencer, vai de novo com a mesma chave;
  - a última nota fica na conta (nos detalhes do conteúdo e no player), com o Refazer e o caminho para o
    próximo módulo; só o painel do administrador vê a nota de cada tentativa e as respostas, na aba
    Avaliações do painel do líder;

  - no celular, o botão fica no pé da tela, perto do polegar.
- **Identidade:** a experiência segue o padrão dos serviços de streaming, com a marca da Liderança Adulta:
  - a assinatura no cabeçalho; nas capas e no destaque de um conteúdo original, o símbolo em branco (`app-selo-original`);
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
| GET    | `/api/portal/sessao`             | Quem está conectado (`{ pessoa }`: papéis, faixa e dimensão mais fraca do diagnóstico individual com o nome e o código, as empresas que acompanha e os conteúdos indicados para ela) e o cookie CSRF |
| POST   | `/api/portal/codigo`             | Manda o código (`{ email, finalidade: CADASTRO \| SENHA }`); 204, 409 se a conta já existe; para a equipe do painel, o e-mail que explica que ela entra com a senha do painel |
| POST   | `/api/portal/cadastro`           | `{ email, codigo, senha, nome }`: cria a conta e já entra (409 para a equipe do painel) |
| POST   | `/api/portal/entrar`             | `{ email, senha }` (a equipe do painel usa a senha do painel; a conta nasce no primeiro acesso) |
| POST   | `/api/portal/senha`              | `{ email, codigo, senha }`: troca a senha e entra (409 para a equipe do painel: troca no painel) |
| POST   | `/api/portal/sair`               | Sai deste aparelho                                                 |
| GET    | `/api/portal/estado`             | Minha lista, avaliações, onde parou e lembretes (`{ dados }`)      |
| PATCH  | `/api/portal/estado`             | Junta só o que mudou (`{ mudancas: { campo: { por, tirar } } }`, até 60 mil caracteres no total) e devolve `{ dados }` |
| PUT    | `/api/portal/estado`             | O estado inteiro de uma vez: só para as abas abertas desde antes do PATCH |
| POST   | `/api/portal/uso`                | O tempo assistido e a visita (`{ conteudo, aula, segundos, aparelho }`; sem conteúdo, só a visita); 204 |
| POST   | `/api/portal/tentativas`         | Corrige a avaliação de um módulo (`{ chave, conteudo, modulo, duracao, aparelho, respostas }`) e devolve `{ acertos, total, numero }` |
| GET    | `/api/portal/convite/{diagnostico}` | O nome e o e-mail do diagnóstico concluído e se já tem conta (a equipe do painel já tem) |
| GET    | `/api/portal/catalogo`           | Os conteúdos publicados e em breve, as coleções, a home (com as fileiras personalizadas), as imagens de cada conteúdo (`foto`, a do cartão, `poster`, `destaqueLargo` e `destaqueEmPe`, nulas enquanto não há), os mentores (`{ id, nome, miniBio, especialidade, bio, frase, linkedin, instagram, site, foto, capa }`, na ordem do painel; o id liga a fileira `MENTOR:id` e a página `/mentores/{id}-{nome}`; só os que ensinam em algum conteúdo à mostra) e os temas (`{ nome, nomeNaHome, dimensao }`) (com conta) |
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
- **Sua curva** (`/minha-jornada/curva`), só com o diagnóstico individual ligado (desligado, o endereço leva à Minha
  jornada): a fase e o índice do diagnóstico mais recente, as dimensões com o foco de agora, os conteúdos desse foco, a
  evolução entre os diagnósticos e como o resultado é calculado.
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

- **A regra** (`RegraDoCertificado`): todo conteúdo concluído (com todas as aulas vistas) dá certificado, de qualquer categoria, quando a
  melhor tentativa de cada módulo com avaliação tem nota 7,0 ou mais (a mesma nota do portal). O conteúdo
  sem avaliação pede só as aulas, todas. A carga horária é a soma da duração dos vídeos.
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
- **O que ele é** está escrito no papel e na página: "Curso livre. Comprova a conclusão do conteúdo e a carga horária. Não é diploma.". O
  de uma conta de teste diz que é de demonstração, também na prévia do link. As frases se repetem em
  `frontend/src/app/certificado/certificado-publico.ts` e em `certificado.html`.
- **A prévia do link** (`/certificado/{código}` servido pelo backend, `PaginaDoLink`): "Certificado:
  {conteúdo}" e "{nome} concluiu {conteúdo} no Portal do Líder em {data}" no WhatsApp e no LinkedIn.
- **O painel** vê, na ficha de cada líder (aba Conteúdos), "· certificado" nos concluídos que deram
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
| `MEDIR`       | 3 meses depois do diagnóstico individual, com ele ligado: medir a curva de novo | Seu ritmo | 90 dias |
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
   um subdomínio próprio (ou uma conta separada da Resend). Verifique-o na Resend antes: o DMARC do domínio já
   recusa quem não está nos registros dele ("O domínio liderancaadulta.com.br").
3. **Texto jurídico.** As frases sobre o que a empresa vê precisam passar pelo jurídico (LGPD).
4. **Medir de verdade.** Um grupo de comparação que não recebe o resumo por algumas semanas mostra se ele
   aumenta o estudo.

Ainda não existe: fuso de cada líder no e-mail (tudo em Brasília), descadastro respondendo "SAIR" e aviso por WhatsApp.
O push existe só no app: "Avisos no celular (push)", em App Liderança Adulta.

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
| PUT    | `/api/portal/avisos/preferencias`               | `{ resumoSemanal, sinoSem, pushSem }` (sem `pushSem`, os assuntos do celular ficam como estão) |
| GET    | `/api/portal/avisos/resumo-semanal`             | A prévia do e-mail da própria pessoa (HTML; nada é enviado) |
| GET    | `/api/public/avisos/descadastro?t=…`            | O estado (e-mail mascarado e se recebe); 404 com link que não vale |
| POST   | `/api/public/avisos/descadastro?t=…`            | Para de receber (também o um clique dos provedores) |
| POST   | `/api/public/avisos/descadastro/desfazer?t=…` e `/continuar?t=…` | Volta a receber; "Sim, quero continuar" |

### App Liderança Adulta

O Portal do Líder em app (Expo, Android e iOS), com a mesma conta e a mesma API do site. Rotas, telas e como gerar os
builds: `app/README.md`.

- **Sessão:** o app manda `Authorization: Bearer` (180 dias) e guarda o acesso renovado que volta no cabeçalho
  `X-Acesso-Portal`; o site segue com o cookie. O que é só do app fica em `/api/app/v1`: `config`, `codigo`,
  `cadastro`, `entrar`, `senha`, `sair` e `excluir-conta`.
- **Cadastro direto:** a conta nasce com o código do e-mail e o aceite dos Termos de uso, no app (V52) e, desde 30/12/2026, também no site.
- **O diagnóstico não existe no app:** o das empresas é feito pelo link de cada uma, no navegador, e o individual está desligado
  (`DIAGNOSTICO_NO_APP`; ver **O diagnóstico individual está desligado**).
- **O app só mostra o que já funciona:** nada de "em breve", e a Loja fica fora enquanto `LOJA_NO_APP` for `false`
  (`app/src/dominio/loja.ts` e `portal/AssuntoDoPush.java`, conferidos por um teste). Com ela saem as telas, o atalho, os avisos e as frases
  que falam dela. No site, a Loja continua.
- **Excluir a conta** (V53): no app e em `/excluir-conta` no site, com o código do e-mail
  (`POST /api/app/v1/excluir-conta` e `POST /api/portal/excluir-conta`). A conta sai com tudo o que depende dela, a
  foto sai da S3, os números dos posts dos colegas são recontados, os avisos que citam as conversas dela saem do sino dos
  colegas, e um e-mail confirma. O que a pessoa respondeu no site, fora da conta, fica. A equipe do painel não sai por aqui.
- **Bloquear um líder** (V53): `PUT /api/portal/comunidade/lideres/{codigo}/bloqueio` e
  `GET /api/portal/comunidade/bloqueios`, no site e no app. Vale nos dois sentidos e é filtrado no servidor: conversas, respostas (e o
  número delas), perfil, busca e avisos.

#### Avisos no celular (push)

O sino é a fonte: todo push nasce de um aviso que já está em `portal_aviso` (V54), e quem não ativa não perde nada.

| Assunto | O que toca o celular | Canal no Android |
|---------|----------------------|------------------|
| Comunidade | respostas às suas conversas, resposta do mentor e conversas novas no que você segue | `comunidade` |
| Loja | o andamento do pedido e o item acompanhado, quando a Loja está no app | `loja` |
| Estudos | certificado pronto, estreia com lembrete e o aviso que a pessoa adiou | `estudos` |
| Perguntas das aulas | só para os mentores: pergunta nova e pergunta parada há 3 dias | `mentor` |
| Mensagens | mensagem nova, pedido de conversa, pedido aceito e o "Como foi?" de um combinado | `mensagens` e, das 21h às 8h, `mensagens-noite` (sem som) |
| Suporte | a vez na fila, a resposta da equipe, o lembrete de quem parou de responder e o fim do atendimento | `suporte` e, das 21h às 8h, `mensagens-noite`, a não ser que a pessoa tenha escrito há menos de meia hora |

As mensagens e o Suporte são a exceção à regra do sino: vão direto da conversa para a fila, só para o app 1.1.0 ou mais novo (ver
"Mensagens entre líderes" e "Suporte").

Novidades, revisões, "Sua semana" e o resto ficam só no sino.

- **Sem incomodar:** das 21h às 8h, no fuso do aparelho, nada toca (sai de manhã). Mais de 3 de uma vez viram um aviso só,
  a Comunidade manda no máximo 6 por dia para cada aparelho, o certificado espera 10 minutos (a pessoa costuma estar com
  ele na tela) e um aviso com mais de 24 horas não toca mais. O texto da moderação é genérico, porque aparece na tela
  bloqueada. As regras estão em `RegrasDoPush.java`.
- **O caminho:** a cada 20 segundos, `AgendadorDoPush` põe na fila (`portal_push`) o que é novo e manda em lotes de 100
  ao serviço da Expo, que entrega à Apple e ao Google. Falhou, tenta de novo até 6 vezes, com pausa maior a cada vez.
  Depois de 15 minutos, os recibos dizem o que a Apple e o Google aceitaram (não que o celular mostrou); o aparelho sem o
  app é desligado sozinho.
- **Celular sem rede:** no Android, o Google guarda só um aviso por aparelho até ele voltar; os outros ficam no sino.
- **Quem está fora do app** também recebe a estreia e o certificado: uma rodada a cada 10 minutos atualiza o sino dessas
  pessoas.
- **Sair da conta** desliga o aparelho; entrar com outra conta no mesmo aparelho passa os avisos para ela.
- **Em desenvolvimento**, `PUSH_PROVEDOR=log` (o padrão) só escreve no log o que sairia.

| Método | Caminho | O que faz |
|--------|---------|-----------|
| POST   | `/api/portal/push/aparelho` | `{ token, plataforma, fuso, versao }`: liga os avisos neste aparelho (só com a sessão do app) |
| POST   | `/api/portal/push/aparelho/desligar` | `{ token }`: desliga |
| POST   | `/api/portal/push/teste` | `{ token }`: manda um aviso para conferir (um a cada 20 segundos); `{ deVerdade }` diz se saiu ou se foi só para o log |

### Mentores com acesso e as perguntas das aulas

O mentor tem conta no portal e no app (V56), nunca no painel. Responde as perguntas dos conteúdos que ensina e
participa da comunidade com o selo **Mentor** e a foto do cadastro. Fica fora do ranking, da Loja, do Desenvolvimento e
das contagens de líderes, a não ser que também seja líder (mesmo e-mail).

- **Dar o acesso:** no cadastro do mentor (**Conteúdos**, **Mentores**), com o e-mail e a senha dele. O painel sugere uma
  senha forte e, ao salvar, mostra os dois com um botão de copiar; o mentor troca a senha em Meu perfil. O e-mail é opcional:
  vazio, o mentor não entra. No mesmo lugar a equipe troca o e-mail (a conta e a senha seguem), define outra senha, desativa e
  reativa. Quem cuida das contas é `portal/AcessosDosMentores`, na mesma transação do cadastro (`conteudos/AcessoNoCadastro`).
- **De quem é a senha:** a do cadastro vale só para a conta que nasceu ali. Se o e-mail já é de um líder ou de alguém da equipe,
  a pessoa ganha o papel de mentor e entra com a senha que já usa; o painel nunca muda a senha de um líder.
- **Quem responde:** a pergunta de uma aula vai ao mentor, e a resposta fica na aula, para todos. O que é sobre a plataforma vai para
  o **Suporte**, que abre já com a aula em que a pessoa está: na tela de perguntar, "É sobre a plataforma? Fale com o Suporte". Até
  24/12/2026 havia também a pergunta **À equipe**, que só a pessoa e a equipe viam: as antigas continuam em Minhas perguntas, com as
  respostas.
- **Quem assina:** a resposta do mentor sai com o nome e a foto dele; a da equipe, como **Equipe da plataforma**. Com dois
  mentores no conteúdo, os dois recebem e a primeira resposta resolve. Sem mentor com acesso, a equipe responde.
- **Quem vê o nome do líder** (escolha por pergunta, e dá para mudar depois): Ninguém (o padrão), Só o mentor ou Todos na
  aula. O nome escondido não sai do servidor.
- **Depois da resposta:** "Resolveu minha dúvida" ou "Perguntar de novo" (até 10 perguntas na mesma conversa).
- **Passar adiante:** o mentor passa para a equipe o que não é da aula, e a equipe passa ao mentor o que é. Uma particular
  passada ao mentor continua particular; respondida pela equipe, ela nunca aparece para o mentor.
- **A tela do mentor** (`/portal-lider/mentor`): sem resposta (a que espera há mais tempo primeiro), respondidas nos últimos 90
  dias (para corrigir) e os avisos por e-mail. O link de um aviso abre na pergunta; se ela foi excluída ou passada, a tela diz.
- **Avisos ao mentor:** no sino e no celular (assunto Perguntas das aulas), e por e-mail
  (`email/perguntas-das-aulas.html`): na hora (a primeira logo, as seguintes juntas a cada 3 horas), uma vez por dia (às 8h) ou
  desligado. A pergunta parada há 3 dias volta uma vez como lembrete. O e-mail nunca leva o nome de quem perguntou.
- **A equipe** responde em **Comunidade**, no painel, e cada pessoa liga ou desliga o próprio e-mail de perguntas (nasce
  desligado).

| Método | Caminho | O que faz |
|--------|---------|-----------|
| GET    | `/api/admin/comunidade/fila` | As perguntas (`?situacao=`, `?conteudo=`, `?quem=equipe\|mentores`) |
| POST, PUT | `/api/admin/comunidade/respostas`, `/respostas/{id}` | Responde (`{ perguntas, texto }`) e corrige, como equipe |
| POST   | `/api/admin/comunidade/perguntas/{id}/passar` | Passa ao mentor |
| GET, PUT | `/api/admin/comunidade/perguntas-por-email` | O e-mail de perguntas de quem está no painel |
| GET    | `/api/portal/mentor/perguntas` · `/esperando` | A fila do mentor e quantas esperam |
| POST, PUT | `/api/portal/mentor/respostas`, `/respostas/{id}` | Responde e corrige |
| POST   | `/api/portal/mentor/perguntas/{id}/passar` | Passa para a equipe |
| GET, PUT | `/api/portal/mentor/avisos` | `{ avisoPorEmail: NA_HORA, UMA_VEZ_POR_DIA ou DESLIGADO }` |
| GET, POST | `/api/portal/comunidade/perguntas` | As perguntas de uma aula (`?conteudo=`, `?aula=`) e perguntar |
| POST   | `/api/portal/comunidade/perguntas/{id}/de-novo` | Pergunta de novo na mesma conversa |
| PUT    | `/api/portal/comunidade/perguntas/{id}/nome` · `/eu-tambem` | Quem vê o nome; "Eu também" |
| DELETE | `/api/portal/comunidade/perguntas/{id}` | O líder exclui a pergunta dele |
| PUT    | `/api/portal/comunidade/respostas-das-aulas/{id}/resolveu` | "Resolveu minha dúvida" |
| GET    | `/api/portal/comunidade/minhas-perguntas` | Todas as perguntas do líder, com as respostas |
| GET    | `/api/portal/comunidade/mentores/{id}` | O que a página do mentor mostra além do catálogo (`PaginasDosMentores`): `{ responde, suaPagina, duvidas, perfil }`. O perfil vem nulo, nunca um erro, para o mentor sem acesso, bloqueado, denunciado por quem lê ou ocultado |

### Denúncias, bloqueio e suspensão

O que as lojas e a lei pedem de um lugar em que as pessoas escrevem umas para as outras (V64, 26/12/2026). Vale no site e no app.

- **As regras** (4), o que não pode (10) e o que acontece com quem descumpre estão em `RegrasDaComunidade`: aparecem na entrada da
  comunidade, no Escrever, na primeira vez nas Mensagens e nos Termos. O app lê do servidor; o site tem uma cópia
  (`compartilhado/regras-da-comunidade.ts`), que um teste compara.
- **Denunciar:** um post, uma resposta, um perfil, uma pergunta de uma aula ou uma conversa. São 14 motivos (`MotivoDaDenuncia`), cada um
  com o prazo da revisão:

  | Prazo | Motivos | Na hora |
  |-------|---------|---------|
  | 2 horas | criança ou adolescente, conteúdo íntimo, risco de vida | some para todos, e o plantão recebe um e-mail |
  | 6 horas | violência ou ódio contra mulheres, crime | some para todos, e o plantão recebe um e-mail |
  | 24 horas | os outros nove | some só para quem denunciou |

  A janela da denúncia sempre mostra os telefones 180, 190 e 188.
- **A decisão chega aos dois lados,** pelo sino, e nunca diz quem denunciou. Quem publicou sabe o que saiu, por qual regra e por quê, e tem
  30 dias para contestar; a equipe responde em 24 horas. Quem denunciou sabe se a denúncia foi aceita. Ao decidir, a equipe pode escrever
  uma explicação de até 300 caracteres. Só a remoção toca o celular, com um texto que não conta o motivo.
- **Bloquear** vale nos dois sentidos e não espera o aceite das regras. A equipe vê quem foi bloqueado e por quantas pessoas, nunca por
  quem.
- **Suspender a conta** (`SuspensoesDaComunidade`): a pessoa sai de todos os aparelhos e não entra mais, o que ela publicou sai do ar, e um
  e-mail diz a regra, o que aconteceu e como pedir a revisão. Sem entrar, ela ainda pode excluir a conta em `/excluir-conta`. Desfazer
  devolve a entrada e as publicações; o que a equipe já tinha removido continua fora. Se ela assina o plano pago, a cobrança para na mesma
  hora (`planos/PlanosAoSuspenderConta`), e o e-mail conta.
- **Um link de casa de apostas** não sai em lugar nenhum (`LinksDeApostas`), porque a lei cobra de quem publica. A regra olha só o endereço,
  nunca a palavra: "a aposta que fizemos na equipe" passa.
- **O plantão** (painel, Comunidade, Denúncias) é quem recebe o e-mail da denúncia grave. Sem ninguém marcado, ela fica só na fila do
  painel e no log. Os prazos correm também à noite e no fim de semana.

| Método | Caminho | O que faz |
|--------|---------|-----------|
| POST   | `/api/portal/comunidade/denuncias` | Denuncia (`{ alvo, id, motivo, nota }`; alvo `post`, `resposta`, `perfil` ou `pergunta`) |
| GET    | `/api/portal/comunidade/moderacao/{id}` | A decisão sobre algo que a pessoa publicou |
| POST   | `/api/portal/comunidade/contestacoes` | Pede a revisão da decisão (`{ denuncia, argumento }`) |
| GET    | `/api/admin/comunidade/denuncias` · `/contestacoes` · `/contagens` | As filas e quantas esperam |
| POST   | `/api/admin/comunidade/denuncias/{id}/decisao` | Decide (`{ decisao, nota, prazo, explicacao }`) |
| POST   | `/api/admin/comunidade/contestacoes/{id}/decisao` | Responde a contestação |
| GET, POST | `/api/admin/comunidade/bloqueios` · `/bloqueios/{codigo}/visto` | Quem foi bloqueado · marca como visto |
| POST   | `/api/admin/comunidade/contas/{codigo}/suspender` | Suspende (`{ motivo, explicacao }`) |
| GET, POST | `/api/admin/comunidade/suspensas` · `/suspensas/{id}/desfazer` | As contas suspensas · desfaz |
| GET, PUT | `/api/admin/comunidade/plantao` | Quem está no plantão (`{ titular, substituta }`) |

### Mensagens entre líderes

Conversas de duas pessoas no site e no app (V57 a V59, 23/12/2026). Usam os líderes e os mentores; a equipe do painel, não.

- **Cada um liga ou desliga.** Na primeira vez a pessoa escolhe "Ativar mensagens" ou "Agora não", e muda quando quiser em
  Mensagens, Ajustes. Desligou: ninguém novo escreve, e as conversas que ela tem ficam só para ler. O mentor nasce desligado.
- **Começa por um pedido:** uma mensagem de texto de até 300 caracteres, sem link, e-mail nem telefone. A outra pessoa aceita
  ou não. Vale um pedido por pessoa, até 10 por dia (5 nos primeiros 30 dias da conta) e 20 esperando resposta. Escrever de
  volta é aceitar.
- **Quem pediu nunca sabe da recusa**, e a frase é a mesma para quem desligou, bloqueou ou foi pausado: "{Nome} não está recebendo
  mensagens.". Uma tela, um contador ou um horário que mostre a diferença é um defeito. O perfil, o "Lida" e o "É hoje" da outra
  pessoa dependem só do `recebe` que o servidor manda. (Na comunidade, quem bloqueou some do mural e o perfil não abre: é o
  bloqueio de lá, e as Mensagens não acrescentam outra pista.)
- **Pedido apagado:** se a outra pessoa ainda não tinha lido, ele some. Se já tinha, ela fica sabendo que foi apagado e pode denunciar
  por 14 dias.
- **Na conversa:** texto, reações, responder, editar (15 minutos, até 20 vezes), apagar para os dois, uma aula (com o ponto do vídeo), busca,
  silenciar, fixar e arquivar. "digitando…" aparece sempre; "Lida", só se os dois ligarem (nasce desligado). Não existem "online",
  "visto por último" nem "entregue".
- **Compartilhar** (`portal/compartilhar/` no site; `folha-de-compartilhar.tsx` no app): a mesma janela na página do conteúdo e durante a
  aula, com os rostos de quem já conversa com a pessoa.
  - Manda o conteúdo, ou a aula que está na tela (do começo ou do ponto em que a pessoa está), para até 5 conversas de uma vez, com
    um recado só. No fim de tudo, vai o conteúdo, não a última aula. Se uma falhar, só ela continua escolhida.
  - Para quem está fora das conversas: "Copiar o link" (no site) e "Outros apps" (o compartilhar do aparelho, quando ele tem). O link
    abre o conteúdo, ou a aula já no ponto.
  - Sem conversa aceita, com as mensagens desligadas ou pausadas, a janela diz o que falta e leva até lá. A conta da equipe, que não
    tem mensagens, e os conteúdos em breve só têm o link e os outros apps.
- **Combinado:** uma ação com dia (até 60 dias, 3 abertos por pessoa em cada conversa). O outro toca em "Estou junto". Às 17h30 do dia,
  no fuso de quem combinou, chega "Como foi?" (Fiz, Ainda não, Remarcar), com um lembrete só, dois dias depois. Não vale pontos.
- **Mesma aula, dois olhares:** uma pergunta sobre uma aula. As duas respostas abrem juntas, quando os dois responderem.
- **Ofensa pesada** (`PalavrasOfensivas`): não sai num pedido, num combinado nem na comunidade. Numa conversa aceita, chega coberta
  ("Esta mensagem pode ofender. Ver"), e na lista, na citação, na busca e no aviso aparece só "Mensagem que pode ofender".
- **O texto fica cifrado** no banco (AES-256-GCM, `CifraDasMensagens`, com a `MENSAGENS_CHAVE`) e nunca vai para o log, o e-mail nem
  mensagem de erro. O servidor tem a chave: não escreva em lugar nenhum "ponta a ponta" nem "ninguém consegue ler".
- **A equipe não lê conversas.** Numa denúncia, a equipe vê só a cópia das mensagens que a pessoa marcou, e cada abertura fica
  registrada. A cópia sai 180 dias depois da decisão (3 anos num caso grave confirmado). O que foi apagado e o texto de antes de
  cada edição (`mensagem_antes`, V59) ficam guardados por 14 dias, só para uma denúncia.
- **Excluir a conta** tira na hora, para os dois lados, tudo o que a pessoa escreveu ("Mensagem apagada: conta excluída"), e
  uma cópia fica 30 dias só para uma denúncia.
- **Registro de acesso** (Marco Civil, art. 15): conta, endereço e hora, no máximo um por hora, guardados por 6 meses
  (`portal_registro`). Só diz que a pessoa entrou.

**No painel** (Comunidade): a aba **Mensagens** tem as chaves gerais (mensagens, pedidos novos, links e quem pode começar), quem
está pausado e os números, sem nome e sem texto. Cada chave é gravada sozinha: a que não vai na chamada fica como está. As denúncias
de mensagens ficam na fila das outras. "Pausar as mensagens" vale
por 7 dias, 30 dias ou até a equipe liberar; a pessoa pode contestar, e a equipe pode encerrar a pausa antes. Uma denúncia grave, ou
três pessoas diferentes em 30 dias, impede a pessoa de começar conversas novas até a decisão (as que ela tem continuam). Ela só lê
"Novas conversas estão pausadas no momento.", a mesma frase da chave geral: a tela não conta que houve uma denúncia.

**Tempo real:** tudo o que grava vai pela API; o WebSocket (`/api/portal/tempo-real`, o mesmo do Suporte) só avisa o que mudou. Cada conversa tem uma
`versao`: recebeu a seguinte, a tela aplica; pulou uma, busca em `/mudancas`. Sem a linha, a tela consulta de tempos em tempos (4 s
com a conversa aberta, 30 s na lista, 60 s no ícone). Cada pessoa tem até 8 linhas: na nona, a mais antiga fecha com o código 4008 e
aquela tela fica só na consulta até voltar a ser vista. Os avisos ficam na memória de um servidor só: com uma segunda réplica no
Railway, quem estiver na outra só vê as novidades na consulta (o passo seguinte seria o `pg_notify`).

**Duas contas no mesmo navegador:** o site manda em cada chamada a marca da conta que abriu a página (`X-Conta`, e `?conta=` na
linha). Se outra pessoa entrou depois, em outra aba, o servidor responde 412 sem gravar nada, e a tela pede para recarregar.

**Limites por pessoa** (`RitmoDasMensagens`), a cada 30 segundos: 20 mensagens, 80 mudanças (reações, silenciar, rascunho), 60
aberturas de conversa e 40 buscas. Passou, a API responde 429 com a frase pronta para a tela.

**Avisos:** o número do ícone é separado do sino. O push só diz quem escreveu, a não ser que a pessoa ligue "Mostrar o texto no
aviso"; vai só para o app 1.1.0 ou mais novo, que tem os canais. O e-mail (no máximo um por dia, só com os nomes, de quem ficou 6
horas sem abrir) nasce desligado: `MENSAGENS_EMAIL_ATIVO=true` liga.

A conversa se chama pelo código do perfil da outra pessoa. Tudo em `/api/portal/mensagens`:

| Método | Caminho | O que faz |
|--------|---------|-----------|
| GET    | `/` · `/contador` | A lista com os ajustes e o "É hoje" · só o número do ícone |
| GET, PUT | `/ajustes` | Ligar, desligar, "Lida", texto no aviso e e-mail |
| GET    | `/pessoas` · `/busca` · `/pergunta` | Com quem conversar (`?tema=`, `?busca=`), com `impedimento` e `frase` quando não dá para começar agora · busca nas mensagens (`?q=`, `?codigo=`) · a pergunta sugerida para os dois olhares |
| GET    | `/{codigo}` · `/situacao` · `/mensagens` · `/mudancas` | A conversa · se dá para escrever · as mais antigas (`?antesDe=`, `?desde=`) · o que mudou (`?desde=versao`) |
| POST   | `/{codigo}/mensagens` | Escreve (texto, aula, combinado ou dois olhares), com uma `chave` do aparelho: repetir não duplica |
| PUT, DELETE | `/{codigo}/mensagens/{seq}` · `/reacao` | Edita · apaga para os dois · reage |
| POST   | `/{codigo}/aceitar` · `/recusar` · `/denuncias` | O pedido e a denúncia |
| PUT, DELETE | `/{codigo}/leitura` · `/opcoes` · `/rascunho` · `/{codigo}` | Leu até · silenciar, fixar, arquivar · rascunho · limpar só para mim |
| PUT, POST | `/combinados/{id}/junto` · `/combinados/{id}/resposta` · `/olhares/{id}/resposta` | "Estou junto" · "Como foi?" · a resposta dos dois olhares |
| GET, PUT | `/api/admin/mensagens/geral` · `/numeros` · `/pausadas` | As chaves gerais · os números · quem está pausado |
| POST   | `/api/admin/mensagens/pausadas/{id}/liberar` · `/denuncias/{id}/abrir` | Encerra a pausa · abre a cópia de uma denúncia (e registra) |

Para ver a tela cheia no banco local, depois do `comunidade-local.mjs`:

```bash
node scripts/dados-de-teste/mensagens-local.mjs criar    # as conversas da Juliana Rocha (ou --para e-mail)
node scripts/dados-de-teste/mensagens-local.mjs apagar   # desfaz o que o criar fez
```

### Suporte (atendimento ao vivo)

O líder fala com a equipe em tempo real no portal (`/portal-lider/suporte`) e no app; a equipe responde só no painel
(`/administrador/suporte`). V60 a V62, 24/12/2026. O estudo, com as fontes, está em `reports/` (fora do Git).

**Por que não é nas Mensagens.** Nas Mensagens a equipe não lê; no Suporte ela lê, registra e guarda. Por isso ele tem entrada e tela
próprias, com o mesmo jeito de conversar, e a tela de Mensagens leva até ele por um atalho.

- **Quem atende** é marcado em **Usuários**, "Atende no Suporte": o nome que o líder vê, a foto e a primeira mensagem. Não há perfil
  restrito: quem atende vê o painel inteiro, como todo usuário. Um líder não pode se chamar "Suporte", "Equipe" e parecidos
  (`compartilhado/NomeDePessoa`), para ninguém se passar pela equipe na comunidade nem nas Mensagens.
- **Os assuntos** são da equipe (Ajustes). O que tem o desenho "Plano" só aparece para quem vê as outras telas falarem de plano: com os
  exclusivos desligados, só para quem ainda assina.
- **Começar:** a pessoa escolhe o assunto, vê até 3 dicas dele e escreve. Vão junto a tela ou a aula em que ela estava e o aparelho
  (ela vê e pode tirar). Vale um atendimento aberto por conta, com protocolo (`2026-000123`), e ninguém edita nem apaga mensagem. Quem
  está sem internet pode escrever: a mensagem fica na tela e sai quando a internet volta, uma vez só.
- **A fila** mostra o lugar e uma faixa ("Costuma levar de 5 a 10 minutos"), nunca uma promessa; acima de uma hora, ou sem ninguém
  disponível, não sai número. Dá para escrever, mandar imagens e sair da tela enquanto espera: a barra do Suporte acompanha a pessoa.
  A espera conta só as horas de atendimento. A ordem está em `OrdemDaFila`: quem voltou, quem espera na tela e, por último, os recados
  (o que já esperou 2 horas de atendimento entra junto de quem espera na tela). A conta da faixa está em `ContaDaEspera`.
- **Fora do horário** a mensagem vira um **recado**, com o lugar guardado, e a tela diz quando a equipe volta. Se a pessoa estiver com a
  tela aberta na hora de abrir, passa a esperar ao vivo. A equipe responde ao recado, e a conversa espera a pessoa voltar: até ela
  escrever de novo, não sai lembrete e ninguém encerra por falta de resposta (só o sistema, em 2 dias).
- **A equipe assume** uma conversa (ou "Atender o próximo"), até 3 por pessoa (Ajustes). Dá para passar para outra pessoa, devolver,
  anotar (só a equipe vê), usar respostas prontas (`/` no campo) e abrir a ficha do líder, com o plano, o estudo e os pedidos da Loja.
- **Quem atende e some** não prende ninguém (`PresencaDaEquipe`). Volta para o começo da fila a conversa de quem assumiu e não escreveu
  em 10 minutos, de quem fechou o painel há mais de um minuto e de quem está longe do computador há 10 minutos com o líder esperando. Com
  uma hora sem mexer no painel, a pessoa passa a "Em pausa".
- **O líder que parou de responder** recebe um lembrete em 5 minutos; depois de 10, quem atende pode "Avisar e esperar mais 5 min" ou
  encerrar por inatividade; o sistema encerra sozinho em 2 dias, com um aviso uma hora antes. Tudo o que ele escrever cancela a
  contagem. "Encerrado sem a sua resposta" nunca conta como resolvido.
- **Ninguém encerra por cima de uma mensagem nova:** a mesa manda até onde quem atende viu (`lidaAte`), e o servidor responde 409 se o
  líder escreveu depois.
- **No fim**, o líder dá a nota de 0 a 10, diz se resolveu e comenta (dá para mudar por 7 dias), pede a cópia em PDF por e-mail e pode
  continuar a mesma conversa por 7 dias; a equipe também pode retomar. A nota de 0 a 6, ou o "não resolveu", vai para "Pede atenção".
- **Avisos:** a barra, o número e o som na tela; no celular, o push abre direto na conversa e não toca com ela aberta. Quem não abriu a
  resposta em 10 minutos recebe um e-mail, um só até voltar à conversa. A equipe recebe um e-mail quando alguém espera e ninguém está disponível, ou
  quando a fila toca há 10 minutos e ninguém assume (no máximo um a cada 30 minutos). O texto da conversa não vai no push nem no
  e-mail. As duas chaves de e-mail estão em Ajustes.
- **As horas** que o servidor escreve são as de Brasília, o fuso da equipe. O portal e o app passam para o relógio de quem lê, e dizem
  "horário de Brasília" ao lado dos dias e horas de atendimento; o push usa o fuso do aparelho.

**No painel**, quatro partes (`?aba=`): **Atender** (as minhas conversas, a fila e a equipe), **Histórico** (busca por protocolo, nome ou
e-mail, filtros, Excel e PDF), **Números** (pedidos por dia e por hora, espera, primeira resposta, NPS, assuntos e equipe) e **Ajustes**
(`&parte=`: abrir ou fechar agora, horário e feriados, assuntos e dicas, respostas prontas, tempos e guarda, quem atende e registro). O
NPS aparece a partir de 10 notas, e a média de cada pessoa a partir de 30: não há ranking entre quem atende. No tempo de conversa, cada
silêncio conta até 10 minutos.

**O registro** (`suporte_registro`) guarda cada passo: quem assumiu, passou, encerrou, leu a ficha, mudou um ajuste. Só acrescenta (o banco
recusa mudar ou apagar), e cada linha leva a marca da anterior (`CorrenteDoRegistro`). Há uma corrente por atendimento e uma geral, a dos
ajustes. Toda madrugada, a última marca de cada uma vai para um arquivo na S3 (`suporte/registro/`): se alguém mexer no banco, a conferência
do painel aponta a linha.

**A guarda:** a conversa e o registro dela saem em 5 anos, e as imagens em 6 meses (Ajustes; vale confirmar os prazos com um advogado); o
registro geral fica. Diminuir um prazo apaga o que já passou dele, e por isso a tela pede uma confirmação à parte. Os textos ficam cifrados
com a mesma chave das Mensagens (`MENSAGENS_CHAVE`). **Excluir a conta** apaga na hora os textos, as imagens, o nome e o aparelho; ficam só
os números (as horas, o assunto e a nota), sem a pessoa.

**Tempo real:** o portal e o app usam a mesma linha das Mensagens (`/api/portal/tempo-real`), e a mesa, a dela
(`/api/admin/suporte/tempo-real`). As linhas só avisam: tudo é gravado pela API, e a consulta de tempos em tempos vale sem elas.

| Método | Caminho | O que faz |
|--------|---------|-----------|
| GET    | `/api/portal/suporte` · `/agora` | A abertura (horário, assuntos, dicas e o atendimento de agora) · só o atendimento de agora. Desligado nos Ajustes: 503 com `codigo: "fora-do-ar"` |
| GET, POST | `/api/portal/suporte/atendimentos` | Os atendimentos da pessoa (`?antes=`) · abre um, com a `chave` do aparelho: repetir não duplica |
| GET    | `/api/portal/suporte/atendimentos/{id}` | O estado e as mensagens (`?depois=seq`) |
| POST   | `/atendimentos/{id}/mensagens` · `/imagens` | Escreve · manda uma imagem (até 5 MB) |
| PUT, POST | `/atendimentos/{id}/leitura` · `/resolveu` · `/encerrar` · `/reabrir` | Leu até · responde ao "Resolveu?" · encerra ou sai da fila · continua a conversa |
| PUT, POST | `/atendimentos/{id}/avaliacao` · `/copia` | A nota · a cópia em PDF por e-mail |
| GET, POST | `/api/admin/suporte/mesa` · `/proximo` | A mesa inteira · atende o próximo da fila |
| PUT    | `/api/admin/suporte/eu/situacao` | `disponivel`, `pausa` ou `fora` |
| POST   | `/api/admin/suporte/atendimentos/{id}/…` | `assumir`, `mensagens`, `imagens`, `notas`, `transferir`, `devolver`, `perguntar`, `avisar`, `encerrar`, `retomar` |
| GET    | `/api/admin/suporte/atendimentos/{id}/…` | `lider` (a ficha), `registro` e `atendimento.pdf` |
| GET    | `/api/admin/suporte/historico` · `/historico.xlsx` · `/numeros` | O histórico, a planilha e os números do período (até 366 dias) |
| GET, PUT, POST, DELETE | `/api/admin/suporte/ajustes/…` · `/atendentes/…` | Os ajustes · quem atende e a foto |
| GET    | `/api/admin/suporte/registro` · `/registro/conferencia` | O registro geral e a conferência |

Para ver o Histórico e os Números cheios no banco local:

```bash
node scripts/dados-de-teste/suporte-local.mjs criar    # 120 dias de atendimentos de exemplo e duas pessoas que atendem
node scripts/dados-de-teste/suporte-local.mjs fila     # três líderes na fila e um conversando agora, para testar a mesa
node scripts/dados-de-teste/suporte-local.mjs apagar   # desfaz o que o criar e o fila fizeram
```

### Loja e os encontros ao vivo

Na Loja, o líder usa os créditos que ganhou estudando: cada 10 pontos do ranking viram 1 crédito. Os créditos não se compram, não valem
dinheiro e não abrem conteúdo pago. O que ele faz ali é um **pedido** ("Usar 120 créditos"), até 3 por mês. Quem nunca pediu nada passa pela
equipe no primeiro (menos num encontro), assim como os itens pelo correio e os de 1.200 créditos ou mais. A chave geral dos pedidos fica em
`/administrador/loja`; desligada, a vitrine continua aberta, sem pedidos.

**Os encontros ao vivo** (V66, 27/12/2026) são itens com data, pelo Zoom. Os temas já nascem publicados e sem data: aparecem em "Próximos
temas", com o "Avise-me". A equipe só marca o dia, as vagas e, quando tiver, o link da sala, em `/administrador/loja/encontros`.

- **Pedir:** o líder escolhe a data (os dias já no relógio dele) e pode mandar uma situação dele, para o encontro. Os pedidos fecham uma hora
  antes do início, ou um dia antes quando há uma vaga só. Se a vaga acaba enquanto ele confirma, a tela mostra as outras datas ou o "Avise-me".
- **Quem tem vaga é sempre avisado,** no sino e por e-mail: o link da sala, a data nova, o cancelamento, a véspera e uma hora antes. O e-mail
  leva o encontro para a agenda (`encontro.ics` e o link do Google Agenda). O arquivo não traz o link da sala, porque a agenda de alguém pode
  ser de mais gente.
- **O link da sala** aparece em Meus pedidos de um dia antes até uma hora depois do fim.
- **Cancelar:** até 2 dias antes, com os créditos na hora. Se foi a equipe que mudou a data, até o começo do encontro. Num encontro, quem
  decide é a data, e não a etapa do pedido.
- **O que não acontece devolve os créditos sozinho:** a turma cancelada (com o motivo) e o pedido que a equipe não confirmou até a hora.
- **"Avise-me"** serve para um tema sem data e para uma turma cheia. Quem decide se já dá para avisar é um lugar só, o `AviseMe`: só sai
  aviso do que a pessoa consegue mesmo pedir, e quem recebe sai da lista.
- **O fim** é sozinho: 2 horas depois do horário, o pedido vira "Encontro realizado".

As fotos dos encontros saem de `scripts/fotos-da-loja/encontros.mjs`, que usa fotos de verdade do Alê (em `marca/`, fora do Git) e grava em
`backend/src/main/resources/loja/fotos-iniciais/`. Nenhuma mostra o rosto de um participante.

| Método | Caminho | O que faz |
|--------|---------|-----------|
| GET    | `/api/portal/loja` · `/pedidos` · `/extrato` | A vitrine, com o saldo, os itens, as datas e o próximo encontro · Meus pedidos · o extrato |
| POST   | `/api/portal/loja/trocas` · `/pedidos/{numero}/cancelar` | Faz um pedido `{item, opcao, texto, …}` · cancela. A recusa traz `codigo`: `acabou`, `sem-saldo`, `limite`, `consulta`, `em-breve` |
| PUT    | `/api/portal/loja/avisos/{item}` · `/meta` | O "Avise-me" · o item que a pessoa quer alcançar |
| GET    | `/api/public/loja/agenda/{codigo}.ics` | O encontro para a agenda, por um código que só quem tem a vaga recebe |
| GET, POST | `/api/admin/loja/encontros` · `/{data}` · `/{data}/cancelar` | A agenda da equipe · quem vai e o que cada um mandou · cancela a turma, com o motivo |
| POST, PUT, DELETE | `/api/admin/loja/itens/{id}/opcoes[/{data}]` | Marca, muda ou tira uma data (com gente inscrita, só cancelando) |

Para ver a Loja cheia no banco local: `node scripts/dados-de-teste/encontros-local.mjs criar` (e `apagar`).

### Planos e assinaturas

A plataforma inteira é de graça. Uma parte dos conteúdos, os **exclusivos**, pede o plano pago (V65, 27/12/2026). Os nomes, as frases, os
preços e o que é exclusivo são dados, que a equipe muda em `/administrador/planos` (Visão geral, Assinantes, Conteúdos e Ajustes).

- **A trava é do conteúdo inteiro,** nunca de uma aula. Sem o plano, a pessoa entra na tela dele, vê o trailer, a lista das aulas, os nomes
  dos materiais e quantas perguntas tem a avaliação, e não abre nada.
- **Quem tranca é o servidor.** `planos/AcessoAosExclusivos` é o único lugar que decide. O catálogo entrega a aula sem o código do vídeo, o
  material sem o link e a avaliação sem as perguntas; e o tempo de estudo, a tentativa, o certificado e a pergunta ao mentor conferem de
  novo (403, `codigo: "fora-do-plano"`). Um lugar novo que leva alguém a um conteúdo pergunta a ele: `assiste(pessoa, slug)`.
- **Assistem a tudo** a equipe, os mentores, quem assina e quem tem uma cortesia. **Quem já tinha começado** um conteúdo (2 minutos ou mais)
  antes de ele virar exclusivo termina de graça.
- **O resto é igual nos dois planos:** comunidade, mensagens, ranking, Loja e Suporte. Assinar não dá pontos nem créditos.
- **Uma tela só vende o plano.** Todo "Desbloquear", aula fechada, material, avaliação e link direto levam a `/portal-lider/planos` (no app,
  `/planos`), que mostra tudo o que ele abre. O conteúdo que a pessoa tocou aparece só como "inclusive X".
- **Quem vem do app para assinar** não precisa procurar: se a pessoa tentou abrir um conteúdo pago na última meia hora e entra no site, ela cai
  direto nessa tela, já com ele (`queria`, em `GET /api/portal/planos`).
- **Duas chaves,** em Ajustes. "Conteúdos exclusivos" desligada: ninguém é barrado e nenhuma tela fala de plano (é como nasce). "Vendas"
  desligada, ou sem ninguém para vender: os exclusivos continuam fechados, e a tela oferece o "Avise-me".

| Estado | O que a pessoa tem |
|--------|--------------------|
| `PENDENTE` | foi para o pagamento e ainda não pagou; some em 5 dias |
| `ATIVA` | tudo aberto; renova sozinha |
| `ATRASADA` | a renovação não passou: tudo aberto pelos dias de tolerância (7, em Ajustes) |
| `SUSPENSA` | a tolerância acabou: os exclusivos fecham, e um pagamento em até 30 dias traz tudo de volta |
| `CANCELADA` | não renova: tudo aberto até o fim do que já foi pago, e dá para voltar atrás |
| `ENCERRADA` | acabou; o progresso, as notas e os certificados ficam |

- **Antes de cobrar,** a pessoa vê o resumo e marca, à parte, a caixa da cobrança automática. Ficam guardados a frase, a versão dos Termos, o
  dia, o IP e o navegador. Ela recebe por e-mail o que contratou.
- **Lembrete** 5 dias antes de cada renovação mensal (30 dias antes, na anual), com o caminho para cancelar.
- **Cancelar** é em Meu plano, na hora, com protocolo. **Desistir** nos primeiros 7 dias devolve tudo. O pedido vale aqui primeiro, e o que
  falta dizer ao provedor fica anotado (`assinatura_a_desfazer`) e se repete até dar certo.
- **Um preço novo** só vale para quem assinar depois: cada assinatura fica com o que a pessoa aceitou.
- **O plano é da conta, e não do aparelho.** Quem assina num lugar assiste em todos em que entrar com o mesmo e-mail, e lê isso antes de pagar
  e no e-mail de confirmação. Quando o pagamento passa, o servidor avisa os aparelhos abertos (`{t: 'plano'}`, pela linha ao vivo, depois do
  commit), e eles se abrem na hora. Sem a linha, chegam ao mesmo lugar na leitura seguinte. O "abriu tudo para você" espera o catálogo aberto.
- **Quem pagou e não voltou ao site não paga de novo.** Antes de abrir outro pagamento, e quando alguém sem o plano abre a tela dele, o servidor
  pergunta ao provedor pelas páginas que ficaram abertas (`conferirAQueEspera`).
- **Quem paga duas vezes** (dois aparelhos, o site e o app) fica com uma só, e a outra é desfeita e devolvida.
- **Um pagamento em análise só pede que a pessoa espere.** O provedor às vezes segura um pagamento para conferir antes de aprovar (`EM_ANALISE`). As
  telas dizem isso, a página não vence nesse meio-tempo, e trocar o cartão fica para depois da resposta. Aprovado, tudo abre sozinho. Recusado
  (`NAO_APROVOU`), a pessoa sabe na tela, no sino e por e-mail, e tenta com outro cartão numa página nova. Vale também para quem estava trocando o
  cartão, que não perde nada, e para quem acertava um atraso, com o dia até quando dá.
- **Trocar o cartão** é em Meu plano, numa página de quem cobra. No Asaas, o cartão novo já paga o mês que vem, e o dia da cobrança não muda: a tela
  diz isso antes (`trocaPagando`). Enquanto essa cobrança não abriu, no lugar do botão aparece a partir de quando dá (`trocaDesde`). A tela sabe
  que a troca valeu por `marcaDoPagamento`, que muda mesmo quando o cartão novo termina nos mesmos quatro números.
- **Cortesia:** a equipe abre tudo para alguém, com ou sem prazo, sem cobrar.
- **Avisos:** no sino e por e-mail, nunca no celular (as lojas não querem push de venda).
- **Excluir a conta** encerra a assinatura e devolve o dinheiro dos primeiros 7 dias. Ficam os registros do que foi contratado e pago, sem o
  nome e o e-mail. A da App Store só a própria pessoa cancela, e a tela avisa antes.
- **Quando o dinheiro volta, volta tudo o que a pessoa ainda não usou.** Quem trocou o cartão pagou um mês adiantado: na desistência, na devolução
  da equipe, na conta excluída e na suspensa, ele volta junto (`oQueVolta`, em `AcompanhamentoDasAssinaturas`).
- **Todo pagamento abre o mês que pagou ou volta inteiro, sozinho.** O que cai depois do fim (a conta saiu, a pessoa desistiu ou cancelou, a
  equipe encerrou) volta, sejam quantos forem. Quem estava com o acesso fechado e paga uma cobrança em aberto volta a assistir. A rotina da
  madrugada olha as encerradas por mais 60 dias, para o caso de o aviso do provedor não chegar.
- **O que só a equipe resolve chega por e-mail** (`AvisosAEquipe`), na caixa de quem envia os nossos (`EMAIL_REMETENTE`), das 7h40 às 21h40, no máximo
  um por hora: uma cobrança contestada no banco, com o prazo para responder; um cancelamento ou uma devolução que o provedor recusou 5 vezes (quase 3
  horas); uma devolução que não terminou em 5 dias; e um aviso do provedor que não deu certo aqui. Cada caso vai uma vez só, sem o nome da pessoa,
  com o caminho para a ficha dela. Na Visão geral dos planos, ele fica até se resolver.
- **Conta suspensa não paga:** a assinatura para de renovar na hora, e o que já foi pago continua valendo se a suspensão for desfeita. Voltar
  a cobrar, só se a pessoa quiser.
- **No Suporte,** o assunto "Plano e pagamento" já vem com três respostas, e quem atende vê, ao lado da conversa, o plano da pessoa e a
  assinatura dela (`planos/ResumoDoPlano`), com o caminho para as cobranças. Um link do plano para o Suporte leva `?sobre=plano`.
- **Os textos dos planos** (Ajustes) aparecem no site e no app. Não cite ali a Loja, enquanto ela estiver fora do app, nem outro lugar para
  assinar: as duas lojas recusam.

| Método | Caminho | O que faz |
|--------|---------|-----------|
| GET    | `/api/portal/planos` | Os planos, os preços e o meu (`?loja=apple` ou `google`, no app) |
| POST   | `/api/portal/planos/assinar` · `/assinaturas/{codigo}/conferir` | Abre a página de pagamento · a volta dela: pergunta ao provedor como ficou |
| POST   | `/api/portal/planos/assinatura/cancelar` · `/voltar` · `/desistir` · `/pagamento` | Cancela a renovação · volta atrás · desiste em 7 dias · a página para trocar o cartão |
| POST   | `/api/portal/planos/lojas/{loja}/compra` · `/comprovante` | No app: abre a compra (o código vai junto dela) · o comprovante da loja, que só vira acesso depois de ela confirmar |
| PUT, POST | `/api/portal/planos/interesse` · `/procurado` | O "Avise-me" · o exclusivo que a pessoa tentou abrir (os mais procurados, no painel) |
| POST, GET | `/api/portal/player` · `/api/public/player/bilhete/{b}` | O bilhete de uma aula exclusiva · a página do player o troca pelo vídeo |
| POST   | `/api/public/webhooks/pagamentos/{provedor}` | Os avisos de quem cobra |
| PUT    | `/api/admin/conteudos/{id}/acesso` · `/api/admin/conteudos/acesso` | Torna um conteúdo exclusivo ou aberto · vários de uma vez |
| …      | `/api/admin/planos/…` | Os números, as pessoas, as cortesias, os preços, os textos e as duas chaves |

**O vídeo.** Um conteúdo fechado não entrega o código do vídeo a ninguém. Mas quem já assistiu teve o código, e o vídeo mora na Panda Video.
Para a trava ser completa, ligue lá os domínios permitidos, com `app.liderancaadulta.com.br` (ver "Vídeos (Panda Video)"), e troque o vídeo que
já foi entregue a todas as contas (o painel troca o link). No app, quem toca é `frontend/public/player-do-app.html`, uma página nossa: numa
aula exclusiva ela só aceita um **bilhete**, que vale 10 minutos (`conteudos/BilhetesDoPlayer`), e um código de vídeo exclusivo digitado no
endereço é recusado.

Para ver tudo funcionando no banco local, ponha `PAGAMENTOS_PROVEDOR=simulado` no `backend/.env` (o pagamento abre uma página de teste, sem
dinheiro nenhum) e rode `node scripts/dados-de-teste/planos-local.mjs criar` (e `apagar`): 17 dos 23 conteúdos ficam exclusivos, com
assinaturas em todos os estados. Com o Asaas vendendo (`PAGAMENTOS_PROVEDOR=asaas`), ponha também `PAGAMENTOS_SIMULADO=true`: as assinaturas de
exemplo e a compra de teste do app são do provedor de mentira, que continua ao lado.

#### Como plugar um provedor de pagamentos

Nada fora de `backend/.../pagamentos/` sabe quem cobra, e nenhuma tabela é de um provedor. Para plugar um, ou trocar:

1. Uma classe que cumpre `ProvedorDePagamentos`: abrir o pagamento, dizer como a assinatura está (`consultar`), cancelar e ler um aviso. O que
   o provedor não sabe fazer fica de fora de `recursos()`, e a tela não oferece.
2. Um teste que herda de `ContratoDoProvedor`. Ele diz só três coisas: qual é o provedor, como se paga no ambiente de testes dele e qual foi o
   último aviso. Passou, o resto da plataforma funciona com ele.
3. As chaves dele em variáveis do servidor (nunca no Git) e `PAGAMENTOS_PROVEDOR=<codigo>`. Os avisos chegam em
   `https://app.liderancaadulta.com.br/api/public/webhooks/pagamentos/<codigo>`: a classe pede isso ao provedor em `ligarOsAvisos` ou, se ele não
   deixar, alguém põe o endereço no painel dele.
4. O nome dele na política de privacidade.

- **`consultar` é a verdade, e um aviso é só um "olhe de novo".** Um aviso repetido, atrasado ou fora de ordem não estraga nada. Sem aviso
  nenhum, a rotina de hora em hora e a da madrugada chegam ao mesmo lugar.
- **Cancelar o que ninguém pagou, ou o que ele não conhece, não é erro:** a plataforma pede isso quando uma página de pagamento vence ou uma
  conta sai. Já um erro de rede precisa subir, para o pedido se repetir.
- **O retrato diz o que foi pago, e até quando** (Javadoc de `Retrato` e de `CobrancaNoProvedor`): `valeAte` é o fim do período pago, nunca uma
  data esticada por carência; o provedor que não sabe essa data dá o vencimento de cada cobrança. Um primeiro pagamento sem a assinatura
  aberta espera 2 dias antes de voltar, porque há provedor que confirma o dinheiro antes de abri-la.
- **Uma cobrança nova foi paga? Cancele no provedor as mais antigas em aberto.** Quem pagasse uma delas depois ficaria só com o que resta
  daquele mês.
- **O retrato traz todas as cobranças que contam.** A que a pessoa devia e deixou de vir (alguém a apagou no painel do provedor) vira cancelada
  aqui, e ninguém mais a deve.
- **Um pagamento em análise** vem como `EM_ANALISE` e ainda não vale. Se a análise recusar, a cobrança pode voltar a esperar um cartão, sumir ou aparecer
  devolvida: qualquer um dos três serve.
- **Uma cobrança contestada no banco** vem como `CONTESTADA`, com `responderAte` enquanto a empresa ainda pode responder. O plano fecha na hora.
- **Trocar a forma de pagamento** (`paginaDaAssinatura`) devolve o endereço de uma página da mesma assinatura. Se ali o cartão novo paga já a
  próxima cobrança, `trocaPagandoAProxima()` diz quantos dias antes do vencimento ela existe: a tela explica o que vai acontecer e, antes desse
  dia, a partir de quando dá para trocar.
- **A conta no provedor pode cobrar outras coisas da empresa.** De um aviso que não fala de uma assinatura daqui, fica só que chegou, sem o
  corpo.
- **O cartão nunca passa por aqui:** a pessoa paga na página do provedor. Fica guardado, no máximo, "Visa final 4242".
- **Trocar de provedor não mexe em quem já assina:** o novo vende, o antigo continua ligado (com as chaves dele) e sai quando a última
  assinatura dele acabar.
- **O de mentira** (`pagamentos/simulado/`) cumpre o mesmo contrato e serve de exemplo.

#### O Asaas, que cobra no site

Decisão do dono de 28/12/2026. É a classe `pagamentos/asaas/Asaas`, e por enquanto só com cartão (o Pix Automático vem depois).

- **Para ligar,** a chave de API em `ASAAS_CHAVE` e `PAGAMENTOS_PROVEDOR=asaas`. O começo da chave diz o ambiente: `$aact_prod_` cobra de
  verdade, e `$aact_hmlg_` é a do ambiente de testes (sandbox), em que nenhum dinheiro muda de mão e o painel avisa. Quem tem a conta a cria no
  Asaas, em Integrações: ela aparece uma vez só, e 3 meses sem uso a desligam. Se vier cortada, o servidor não sobe e diz por quê, sem
  mostrá-la.
- **Os avisos se ligam sozinhos.** Ao subir e toda madrugada, o servidor cadastra lá o próprio endereço, com uma senha que sai da chave. Só
  quando o endereço é `https`: no computador de quem desenvolve nenhum aviso chega, e as notícias vêm porque o servidor pergunta.
- **A página do pagamento é dele:** a fatura da primeira cobrança, que é a de hoje. Ela pede só o cartão e o CPF. (A outra página que ele oferece, o
  checkout, pede 13 campos, com o endereço.) Daqui vão só o nome e o e-mail.
- **A assinatura nasce lá antes de alguém pagar.** Quem toca de novo no mesmo dia volta à mesma página; uma página nova fecha a de antes; e a que
  ninguém paga em 5 dias sai de lá, com o cadastro da pessoa. Por isso esse cadastro é só daquela página: só quem já pagou volta com o mesmo
  (`cadastroDeQuemPagou`). Uma assinatura que nasce num cadastro que está sendo apagado recebe o primeiro mês e nunca mais gera cobrança.
- **A volta.** Uns 2 segundos depois do pagamento, a página traz a pessoa de volta, se o site cadastrado na conta for o da plataforma: ele recusa
  outro domínio e o `localhost`, e então a página não volta sozinha. Nada depende dessa volta: quem usa o botão do navegador, ou abre o site de
  novo, encontra tudo aberto (`pagouEVoltou`, em `planos-do-portal.ts`).
- **Ele conta só o dia,** nunca a hora, de um pagamento. E a cobrança do mês seguinte nasce 40 dias antes, em aberto: ela só entra na conta da
  pessoa se passar do dia. A notícia de que o cartão não passou espera as 8h.
- **O cartão recusado** se acerta na página da própria cobrança, com outro cartão.
- **Trocar o cartão de quem está em dia** é pagar já a próxima cobrança, na página dela. O mês fica pago, o dia não muda, e o cartão novo paga as
  seguintes: ele o guarda sozinho, e, se um dia não guardar, a leitura pede (`manterOCartao`). A próxima cobrança nasce de madrugada, 40 dias
  antes de vencer. Quem assina hoje consegue trocar a partir de amanhã.
- **Cancelar** deixa a de lá inativa e apaga a cobrança que já tinha nascido: assim, dá para voltar atrás. Quem nunca pagou, ou está em atraso,
  tem a de lá apagada. Quem volta atrás no próprio dia da cobrança (o mês pago vale até a hora em que começou) é cobrado no seguinte, porque ele só
  reativa de amanhã em diante, e os meses de depois continuam no dia da pessoa (`desfazerCancelamento`).
- **Quem assinou no dia 31** paga em 28 de fevereiro e volta ao dia 31 em março (`manterODia`).
- **A análise de risco** (`AWAITING_RISK_ANALYSIS`) é deles, e a documentação não diz quanto demora nem como a cobrança fica depois de recusada. O ambiente de
  testes também não a simula. Por isso, a notícia à pessoa não depende de um jeito só, e foi ensaiada com o provedor de mentira.
- **A contestação no banco** se responde no painel dele (Cobranças, chargeback), com documentos, até as 17h do último dia (no teste, 8 dias depois). O que
  ajuda está na ficha da pessoa: o que ela aceitou ao assinar, com a data. Se a empresa ganha, o dinheiro fica; se perde, ou não responde, volta
  para a pessoa. O plano, que já fechou, não reabre sozinho: ela pode assinar de novo.
- **O que ele recusa:** a devolução nos primeiros segundos depois do pagamento ("tente novamente em alguns instantes": o pedido se repete, e uma
  recusa não segura a devolução de outra cobrança); um e-mail com acento, com apóstrofo ou sem ponto no domínio (o cadastro nasce sem ele); e uma
  cobrança para um cadastro apagado, que ainda responde "ok" a quem o atualiza sem mudar nada (nasce outro).
- **Os e-mails e SMS dele ficam desligados** (`notificationDisabled`): quem escreve para a pessoa é a plataforma, e cada envio dele tem custo.
- **Os testes:** `AsaasTest` e `AssinaturaNoAsaasTest` falam com um Asaas de mentira na rede (`AsaasNaRede`), com as regras medidas no ambiente de
  testes de verdade. O caminho inteiro também passou lá, em 28/12/2026, com os pagamentos do simulador deles: assinar, trocar o cartão, cancelar e
  voltar atrás, desistir, a cobrança vencida, a pausa e a volta, a devolução da equipe e a conta excluída. E, em 29/12/2026, com os cartões de
  teste digitados por uma pessoa, num navegador com o endereço de produção: o recusado, o aprovado, a troca e a volta sozinha.
- **Repetir isso pede uma pessoa:** a página dele barra um robô, e não se contorna. Os cartões são
  [os que aprovam e os que recusam](https://docs.asaas.com/docs/testando-pagamento-com-cart%C3%A3o-de-cr%C3%A9dito).
- **Os avisos chegam sozinhos:** conferido em 29/12/2026, com a chave de testes e um endereço `https` temporário (ngrok), atrás de uma porta que
  só deixava passar o caminho deles. O plano abriu de 4 a 6 segundos depois do pagamento, e o que se faz à mão no painel do Asaas (parar, apagar,
  devolver) chegou aqui em até 4. Um aviso que não conseguimos receber voltou 32 segundos depois. No dia da publicação, repita com o endereço
  definitivo e a chave de testes, antes de abrir a venda.

#### A venda dentro do app

No iPhone, quem cobra é a App Store; no Android, o Google Play. Cada um é uma `LojaDeAplicativos` (`pagamentos/lojas/`), com o
`ContratoDaLoja` nos testes, e vende quando as chaves dela estão no servidor. O app traz o comprovante, e **o servidor pergunta à própria loja**
antes de abrir qualquer coisa. Uma compra é presa à conta pelo código aberto aqui antes dela: o comprovante de outra pessoa não abre nada.

1. **O produto,** com o mesmo código nas duas: a assinatura **`premium_mensal`** (e `premium_anual`, se um dia houver a anual). No Google, com um
   plano básico mensal; na Apple, num grupo de assinaturas.
2. **As chaves** (Railway):

   | Variável | O que é |
   |----------|---------|
   | `APPLE_COMPRAS_EMISSOR`, `APPLE_COMPRAS_CHAVE_ID`, `APPLE_COMPRAS_CHAVE` | a chave "Compra no app" do App Store Connect: o Issuer ID, o Key ID e o texto do `.p8` |
   | `GOOGLE_COMPRAS_CONTA` | o texto do JSON de uma conta de serviço que, no Play Console, vê os dados financeiros e gerencia pedidos e assinaturas |
   | `LOJAS_CHAVE_DOS_AVISOS` | um texto longo e sorteado, que vai no fim dos dois endereços abaixo |

3. **Os avisos:** `…/api/public/webhooks/pagamentos/apple?chave=…` (App Store Connect, versão 2, produção e testes) e
   `…/pagamentos/google?chave=…` (uma assinatura "push" do Pub/Sub).
4. **O app** gerado com `EXPO_PUBLIC_PLANOS=sim` (os três modos dele: `app/README.md`).

- **A Apple não deixa a plataforma cancelar nem devolver:** só a pessoa, nos Ajustes do iPhone. O Google deixa. As telas dizem a verdade em
  cada caso.
- **O preço que o app mostra é o da loja,** e ele nunca diz que dá para assinar em outro lugar. A exceção é o app do Android que não vende
  (`EXPO_PUBLIC_PLANOS=site`): ele mostra o Premium inteiro e diz, só em texto, que a assinatura é feita no site.
- **As páginas que o app abre** (os Termos, a política, um certificado, a decisão da moderação) chegam com `?no-app` no endereço. Um script
  de uma linha em `frontend/src/index.html` marca a página antes de ela aparecer, e a classe `so-no-site` (`styles.css`) tira o cabeçalho, o
  rodapé e tudo o que leva ao portal: nenhuma delas pode acabar num pagamento.
- As compras do TestFlight, dos revisores e dos testadores do Google valem o acesso e ficam marcadas como teste, fora dos números.

#### Antes de ligar em produção

1. **Quem vende:** a razão social e o endereço em `privacidade/responsavel.ts` (a lei pede na página dos planos). Trocou quem cobra no site?
   `QUEM_COBRA_NO_SITE`, no mesmo arquivo.
2. **As páginas públicas:** `PLANOS_NO_AR` (`frontend/src/app/compartilhado/planos.ts`) vira `true` na mesma entrega em que os Termos ganham
   uma versão nova, nos três lugares. `PLANO_NOS_APPS` continua `false` enquanto só o site vende. Publique o servidor e o site no mesmo dia.
3. **Os vídeos,** na Panda Video, com os domínios permitidos ligados.
4. **Os conteúdos:** marque os exclusivos em Planos, Conteúdos, e ligue "Conteúdos exclusivos" em Ajustes. Hoje, com 23, a sugestão é deixar
   uns 6 abertos: curtos, dos melhores e um de cada categoria.
5. **A conta no Asaas:** o cadastro aprovado; o site, em Minha conta, Informações, com o domínio da plataforma (sem ele, a página não traz a pessoa de
   volta); e o e-mail `contato@liderancaadulta.com.br`, porque a página do pagamento mostra a razão social, o CNPJ, o e-mail e o endereço de lá.
6. **As vendas:** no Railway, `ASAAS_CHAVE` com a chave de produção e `PAGAMENTOS_PROVEDOR=asaas`; uma assinatura de verdade do começo ao fim,
   com a devolução; e então "Vendas".
   Antes, veja se um e-mail da plataforma chega à caixa `contato@liderancaadulta.com.br`: é para lá que vai o que espera a equipe.
7. **O app:** `EXPO_PUBLIC_PLANOS` em `production`, no `app/eas.json`, antes de gerar a versão que vai para a revisão: `sim` na loja que vende
   e `site` no Android enquanto ele não vende. Com o `sim`, `PLANO_NOS_APPS` vira `true`, com uma versão nova dos Termos e da política.

O `TextosIguaisTest` não deixa o app das lojas falar do plano antes das páginas públicas, nem elas falarem dele com os Termos de antes, nem
citarem as lojas de aplicativos sem o app que vende.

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
    - até 4 mentores e o trailer;
    - **quem pode assistir** (V65, `admin/conteudos/quem-pode-assistir.ts`): todos, ou só quem tem o plano pago. Vale para o conteúdo
      inteiro e muda na hora, sem o "Salvar". Quem já começou termina de graça. Um exclusivo sem trailer ganha um aviso: é ele que faz a
      pessoa querer abrir. Vários de uma vez, em Planos, Conteúdos;
  - **as imagens** (V71, `admin/conteudos/conteudo-imagens.ts`): quatro, uma para cada lugar, no tamanho exato dele (ver **As quatro
    imagens de um conteúdo**, abaixo);
  - **clipes** (V55, `admin/conteudos/conteudo-clipes.ts`): vídeos em pé que passam na aba Clipes do app.
    - Até 10 por conteúdo, cada um com o link da Panda Video, até 3 minutos e na proporção 9:16. Um vídeo deitado, um
      que ela não encontra ou um repetido é recusado com o motivo.
    - A frase (opcional, até 200 caracteres) aparece embaixo do nome; vazia, o app mostra o resumo.
    - Cada mudança (adicionar, frase, ordem, tirar) salva na hora, sem o "Salvar" do conteúdo, e tocar na imagem mostra
      como o clipe fica no app.
    - A imagem vem da Panda Video e vai para o bucket em 480 e 1080 px. Aparecem no app os clipes dos conteúdos publicados e
      dos em breve;
    - Os seis primeiros vieram por um atalho, sem passar pelo painel (ver **O atalho dos primeiros clipes**, abaixo);
  - **módulos e aulas:** o link da Panda Video de cada aula. O painel busca lá o título, a duração e a miniatura (ver
    "Vídeos (Panda Video)");
  - **materiais de apoio** por aula: PDF, Word, Excel ou PowerPoint até 20 MB (o tipo é conferido pelo
    conteúdo do arquivo, não só pela extensão);
  - **avaliação** por módulo: perguntas de 2 a 5 alternativas, uma certa, e a explicação (opcional, só a
    equipe vê: o líder recebe só a nota).
- **Publicação:**
  - Rascunho: só o painel vê.
  - Em breve: aparece no portal com a data de estreia (depois de hoje), sem assistir.
  - Publicado: aparece para assistir.

  O painel diz o que falta. Para anunciar como Em breve, o resumo, a imagem do cartão e a estreia; para publicar, o
  resumo, a imagem do cartão, o vídeo de cada aula e aulas em todos os módulos.
- **As quatro imagens de um conteúdo** (decisão do dono, 30/12/2026, V71): uma para cada lugar em que ele aparece, para o designer fazer
  cada uma no tamanho exato. Nenhuma leva texto nem logotipo: o nome, os selos e os botões entram por cima.

  | Imagem | Tamanho | Onde aparece | No bucket (`conteudos/{id}/`) |
  |--------|---------|--------------|------------------------------|
  | Cartão | 1920 × 1080 | As fileiras do portal, o alto da página do conteúdo e as listas (busca, avisos, mensagens, comunidade), no portal e no app | `capa-v{n}-{640,1280,1920}.jpg` |
  | Pôster | 1000 × 1400 | As fileiras do app e a fileira numerada do portal | `poster-v{n}-{480,1000}.jpg` |
  | Destaque no computador | 2560 × 1080 | O alto do Início no computador e, no app, no tablet; as faixas largas da comunidade | `destaque-largo-v{n}-{1280,1920,2560}.jpg` |
  | Destaque no celular | 1080 × 1350 | O alto do Início no celular, no portal e no app (no portal, também no tablet em pé) | `destaque-em-pe-v{n}-{750,1080}.jpg` |

  - **No painel,** cada lugar tem o seu envio, e soltar as quatro de uma vez põe cada uma no lugar certo, pela proporção. Um arquivo em
    outra proporção abre o recorte (`admin/recorte/`, o mesmo das fotos da Loja), e o navegador prepara as larguras do bucket. A prévia
    mostra a imagem com o nome e os botões por cima, a área segura ou só a imagem. "Copiar as medidas para o designer" leva tudo em texto.
  - **Só a do cartão é obrigatória.** Enquanto falta uma das outras, o lugar dela mostra a do cartão cortada no ponto de foco (`imagemDe`,
    no `catalogo.ts` do portal e do app), e a lista avisa ("faltam 3 imagens"). O foco (`capa_foco_x/y`) ficou só para esse corte e para
    o app até a 1.5.0, que conhece uma imagem só (`foto`).
  - **As medidas** estão em `admin/conteudos/imagens-do-conteudo.ts` e, no servidor, em `LugarDaImagem`, que recusa outra proporção. As
    áreas (o rosto, o que fica atrás do nome, os selos e o que some em alguma tela) foram medidas nas telas de verdade, do celular de
    360 px ao computador de 2.560: mudou o desenho de um cartão ou do destaque, meça de novo. O `ImagensDoConteudoTest` compara as
    medidas e a proporção de cada tela, no portal e no app.
  - **O guia do designer** (o PDF e os quatro gabaritos em PNG) sai de `marca/imagens-dos-conteudos/gerador/gerar.mjs`, fora do Git, que
    lê as mesmas medidas. Mudou uma medida, gere de novo e mande a ele.
- **Mentores** (`/administrador/conteudos/mentores`):
  - o e-mail e a senha com que o mentor entra no portal e no app ficam no cadastro dele (ver **Mentores com acesso e as
    perguntas das aulas**), e a lista mostra quem tem acesso e quantas perguntas esperam;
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
    quando uma dimensão fica sem tema (quem foi pior nela fica sem a fileira do diagnóstico). Com o diagnóstico
    individual desligado, eles ficam num grupo só, sem a dimensão, que continua guardada;
  - renomear troca o nome nos conteúdos e na fileira da home; apagar tira o tema dos conteúdos e a fileira da
    home, depois de confirmar;
  - os conteúdos, o catálogo de exemplo e a home só guardam temas que existem, escritos como no painel. A
    migração criou os 8 temas que eram fixos no código, com as mesmas dimensões e títulos.
- **Home do portal** (`/administrador/conteudos/home`):
  - o conteúdo em destaque no topo (ou, sem escolha, o publicado mais popular) e a frase dele;
  - a ordem das fileiras (uma fileira sem conteúdos para o líder não aparece): as prontas (automáticas,
    mentores, coleções e temas, em grupos no "Adicionar uma fileira pronta") e as personalizadas. "As aulas de cada
    conteúdo" é uma automática que aparece como várias: uma fileira por conteúdo, até 6. Tocar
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
- **Vídeos:** ficam na Panda Video, com o próprio capítulo logo abaixo.

| Método | Caminho | O que faz |
|--------|---------|-----------|
| GET    | `/api/admin/conteudos` | A lista, com quantas aulas estão sem vídeo |
| POST   | `/api/admin/conteudos` | Cria (`{ categoria, nome }`, com o id da categoria), como rascunho |
| GET    | `/api/admin/conteudos/{id}` | O conteúdo inteiro, com o que falta para publicar |
| PUT    | `/api/admin/conteudos/{id}` | Os dados |
| DELETE | `/api/admin/conteudos/{id}` | Apaga o conteúdo e os arquivos dele |
| PUT    | `/api/admin/conteudos/{id}/estrutura` | Módulos, aulas e perguntas, de uma vez |
| PUT    | `/api/admin/conteudos/{id}/publicacao` | `{ estado: RASCUNHO \| EM_BREVE \| PUBLICADO, estreia }` |
| PUT    | `/api/admin/conteudos/{id}/imagens/{lugar}` | A imagem de um lugar: `cartao`, `poster`, `destaque-largo` ou `destaque-em-pe` (multipart: `tamanho{largura}`, um JPEG para cada largura guardada) |
| DELETE | `/api/admin/conteudos/{id}/imagens/{lugar}` | Tira a imagem do lugar (a do cartão, só no rascunho) |
| POST   | `/api/admin/conteudos/{id}/aulas/{aulaId}/materiais` | Envia um material (multipart: `arquivo`) |
| PUT    | `/api/admin/conteudos/{id}/materiais/{materialId}` | Renomeia (`{ nome }`) |
| DELETE | `/api/admin/conteudos/{id}/materiais/{materialId}` | Apaga |
| POST   | `/api/admin/conteudos/{id}/clipes` | Adiciona um clipe (`{ video, frase }`, com o link) e devolve o conteúdo inteiro, como as outras três |
| PUT    | `/api/admin/conteudos/{id}/clipes/ordem` | A ordem dos clipes (`{ ids }`) |
| PUT, DELETE | `/api/admin/conteudos/{id}/clipes/{clipeId}` | Muda a frase (`{ frase }`) ou tira o clipe e as imagens dele |
| GET    | `/api/admin/videos?link=` | O que a Panda Video diz do vídeo: o link como fica guardado, o título, a duração e a miniatura (`&imagem=false`: sem a miniatura) |
| POST   | `/api/admin/conteudos/importar-exemplo` | Grava como rascunho o catálogo de exemplo que o painel envia (`{ conteudos, colecoes }`) |
| GET, POST, PUT, DELETE | `/api/admin/mentores`, `/api/admin/mentores/{id}` | Os mentores, na ordem da página Mentores (`{ nome, miniBio, especialidade, bio, frase, linkedin, instagram, site, acesso: { email, senha } }`; um link que não dá para entender dá 422 com o motivo; sem `acesso`, ele fica como está; o e-mail ou a senha que não vale volta em `campos`, e nada é salvo) |
| PUT    | `/api/admin/mentores/{id}/acesso` | `{ ativo }`: desativa ou reativa o acesso do mentor ao portal e ao app |
| PUT    | `/api/admin/mentores/ordem` | A ordem da página Mentores (`{ ids }`; os que ficam de fora vão para o fim, na ordem de antes) |
| PUT, DELETE | `/api/admin/mentores/{id}/foto` | A foto (multipart: `tamanho240`, `tamanho640`, `focoX`, `focoY`) |
| PUT, DELETE | `/api/admin/mentores/{id}/capa` | A capa da página do mentor (multipart: `tamanho640`, `tamanho1280`, `tamanho1920`, `focoX`, `focoY`) |
| PUT    | `/api/admin/mentores/{id}/capa/foco` | Só o ponto de foco da capa (`{ x, y }`) |
| GET, POST, PUT, DELETE | `/api/admin/colecoes`, `/api/admin/colecoes/{id}` | As coleções |
| PUT, DELETE | `/api/admin/colecoes/{id}/fundo` | A imagem de fundo da faixa (multipart: `tamanho640`, `tamanho1280`, `tamanho1920`, `focoX`, `focoY`) |
| PUT    | `/api/admin/colecoes/{id}/fundo/foco` | Só o ponto de foco do fundo (`{ x, y }`) |
| GET, POST, PUT, DELETE | `/api/admin/temas`, `/api/admin/temas/{id}` | Os temas (`{ nome, nomeNaHome, dimensao }`; o GET traz também quantos conteúdos usam cada um e as dimensões do diagnóstico). Nome repetido dá 409; renomear troca o nome nos conteúdos e na home; apagar tira dos dois |
| GET, PUT | `/api/admin/vitrine` | A home do portal: destaque, frase, fileiras (`TOP10`, `AULAS`, `COLECAO:slug`, `TEMA:nome`, `MENTOR:id`, `FILEIRA:id`…; um tema ou mentor que não existe dá 422) e as personalizadas (`personalizadas`: `{ chave, nome, frase, numerada, conteudos }`; a chave é o id, ou `nova-N` para criar, com `FILEIRA:nova-N` na lista). As que saem da lista são apagadas |

#### Vídeos (Panda Video)

Os vídeos das aulas, os trailers e os clipes ficam na Panda Video, que guarda e toca (decisão do dono, 28/12/2026, V67). O Vimeo só toca o
que já estava lá, os conteúdos de demonstração, até alguém colar o link novo: um vídeo novo de lá é recusado.

**No cadastro,** um vídeo são três partes (`conteudos/videos/Video`): quem toca, o código dele lá e a chave (na Panda, a biblioteca,
`vz-…`). O painel cola um link e recebe um link de volta. `conteudos/videos/Panda` é a única classe do servidor que sabe como ela funciona:

- aceita o link do player, o código de incorporar inteiro, o endereço do arquivo (HLS), a página do vídeo no painel dela ou só o código;
- pergunta o título, a duração, a proporção e a imagem ao oEmbed dela, que é público: não há chave nossa para guardar;
- copia a imagem para a S3 (a da aula em 640 e 1.280 px, a do clipe em 480 e 1.080). A Panda só toca o vídeo.

**Na tela,** o player das aulas, os trailers e a página do player do app falam só com o contrato de `frontend/src/app/portal/video/tocador.ts`,
e quem o cumpre são `panda.ts` e `vimeo.ts` (e, por enquanto, `s3.ts`). Trocar de lugar outra vez é escrever mais uma peça dessas, com um nome em `Provedor` e uma
classe como a `Panda`. O que o player dela não conta, a peça descobre:

- **o vídeo que ela não abre** (apagado, ou num site fora dos domínios permitidos) não dá erro: no lugar dele toca um aviso de 6 segundos. A
  duração denuncia, e a pessoa lê o nosso aviso, com o caminho para o Suporte;
- **o som que o navegador não deixa** começar sem um toque: o vídeo volta sem som, do mesmo ponto, com o botão de ligar;
- **a internet que cai:** com uns 10 segundos sem ela, o player solta o vídeo, diz que ele está parado no zero e depois volta do começo, ou não
  volta. A peça guarda o ponto, pergunta pela rede a cada 3 segundos e monta o player de novo ali. Passados 25 segundos, a pessoa vê o aviso,
  que sai sozinho quando o vídeo volta;
- **as legendas,** nós desenhamos (`legenda-na-tela.ts`), porque as dela ficariam atrás dos controles. Aparecem no site quando o vídeo tem
  legenda lá. O app ainda não mostra.

**A página do player do app** (`frontend/public/player-do-app.html`) sai de `frontend/src/player-do-app/` com as mesmas peças do site. Mudou
alguma delas? `node scripts/player/gerar.mjs`: o `PaginaDoPlayerTest` reclama se a página ficou para trás. No iPhone, o som do vídeo só obedece a
um script que o app põe dentro do quadro da Panda (`app/src/ui/player-do-video.tsx`).

**O app 1.3.0 e os de antes só tocam o Vimeo.** O primeiro vídeo da Panda em produção espera a versão nova (1.4.0) nas lojas.

**Na conta da Panda,** que é do dono:

- **os domínios permitidos** (Segurança, Domínios): `app.liderancaadulta.com.br` e, para testar, `localhost`. Sem isso, qualquer site pode mostrar
  as aulas, e a trava dos exclusivos não fecha ([como configurar](https://help.pandavideo.com/pt-br/article/configurando-seu-dominio-na-panda-1qn064z/));
- **o perfil do player** sem pixel, sem botão nem formulário por cima do vídeo e sem "continuar de onde parou": disso cuidamos nós;
- **as qualidades** (Configurações, Qualidade e Upload), antes de subir o primeiro vídeo: 360p, 480p, 720p e 1080p. É a de 360p que salva quem
  assiste com internet fraca ([como configurar](https://help.pandavideo.com/pt-br/article/configurando-qualidade-de-videos-1kdz1dz/));
- **as legendas** se geram lá, com créditos: R$ 1 a cada 30 minutos de vídeo, por idioma
  ([como funciona](https://help.pandavideo.com/pt-br/article/panda-ia-legenda-automatica-18uac9t/));
- **o plano:** o menor, Bronze, já tem os domínios permitidos (R$ 97,90 por mês em 28/12/2026, com 200 GB guardados e 500 GB assistidos por mês,
  [planos](https://www.pandavideo.com/br/planos)). O vídeo de amostra gastou de 0,4 GB (480p) a 1,3 GB (1080p) por hora assistida;
- antes de ligar o anti-download ou a proteção contra gravação da tela, teste no site, no Android e no iPhone.

**Para testar sem a conta,** o vídeo de amostra dela, deitado, com 1min47 e legendas em português:
`https://player-vz-ded14ebd-85a.tv.pandavideo.com.br/embed/?v=3b101f05-84aa-4de0-9b64-71f1855388af`. Nunca em produção.

**Quando nenhum vídeo for mais do Vimeo,** saem juntos: `portal/video/vimeo.ts`, `conteudos/videos/Vimeo`, o `VIMEO` do `Provedor`, as colunas
antigas (`vimeo_id`, `vimeo_hash`, `trailer_vimeo` e `trailer_hash`, paradas desde a V67), os endereços dele em
`app/src/ui/player-do-video.tsx` e o nome dele na política de privacidade.

**O atalho dos primeiros clipes** (31/12/2026, V72). A Panda Video ainda não tinha vídeos em pé, e o app precisava de alguns clipes: seis
trechos das aulas do Alê, cortados em pé e com a fala escrita, ficam em MP4 na nossa S3, em `conteudos/clipes/{chave}.mp4`, ao lado da imagem
deles. É provisório (decisão do dono: a S3 é para imagens e materiais, e todo vídeo fica na Panda):

- o painel não tem botão para isso. Ele mostra, ordena e apaga esses clipes como os outros, e apagar leva o arquivo junto;
- `GET /api/public/player/clipe/{chave}` leva ao endereço assinado do arquivo, e quem toca é `portal/video/s3.ts`;
- um clipe da Panda e um da S3 passam na mesma fila: nada mudou no caminho dela.

Para tirar, depois que o último sair pelo painel (`select count(*) from conteudo_clipe where video_provedor = 'S3'` dá zero): apague
`portal/video/s3.ts` e o teste dele, a linha em `montar-tocador.ts`, o `'s3'` de `pagina.ts` e dos dois `catalogo.ts`, `Provedor.S3`, o caso
dele em `Video.link()`, `caminhoDoVideoDoClipe` e `PlayerDoAppController.clipe`; volte a regra do banco numa migração nova e rode
`node scripts/player/gerar.mjs`.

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

Quando alguém manda o link (`/c/{codigo}` ou, com o individual ligado, `/diagnostico`), o WhatsApp, o LinkedIn, o Telegram e o iMessage
mostram uma prévia com imagem: a curva da carreira com "Você está aqui?", a pergunta do
diagnóstico e, no link de uma empresa, a logo (ou o monograma) e as cores dela.

- **Por que o backend serve o HTML desses links:** quem monta a prévia não roda
  JavaScript, só lê as tags Open Graph do HTML. O `PreviaLinkController` devolve a casca do site
  (`index.csr.html`), trocando o título e as tags `og:*`, `twitter:*` e `description` pelos do link
  (convite com o nome da empresa e o endereço absoluto da imagem). As outras rotas do front seguem
  pelo `SpaWebConfig`.
- **A página inicial e a de privacidade** têm outra imagem, a `frontend/public/inicio/previa-1.jpg` (1200×630, com o título), escrita
  em `frontend/src/index.html`. Mudou o desenho, mude o nome do arquivo: o WhatsApp guarda a antiga pelo endereço.
- **A imagem** sai do template `templates/previa/link.html` pelo mesmo motor do PDF (Chrome local
  ou rota de screenshot do Gotenberg) e é convertida em JPEG (~80 KB; o WhatsApp não mostra
  imagens grandes). Fica em memória por versão: o endereço muda quando o nome, as cores ou a logo
  da empresa mudam (ou `PreviaLinkService.DESENHO`, quando o desenho muda), e o app busca a nova.
- **Testar localmente:** o `ng serve` (porta 4200) não passa por aqui. Gere o front
  (`npm --prefix frontend run build`), copie `frontend/dist/frontend/browser/*` para
  `backend/target/classes/static/`, reinicie o backend e abra `http://localhost:8080/c/demo`.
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
| `APP_URL_PUBLICA`  | o endereço do sistema (`https://app.liderancaadulta.com.br`): os links dos e-mails e dos certificados, o canonical, o sitemap e a imagem da prévia |
| `SITE_URL_PUBLICO` | o endereço do site (`https://liderancaadulta.com.br`), para onde vai quem procura a política aqui. Vazio, os dois são um só |
| `EMAIL_PROVEDOR`   | `log` (padrão) ou `resend`                    |
| `RESEND_API_KEY`   | chave da Resend, quando `EMAIL_PROVEDOR=resend` |
| `EMAIL_REMETENTE`  | padrão `Liderança Adulta <contato@liderancaadulta.com.br>`: a caixa existe, e a resposta de quem recebe chega nela |
| `RESEND_WEBHOOK_SECRET` | segredo do webhook do Resend (`whsec_…`): entrega, devolução e spam de cada e-mail |
| `EMAIL_RESPONDER_PARA` | para onde vão as respostas, quando não é para o próprio remetente (reply-to) |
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
| `PUSH_PROVEDOR`   | `log` (padrão, nada sai) ou `expo`: os avisos no celular do app. Ligue ao publicar o app |
| `EXPO_ACCESS_TOKEN` | token da Expo (expo.dev, Access tokens), só se a segurança extra do push estiver ligada no projeto da Expo |
| `PUSH_SILENCIO`   | `false` tira o silêncio das 21h às 8h (padrão `true`; use só para testar à noite) |
| `MENSAGENS_CHAVE` | **obrigatória**: 32 bytes em base64, a chave que cifra as conversas das Mensagens e do Suporte (sem ela a aplicação não sobe). Use uma diferente da local e guarde uma cópia fora do Railway: sem a chave, as conversas não abrem mais |
| `PAGAMENTOS_PROVEDOR` | quem vende as assinaturas no site: `asaas` (vazio, o padrão: ninguém ainda). `simulado` só em desenvolvimento, nunca no Railway |
| `ASAAS_CHAVE`     | a chave de API do Asaas ("O Asaas, que cobra no site"). Com ela, o servidor cuida das assinaturas feitas lá, mesmo que outro venda as novas |
| `PAGAMENTOS_SIMULADO` | **só em desenvolvimento**: `true` deixa o provedor de mentira ao lado de quem vende |
| `APPLE_COMPRAS_EMISSOR`, `APPLE_COMPRAS_CHAVE_ID`, `APPLE_COMPRAS_CHAVE` | a venda pela App Store, dentro do app ("A venda dentro do app") |
| `GOOGLE_COMPRAS_CONTA` | a venda pelo Google Play, dentro do app |
| `LOJAS_CHAVE_DOS_AVISOS` | o que confere os avisos das duas lojas |
| `MENSAGENS_EMAIL_ATIVO` | `true` liga o e-mail de quem ficou horas sem abrir uma mensagem (padrão `false`) |
| `APP_VERSAO_MINIMA`, `APP_VERSAO_RECOMENDADA` | as versões do app ("1.4.0"). Abaixo da mínima, ele só mostra "Atualize o aplicativo"; abaixo da recomendada, avisa uma vez por semana (padrão `1.0.0`: não chama ninguém). Ver "Aposentar uma versão", em `app/README.md` |
| `APP_AVISO`       | um recado curto que o app mostra ao abrir, como o de uma manutenção (vazio: nenhum) |
| `RAILWAY_DEPLOYMENT_OVERLAP_SECONDS`, `RAILWAY_DEPLOYMENT_DRAINING_SECONDS` | `10` e `30`: numa publicação, a versão antiga termina o que começou e as linhas ao vivo passam para a nova |

**Uma publicação encerra as sessões do painel.** Quem atende no Suporte entra e volta a atender; a fila e as conversas
ficam como estavam, e o portal e o app não perdem a sessão. Prefira publicar fora do horário de atendimento. A aplicação roda numa
instância só: quem está na tela, quem atende e as linhas ao vivo ficam na memória dela.

### O domínio liderancaadulta.com.br

Registrado no Registro.br e com o DNS no Cloudflare (plano grátis): o DNS do Registro.br não consegue apontar um endereço sem "www" para
o Railway. O site e as caixas de e-mail ficam na Turbo Cloud; o sistema, no Railway ("Os dois endereços", em "Site público").

| Registro no Cloudflare | Para quê |
|------------------------|----------|
| A `@` e CNAME `www` | o site, na Turbo Cloud. O `www.` só leva ao endereço oficial |
| CNAME `app` | o sistema: o destino que o Railway dá ao endereço |
| TXT `_railway-verify.app` | prova ao Railway que o domínio é nosso: sem ele, o `app.` responde 404 |
| TXT `_railway-verify` e `_railway-verify.www` | o mesmo, para o `@` e o `www`: só servem se a hospedagem cair e o site voltar ao Railway |
| A `mail` e MX `@` | as caixas de e-mail, na Turbo Cloud |
| A `autoconfig` e SRV `_autodiscover._tcp` | configuram sozinhos o Thunderbird e o Outlook |
| TXT `@` (SPF) e TXT `default._domainkey` (DKIM) | dizem que a Turbo Cloud pode enviar pelo domínio |
| CNAME `send` e `rsend` e TXT `resend._domainkey` (DKIM) | dizem que a Resend pode: são os e-mails do sistema |
| TXT `_dmarc` (`p=reject`) | manda recusar quem escreve em nome do domínio sem ser uma das duas. Um serviço novo de envio entra antes nos registros acima, ou os e-mails dele não chegam |

**A nuvem de todos fica cinza ("DNS only").** Laranja, o tráfego passaria por dentro do Cloudflare, e o servidor poderia receber o IP dele
no lugar do IP de quem acessa, que é o do limite de tentativas de senha e o do registro de acesso. A política de privacidade também teria
de citar o Cloudflare.

**O certificado do site** é emitido e renovado pela Turbo Cloud (AutoSSL) para `@`, `www` e `mail`, e só depois de o DNS apontar para ela.
O site e o sistema mandam o navegador abrir o domínio inteiro só com https (`includeSubDomains`): um nome novo sem certificado não abre, e
não há como a pessoa seguir assim mesmo. É por isso que não existem `webmail.` nem `autodiscover.`.

**As caixas de e-mail** se criam no cPanel, em Contas de e-mail (hoje, só a `contato@`, com o limite de 1 GB do plano). Para ler:
`https://mail.liderancaadulta.com.br` no navegador ou, no celular, IMAP (porta 993) e SMTP (porta 465) no servidor
`mail.liderancaadulta.com.br`.

**O que falta:**

1. terminar o DNSSEC, que impede alguém de desviar o domínio para outro servidor. No Cloudflare ele está ligado; falta colar o registro DS
   no Registro.br (o domínio, "Alterar servidores DNS", "+ DNSSEC"): key tag `2371` e digest
   `A7BB56FC1FC5A12C48A685023CA5E80B2C116B6B2FED8FF9FB1CAC623CC4C2AF` (algoritmo 13, digest do tipo 2). Sem ele, o endereço abre do mesmo
   jeito. **Com ele, tire o DS antes de trocar os servidores DNS do domínio:** senão o endereço para de abrir;
2. quando houver a conta da Panda Video, pôr o `app.liderancaadulta.com.br` nos domínios permitidos dela: o site e o app tocam os vídeos por ele.

O endereço do Railway **continua respondendo, sem redirecionar**: as versões 1.0.0 e 1.1.0 do app chamam `/api/**` e
`player-do-app.html` nele, os avisos da Resend chegam por ele, e o QR Code dos primeiros certificados aponta para ele. O canonical diz ao
Google qual é o oficial.

O Railway só libera SMTP no plano Pro, por isso o e-mail usa a API HTTP da Resend.

O `liderancaadulta.com.br` está verificado na Resend (região São Paulo), sem rastreio de abertura nem de clique. No plano gratuito, a cota
é de 100 e-mails por dia e 3.000 por mês. O `terasoftware.com.br`, que era o domínio do remetente até 26/12/2026, continua cadastrado lá.
