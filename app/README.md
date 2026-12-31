# Liderança Adulta (app)

O Portal do Líder como app para Android e iOS: Expo SDK 58, React Native 0.88, expo-router (rotas tipadas) e React
Compiler. O uso é parecido com o da Netflix (abas embaixo, fileiras, capa grande), com a marca própria. A conta é a
mesma do Portal do Líder, e o cadastro é direto. O diagnóstico de carreira não existe no app (`DIAGNOSTICO_NO_APP`, em
`src/dominio/diagnostico.ts`): o das empresas é feito pelo link de cada uma, no navegador.

## Rodando nesta máquina

- O preview "app" de `.claude/launch.json` sobe o Expo na web (porta 8081). Para o celular: `npx.cmd expo start` e o
  app de desenvolvimento.
- `app/.env.local` (fora do git) aponta para o servidor local: `EXPO_PUBLIC_API_URL=http://localhost:8080` e
  `EXPO_PUBLIC_SITE_URL=http://localhost:4200` (o site serve `player-do-app.html`, onde os vídeos tocam).
- Antes de dar por pronto: `npx.cmd tsc --noEmit`, `npx.cmd eslint src` e `npx.cmd prettier --check src`.
- Mudou um arquivo que o `src/app/_layout.tsx` importa (a sessão, o tempo real, um recado por cima da tela)? Recarregue a página. A
  troca a quente recria o cache das consultas, vazio, e a tela parece perder o que acabou de ser mandado.

## Num celular ou tablet Android pelo cabo

Com a depuração USB ligada no aparelho, o Expo Go da mesma versão do SDK (58) e os três servidores no ar (8080, 4200 e
8081), o cabo leva o `localhost` do computador para o aparelho:

```powershell
adb reverse tcp:8081 tcp:8081
adb reverse tcp:8080 tcp:8080
adb reverse tcp:4200 tcp:4200
adb shell am start -a android.intent.action.VIEW -d "exp://127.0.0.1:8081" host.exp.exponent
```

Tirou o cabo, as três primeiras linhas precisam ser refeitas. Se `adb devices` mostrar o aparelho como
`offline`, reinicie o adb no outro modo de USB: `adb kill-server`, `$env:ADB_LIBUSB = '0'` e `adb start-server`. O site tem de responder em `127.0.0.1`
(`ng serve --host 127.0.0.1`, já no `.claude/launch.json`): sem isso o vídeo não abre no aparelho.

**Vai testar o teclado? Gire o aparelho uma vez antes.** O Expo Go só fica de ponta a ponta, como o app instalado, depois do primeiro
giro, e o teclado se comporta diferente dos dois jeitos. Fechou e abriu de novo, precisa girar outra vez.

## Onde fica cada coisa

| Pasta | O que tem |
| --- | --- |
| `src/app/` | As telas (rotas do expo-router). As abas: Início, Clipes (se houver algum no ar), Comunidade, Buscar e Minha jornada. Quem abre o quê está em `_layout.tsx`: uma tela nova entra no grupo de quem já aceitou os Termos (`livre`), a não ser que a pessoa precise dela antes disso (`dentro`). |
| `src/api/` | A sessão (token no cofre do aparelho, `Authorization: Bearer`), as consultas (TanStack Query) e as ações. |
| `src/dominio/` | As regras copiadas do site (catálogo, estado, fileiras, jornada, ranking, Loja, comunidade, e-mail, WhatsApp). Cada arquivo diz de onde veio: mude junto com o site. |
| `src/ui/` | Os componentes (botão, campo, folha, diálogo, cartazes, player) e o tema (`tema.ts`). |
| `assets/marca/` | O ícone das lojas (Android e iPhone, claro, escuro e tingido), a abertura, o favicon e o ícone do aviso. Saem de `node scripts/marca/gerar.mjs`, na raiz do projeto, junto com `src/ui/desenho-da-marca.ts`: não mude nenhum à mão. |

O servidor do app fica em `/api/app/v1` (cadastro, entrar, código, senha, sair e excluir a conta); o resto é o mesmo
`/api/portal` do site, com o token no cabeçalho.

## O que o app mostra, e o que não mostra

- **Os Termos de uso** (`src/ui/termos.tsx` e `src/dominio/termos.ts`): a caixa no cadastro e a tela `aceitar-termos` para quem já tinha
  conta. Sem aceitar, a pessoa chega só aos certificados, ao Suporte, à exclusão da conta e à saída. A versão se repete no site e no
  servidor ("Termos de uso", no README da raiz).
- **Nada que ainda não funciona.** As lojas recusam um app com "em breve", "beta" ou "teste" na tela: os conteúdos que ainda vão estrear
  saem na leitura do catálogo (`src/api/consultas.ts`), e a palavra "teste" não aparece em texto nenhum. Também não se fala do outro
  sistema: nada de "Android" no iPhone nem de "iPhone" no Android.
- **A Loja fica fora** enquanto `LOJA_NO_APP` (`src/dominio/loja.ts`) for `false`: saem as telas, o atalho da Minha jornada, os avisos e as
  frases que falam dela. Para ligar, mude também em `AssuntoDoPush.java`, no servidor (um teste compara), e só depois de abrir os pedidos.
  O endereço de entrega, que só ela pede, sai e volta junto nas três declarações: `privacyManifests` (`NSPrivacyCollectedDataTypePhysicalAddress`),
  App Privacy e Data safety.
- **O plano pago** só aparece no app gerado com `EXPO_PUBLIC_PLANOS` ("O plano pago e as compras", abaixo).
- **O sino** (`src/dominio/avisos.ts`) não mostra nem conta os avisos do que está fora do app.
- **A conta de demonstração** (a dos revisores das lojas e a da apresentação) tem as mesmas telas das outras, com um aviso de que as pessoas
  ali são fictícias (`src/ui/demonstracao.tsx`).
- **As regras da comunidade** vêm do servidor. Os motivos de uma denúncia e os telefones de ajuda se repetem aqui
  (`src/dominio/comunidade.ts`).

## O layout, medido no app da Netflix

As medidas vieram do app da Netflix num tablet de 800 x 1.280 dp e ficam em `src/ui/medidas.ts` (o uso é igual; nome,
logo, cores, fontes e artes são nossos). No celular elas foram calculadas a partir do tablet.

| | Celular | Tablet em pé | Tablet deitado |
| --- | --- | --- | --- |
| Cartazes por fileira | 3 e um pedaço | 4 e um pedaço | 6 e um pedaço |
| Fileira numerada (Top 10) | 2 e um pedaço | 3 | 4 e um pedaço |
| Aulas de um conteúdo | 1 e quase duas | 3 e um pedaço | 4 e um pedaço |

- A barra de abas é uma pílula flutuante desenhada uma vez só, em `src/app/_layout.tsx`, e continua nas páginas de dentro
  (`COM_BARRA` em `src/ui/barra-de-abas.tsx`). Toda tela que rola usa `useEspacoDaBarra()` no fim, para a barra não cobrir
  nada.
- No Início, os atalhos (Trilhas, Palestras, Novidades, Categorias) somem ao descer e voltam ao subir.
- **Cada lugar tem a sua imagem** (desde a 1.6.0), feita no tamanho dele: os cartazes e a ficha do Premium usam o `poster` (5:7, inteiro); o
  destaque do Início, o `destaqueEmPe` no celular e o `destaqueLargo` no tablet; o alto da página do conteúdo e as listas, a do cartão
  (`foto`). Quem escolhe é `imagemDe` (`src/dominio/catalogo.ts`): sem a do lugar, vai a do cartão, cortada no ponto de foco.
  - No celular, o texto do destaque nunca sobe acima de `LIVRE_NO_ALTO` (`src/ui/destaque.tsx`), onde fica o rosto: com um nome comprido ou
    a letra grande, é o cartão que cresce para baixo.
  - As medidas, o painel e o guia do designer: "As quatro imagens de um conteúdo", no `README.md` da raiz. O `ImagensDoConteudoTest`
    compara as proporções daqui com as do painel.
- **As aulas de cada conteúdo** (`AULAS`, em `src/ui/fileira-de-aulas.tsx`): uma fileira por conteúdo, com as aulas na ordem. Quem começou a
  encontra aberta na aula em que parou, também ao voltar do player, porque o Início continua montado atrás dele. A altura sai do nome mais
  comprido, contado antes de desenhar (`linhasDe`, com a largura de cada letra da Instrument Sans): sem isso, a tela pularia quando uma aula
  de nome comprido entrasse. As regras (`src/dominio/aulas-na-ordem.ts`) são as do site, e o `AulasNaOrdemTest` compara. O app 1.3.0 não
  conhece o código e pula a fileira.
- **Cada aula conta sozinha** (`src/dominio/aulas-vistas.ts`, igual ao do site; o `AulasVistasTest` compara): vista com 90% dela, e o
  conteúdo concluído só com todas. Um link sem a aula espera a conta dizer onde a pessoa parou. O app 1.3.0 não manda as vistas, e o
  servidor cuida para ele não apagar as que já estavam lá.
- **No tablet, a tela usa a largura toda** (pedido do dono, 23/12/2026). Em pé, o miolo vai de uma margem à outra: nenhuma tela tem
  o próprio `maxWidth`. Deitado, as telas de lista, de texto e de formulário usam `useColuna()` (`src/ui/medidas.ts`), uma coluna de
  840 no meio, a mesma em todas, para a linha não ficar comprida demais. As de fotos e de vídeos (conteúdo, Novidades, Loja e item da
  Loja) usam a tela toda também deitado, com a foto de um lado e o texto do outro, e as fileiras vão até a borda. Os botões do alto
  ficam na linha do miolo; o voltar, no canto da tela. Só são estreitos o entrar, o cadastro, os avisos soltos e as janelas.
- **Confira cada tela em 360 px**, a largura mais comum no Android, e não só em 375: a aba "Comunidade" só cortava ali.
- **E com a letra do aparelho em 130% e em 200%, e em 320 px** (30/12/2026): muita gente aumenta a letra, quase sempre com o zoom de tela
  junto, que deixa a tela estreita (`TELA_ESTREITA`, em `src/ui/medidas.ts`).
  - `useLetraGrande()` (`src/ui/base.tsx`) vale nos dois casos: o nome de um botão, de uma aula ou de um conteúdo ganha linhas, em vez de
    acabar em "…", e o que divide a linha com ele (o "Perguntas" de cada aula, dois cartões lado a lado) vai para baixo.
  - O que é desenho não cresce (`allowFontScaling={false}`): o nome e os selos impressos numa capa, as iniciais, o número de um contador
    e o título de cada aba (`TituloDaAba`), que divide a linha com os botões. Com a capa do mesmo tamanho, a palavra quebraria no meio.
  - O resto cresce até um limite, para a palavra comprida caber na linha: `ATE_ONDE_CRESCE`, no `Texto`, e `maxFontSizeMultiplier` nos
    botões, no cabeçalho, no destaque do Início e na barra de abas, que se alarga junto.
  - Um cartão com altura mínima leva também `paddingVertical`: com mais linhas, o texto encostava na borda.
- **Toda tela com campo de texto rola com a `RolagemDeCampos`** (`src/ui/rolagem.tsx`), nunca com `ScrollView` e
  `KeyboardAvoidingView`: o campo em uso fica à vista em pé, deitado e depois de girar. O que fica preso embaixo, como a resposta do
  mural, sobe com o `SobeComOTeclado`, e a distância até o pé da tela é a de `noPeDaTela()` (`tema.ts`), por causa da barra de botões
  do Android.
  - Depois de um giro, o `KeyboardController` pode dizer que o teclado está fechado com ele aberto. Para saber, ouça os
    `KeyboardEvents`.
  - O que se escolhe numa folha roda em `depoisDeFechar()` (`folha.tsx`): com a folha ainda saindo, o teclado abre por cima do
    campo.
  - O `react-native-keyboard-controller` está preso na 1.22.9 e fora do `expo install --check` (`package.json`). A versão que o SDK 58
    sugere faz a conversa pular quando uma janela abre com o teclado aberto, e as mais novas não rodam no Expo Go dele. Num SDK
    novo, confira se ainda precisa.
- A página do conteúdo toca o trailer sem som, com botão para ligar (`src/ui/previa.tsx`); quem pediu menos movimento no
  aparelho vê só a capa.
- **Clipes** (`src/app/(abas)/clipes.tsx`, `src/ui/clipe.tsx` e a fila em `src/dominio/clipes.ts`): vídeos em pé, um por tela.
  - Arrastar passa de um em um; tocar pausa; o vídeo recomeça quando acaba; arrastar a barra do tempo leva a outro ponto.
  - Começa sem som, e o som ligado vale para os seguintes. O círculo com a capa abre o conteúdo, e Voltar traz ao mesmo clipe.
  - A fila traz um clipe de cada conteúdo antes do segundo de qualquer um. Primeiro os não começados e indicados, por último
    os concluídos, e a ordem muda a cada dia.
  - São só três players, reaproveitados: o de agora, o anterior e o próximo, que já carrega parado no primeiro quadro. Eles
    usam `player-do-app.html` com `&clipe=1`, então o site precisa ir ao ar antes do app.
- **Perguntas das aulas** (`src/dominio/perguntas.ts`, `src/api/perguntas.ts` e `src/ui/perguntas.tsx`):
  - do líder: `/perguntas/[id]` (as da aula, pelo player ou pela página do conteúdo), `/perguntar` (ao mentor; o que é da
    plataforma leva ao Suporte, com a aula) e `/minhas-perguntas`. No player, "Perguntas" pausa o vídeo, e "aos 01:35" volta a ele
    naquele ponto (`src/ui/ponto-do-video.ts`);
  - do mentor: `/mentor` (sem resposta, respondidas e os avisos por e-mail) e `/mentor/responder`. No Início, um atalho diz
    quantas esperam;
  - o que a pessoa começou a escrever fica em `rascunhos.json`, no aparelho, até ela enviar (`src/api/rascunhos.ts`).
- **Página do mentor** (`src/app/mentores/[id].tsx`, as partes em `src/ui/partes-do-mentor.tsx` e as contas em
  `src/dominio/mentores.ts`): a mesma do site, uma só, com a capa, o índice fixo, os conteúdos, as dúvidas, a comunidade e o
  "Sobre". `?parte=comunidade` já chega na parte dela.
  - Quem toca num mentor usa `useAbrirPerfil()` (`src/ui/abrir-perfil.ts`), que manda o mentor para esta página e o líder
    para `/lider/[codigo]`. O `/lider/[codigo]` de um mentor também leva para cá.
  - `/perguntar?mentor=<id>` pergunta ao mentor, com a escolha do conteúdo e da aula. `/post/[id]?resposta=<id>` abre a
    conversa já na resposta.
- **Mensagens** (`src/app/mensagens/`, as partes em `src/ui/mensagens/`, as regras em `src/dominio/mensagens.ts` e os dados em
  `src/api/mensagens.ts`): conversas de duas pessoas. O que vale para o site e o app está em "Mensagens entre líderes", no README
  da raiz.
  - `/mensagens` é a lista e `/mensagens/[codigo]`, a conversa, pelo código do perfil da outra pessoa. Com `?mensagem=<número>`, que é
    como chegam a busca, os avisos e os combinados, ela já abre naquela mensagem. Na mesma pasta: `nova`,
    `pedidos`, `arquivadas`, `ajustes`, `cuidados` e `denunciar`; por cima da conversa abrem `aula`, `combinado`, `como-foi`, `olhares`
    e `responder-olhares`.
  - No tablet deitado são duas colunas: a lista fica no `_layout.tsx` da pasta, e a conversa, ao lado. Quem chega por um aviso tem a
    lista atrás (`anchor` e `withAnchor`), e Voltar leva a ela.
  - **Só um pedaço da conversa fica montado** (`janela.ts`: até 150 mensagens, em volta do que a pessoa vê). A lista não é
    virtualizada, porque o teclado empurra a conversa inteira (`KeyboardChatScrollView`). Para levar a outro ponto, mude o `lugar`:
    refeita com o teclado aberto, a lista esquece o espaço que ele ocupa.
  - **O que está saindo** fica na `caixa-de-saida.ts`, com até 20 s por tentativa, e tenta de novo quando a internet volta ou troca de
    caminho (`rede.ts`). Toda chamada do app tem limite (`cliente.ts`: 40 s, ou 120 s com arquivo): no Android, sem ele, uma rede
    morta prende a tela.
  - **Uma tela que grava usa `useChaveDoEnvio()`**, para "Tentar de novo" não mandar duas vezes. Uma busca usa `usePausa()`.
  - O tempo real (`tempo-real.ts`) só avisa. No navegador ele não existe, porque o WebSocket de lá não leva o token: vale a
    consulta de tempos em tempos, a mesma de quando a linha cai.
  - O que abre por cima de uma tela sem ser outra tela (a busca, um passo, a lista de aulas do player) usa `useVoltarDoAndroid()`: o
    "voltar" do aparelho fecha só aquilo. Uma tela que pergunta antes de perder o texto no X (`escrever.tsx`) pergunta também no
    "voltar", e no iPhone deixa de descer com o dedo (`gestureEnabled`). Uma janela (`Folha`, `Dialogo`) já fecha sozinha.
- **Suporte** (`src/app/suporte/`, as partes em `src/ui/suporte/`, as regras em `src/dominio/suporte.ts` e os dados em
  `src/api/suporte.ts`): a conversa ao vivo com a equipe. O que vale para o site e o app está em "Suporte (atendimento ao vivo)", no
  README da raiz.
  - `/suporte` é o começo (os assuntos e as dicas), `/suporte/[id]`, a conversa, e `/suporte/atendimentos`, os anteriores. Quem abre o
    Suporte de dentro de uma aula leva a aula junto (`sobreAAula()`), e a pessoa pode tirar.
  - **A barra** (`src/ui/suporte/barra.tsx`), desenhada uma vez só na raiz, acompanha a pessoa pelo app enquanto há um atendimento
    aberto. Onde há algo preso no pé da tela (`SO_QUANDO_CHAMA`), ela só aparece quando a equipe chama, no alto, e as telas descem
    (`ocupaOAlto()`, em `src/ui/medidas.ts`). Com o teclado aberto, ela espera. Uma tela nova com algo preso embaixo entra na lista.
  - O app guarda um atendimento só, o aberto. Um encerrado nunca toma o lugar dele, e o número do ícone é sempre a conta do servidor.
  - O que está saindo fica no aparelho por até 24 horas e sai uma vez só, mesmo com o app fechado no meio. Uma conta com a hora de agora
    usa o relógio do servidor (`agoraNoServidor()`, em `src/api/cliente.ts`): o do aparelho pode estar errado.
  - As imagens vêm só da galeria, pelo seletor do sistema, que não pede permissão. Um campo que pode sumir da tela com o teclado aberto
    usa `useSoltarOCampo()` (`src/ui/campo-aberto.ts`): sem isso, o Android deixa o teclado aberto sem campo.
  - A lista é a mesma das Mensagens (`src/ui/mensagens/lista-da-conversa.tsx`). Um giro, ou o teclado, muda a altura dela sem rolar, e a
    conta do que a pessoa já viu é refeita depois (`acompanharOGiro`). Quem mexe nela testa as duas conversas, em pé e deitado, também
    abrindo a conversa a partir do player deitado.
  - No navegador não há tempo real: a conversa aberta é consultada a cada 4 segundos.
- **Compartilhar** (`src/ui/compartilhar.ts` e `src/ui/folha-de-compartilhar.tsx`): uma folha só, na raiz, que a página do
  conteúdo, os Clipes e o player abrem com `useCompartilhar()`. O site tem a mesma janela
  (`frontend/src/app/portal/compartilhar/`): quem muda uma confere a outra.
  - Manda o conteúdo, ou a aula que está na tela (do começo ou do ponto em que a pessoa está), para até 5 conversas
    (`PESSOAS_POR_VEZ`) com um recado só. Se uma falhar, só ela continua escolhida, e tentar de novo não repete as outras.
    Quem terminou tudo compartilha o conteúdo, não a última aula.
  - "Outros apps" é o compartilhar do aparelho. A conta da equipe, que não tem mensagens, e os conteúdos em breve vão direto a ele.
  - O vídeo que está atrás espera a folha fechar (`useCompartilhando`). Uma tela nova com vídeo e "Compartilhar" faz o mesmo.
- O tablet gira; o celular fica em pé e só deita no player (`src/ui/giro.ts`). **Toda janela (`Modal`) leva
  `supportedOrientations={POSICOES}`** (`src/ui/folha.tsx`): sem isso, no iPhone, ela só aceita ficar em pé, e o iOS derruba o app se ela
  abrir por cima do player deitado.
- **No iPad,** o app de iPhone abre numa janela, e os botões dela ficariam por cima do "Voltar". O `plugins/janela-no-ipad.js` os leva para
  uma faixa acima do app. Se o Expo mudar o arquivo que ele altera, o build para com erro.
- "Remover da fileira" grava `foraDoContinuar` no progresso, que o site também respeita
  (`frontend/src/app/portal/portal-estado.ts`). Assistir de novo traz o conteúdo de volta.

## O plano pago e as compras

O que o plano abre, quem tranca e como ligar as duas lojas: "Planos e assinaturas", no README da raiz. No app:

- **Três modos, decididos no build** (`EXPO_PUBLIC_PLANOS`, lido em `src/dominio/planos.ts`), nunca à distância. Os três precisam funcionar:

  | Valor | O que o app faz |
  | --- | --- |
  | `sim` | Mostra o Premium e vende pela loja do aparelho, com o preço dela. Nenhum texto cita outro lugar para assinar |
  | `site` | Mostra o Premium inteiro, não vende nada e diz, só em texto, que a assinatura é feita no site: sem link, sem botão para lá e sem preço. Quem assinou volta ao app (ou toca em "Já assinei"), e tudo se abre. Só no Android: no iPhone, é o mesmo que vazio |
  | vazio (ou `nada`) | Não fala de plano nem de preço: o que está fechado só "não abre na sua conta", com o que dá para assistir |

- **O `site` é o que o Google chama de app só de consumo**
  ([regra](https://support.google.com/googleplay/android-developer/answer/10281818)). A Apple não tem isso: conteúdo pago à mostra pede a
  venda por ela. Se um dia os links do portal abrirem o app (App Links), `/portal-lider/entrar` e `/portal-lider/planos` ficam de fora: é
  no navegador que essa pessoa assina.
- **Qual está ligado:** o `app/.env.local` desta máquina usa `sim`. No `eas.json`, **`production` ainda não tem a variável**: ela entra antes
  de gerar a versão que vai para a revisão, com as páginas públicas já no ar (o `TextosIguaisTest`, no servidor, confere). Cada loja pode
  ter o seu modo:

  ```json
  "production": {
    "autoIncrement": true,
    "env": { "EXPO_PUBLIC_API_URL": "https://app.liderancaadulta.com.br" },
    "android": { "env": { "EXPO_PUBLIC_PLANOS": "site" } },
    "ios": { "env": { "EXPO_PUBLIC_PLANOS": "sim" } }
  }
  ```

  Confira antes de gerar: `npx.cmd eas-cli@latest config --profile production --platform android --eas-json-only`. Fora do `sim`, o app do
  Android sai sem a permissão de cobrar, e o do iPhone, sem "Histórico de compras" no manifesto (`app.config.js`).
- **A câmera e o wi-fi vão como opcionais no Android** (`semExigir`, em `app.config.js`). Sem isso, a Play Store entende que o app precisa
  deles e o esconde dos aparelhos sem câmera traseira.
- **As páginas nossas que o app abre no navegador** (os Termos, a política, um certificado, a decisão da moderação) vão por
  `enderecoDaPagina()` (`src/api/cliente.ts`), com `?no-app`. Assim, o site tira delas os caminhos para o portal: as lojas não deixam um app
  abrir uma página que acabe num pagamento.
- **Todo "Desbloquear" chama `mostrarPlano()`** (`src/ui/planos/abrir.ts`), que abre a tela única (`src/app/planos.tsx`). Depois da compra, ela
  dá lugar a `tudo-aberto`. Meu plano (`src/app/meu-plano.tsx`) mostra a assinatura, cancela, devolve e restaura.
- **Uma aula exclusiva** toca com um bilhete de 10 minutos, pedido em `POST /api/portal/player`: o app nunca recebe o código do vídeo. As
  abertas, os trailers e os clipes continuam pelo número.
- **A compra** (`src/api/compras.ts`, com a biblioteca `expo-iap`): o servidor abre a compra e devolve um código, a loja cobra com o código
  junto, o app leva o comprovante e o servidor pergunta à loja antes de abrir o plano. Só então a compra é dada por encerrada. O que ficou
  no meio (o app fechou, a rede caiu) se resolve sozinho ao abrir, e "Restaurar compras" faz o mesmo a pedido.
- **O preço da tela é o da loja,** nunca o do nosso servidor. Sem loja no aparelho, a tela mostra o plano e não vende.
- **Em desenvolvimento** (navegador e Expo Go), a loja é de mentira: uma janela "Compra de teste" aprova ou recusa, e só um servidor com
  `PAGAMENTOS_PROVEDOR=simulado` aceita o comprovante. No navegador, `localStorage` `loja.simulada` = `apple` mostra os textos do iPhone.
- **Compra de verdade em teste** pede o app instalado por um build nosso (a `expo-iap` tem código nativo): no iPhone, pelo TestFlight, sem
  cobrança; no Android, pelo teste interno, com o e-mail cadastrado como testador de licença no Play Console.

## Builds e lojas (EAS)

- `eas.json` tem sete perfis:
  - `development`: lê o código deste computador (Metro) e recebe push;
  - `cabo`: o formato final das lojas, mas falando com o servidor deste computador pelo cabo (`adb reverse` das portas 8080 e
    4200). Só ele e o `prova` aceitam endereço sem https (`app.config.js`). Serve para testar o que só aparece no formato final,
    como abrir o app fechado pelo toque num aviso. O aparelho com o app da loja o recusa (a assinatura é outra);
  - `prova`: o mesmo, com outro nome ("LA prova") e outro identificador, para ficar ao lado do app da loja. Não recebe push nem vende: a
    loja não conhece esse identificador. Serve para ver se o app ainda monta e abre depois de mexer numa biblioteca com código nativo,
    como a das compras. No iPhone, sai para o simulador, sem credencial nenhuma;
  - `prova-sem-venda`: o `prova` com `EXPO_PUBLIC_PLANOS=site`, para ver no formato final o app do Android que mostra o Premium e não vende;
  - `prova-das-lojas`: o `prova` sem nenhum plano, como o `production` de hoje. É o que se testa no aparelho antes de mandar às lojas;
  - `preview`: APK para testar, com o servidor de produção;
  - `production`: o das lojas (a versão sobe sozinha, `appVersionSource: remote`).
- **O app que não vende sai sem a biblioteca das compras.** Antes de instalar os pacotes, o EAS roda `plugins/sem-as-compras.js` (o script
  `eas-build-pre-install` do `package.json`): com `EXPO_PUBLIC_PLANOS` diferente de `sim`, a `expo-iap` não entra no código nativo, e o
  `app.config.js` tira o plugin dela. No dia de vender, basta o `sim`.
- **O gesto novo de voltar do Android fica desligado** (`predictiveBackGestureEnabled: false`, no `app.json`). Com ele ligado, o React Native
  0.88 só recebe o "voltar" no Android 16 em diante (`ReactActivity.java`): no 13, no 14 e no 15, o "voltar" de qualquer tela fecha o app. O
  Expo Go não mostra esse defeito, e a 1.3.0 e as anteriores o têm. Por isso, antes de mandar uma versão às lojas, ela passa pelo tablet no
  formato final (perfil `prova-das-lojas`): abrir um conteúdo, uma conversa e uma aula, e voltar de cada um pelo botão do Android.
- Identificador nas duas lojas: `br.com.liderancaadulta.app`. Quem publica é a empresa dona do conteúdo, com a conta
  de desenvolvedor dela (Apple Developer e Google Play Console).
- Já preparado para a revisão das lojas:
  - excluir a conta dentro do app (Meu perfil e Minha jornada) e na web em `/excluir-conta`;
  - o aceite dos Termos de uso antes de publicar ou conversar, com a pergunta dos 18 anos;
  - denunciar (post, resposta, perfil, pergunta de aula e conversa) e bloquear, com o bloqueio nos dois sentidos, filtrado no servidor;
  - a conta dos revisores, criada no painel com tudo preenchido ("A conta dos revisores das lojas", no README da raiz);
  - o manifesto de privacidade da Apple (`ios.privacyManifests` em `app.json`) e as permissões que o Android não
    precisa bloqueadas (`android.blockedPermissions`); a câmera só pede permissão quando a pessoa tira a foto do perfil.
- A política de privacidade já existe, em `/privacidade` no site (o que ela diz e onde está cada prazo: "Política de privacidade" no
  `README.md` da raiz). Falta nela o encarregado dos dados, e a revisão jurídica. Vale o mesmo para os Termos.
- **Antes de cada envio às lojas:**
  1. no painel, Usuários, Conta dos revisores das lojas: "Refazer os dados". O ranking recomeça no dia 1º, e uma conta vazia parece um app
     quebrado;
  2. alguém marcado para atender no Suporte e alguém no plantão das denúncias: o revisor escreve, denuncia e espera a resposta;
  3. os formulários de privacidade (App Privacy e Data safety), a política e `privacyManifests` dizendo o mesmo, e as notas da revisão só com o
     que já é verdade. No próximo envio entra nos dois o tipo que as lojas chamam de "Diagnóstico" (na Apple, "Outros dados de diagnóstico",
     sem ligação com a pessoa). São dados técnicos: o player da Panda Video manda a qualidade, a velocidade da rede e os erros do vídeo. Não tem
     nada a ver com o diagnóstico do líder, que o app não tem;
  4. nada desligado pela metade: o que o servidor ainda não oferece sai do app;
  5. com o plano pago: as vendas ligadas em produção, a assinatura `premium_mensal` criada nas duas lojas e enviada junto com a versão, a
     ficha dizendo que uma parte dos conteúdos é da assinatura, "Histórico de compras" nos formulários de privacidade (o
     manifesto da Apple já o ganha sozinho, em `app.config.js`), a classificação do Google refeita (o app passa a vender) e, para o revisor, uma conta que assiste a tudo e outra no plano gratuito, para ver a compra.
- Antes de gerar o das lojas: `npx.cmd expo install --check` (as versões que combinam com o SDK) e o servidor já publicado. Quem
  decide se um aparelho recebe os avisos das conversas é a `version` do `app.json`: só da 1.1.0 em diante.
- **`expo-image` e `expo-image-manipulator` são compilados no build do iPhone** (`buildFromSource`, em `package.json`), e não baixados
  prontos. Mudou essa lista? O primeiro build do iPhone depois dela leva `--clear-cache`.
- Nada de credenciais no repositório (ele é público): as chaves de assinatura e as do push ficam no EAS.
- Só a pasta `app/` sobe para a Expo: o `.easignore` da raiz deixa o resto do repositório e os segredos de fora. Ele substitui o
  `.gitignore` no envio, então um segredo novo precisa entrar nos dois. Para ver o pacote sem enviar:
  `npx.cmd eas-cli@latest build:inspect -p android -e development -s archive -o <pasta>`.
- O projeto na Expo é `@eglauco/lideranca-adulta` (o `projectId` está em `app.json`). A conta da Expo só gera os builds;
  quem aparece nas lojas é a dona do app em cada uma.
- **Google Play, conta pessoal:** a criada depois de 13/11/2023 precisa de um teste fechado com pelo menos 12 pessoas por 14
  dias seguidos antes de pedir a produção
  ([regra do Google](https://support.google.com/googleplay/android-developer/answer/14151465)). A dona deste app é de empresa desde
  30/12/2026: o Play Console deixou de pedir o teste, e a página de Produção já deixa criar uma versão.
- **Conta que passa de pessoa para empresa:** na Apple, nenhum build sobe, nem para o TestFlight, enquanto a mudança está em
  andamento, e ela não avisa o dia em que começa: suba antes. No Google, espere 72 horas depois da troca para enviar um app
  ([regra do Google](https://support.google.com/googleplay/android-developer/answer/16260648)).
- **Apple:** só o titular da conta (Account Holder) aceita os contratos novos, e identificador, perfil e chaves saem do login dele ou
  de um Admin com esse acesso ([papéis da Apple](https://developer.apple.com/help/account/keys/create-a-private-key/)).

## Avisos no celular (push)

O servidor decide o que toca e quando (README da raiz, "Avisos no celular (push)"). No app:

| Onde | O que faz |
| --- | --- |
| `src/dominio/push.ts` | Os assuntos e os canais (iguais a `AssuntoDoPush.java`), os textos do convite e a regra de quando convidar. |
| `src/api/push.ts` | A permissão, o endereço do aparelho, ligar, desligar e testar. |
| `src/ui/push.tsx` | Quem ouve o toque no aviso, o convite (folha) e o cartão de Avisos. |
| `src/app/avisos-no-celular.tsx` | A tela: este celular, os assuntos e "Enviar um aviso para conferir". |
| `src/api/push-simulado.ts` | Só na web em desenvolvimento: finge a permissão, para testar as telas no navegador. |

- **A permissão só é pedida depois de um convite nosso**, no momento em que faz sentido: ao pedir um lembrete, publicar ou
  responder na comunidade, fazer um pedido na Loja ou em Avisos. No Android, "Agora não" vale 30 dias, e são no máximo 3 convites. No
  iPhone, a folha tem um botão só, "Continuar", que leva à pergunta do sistema: a Apple pede um botão só antes dela.
- **Mensagens e Suporte:** são três canais, `mensagens`, `suporte` e `mensagens-noite` (das 21h às 8h, sem som), que só existem a partir
  do app 1.1.0. O servidor não manda aviso de conversa a um app mais antigo, porque o Android não mostra nada num canal que ele não tem.
  Abrir a conversa tira da bandeja os avisos dela. O do Suporte abre direto no atendimento e toca também à noite, se a pessoa escreveu
  há menos de meia hora.
- **O Expo Go não recebe push.** Para ver um aviso chegar, é preciso o app instalado por um build nosso.
- No navegador, `localStorage` `push.simulado` = `bloqueado` mostra a tela de quem negou; apague a chave para recomeçar.

### Ligar no Android (uma vez)

1. Feito em 22/12/2026: o projeto `lideranca-adulta` no [Firebase](https://console.firebase.google.com) (plano gratuito, sem
   Analytics e sem Gemini) com o app Android `br.com.liderancaadulta.app`.
2. Feito: `app/google-services.json`, que o `app.config.js` encontra sozinho. Para baixar de novo: Configurações do projeto,
   Geral, Seus apps.
3. Feito: a chave privada do Firebase (Configurações do projeto, Contas de serviço), enviada em expo.dev, Credentials, Android,
   `br.com.liderancaadulta.app`, FCM V1 service account key. **Esse JSON é segredo**: não vai para o Git (o `.gitignore` já
   barra `*firebase-adminsdk*.json`) nem para mensagens, e sai do computador depois do envio.
4. Gere o app e instale no aparelho pelo link que aparece no fim:

```powershell
npx.cmd eas-cli@latest build --profile development --platform android
```

Com esse app instalado, tudo continua como no Expo Go (o cabo e o `npx.cmd expo start`), só que os avisos chegam. Para o
servidor local mandar de verdade, ponha `PUSH_PROVEDOR=expo` no `backend/.env` e reinicie-o.

- **O ícone do aviso** (`assets/marca/notificacao.png`) fica dentro do app: mudou o desenho, precisa de um build novo. Ele é só
  branco e transparente, e o gerador (`scripts/marca/gerar.mjs`, na raiz) para com erro se a imagem sair vazia (foi o que aconteceu no primeiro
  build: a barra do Android mostrava um espaço em branco).
- **App fechado no perfil `development`:** o toque no aviso abre o app, mas não a tela do aviso, porque o iniciador de
  desenvolvimento recria a abertura e perde os dados. Para testar esse caso, use o perfil `cabo` (nele, comunidade, Loja e
  estreia abriram a tela certa em 22/12/2026).
- **O aviso demora ou não chega no Android:** pode ser a conexão do aparelho com o Google, que morre parada e só se refaz no
  próximo sinal de vida (até uns 30 minutos). Para ver:
  `adb shell dumpsys activity service com.google.android.gms/.gcm.GcmService` (procure `Connected` e `Received`). Sem rede, o
  Google guarda só um aviso por aparelho; os outros ficam no sino.
- Das 21h às 8h (no fuso do aparelho) só o "Enviar um aviso para conferir" toca. Para testar de madrugada, `PUSH_SILENCIO=false` no
  `backend/.env`, e tire depois.

### Ligar no iPhone (uma vez)

Feito em 22/12/2026: a chave dos avisos da equipe do cliente já estava guardada na Expo e foi ligada ao app (expo.dev,
Credentials, iOS, `br.com.liderancaadulta.app`). O Expo Go do iPhone também não recebe avisos: teste pelo TestFlight.

### Ao publicar

No Railway, `PUSH_PROVEDOR=expo` (ligado em 22/12/2026), com o servidor sempre publicado antes do app.

## Google Play

- O app foi criado em 22/12/2026, na conta de desenvolvedor de quem é dono do app, grátis, com o pacote
  `br.com.liderancaadulta.app` (não muda mais). Os testadores do **teste interno** ficam na lista "Testadores Liderança
  Adulta" (até 100 e-mails, o da conta Google usada na Play Store do aparelho).
- Uma versão nova, sempre com o servidor já publicado:

```powershell
npx.cmd eas-cli@latest build --profile production --platform android
```

```powershell
npx.cmd eas-cli@latest submit --profile production --platform android --latest
```

  O envio deixa um rascunho em Testar e lançar, Teste interno; falta só conferir e lançar. O código da versão sobe sozinho.
  **Ele também manda para a análise do Google o que já estiver salvo no Play Console** (a ficha, as declarações, os dados de acesso): foi
  assim em 26 e em 30/12/2026. Antes, olhe "Visão geral da publicação". O que está só como rascunho na página do app não vai.
- **O número da versão** (`version`, em `app.json`) sobe à mão quando muda o que a pessoa vê. É por ele que o servidor sabe qual app está
  falando, e a página da versão na App Store Connect precisa dizer o mesmo.
- **Aposentar uma versão.** O app lê, ao abrir e de hora em hora, o que o servidor diz das versões (`src/ui/versao-do-app.tsx`). Abaixo de
  `APP_VERSAO_MINIMA`, só aparece "Atualize o aplicativo", com o botão da loja; abaixo de `APP_VERSAO_RECOMENDADA`, um recado por semana.
  Suba a mínima só depois de a versão nova estar no ar nas duas lojas, e nunca acima da que está em análise. As versões até a 1.3.0 não leem
  isso.
- **A chave do envio** é da conta de serviço `envio-para-a-loja`, do projeto `lideranca-adulta` no Google Cloud. No Play Console, ela
  só vê o Liderança Adulta e só libera versões de teste, nunca produção. O arquivo fica fora do repositório, na pasta
  `chaves-lideranca-adulta/` ao lado dele (o caminho está em `submit.production` do `eas.json`). **É segredo**, como as outras
  chaves. Para cancelar: Google Cloud, IAM e admin, Contas de serviço, Chaves.
- **O teste interno** não pede ficha da loja nem formulários, mas não conta para os 12 testadores por 14 dias. Quem conta é o
  **teste fechado**, que só abre depois de terminar a configuração do app: política de privacidade, segurança dos dados,
  classificação indicativa, público-alvo, acesso para a revisão, ícone, imagens e descrição.
- O app instalado pela Play Store e o instalado por um build da Expo têm assinaturas diferentes: desinstale um antes de instalar o
  outro.

## App Store (TestFlight)

- O app foi criado em 22/12/2026 na App Store Connect da equipe do cliente (o `ascAppId` está em `submit.production.ios` do
  `eas.json`), com o mesmo identificador do Android. O grupo de teste interno é "Equipe do app"; só entra nele quem tem
  usuário na App Store Connect da equipe, e as versões novas chegam sozinhas.
- Uma versão nova, sempre com o servidor já publicado:

```powershell
npx.cmd eas-cli@latest build --profile production --platform ios --non-interactive
```

```powershell
npx.cmd eas-cli@latest submit --profile production --platform ios --latest --no-auto-testflight-setup
```

  A Apple processa a versão em alguns minutos e avisa por e-mail. O `--no-auto-testflight-setup` evita que a Expo crie um grupo
  próprio e convide todos os administradores da equipe.
- **Sem login da Apple no terminal:** a Apple recusa o login do EAS (código -900007). O identificador (com Push Notifications) e
  o perfil "Lideranca Adulta App Store" foram criados em developer.apple.com pelo titular, e o perfil foi enviado em expo.dev.
  O certificado e o perfil valem até 24/06/2027: antes disso, gere os dois de novo pelo mesmo caminho.
- Sair do TestFlight para a loja pede a ficha completa: `/privacidade`, `/suporte`, App Privacy, fotos das telas, a conta de
  demonstração, as notas da revisão, a classificação etária e, para a União Europeia, o status de comerciante.

## Depois

- Conferir num celular a vibração leve dos botões no formato final (o tablet de teste não vibra): o Android avisa que o
  `expo-haptics` pode falhar com o código encurtado. Se falhar, os botões funcionam do mesmo jeito, só não vibram.
- O botão de legendas no player: o site já mostra as da Panda Video; aqui, falta o botão e a ordem na página do player.
- Imagem dentro do aviso (a capa do conteúdo): no iPhone, pede uma extensão própria.
