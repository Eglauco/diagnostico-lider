# Diagnóstico do Líder

O Portal do Líder (as aulas, a comunidade, as conversas e o Suporte), no site e em app, e o diagnóstico de carreira que cada
empresa manda por link aos líderes dela (questionário → resultado na tela + PDF por e-mail).
O site abre com a página da marca, a Liderança Adulta.
Visão geral, estrutura, API e deploy: ver `README.md`. Regras do Angular: `frontend/CLAUDE.md`.

## Regras do projeto

- **UI/UX é a prioridade máxima.** A maioria dos líderes responde pelo celular: desenhe para
  375px primeiro (alvos de toque ≥ 48px, teclado certo por campo, safe area, `100dvh`) e teste
  no navegador em viewport mobile antes de dar por pronto.
- **Versões sempre as mais recentes** (Java, Spring Boot, Angular, libs), desde que rodem no
  Railway (deploy via Dockerfile: confira se a imagem base existe).
- Textos da interface em português do Brasil, segunda pessoa ("você"), verbos claros.
- A loja de créditos se chama **Loja** (nunca "Store") e o que o líder faz nela é um **pedido**: "Usar 600 créditos",
  "Confirmar pedido", "créditos usados". Nunca "troca" (parece devolução) nem "compra" (os créditos não são
  dinheiro). Decisões do dono de 18/12/2026; no código, o pacote e os nomes internos seguem `loja` e `troca`.
- **O diagnóstico individual está desligado** (decisão do dono, 30/12/2026, "por enquanto"): quem não responde por uma empresa
  cria a conta direto, `/diagnostico` leva ao portal, e o site, o portal, o app e as lojas não falam dele. O das empresas não muda
  em nada: é feito pelo link de cada uma, no navegador, fora do app. A chave está em três lugares, que mudam juntos (o
  `TextosIguaisTest` compara): `app.diagnostico-individual`, no `application.yml`; `DIAGNOSTICO_INDIVIDUAL`, em
  `frontend/src/app/compartilhado/nomes.ts`; e `DIAGNOSTICO_NO_APP`, em `app/src/dominio/diagnostico.ts`. Um texto novo que fale dele
  fica atrás dela, e uma tela nova se confere com uma conta que nunca o respondeu. Nada foi apagado do banco. Como ligar de novo:
  "O diagnóstico individual está desligado" no `README.md`.
- Contagens de líderes, diagnósticos, respostas e pessoas com ponto de milhar ("10.000"): na tela,
  o pipe `number` ou `numero()` de `frontend/src/app/compartilhado/formatos.ts`; no backend,
  `Numeros.milhar()` e, nos templates, `#numbers.formatInteger(n, 1, 'POINT')`.
- **Todo arquivo fica na S3, nunca no banco** (decisão do dono, 16/12/2026). Imagens (capas, fotos, logomarcas,
  fundos, perfis, as imagens dos itens da Loja) e materiais das aulas vão para o bucket pelo `Armazenamento`
  (`backend/.../arquivos/`); o banco guarda só a chave ou a versão do arquivo. Nada de bytes, base64 ou
  `data:` no banco, nada de imagem servida de fora (Unsplash, Pexels, a de quem guarda os vídeos) e nada de gravar no disco
  do servidor. A exceção são os vídeos: as aulas, os trailers e os clipes ficam na Panda Video, que os guarda e toca (decisão do dono,
  28/12/2026; ver "Vídeos").

## Identidade visual

- Cores (tokens em `frontend/src/styles.css`): abeto `#0F2B26` (tinta), névoa `#EDF2EF` (fundo),
  brasa `#FF5B37` reservada à curva da carreira. Faixas: travada `#C2364B`, platô `#A86A00`,
  ascensão `#1F8A5B`.
- Tipografia: Bricolage Grotesque (títulos, classe `display`) e Instrument Sans (texto).
- **A logomarca** (26/12/2026): o L sobre o A forma a cadeira de quem lidera. O L é o encosto e o assento; o A, de Adulta, é o que
  sustenta, e leva a luz. O desenho existe num lugar só, `scripts/marca/desenho.mjs`, e `node scripts/marca/gerar.mjs` refaz tudo o que
  sai dele (o site, o app, os PDFs, os e-mails, os ícones): nunca mude à mão um arquivo gerado. As medidas e a lista: "A logomarca" no
  `README.md`.
- **A marca assina solta; um produto dela leva o ícone.** Solta é o símbolo com "Liderança Adulta" (`app-marca-da-lideranca`; no app,
  `Marca`). "Diagnóstico do Líder" leva o quadrado com o símbolo dentro (`app-icone-da-marca`). Um conteúdo original leva só o símbolo.
- **As cores dela:** no claro, abeto com o A em cobre `#C37022`; no escuro, névoa com o A em luz `#F2A65A` (`--marca-luz`). Uma cor só
  sobre uma foto e em tudo o que tem as cores de uma empresa cliente: ali, quem aparece é ela. A brasa nunca entra na marca.
- **O dourado é do plano pago** (`--pl-ouro` no portal, `cor.plano` no app): o selo, o cadeado e os botões que levam a ele, e mais nada.
- **O tamanho dela:** o símbolo sozinho em 16, 24 ou 32 px, ou de 40 para cima; o ícone em múltiplos de 16; com o nome, 40 px no mínimo.
  Fora disso, as bordas saem borradas.
- A curva da carreira é a assinatura visual do diagnóstico e do progresso, não a logomarca. A mesma função existe em
  `frontend/src/app/compartilhado/curva-carreira.ts`, `backend/.../relatorio/CurvaCarreira.java`, no app em `app/src/ui/marca.tsx` e no
  sombreador da página inicial (`frontend/src/app/inicio/comece/tela-da-curva.ts`): mude todas juntas.
- A regra do WhatsApp (DDD, 9 do celular, tamanho e mensagens) também é dupla:
  `frontend/src/app/compartilhado/entrada-telefone.ts`, `backend/.../compartilhado/Telefones.java` e `app/src/dominio/telefone.ts`.
- A regra do e-mail (o que falta: @, domínio, final `.com.br`) também: `frontend/src/app/compartilhado/email.ts`,
  `backend/.../compartilhado/Emails.java` e `app/src/dominio/email.ts`.
- As contas da semana da Minha jornada (o tempo de estudo de cada dia e de cada semana e o "1 h 20 min") também:
  `frontend/src/app/portal/jornada/contas-da-jornada.ts`, `app/src/dominio/contas-da-jornada.ts` e `backend/.../portal/SemanasDoLider.java`
  (com `tempo()` em `ProdutoresDeAvisos.java`), porque o sino e o e-mail "Sua semana"
  saem do servidor e precisam dizer o mesmo que a tela. A meta da semana saiu em 15/12/2026.
- Os feriados (o resumo da semana não sai neles, e o dia pronto de um combinado também não cai neles) também: `feriado()` em
  `frontend/src/app/compartilhado/feriados.ts`, em `app/src/dominio/feriados.ts` e em `backend/.../portal/DiaDoResumo.java`.
- As larguras da foto do Meu perfil (128 e 480 px, JPEG) também: `LARGURAS_DA_FOTO` em
  `frontend/src/app/portal/perfil/preparar-foto.ts`, em `app/src/dominio/foto-do-perfil.ts` e em `backend/.../portal/PerfilDoPortal.java`, porque o
  navegador recorta e reduz a foto e o servidor recusa qualquer outra largura.
- As larguras das fotos dos itens da Loja (480 e 1.200 px, JPEG 4:3) também: `LARGURAS_DA_FOTO_DA_LOJA` em
  `frontend/src/app/admin/loja/fotos-do-item.ts` e `LARGURAS` em `backend/.../loja/ArquivosDaLoja.java`, pelo mesmo motivo
  (e em `scripts/fotos-da-loja/gerar.mjs`, que gera as fotos iniciais dos itens a partir dos desenhos).
- Os conteúdos que um post da comunidade pode citar (publicados, sem os em breve, com aulas) também: `conteudos` em
  `frontend/src/app/portal/comunidade/comunidade-do-portal.ts`, `app/src/dominio/comunidade.ts` e `buscar()` em `backend/.../conteudos/CatalogoService.java`
  (a busca do "Sobre qual conteúdo" do Escrever), com `citavel()` no mesmo arquivo (o servidor confere ao publicar).
- O portal com poucos conteúdos também: o "Top 10" só existe com mais de 10 no ar (`temTop10`; até lá, "Em alta"), e a página de uma
  categoria só ganha fileiras com 8 (`PARA_TER_FILEIRAS`). E o nome comprido com dois-pontos vai em duas partes (`nomeEmPartes`): a primeira
  por cima das fotos, o complemento embaixo; numa lista ou num aviso, onde cabe pouco, só a primeira (no servidor, `NomeDeConteudo.curto`).
  No site, `portal/catalogo.ts` e `paginas/vitrine-pagina.ts`; no app, `dominio/catalogo.ts` e `app/categoria/[id].tsx`. No cartaz, uma
  palavra nunca quebra: a largura de cada letra, medida na fonte de cada um, está em `portal/capa/nome-da-capa.ts` e em
  `app/src/ui/cartaz.tsx`.
- **Cada conteúdo tem quatro imagens, uma para cada lugar** (decisão do dono, 30/12/2026): o cartão (1920 × 1080), o pôster (1000 × 1400), o
  destaque no computador (2560 × 1080) e o destaque no celular (1080 × 1350), cada uma enviada no painel no tamanho exato e guardada na S3.
  Uma tela nova pede a do lugar dela (`imagemDe`, no `catalogo.ts` do site e no do app) e não corta a de outro: o corte só existe enquanto
  falta uma. As medidas, as larguras guardadas e as áreas (o rosto, o texto, os selos e o que some) estão em
  `frontend/src/app/admin/conteudos/imagens-do-conteudo.ts` e em `backend/.../conteudos/LugarDaImagem.java`. As proporções se repetem em
  `portal-capa.css`, `portal-fileira.css` e `portal-destaque.css`, no site, e em `medidas.ts` e `destaque.tsx` (com `LIVRE_NO_ALTO`), em
  `app/src/ui/` (o `ImagensDoConteudoTest` compara). Mudou o desenho de um cartão ou do destaque? Meça as áreas de novo e refaça o guia do
  designer (`node marca/imagens-dos-conteudos/gerador/gerar.mjs`, fora do Git).
- **Uma aula nunca aparece solta** (decisão do dono, 29/12/2026): numa fileira, só dentro do conteúdo dela e na ordem, como os episódios de
  uma série. As fileiras "As aulas de cada conteúdo" (`AULAS` no painel e em `VitrineAdminService`) seguem as mesmas regras em
  `frontend/src/app/portal/aulas-na-ordem.ts` e em `app/src/dominio/aulas-na-ordem.ts` (o `AulasNaOrdemTest` compara): quais conteúdos, em
  que ordem, onde a fileira abre, o que se lê e se ouve em cada aula e onde fica o convite do plano.
- **Cada aula conta sozinha** (decisão do dono, 29/12/2026): vista com 90% dela, em qualquer ordem, e o conteúdo só fica concluído, e só dá
  certificado, com todas. As regras (o que foi visto, o que falta, para onde ir no fim de uma aula e de uma avaliação, a soma de dois
  aparelhos) são as mesmas em `frontend/src/app/portal/aulas-vistas.ts`, que o painel também usa, em `app/src/dominio/aulas-vistas.ts` e
  em `backend/.../portal/{AulasVistas,MudancasDoEstado}.java` (o `AulasVistasTest` compara). Uma tela nova que grava o progresso, ou que
  abre um conteúdo sem dizer a aula, espera o estado da conta chegar: sem isso, grava a aula 1 por cima de onde a pessoa parou.
- As cores das iniciais (8 tons e a conta sobre o texto) também: `CORES` e `corDe()` em
  `frontend/src/app/portal/ranking/dados-do-ranking.ts`, `CORES` em `app/src/dominio/iniciais.ts` e `CORES` e `cor()` em `backend/.../comunidade/RegrasDaComunidade.java`
  (a comunidade manda a cor de cada líder, calculada sobre o código do perfil).
- O crédito da Loja (10 pontos do ranking = 1 crédito) também: `PONTOS_POR_CREDITO` em `backend/.../portal/ContasDosPontos.java` e o
  texto "Cada 10 pontos viram 1 crédito" no "Como funciona" do ranking e na Loja, no site e no app (o saldo fica só na Loja
  desde 20/12/2026).
- Os encontros ao vivo da Loja também (as datas, os prazos, a situação da vaga e "as vagas acabaram enquanto você confirmava"):
  `frontend/src/app/portal/loja/{encontros,cartao-do-encontro,troca-dialogo}.ts`, `app/src/dominio/{encontros,loja}.ts` e
  `backend/.../loja/{RegrasDaLoja,EncontrosDaLoja}.java` (o painel repete os prazos em `admin/loja/encontros-api.ts`). As perguntas de "Como a
  Loja funciona", no site e no app; e o que um encontro novo já traz escrito, em `PADRAO_DO_ENCONTRO` (`admin/loja/itens-api.ts`) e na V66.
- Os planos também: as datas, a palavra do selo e a próxima cobrança em `frontend/src/app/compartilhado/planos.ts`, em
  `app/src/dominio/planos.ts` e em `FrasesDosPlanos.java`; as contas da tela do Premium (quantos conteúdos, horas, materiais e o que o
  diagnóstico pediu) em `portal/planos/o-que-abre.ts` e em `app/src/dominio/o-que-abre.ts`; e os textos dela, iguais nos dois ("portal
  inteiro" vira "app inteiro"), em `portal/planos/{planos-pagina,vantagens-do-plano,por-dentro-do-plano}` e em `app/src/app/planos.tsx`, com
  `app/src/ui/planos/`.
- O CNPJ: `frontend/src/app/privacidade/responsavel.ts` e `app/src/ui/paginas-da-marca.ts` (o `TextosIguaisTest` compara).
- As mudanças do estado do líder (Minha lista, avaliações, onde parou; cada aparelho manda só o que mudou) também:
  `frontend/src/app/portal/mudancas-do-estado.ts`, `app/src/dominio/mudancas-do-estado.ts` e
  `backend/.../portal/MudancasDoEstado.java`. Um campo novo no estado entra nas listas ou nos mapas dos três.
- Os motivos de uma denúncia da comunidade e das Mensagens (ids, nomes, prazo da revisão, os graves que escondem de todos na
  hora e o "só para perfis"), com os telefones de ajuda, também: `MOTIVOS` em `frontend/src/app/portal/comunidade/motivos-da-denuncia.ts`, `MOTIVOS` em
  `app/src/dominio/comunidade.ts` e `MotivoDaDenuncia` em `backend/.../comunidade/MotivoDaDenuncia.java` (e o check `motivo` de
  `comunidade_denuncia` e de `conta_suspensa`). A explicação de uma decisão (300 caracteres): `RegrasDaComunidade` e
  `frontend/src/app/admin/comunidade/cartao-de-denuncia.ts`.
- A versão dos Termos de uso e a frase da caixa também: `frontend/src/app/compartilhado/termos.ts`, `app/src/dominio/termos.ts` e
  `backend/.../portal/TermosDeUso.java`. As regras da comunidade (as 4, o que não pode e as consequências):
  `frontend/src/app/compartilhado/regras-da-comunidade.ts` e `RegrasDaComunidade.java`, de onde o app lê. O `TextosIguaisTest` compara.
- O que o certificado diz que é ("Curso livre…", e o de demonstração): `frontend/src/app/certificado/certificado-publico.ts` e
  `certificado.html`, no servidor. O que não vale pontos no ranking: `NAO_VALE` em `app/src/dominio/ranking.ts` e em
  `frontend/src/app/portal/ranking/dados-do-ranking.ts`.
- O limite de 300 caracteres da Pergunta de segunda e da pergunta para começar de cada conteúdo também:
  `LIMITE_DA_PERGUNTA_DE_SEGUNDA` em `frontend/src/app/admin/comunidade/dados-do-painel-da-comunidade.ts` e `TEXTO` em
  `backend/.../comunidade/PerguntasDeSegunda.java`; `LIMITE_DA_PERGUNTA_PARA_COMECAR` em
  `frontend/src/app/admin/conteudos/conteudos-api.ts` e `PERGUNTA_PARA_COMECAR` em `backend/.../conteudos/ConteudoAdminService.java`
  (e as colunas `varchar(300)` da V39).
- As perguntas das aulas também: o limite de 600 caracteres e quem vê o nome (Ninguém, Só o mentor, Todos na aula), com as frases, em
  `frontend/src/app/portal/comunidade/{perguntas-do-portal,quem-ve-o-nome}.ts`, em `app/src/dominio/perguntas.ts` e em
  `backend/.../comunidade/{RegrasDaComunidade,QuemVeONome}.java`. O destino "À equipe" (`DestinoDaPergunta`) ficou só nas perguntas de
  antes do Suporte. A fila de quem responde (o mentor no portal e a equipe no painel) usa os mesmos tipos:
  `frontend/src/app/compartilhado/fila-de-perguntas.ts`.
- Os limites, as reações e as contas dos dias das Mensagens entre líderes também:
  `frontend/src/app/portal/mensagens/regras-das-mensagens.ts`, `app/src/dominio/mensagens.ts` e
  `backend/.../mensagens/RegrasDasMensagens.java`. Os prazos da pausa das mensagens (7, 30, sem-prazo) e quem pode começar uma
  conversa também: `frontend/src/app/admin/comunidade/dados-do-painel-da-comunidade.ts`, `PausaDasMensagens` e `ChavesGerais` no
  servidor (e os checks da V57).
- O que as Mensagens dizem de cada mensagem fora da conversa (o resumo na lista, na citação e na busca) também: `resumoPara()` de
  `CartoesDeMensagem`, e `resumoDe` em `frontend/src/app/portal/mensagens/mesa-da-conversa.ts` e em `app/src/dominio/mensagens.ts`.
  E mais: o destaque do que a busca achou (`texto-achado.ts`, em `frontend/src/app/portal/` e em `app/src/dominio/`), as 30 mais
  novas de cada busca (`ACHADAS`, nos arquivos de regras dos três), as 25 mensagens que vêm antes da procurada (`COM_AS_DE_ANTES`,
  em `mensagens-do-portal.ts` e em `app/src/api/mensagens.ts`), "módulo 2, aula 1" (`qualAula`) e o nome no meio de uma frase
  (`noMeioDaFrase`), os dois no `catalogo.ts` do site e do app (o segundo também em `LideresDaComunidade.java`).
- A janela de "Compartilhar" também: até 5 conversas por vez (`PESSOAS_POR_VEZ`) e os nomes embaixo dos rostos e nas frases
  (`nomesCurtos`, `juntarNomes`, `comPonto`) em `frontend/src/app/portal/mensagens/regras-das-mensagens.ts` e em
  `app/src/dominio/mensagens.ts`; a frase e o link que vão para outros apps em `frontend/src/app/portal/compartilhar/para-fora.ts` e em
  `compartilharFora()` de `app/src/ui/compartilhar.ts`. Os textos de `janela-de-compartilhar` e de `folha-de-compartilhar.tsx` são os
  mesmos (só o app diz "toque").
- As regras do Suporte também. As do líder (limites, nota baixa até 6, quando falta resolver, o que acende a barra em `CHAMAM`, a fila na
  curva): `frontend/src/app/portal/suporte/{regras-do-suporte,fila-na-curva}.ts`, `app/src/dominio/suporte.ts` e
  `app/src/ui/suporte/fila-na-curva.tsx`; o caminho de cada mensagem até sair (enviando, esperando, falhou), em `suporte-do-portal.ts` e em
  `app/src/api/suporte.ts`. As do painel: `LIMITES` em `frontend/src/app/admin/suporte/dados-do-suporte.ts`, `contas-do-suporte.ts`, os
  campos dos Ajustes e `frontend/src/app/admin/acesso/suporte-do-usuario.ts`. No servidor: `RegrasDoSuporte`, `FrasesDoSuporte`,
  `PainelDosAjustes` e `Avaliacao.faltouResolver`.
- As imagens do Suporte (2.000 px, 5 MB): `frontend/src/app/compartilhado/reduzir-imagem.ts`, `app/src/ui/suporte/escolher-imagem.ts` e
  `ImagensDoSuporte`. Os desenhos dos assuntos: `frontend/src/app/compartilhado/assuntos-do-suporte.ts`,
  `app/src/ui/suporte/icones-dos-assuntos.tsx` e `PainelDosAjustes.ICONES` (o `DesenhosDosAssuntosTest` compara). O desenho `plano` também
  diz quem vê o assunto: `AssuntosDoSuporte.doLider` e, no app, `FORA_DO_APP` (`app/src/api/suporte.ts`), que também esconde o da Loja.
- A hora numa frase do Suporte ("às 9h", "à 1h", "à meia-noite", presa ao "às" por um espaço que não quebra a linha) sai do servidor em
  Brasília (`HorarioDoSuporte`, `FrasesDoSuporte`), e o portal e o app a passam para o relógio de quem lê (as funções `…Daqui` de
  `regras-do-suporte.ts` e de `app/src/dominio/suporte.ts`). No painel: `horas-e-minutos.ts` e `contas-do-suporte.ts`. Mudou o jeito de
  escrever a hora, mude nos quatro.

## Site público (página inicial e privacidade)

Desde 24/12/2026. Como funciona: "Site público" no `README.md`.

- **São dois endereços** (decisão do dono, 26/12/2026): o site (a página inicial, a política, os Termos e o Suporte) fica na Turbo Cloud, em
  `liderancaadulta.com.br`, com as caixas de e-mail; o sistema (portal, diagnóstico, painel e API), no Railway, em
  `app.liderancaadulta.com.br`. **O `git push` não publica o site:** é `node scripts/site/montar.mjs` e o envio do pacote. Mudou uma
  página do site, publique lá também.
- **Um link do site para o sistema, ou do sistema para o site, é `[href]` com `SISTEMA` ou `SITE`** (`compartilhado/enderecos.ts`),
  nunca `routerLink`: a rota só existe de um lado, e o `ng serve` não mostra o erro, porque nele os dois são um só.

- **Os nomes** (decisões do dono, 24/12/2026): a marca é "Liderança Adulta", definitiva; o domínio é `liderancaadulta.com.br`, sem "www", e o
  contato, `contato@liderancaadulta.com.br`. O "Portal do Líder" ainda vai mudar de nome: nas páginas públicas, use `PORTAL` de
  `frontend/src/app/compartilhado/nomes.ts`. Alê Prates é "o Alê".
- **O DNS do domínio fica no Cloudflare, sempre com a nuvem cinza ("DNS only"):** laranja, o servidor poderia ver o IP do Cloudflare no
  lugar do IP de quem acessa (o do limite de senhas e do registro de acesso). Ver "O domínio" no `README.md`.
- **"Criança" é um comportamento, nunca uma pessoa nem uma geração.** Nenhum texto chama alguém de criança ou de infantil, nem mostra
  grosseria como exemplo, nem promete resultado.
- **Número só com a fonte aberta ao lado.** Nada inventado: sem depoimento, sem mentor de demonstração passando por real, sem nome de
  cliente que não autorizou.
- A estratégia da marca (o documento do cliente, `reports/` e `research_notes/`) nunca vai para o Git, nem em comentário: o repositório
  é público.
- **Uma rota nova do sistema** entra em `app.routes.ts` e em `SpaWebConfig.ROTAS_DO_SITE` (um teste confere). Sem a segunda, o endereço
  responde 404 em produção, e o `ng serve` não mostra isso. Se for uma primeira parte de endereço nova, publique o site de novo: é ele
  que leva ao sistema quem a abre sem o "app.". **Uma página nova do site** entra também em `app.routes.site.ts`, em
  `app.routes.server.ts` e `app.routes.server.site.ts`, em `PaginasPublicasController` e em `PAGINAS` de `scripts/site/montar.mjs`.
- **A política de privacidade diz o que o sistema faz.** Mudou um prazo, um fornecedor, um cookie ou quem vê um dado? Mude a página na
  mesma entrega: a tabela do `README.md` diz onde está cada um. Os Termos de uso também: o portal e o app abrem a página do site, então os
  dois vão ao ar na mesma hora. O horário do Suporte também está escrito na página inicial.
- **Uma página que sai pronta do build** não usa `window`, `document` nem `localStorage` ao nascer (use `afterNextRender`), e todo
  `@defer` leva `hydrate`. O `ng serve` não mostra esse erro: confira com o build servido pelo backend.
- As páginas abertas têm a classe `pagina-aberta` (o contorno do foco em abeto, que se vê no claro). O `data-escuro` de uma parte escura
  devolve o de brasa e muda a cor do cabeçalho. A classe `palco` é global: não a use nelas.
- A lista de letras está por extenso em quatro lugares de `styles.css` (`--font-sans`, `--font-display`, `body` e `display`), de
  propósito, e a dos títulos largos, em `inicio/inicio-pagina.ts`: mudam juntos.
- **A página inicial é um filme que anda com a rolagem** (`frontend/src/app/inicio/`, com o motor em `motor/`; "Página inicial" no
  `README.md`). Uma cena nasce parada e completa no HTML: é o que sai do build e o que vê quem pede menos movimento. A classe `anda`
  liga o movimento. Com rede lenta ou sem WebGL, ficam as fotos no lugar dos filmes e do 3D.
- O que anda com a rolagem passa por `Rolagem`. O valor de cada quadro vai por `escritor()` só para quem o usa, com
  `@property … inherits: false`: numa variável da raiz da cena, cada quadro recalcula o estilo de tudo e o celular engasga. O que se
  mexe sozinho usa `Ciclo`, que para fora da tela.
- As partes de baixo nascem sem cálculo (a classe `depois`, com `content-visibility`): ali, nada mede um elemento antes de a pessoa
  chegar, e um `IntersectionObserver` olha a própria `.cena`, não algo de dentro dela.
- **Numa cena, o texto e os botões ficam sempre na página,** só com a opacidade em zero (e sem receber toque): `visibility: hidden` ou
  `content-visibility` na cena esconde tudo do leitor de tela. O botão que só aparece num ponto da cena leva `[appApareceEm]`.
- Nas cenas, quem manda é a posição da tela, não só a largura: deitada (a partir de 700 px) é a composição do computador; em pé, a do
  celular. Na deitada, todo limite de tamanho é `calc(N * var(--u))`, para a tela grande mostrar o mesmo desenho. As partes de texto
  mudam em `lg` (1.024 px).
- Uma imagem entra por `import … with { loader: 'file' }`, com a versão deitada e a em pé.
- **O som nasce desligado** e nada dele é baixado antes de a pessoa ligar, no cabeçalho. O que toca em cada ponto está em `ROTEIRO`
  (`som/trilha.ts`): mudou o tempo de uma cena, confira ali. Sem voz.
- A altura das cenas depende da tela. Quem gira o celular continua no mesmo ponto (`motor/mesmo-lugar.ts`): uma parte nova que ocupa mais
  de uma tela é uma `.cena`.
- **As fotos do Alê são de verdade:** só corte, cor, luz e fundo. Nunca uma imagem, um vídeo ou a voz dele feitos por IA, nem o rosto de
  alguém da plateia.
- Uma mudança ali se confere em 360, 390, 800, 1.366 e 2.560 px e no celular deitado (844 x 390), só com o teclado, com "menos
  movimento" ligado e com o processador 4 vezes mais lento (na aba Performance do Chrome).

## Contas de teste, Termos e moderação

O que as lojas e a lei pedem (V64, 26/12/2026). Como funciona: "Termos de uso", "A conta dos revisores das lojas", "Contas de teste" e
"Denúncias, bloqueio e suspensão" no `README.md`.

- **Uma conta de teste** (`portal_conta.teste`: a dos revisores das lojas e a demonstração, ".example") tem as mesmas telas e as mesmas
  regras de qualquer outra, e o que ela faz fica em separado: a comunidade dela é `'teste'`, e a dos líderes, `'aberta'`. **Uma consulta
  nova que conta, soma ou lista líderes deixa as de teste de fora,** ou segue o lado que o painel está vendo (`MundoDoPainel.teste()`). Uma
  fila em que alguém espera mostra os dois lados, com a etiqueta "Teste". Nenhum e-mail sai para elas.
- **Nada pode saber que é um revisor.** Uma tela, um botão ou um texto só para ele, ou algo que liga depois da aprovação, pode custar a
  conta de desenvolvedor. No app e no site, a etiqueta é "Conta de demonstração"; "Teste" só existe no painel.
- **A conta dos revisores é uma só, completa** (decisão do dono, 26/12/2026): a de um líder que também é mentor. O servidor a refaz
  (`revisores/`), nunca à mão nem por SQL. Um recurso novo do app entra também em `demonstracao.json`, para o revisor ver a tela
  preenchida, e uma tela só de um papel precisa abrir para ela.
- **Nada do que outra pessoa vê sai antes do aceite dos Termos:** o que publica ou conversa passa por `EntradaNaComunidade` ou por
  `EntradaNasMensagens`, que conferem. Quem não aceitou ainda chega aos certificados, ao Suporte, à exclusão da conta e à saída.
- **Quem perde algo sabe o motivo.** A equipe decidiu tirar do ar, pausar ou suspender: a pessoa recebe a regra, o que aconteceu e como
  contestar. Quem denunciou recebe a decisão. Ninguém fica sabendo quem denunciou nem quem bloqueou, nem no painel. (Antes da decisão, nas
  Mensagens, vale a frase neutra de "Ninguém descobre a recusa".)
- **O app só mostra o que já funciona:** nada de "em breve", "beta" ou "teste", nem o nome do outro sistema. Com `LOJA_NO_APP` em `false`
  (`app/src/dominio/loja.ts` e `AssuntoDoPush.java`, iguais), a Loja some do app inteira, e o endereço de
  entrega sai das declarações de dados das duas lojas. Os dois estados precisam funcionar.

## Plano gratuito e plano pago

Decisões do dono de 27/12/2026 (V65). Como funciona e como ligar quem cobra: "Planos e assinaturas" no `README.md`.

- **A trava é do conteúdo inteiro,** nunca de uma aula. Sem o plano, a pessoa entra na tela dele e vê tudo (o trailer, as aulas, os nomes
  dos materiais, a avaliação), e não abre nada. Quem já tinha começado termina de graça.
- **O plano se vende com desejo, nunca com uma trava seca.** Nada de "erro", "bloqueado", "acesso negado" nem vermelho.
- **Todo "Desbloquear" leva a uma tela só,** que fala de tudo o que o Premium abre, nunca de um conteúdo: `planos.tela()` no site,
  `mostrarPlano()` no app. O conteúdo tocado aparece só como "inclusive X". Não crie outra janela de venda.
- **Só a verdade:** os números saem do catálogo, o preço fica ao lado do botão, e nada de depoimento, contagem regressiva ou "por dia".
- **Quem tranca é o servidor,** e quem decide é um lugar só: `AcessoAosExclusivos`. O catálogo não entrega o vídeo, o link do material nem as
  perguntas, e só pergunta ao mentor quem assiste. O que leva alguém a um conteúdo (um aviso, um e-mail, uma fileira) consulta antes
  `assiste(pessoa, slug)`.
- **Assinar não dá pontos nem créditos, e o crédito da Loja não abre conteúdo pago.** Os créditos não têm custo: são só engajamento.
- **O nome, o preço e o que é exclusivo são dados,** mudados em `/administrador/planos`. Um preço nunca muda: um novo é outra linha.
- **Quem cobra é uma peça à parte** (`pagamentos/`): fora dela, nenhuma classe, tabela ou tela sabe quem é. Perguntar ao provedor é a
  verdade; um aviso dele é só um "olhe de novo". Uma classe nova passa no `ContratoDoProvedor` (ou no `ContratoDaLoja`).
- **Nenhum pagamento fica sem valer nem voltar** (`Assinatura`, `AcompanhamentoDasAssinaturas`): o que cai depois do fim volta inteiro, e quem
  paga uma cobrança em aberto volta a assistir. Uma mudança nessas contas começa por um caso novo no `AssinaturaTest`.
- **Quem perde a conta não paga:** excluída ou suspensa, a cobrança para na mesma transação, e o que ainda cair volta inteiro. A da App Store
  só a pessoa cancela: diga antes.
- **O que o app diz do plano se decide no build** (`EXPO_PUBLIC_PLANOS`), nunca à distância: ligar a venda depois da aprovação pode custar a
  conta de desenvolvedor. São três modos, e os três precisam funcionar. `sim`: a loja do aparelho vende, com o preço dela, e nenhum texto
  cita outro lugar para assinar. `site`, só no Android: mostra o Premium inteiro e diz, só em texto, que se assina no site (sem link, sem
  botão para lá e sem preço). Vazio: nenhuma tela fala de plano.
- **Uma página nossa que o app abre no navegador vai por `enderecoDaPagina()`** (`app/src/api/cliente.ts`), que põe `?no-app`. Nela, a
  classe `so-no-site` esconde o que leva ao resto do portal: as lojas não deixam um app abrir uma página que acabe num pagamento. Um link
  novo para o portal numa delas leva a classe.
- **As páginas públicas** só falam do plano com `PLANOS_NO_AR`, que muda junto com a versão dos Termos (o `TextosIguaisTest` cobra). Um texto
  novo sobre ele nelas fica atrás da chave, em TypeScript, e não no HTML: nada dele sai nas páginas prontas do build.
- **O plano da sessão muda sozinho** (pagou, venceu): quem compara o que a tela sabe com o que o servidor diz é um lugar só, no site
  `planos-do-portal.ts` e no app `useConferirOPlano`.
- **Num encontro da Loja,** quem tem vaga é sempre avisado (sino e e-mail), a turma cancelada devolve os créditos sozinha, e quem decide se dá
  para cancelar é a data, não a etapa. O arquivo da agenda nunca leva o link da sala. Quem avisa que voltou a dar é só o `AviseMe`.
- **As fotos dos encontros** saem de `scripts/fotos-da-loja/encontros.mjs`, com fotos de verdade do Alê (`marca/loja-encontros/`, fora do Git),
  e nunca mostram o rosto de um participante.

## Vídeos

Ficam na Panda Video desde 28/12/2026 (V67, decisão do dono). Como funciona e o que se liga na conta de lá: "Vídeos (Panda Video)" no `README.md`.

- **Quem guarda os vídeos é uma peça à parte.** No servidor, só `conteudos/videos/` sabe quem é; na tela, só
  `frontend/src/app/portal/video/{panda,vimeo}.ts` (e os endereços liberados em `app/src/ui/player-do-video.tsx`). O resto fala com
  `tocador.ts` e com as três partes do vídeo: quem toca, o código e a chave. O Vimeo só toca o que já estava lá: um vídeo novo entra pela Panda.
- **O atalho dos primeiros clipes** (31/12/2026, V72, decisão do dono) é provisório: seis clipes cortados das aulas do Alê, em MP4 na nossa S3
  (`Provedor.S3` e `portal/video/s3.ts`), até haver os vídeos em pé na Panda. A S3 é para imagens e materiais: não ponha outro vídeo lá nem um
  botão para isso no painel, onde o clipe entra pelo link da Panda, como sempre. Como tirar: "O atalho dos primeiros clipes" no `README.md`.
- **A página do player do app é gerada:** mudou um arquivo de `portal/video/` ou de `src/player-do-app/`, rode `node scripts/player/gerar.mjs`.
  Nunca mude `public/player-do-app.html` à mão.
- **A Panda não avisa quando recusa um vídeo:** toca um aviso de 6 segundos no lugar dele, e é a duração do nosso cadastro que denuncia. Uma
  aula e um clipe mandam `esperado` (no app, o `d` de `qualVideo`); o trailer, sem duração no cadastro, se reconhece pela duração exata dos avisos.
- **Os controles, as legendas e os avisos são nossos,** e o player dela entra sem barra, sem pixel e sem guardar onde a pessoa parou.
- **Sem internet por uns 10 segundos, a Panda diz "tempo 0, parado" e volta do começo.** Quem guarda o ponto e traz o vídeo de volta é
  `soltar()`, em `panda.ts`: nenhuma tela acredita nesse zero.
- **Uma mudança ali se testa** com o som recusado (o iPhone e a página sem toque), a internet caindo no meio (8, 22 e 45 segundos, sem nada
  guardado no navegador), voltando do meio de uma aula, até o fim, com um vídeo que não existe, sem internet, e no app dentro do aparelho. O
  vídeo de amostra está no README: só para teste, nunca em produção.

## Mensagens entre líderes

Conversas de duas pessoas no site e no app (V57 a V59, 23/12/2026). Como funciona: "Mensagens entre líderes" no `README.md`.

- **Ninguém descobre a recusa.** Quem pediu para conversar nunca sabe que foi recusado, bloqueado, que a outra pessoa desligou as
  mensagens ou foi pausada: a frase é sempre "{Nome} não está recebendo mensagens.". Um texto, um contador, um horário ou um erro
  novo não pode mostrar a diferença. O que a tela mostra da outra pessoa (perfil, "Lida", "É hoje") depende só do `recebe` do
  servidor. Quem foi denunciado também não descobre: a frase é a das conversas pausadas.
- **O texto de uma conversa** é gravado só pela `CifraDasMensagens` e nunca vai para log, métrica, mensagem de erro, e-mail ou IA. No
  aviso do celular, só se a pessoa ligar "Mostrar o texto no aviso". A ofensa pesada só abre dentro da conversa: fora dela, use
  `resumoPara()` de `CartoesDeMensagem`.
- **A equipe não lê conversas:** só a cópia do que foi marcado numa denúncia, e cada abertura fica registrada. Não prometa "ponta a
  ponta" nem "ninguém consegue ler": o servidor tem a chave, e um juiz pode mandar entregar.
- **Mensagem não vale pontos.** Também ficam de fora "online", "visto por último", "entregue" e sequência de dias.
- **Os dois lados são iguais.** O que muda numa conversa sobe a `versao` dela, sai pelo `TempoReal` depois do commit e precisa valer
  sem ele (a consulta de tempos em tempos). O WebSocket só avisa: nunca grava por ele. O código 4008 (linhas demais: fica na consulta)
  se repete em `LinhasAbertas.java`, `frontend/src/app/compartilhado/linha-ao-vivo.ts` e `app/src/api/tempo-real.ts`.
- **Repetir um envio não pode mandar duas vezes.** A resposta pode se perder depois de o servidor gravar: a nova tentativa do mesmo
  conteúdo vai com a mesma `chave` (no app, `useChaveDoEnvio`; no site, a `tentativa` de `mensagens-do-portal.ts`).
- **De quem é esta aba.** O site manda `X-Conta`, a marca da conta que abriu a página, em toda chamada do portal, e `?conta=` na linha
  do tempo real. Se outra conta entrou no mesmo navegador, a resposta é 412 e nada é gravado. Os dois nomes se repetem em
  `MarcaDaConta` e `EntradaNaLinha`, no servidor, e em `conta-portal.ts` e `linha-do-portal.ts`. Sem a marca, passa: o app não manda.
- Uma tabela nova com o que alguém escreveu numa conversa entra no `MensagensAoExcluirConta` e na limpeza do
  `AgendadorDasMensagens`.
- **"Combinado"** é a ação com dia que uma pessoa promete à outra. As regras da comunidade se chamam "Regras da comunidade", nunca
  "combinados".

## Suporte (atendimento ao vivo)

O líder pede ajuda no portal e no app; a equipe responde só no painel, em `/administrador/suporte` (V60 a V62, 24/12/2026). Como
funciona: "Suporte (atendimento ao vivo)" no `README.md`.

- **O Suporte não é as Mensagens** (decisão do dono, 23/12/2026): tem entrada e tela próprias, porque nele a equipe lê, registra e
  guarda. As Mensagens só têm um atalho. "À equipe", nas perguntas das aulas, virou o Suporte: as perguntas novas vão sempre ao mentor,
  e as antigas à equipe continuam em Minhas perguntas. Um texto que manda o líder à equipe diz "fale com o Suporte".
- **Quem atende vê o painel inteiro** e é marcado em Usuários (decisão do dono, 23/12/2026): não há perfil restrito.
- **Não prometa prazo.** A fila mostra o lugar e uma faixa ("Costuma levar…"), e nunca "você é o último".
- **Encerrar por falta de resposta não é resolver:** "Encerrado sem a sua resposta" nunca vira "Resolvido", nem nos números. Um recado
  respondido espera o líder voltar: até ele escrever de novo, sem lembrete e sem encerrar (`Atendimento.recadoSemVolta`).
- **Sem ranking de quem atende.** O NPS aparece com 10 notas, e a média de cada pessoa, com 30. A tela não promete ao líder que a
  pessoa que atendeu não vê a nota.
- **As frases prontas vêm do servidor** (`FrasesDoSuporte`, `CartoesDoSuporte`): a tela não monta a situação, a espera nem o fim.
- **Todo passo novo entra no registro** (`RegistroDoSuporte.anotar`), que só acrescenta: o banco recusa mudar ou apagar. O que foi escrito
  é gravado pela `CifraDasMensagens` e não vai para o registro, o log, o push nem o e-mail. Uma tabela ou coluna nova com o que o líder
  escreveu entra no `SuporteAoExcluirConta` e na `GuardaDoSuporte`; o arquivo de quem sai é anotado em `ArquivosAApagar.anotar`, na
  mesma transação.
- **Quem atendeu** é `Atendimento.quemAtendeu()` (no SQL, `coalesce(atendente_id, preferido_id)`): quem volta para a fila fica sem
  atendente, mas não sem histórico.
- **Na mesa,** o que muda a conversa (perguntar, encerrar, passar) sai depois das mensagens que estão a caminho (`DEPOIS_DAS_MENSAGENS`) e
  leva `lidaAte`: se o líder escreveu depois, o servidor responde 409. Uma janela com algo escrito pergunta antes de fechar.
- **Uma leitura automática nova no painel entra em `SessaoValidaFilter.SOZINHAS`**: fora da lista, ela conta como uso, e o painel
  esquecido aberto nunca sai.
- **Uma linha só** para as Mensagens e o Suporte: `frontend/src/app/portal/linha-do-portal.ts` e `app/src/api/tempo-real.ts`. A mesa do
  painel tem a dela. As duas valem só para uma instância do servidor.

## Conversas (Mensagens, Suporte e a mesa do painel)

- **A tela nunca passa do começo de uma mensagem que a pessoa ainda não viu.** Lida é a que passou na tela, com a janela em foco e sem nada
  por cima. O que chegou enquanto ela não olhava fica embaixo da linha "N novas mensagens", que não sai do lugar na mesma visita, e o
  botão de descer aparece sempre que há algo novo abaixo. No site e na mesa: `compartilhado/rolagem-da-conversa.ts`; no app:
  `ui/mensagens/na-frente.ts` e `lista-da-conversa.tsx`, uma lista só para as duas conversas.
- Uma mudança ali se testa nas duas conversas com várias mensagens de uma vez, uma mensagem maior que a tela, uma conversa curta, o
  teclado aberto, o dedo na lista e um giro do aparelho (o giro muda a altura sem rolar: a conta do que foi visto precisa ser refeita).
- **A barra do Suporte nunca cobre um botão.** O que fica preso no pé da tela se declara: no app, `SO_QUANDO_CHAMA` e
  `useEspacoDaBarra()`; no site, `data.presoEmbaixo` da rota e `--pl-embaixo`. Nessas telas ela só aparece quando chama, no alto, e a tela
  desce: no app, `ocupaOAlto`; no site, `--pl-topo` (a altura do cabeçalho) e `--pl-no-alto` (o espaço que ela pede).

## Armadilhas do site

- Um componente de rota não pode contar com o valor padrão de um `input()`: o roteador (`withComponentInputBinding`) manda `undefined`
  em todos os que a rota não preenche.
- A página do player usa só `portal-cinema` no `html`, nunca `portal-escuro`: com `color-scheme: dark`, o fundo do vídeo, que é a
  página de outro site, fica branco.
- Com um `dialog` aberto, nada fora dele recebe toque. Um aviso com botão (`app-recado-das-mensagens`: "Ver", "Desfazer") precisa
  estar dentro da janela ou do player; o do `portal-layout.ts` só aparece sem janela aberta. Um por vez na tela.
- Uma janela só fecha pelo fundo se o clique começar e terminar fora dela (`fundo()` de `app-janela`): ao tocar num campo, o teclado do
  celular muda a janela de lugar, e o fim do mesmo toque cai no fundo.
- **"Sair" só vale com a resposta do servidor:** sem ela, a conta continua aberta e a tela diz isso. Sair, ou entrar com outra conta,
  carrega a página de novo. O serviço do portal que guarda algo da pessoa se registra em `ContaPortal.aoSair` (`antes`: mandar o que
  falta; `saiu`: apagar). No painel, `menu-conta.ts` chama `antesDeSair()` e `saiuDaConta()` da central do Suporte.
- As guardas de uma rota rodam todas ao mesmo tempo: a que depende da sessão espera por ela, e não conta com a de antes. E uma página dentro
  do layout do portal nasce depois do fim da primeira navegação: para saber de onde a pessoa veio, use
  `currentNavigation() ?? lastSuccessfulNavigation()`.
- Uma animação de entrada só mexe no `transform`: com `opacity`, o texto passa um tempo sem contraste, e o axe reprova.
- `rotulo` e `display` são utilitários globais do Tailwind: não os use como classe de um componente. O `width` de um `dialog` num componente
  vence a regra do celular: só a partir de 600 px. E um componente numa pilha `space-y-*` precisa de `host: { class: 'block' }`.
- Um link com `?` ou `#` que chega pronto não vai no `[routerLink]`: use `router.parseUrl()` ou `navigateByUrl()`. E o `\b` do
  JavaScript não conhece acento: nunca casa antes de "à" nem de "às".

## Mentores com acesso

- O mentor entra no portal e no app, nunca no painel (V56, decisões do dono de 22/12/2026). Ele fica fora do ranking, da
  Loja, do Desenvolvimento e de toda contagem de líderes, a não ser que também seja líder: uma tela ou conta nova de
  líderes precisa deixar de fora quem é só mentor (`soMentor`, no site e no app; `SEM_QUEM_E_SO_MENTOR`, no SQL), e não todo mentor.
- O acesso do mentor (e-mail e senha) fica no cadastro dele, em Conteúdos, Mentores: uma pessoa, um cadastro (decisão do
  dono de 22/12/2026). Não crie outra tela de acesso. A senha do painel só vale para a conta que nasceu no cadastro: a de um
  líder e a da equipe não mudam por ali.
- O mentor tem uma página só, no site (`/mentores/{id}-{nome}`) e no app (`mentores/[id]`), com os conteúdos, as dúvidas que
  ele respondeu, a comunidade e o "Sobre" (decisão do dono de 22/12/2026). Não crie outro perfil para ele: quem toca no mentor
  na comunidade chega na parte dela. A foto, a bio, a especialidade e os links são os do cadastro; o mentor só muda os temas.
  Ali o nome de quem perguntou nunca aparece, nem uma pergunta particular. As contas da página se repetem em
  `frontend/src/app/portal/paginas/{mentor-conteudos,mentor-pagina}.ts` e em `app/src/dominio/mentores.ts`.
- Ninguém fala pelo outro: a resposta do mentor sai com o nome e a foto dele, e a da equipe como "Equipe da plataforma".
- O nome de quem pergunta nasce escondido e só sai do servidor se o líder escolher; os e-mails nunca o levam. As perguntas à
  equipe, de antes do Suporte, são particulares: só o líder e a equipe veem, e um mentor só vê uma particular que foi passada a ele.
- Não prometa prazo de resposta ao líder em nenhum texto.
- Os endereços `mentor`, `minhas-perguntas`, `mensagens` e `suporte` do portal são reservados (`CategoriaAdminService`): uma
  categoria não pode usar.

## App Liderança Adulta (`app/`)

- O Portal do Líder também é o app Liderança Adulta (Expo, React Native, Android e iOS), com o uso parecido com o da
  Netflix e marca própria. A conta é a mesma do portal, e o cadastro é direto nos dois.
  Visão geral, rotas e como gerar os builds: `app/README.md`.
- As regras de tela que o app repete (catálogo, estado, fileiras, quando, ranking e Loja) ficam em `app/src/dominio/`,
  copiadas do site: quem muda uma regra do portal confere a cópia do app (o arquivo diz de onde ela veio).
- Excluir a conta (Apple, Google e LGPD): no app em Meu perfil e Minha jornada, e na web em `/excluir-conta`, sempre com
  o código do e-mail. O bloqueio entre líderes da comunidade vale nos dois sentidos e é filtrado no servidor (V53).
  Uma tabela nova que guarda um número calculado das ações dos líderes (como `ajudou` e `respostas` dos posts) precisa de
  um `AoExcluirConta`, que reconta esse número quando a conta sai (hoje: `ComunidadeAoExcluirConta`). O que sai e o que fica está
  escrito em quatro lugares: a política, `/excluir-conta`, o app (`excluir-conta.tsx`) e o e-mail `conta-excluida.html`.
- **A ficha das lojas** (26/12/2026): os dados que o app coleta estão na política, na ficha do Google Play, na da App Store e em
  `privacyManifests` do `app.json`, e os quatro dizem o mesmo (o "Histórico de compras" entra sozinho no app que vende: `app.config.js`;
  o tipo que as lojas chamam de "Diagnóstico" são os dados técnicos do player da Panda Video, nada a ver com o do líder, e entra nos dois
  formulários no próximo envio).
  As imagens, os textos e o gerador ficam em `marca/lojas/` (fora do Git).
- Avisos no celular (push): os assuntos (COMUNIDADE, LOJA, ESTUDOS, MENSAGENS, SUPORTE e MENTOR, este só dos mentores) e os canais do
  Android são os mesmos em `backend/.../portal/AssuntoDoPush.java` e `app/src/dominio/push.ts`. O sino é a fonte: um aviso novo só toca o
  celular se o tipo dele tiver assunto em `AssuntoDoPush` (na dúvida, fica só no sino). As conversas (Mensagens e Suporte) são a exceção:
  têm o próprio número e saem direto de `PushDasConversas`, só para o app 1.1.0 ou mais novo (um canal que o app instalado não tem não
  mostra nada). Um link novo de aviso precisa de rota em `app/src/dominio/links.ts`. As chaves do Firebase e da Apple ficam no EAS,
  nunca no Git.
- **Clipes** (22/12/2026, V55): vídeos em pé (9:16) cadastrados em cada conteúdo no painel, que passam na aba Clipes do app,
  como na Netflix. Só no app, não no site. A aba só aparece se houver pelo menos um clipe no ar. Os limites (10 por conteúdo, 3 minutos,
  frase de 200 caracteres) ficam em `backend/.../conteudos/ClipesAdminService.java` e em `MAXIMO_DE_CLIPES` e `LIMITE_DA_FRASE_DO_CLIPE` de
  `frontend/src/app/admin/conteudos/conteudos-api.ts` (e na coluna `varchar(200)` da V55).
- Antes de dar o app por pronto: `npx.cmd tsc --noEmit`, `npx.cmd eslint src` e `npx.cmd prettier --check src` em
  `app/`, e o teste no navegador (preview "app", porta 8081) em 360 e 375 px. O navegador não tem o teclado do celular: uma tela
  com campo de texto usa a `RolagemDeCampos` e se confere num aparelho, em pé e deitado (`app/README.md`).
- **No tablet, as telas do app usam a largura toda** (pedido do dono, 23/12/2026): em pé, de uma margem à outra; deitado, as de texto,
  de lista e de formulário ficam na coluna de `useColuna()` (`app/src/ui/medidas.ts`). Uma tela nova não tem o próprio `maxWidth`:
  confira em 800 x 1.232 e em 1.232 x 752.
- **Toda tela do app aguenta a letra grande do aparelho e 320 px de largura:** os nomes ganham linhas com `useLetraGrande()`, e o que é
  desenho (o nome impresso numa capa, um selo, as iniciais) não cresce (`allowFontScaling={false}`). Confira em 130% e em 200%:
  `app/README.md`.
- **Toda janela (`Modal`) leva `supportedOrientations={POSICOES}`** (`app/src/ui/folha.tsx`): sem isso, o iPhone fecha o app quando ela
  abre por cima do player.
- **O "voltar" do Android se confere no app do formato final** (perfil `prova-das-lojas`), nunca só no Expo Go: `predictiveBackGestureEnabled`
  fica `false`, porque com `true` o React Native não recebe o "voltar" no Android 13 a 15, e ele fecha o app de qualquer tela.
- **Um arquivo num `FormData` passa por `arquivoParaEnvio()`** (`app/src/api/arquivo-para-envio.ts`): o `fetch` do Expo recusa o
  `{ uri, name, type }` do React Native, e no navegador o erro não aparece. Todo envio de arquivo se testa num aparelho. (A 1.0.0
  publicada tem esse defeito na foto do perfil.)
- **Ao girar o tablet,** um `flexBasis` em número não é lido de novo (use `width` com `flexGrow: 1`), e uma caixa com `aspectRatio`, largura em % e
  `maxWidth` fica com a altura da largura sem limite (calcule em números). Um `Modal` de tela inteira no Android leva
  `statusBarTranslucent navigationBarTranslucent`. Nada disso aparece no navegador.
- **Tirar uma versão antiga de uso** é `APP_VERSAO_MINIMA`, no servidor, só depois de a nova estar nas duas lojas. Mudou o que a pessoa vê,
  suba o `version` do `app.json` ("Aposentar uma versão", em `app/README.md`).
- **As compras** (`app/src/api/compras.ts`): a loja cobra, o app leva o comprovante ao servidor, e só ele abre o plano. Uma compra
  interrompida se resolve sozinha ao abrir o app. No navegador e no Expo Go, a loja é de mentira. Detalhes: `app/README.md`.
- Uma imagem com o cabeçalho da sessão (`fonteDaImagem`) fica num componente `memo` que só recebe textos e números: com um objeto novo
  a cada desenho, o `expo-image` busca de novo sem parar.

## Rodando nesta máquina

- JDK 27 portátil em `~/.jdks/jdk-27.0.1.0.2+1` (o JDK do sistema é 21): exporte `JAVA_HOME`
  antes do `./mvnw`.
- Se o Tomcat falhar com `Unable to establish loopback connection`, o diretório temporário é
  longo demais para o socket Unix do JDK: rode com
  `-Dspring-boot.run.jvmArguments=-Djdk.net.unixdomain.tmpdir=<caminho curto sem espaços>`.
- Sem Docker local: o PDF em dev usa o Chrome instalado (`PDF_MOTOR=chrome`, padrão).
- E-mail em dev: o `backend/.env` liga o Resend (`EMAIL_PROVEDOR=resend`) e desvia tudo para
  `EMAIL_DESVIAR_PARA` (o Gmail do dono), com o destinatário original no assunto. Deixe sempre
  ligado: os testes precisam ser reais como em produção. Nunca leve `EMAIL_DESVIAR_PARA` ao Railway.
- PostgreSQL local: `localhost:5432/diagnostico_lider` (postgres/root).
