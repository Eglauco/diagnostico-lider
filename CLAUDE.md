# Diagnóstico do Líder

App de diagnóstico de carreira para líderes (questionário → resultado na tela + PDF por e-mail).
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
- Contagens de líderes, diagnósticos, respostas e pessoas com ponto de milhar ("10.000"): na tela,
  o pipe `number` ou `numero()` de `frontend/src/app/compartilhado/formatos.ts`; no backend,
  `Numeros.milhar()` e, nos templates, `#numbers.formatInteger(n, 1, 'POINT')`.
- **Todo arquivo fica na S3, nunca no banco** (decisão do dono, 16/12/2026). Imagens (capas, fotos, logomarcas,
  fundos, perfis, as imagens dos itens da Loja) e materiais das aulas vão para o bucket pelo `Armazenamento`
  (`backend/.../arquivos/`); o banco guarda só a chave ou a versão do arquivo. Nada de bytes, base64 ou
  `data:` no banco, nada de imagem servida de fora (Unsplash, Pexels, CDN do Vimeo) e nada de gravar no disco
  do servidor. A exceção são os vídeos: as aulas e os trailers são links do Vimeo, que é quem toca o vídeo (no app,
  dentro de `frontend/public/player-do-app.html`, onde ficam os parâmetros do player).

## Identidade visual

- Cores (tokens em `frontend/src/styles.css`): abeto `#0F2B26` (tinta), névoa `#EDF2EF` (fundo),
  brasa `#FF5B37` reservada à curva da carreira. Faixas: travada `#C2364B`, platô `#A86A00`,
  ascensão `#1F8A5B`.
- Tipografia: Bricolage Grotesque (títulos, classe `display`) e Instrument Sans (texto).
- A curva da carreira é a assinatura visual. A mesma função existe em
  `frontend/src/app/compartilhado/curva-carreira.ts`,
  `backend/.../relatorio/CurvaCarreira.java` e no app em `app/src/ui/marca.tsx` (com `app/scripts/gerar-marca.mjs`,
  que gera o ícone e a abertura): mude todas juntas.
- A regra do WhatsApp (DDD, 9 do celular, tamanho e mensagens) também é dupla:
  `frontend/src/app/compartilhado/entrada-telefone.ts`, `backend/.../compartilhado/Telefones.java` e `app/src/dominio/telefone.ts`.
- A regra do e-mail (o que falta: @, domínio, final `.com.br`) também: `frontend/src/app/compartilhado/email.ts`,
  `backend/.../compartilhado/Emails.java` e `app/src/dominio/email.ts`.
- As contas da semana da Minha jornada (o tempo de estudo de cada dia e de cada semana e o "1 h 20 min") também:
  `frontend/src/app/portal/jornada/contas-da-jornada.ts`, `app/src/dominio/contas-da-jornada.ts` e `backend/.../portal/SemanasDoLider.java`
  (com `tempo()` em `ProdutoresDeAvisos.java`), porque o sino e o e-mail "Sua semana"
  saem do servidor e precisam dizer o mesmo que a tela. A meta da semana saiu em 15/12/2026.
- As larguras da foto do Meu perfil (128 e 480 px, JPEG) também: `LARGURAS_DA_FOTO` em
  `frontend/src/app/portal/perfil/preparar-foto.ts`, em `app/src/dominio/foto-do-perfil.ts` e em `backend/.../portal/PerfilDoPortal.java`, porque o
  navegador recorta e reduz a foto e o servidor recusa qualquer outra largura.
- As larguras das fotos dos itens da Loja (480 e 1.200 px, JPEG 4:3) também: `LARGURAS_DA_FOTO_DA_LOJA` em
  `frontend/src/app/admin/loja/fotos-do-item.ts` e `LARGURAS` em `backend/.../loja/ArquivosDaLoja.java`, pelo mesmo motivo
  (e em `scripts/fotos-da-loja/gerar.mjs`, que gera as fotos iniciais dos itens a partir dos desenhos).
- Os conteúdos que um post da comunidade pode citar (publicados, sem os em breve, com aulas) também: `conteudos` em
  `frontend/src/app/portal/comunidade/comunidade-do-portal.ts`, `app/src/dominio/comunidade.ts` e `buscar()` em `backend/.../conteudos/CatalogoService.java`
  (a busca do "Sobre qual conteúdo" do Escrever), com `citavel()` no mesmo arquivo (o servidor confere ao publicar).
- As cores das iniciais (8 tons e a conta sobre o texto) também: `CORES` e `corDe()` em
  `frontend/src/app/portal/ranking/dados-do-ranking.ts`, `CORES` em `app/src/dominio/iniciais.ts` e `CORES` e `cor()` em `backend/.../comunidade/RegrasDaComunidade.java`
  (a comunidade manda a cor de cada líder, calculada sobre o código do perfil).
- O crédito da Loja (10 pontos do ranking = 1 crédito) também: `PONTOS_POR_CREDITO` em `backend/.../portal/ContasDosPontos.java` e o
  texto "Cada 10 pontos viram 1 crédito" no "Como funciona" do ranking e na Loja, no site e no app (o saldo fica só na Loja
  desde 20/12/2026).
- As mudanças do estado do líder (Minha lista, avaliações, onde parou; cada aparelho manda só o que mudou) também:
  `frontend/src/app/portal/mudancas-do-estado.ts`, `app/src/dominio/mudancas-do-estado.ts` e
  `backend/.../portal/MudancasDoEstado.java`. Um campo novo no estado entra nas listas ou nos mapas dos três.
- Os motivos de uma denúncia da comunidade (ids, nomes, prazo da revisão, os graves que escondem de todos na hora e o
  "só para perfis") também: `MOTIVOS` em `frontend/src/app/portal/comunidade/motivos-da-denuncia.ts`, `MOTIVOS` em `app/src/dominio/comunidade.ts` e
  `MotivoDaDenuncia` em `backend/.../comunidade/MotivoDaDenuncia.java` (e o check `motivo` de `comunidade_denuncia`).
- O limite de 300 caracteres da Pergunta de segunda e da pergunta para começar de cada conteúdo também:
  `LIMITE_DA_PERGUNTA_DE_SEGUNDA` em `frontend/src/app/admin/comunidade/dados-do-painel-da-comunidade.ts` e `TEXTO` em
  `backend/.../comunidade/PerguntasDeSegunda.java`; `LIMITE_DA_PERGUNTA_PARA_COMECAR` em
  `frontend/src/app/admin/conteudos/conteudos-api.ts` e `PERGUNTA_PARA_COMECAR` em `backend/.../conteudos/ConteudoAdminService.java`
  (e as colunas `varchar(300)` da V39).

## App Liderança Adulta (`app/`)

- O Portal do Líder também é o app Liderança Adulta (Expo, React Native, Android e iOS), com o uso parecido com o da
  Netflix e marca própria. A conta é a mesma do portal; no app, o cadastro é direto, sem o diagnóstico (V52).
  Visão geral, rotas e como gerar os builds: `app/README.md`.
- As regras de tela que o app repete (catálogo, estado, fileiras, quando, ranking e Loja) ficam em `app/src/dominio/`,
  copiadas do site: quem muda uma regra do portal confere a cópia do app (o arquivo diz de onde ela veio).
- Excluir a conta (Apple, Google e LGPD): no app em Meu perfil e Minha jornada, e na web em `/excluir-conta`, sempre com
  o código do e-mail. O bloqueio entre líderes da comunidade vale nos dois sentidos e é filtrado no servidor (V53).
  Uma tabela nova que guarda um número calculado das ações dos líderes (como `ajudou` e `respostas` dos posts) precisa de
  um `AoExcluirConta`, que reconta esse número quando a conta sai (hoje: `ComunidadeAoExcluirConta`).
- Avisos no celular (push): os assuntos (COMUNIDADE, LOJA, ESTUDOS) e os canais do Android são os mesmos em
  `backend/.../portal/AssuntoDoPush.java` e `app/src/dominio/push.ts`. O sino é a fonte: um aviso novo só toca o celular se o
  tipo dele tiver assunto em `AssuntoDoPush` (na dúvida, fica só no sino). Um link novo de aviso precisa de rota em
  `app/src/dominio/links.ts`. As chaves do Firebase e da Apple ficam no EAS, nunca no Git.
- Antes de dar o app por pronto: `npx.cmd tsc --noEmit`, `npx.cmd eslint src` e `npx.cmd prettier --check src` em
  `app/`, e o teste no navegador (preview "app", porta 8081) em 375 px.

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
