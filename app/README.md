# Liderança Adulta (app)

O Portal do Líder como app para Android e iOS: Expo SDK 58, React Native 0.88, expo-router (rotas tipadas) e React
Compiler. O uso é parecido com o da Netflix (abas embaixo, fileiras, capa grande), com a marca própria. A conta é a
mesma do Portal do Líder; no app, o cadastro é direto, sem o diagnóstico.

## Rodando nesta máquina

- O preview "app" de `.claude/launch.json` sobe o Expo na web (porta 8081). Para o celular: `npx.cmd expo start` e o
  app de desenvolvimento.
- `app/.env.local` (fora do git) aponta para o servidor local: `EXPO_PUBLIC_API_URL=http://localhost:8080` e
  `EXPO_PUBLIC_SITE_URL=http://localhost:4200` (o site serve `player-do-app.html`, onde o Vimeo toca).
- Antes de dar por pronto: `npx.cmd tsc --noEmit`, `npx.cmd eslint src` e `npx.cmd prettier --check src`.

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

## Onde fica cada coisa

| Pasta | O que tem |
| --- | --- |
| `src/app/` | As telas (rotas do expo-router). As abas: Início, Comunidade, Buscar e Minha jornada. |
| `src/api/` | A sessão (token no cofre do aparelho, `Authorization: Bearer`), as consultas (TanStack Query) e as ações. |
| `src/dominio/` | As regras copiadas do site (catálogo, estado, fileiras, jornada, ranking, Loja, comunidade, e-mail, WhatsApp). Cada arquivo diz de onde veio: mude junto com o site. |
| `src/ui/` | Os componentes (botão, campo, folha, diálogo, cartazes, player) e o tema (`tema.ts`). |
| `scripts/gerar-marca.mjs` | Gera o ícone, a abertura e o favicon a partir da curva da carreira. |

O servidor do app fica em `/api/app/v1` (cadastro, entrar, código, senha, sair e excluir a conta); o resto é o mesmo
`/api/portal` do site, com o token no cabeçalho.

## O layout, medido no app da Netflix

As medidas vieram do app da Netflix num tablet de 800 x 1.280 dp e ficam em `src/ui/medidas.ts` (o uso é igual; nome,
logo, cores, fontes e artes são nossos). No celular elas foram calculadas a partir do tablet.

| | Celular | Tablet em pé | Tablet deitado |
| --- | --- | --- | --- |
| Cartazes por fileira | 3 e um pedaço | 4 e um pedaço | 6 e um pedaço |
| Fileira numerada (Top 10) | 2 e um pedaço | 3 | 4 e um pedaço |

- A barra de abas é uma pílula flutuante desenhada uma vez só, em `src/app/_layout.tsx`, e continua nas páginas de dentro
  (`COM_BARRA` em `src/ui/barra-de-abas.tsx`). Toda tela que rola usa `useEspacoDaBarra()` no fim, para a barra não cobrir
  nada.
- No Início, os atalhos (Trilhas, Palestras, Novidades, Categorias) somem ao descer e voltam ao subir.
- A página do conteúdo toca o trailer sem som, com botão para ligar (`src/ui/previa.tsx`); quem pediu menos movimento no
  aparelho vê só a capa.
- O tablet gira; o celular fica em pé e só deita no player (`src/ui/giro.ts`).
- "Remover da fileira" grava `foraDoContinuar` no progresso, que o site também respeita
  (`frontend/src/app/portal/portal-estado.ts`). Assistir de novo traz o conteúdo de volta.

## Builds e lojas (EAS)

- `eas.json` tem quatro perfis:
  - `development`: lê o código deste computador (Metro) e recebe push;
  - `cabo`: o formato final das lojas, mas falando com o servidor deste computador pelo cabo (`adb reverse` das portas 8080 e
    4200). É o único que aceita endereço sem https (`app.config.js`). Serve para testar o que só aparece no formato final,
    como abrir o app fechado pelo toque num aviso;
  - `preview`: APK para testar, com o servidor de produção;
  - `production`: o das lojas (a versão sobe sozinha, `appVersionSource: remote`).
- Identificador nas duas lojas: `br.com.liderancaadulta.app`. Quem publica é a empresa dona do conteúdo, com a conta
  de desenvolvedor dela (Apple Developer e Google Play Console).
- Já preparado para a revisão das lojas:
  - excluir a conta dentro do app (Meu perfil e Minha jornada) e na web em `/excluir-conta`;
  - denunciar e bloquear na comunidade (o bloqueio vale nos dois sentidos e é filtrado no servidor);
  - o manifesto de privacidade da Apple (`ios.privacyManifests` em `app.json`) e as permissões que o Android não
    precisa bloqueadas (`android.blockedPermissions`); a câmera só pede permissão quando a pessoa tira a foto do perfil.
- Ainda falta antes de enviar: a página de política de privacidade (`/privacidade`, com o contato do encarregado de
  dados e revisão jurídica), uma conta de demonstração para a equipe de revisão, as fotos das telas e os formulários de
  privacidade das lojas (App Privacy e Data safety).
- Nada de credenciais no repositório (ele é público): as chaves de assinatura e as do push ficam no EAS.
- Só a pasta `app/` sobe para a Expo: o `.easignore` da raiz deixa o resto do repositório e os segredos de fora. Ele substitui o
  `.gitignore` no envio, então um segredo novo precisa entrar nos dois. Para ver o pacote sem enviar:
  `npx.cmd eas-cli@latest build:inspect -p android -e development -s archive -o <pasta>`.
- O projeto na Expo é `@eglauco/lideranca-adulta` (o `projectId` está em `app.json`). A conta da Expo só gera os builds;
  quem aparece nas lojas é a dona do app em cada uma.
- **Google Play, conta pessoal:** a criada depois de 13/11/2023 precisa de um teste fechado com pelo menos 12 pessoas por 14
  dias seguidos antes de pedir a produção
  ([regra do Google](https://support.google.com/googleplay/android-developer/answer/14151465)).
- **Apple:** só o titular da conta (Account Holder) aceita o contrato atualizado, e só ele ou um Admin cria a chave do
  push ([papéis da Apple](https://developer.apple.com/help/account/keys/create-a-private-key/)).

## Avisos no celular (push)

O servidor decide o que toca e quando (README da raiz, "Avisos no celular (push)"). No app:

| Onde | O que faz |
| --- | --- |
| `src/dominio/push.ts` | Os assuntos e os canais (iguais a `AssuntoDoPush.java`), os textos do convite e a regra de quando convidar. |
| `src/api/push.ts` | A permissão, o endereço do aparelho, ligar, desligar e testar. |
| `src/ui/push.tsx` | Quem ouve o toque no aviso, o convite (folha) e o cartão de Avisos. |
| `src/app/avisos-no-celular.tsx` | A tela: este celular, os assuntos e o aviso de teste. |
| `src/api/push-simulado.ts` | Só na web em desenvolvimento: finge a permissão, para testar as telas no navegador. |

- **A permissão só é pedida depois de um convite nosso**, no momento em que faz sentido: ao pedir um lembrete, publicar ou
  responder na comunidade, fazer um pedido na Loja ou em Avisos. "Agora não" vale 30 dias, e são no máximo 3 convites. O
  iPhone só pergunta uma vez, por isso o convite vem antes. Risco conhecido: a revisão da Apple às vezes implica com telas
  antes da permissão; se acontecer, tire o "Agora não" da folha.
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
  branco e transparente, e o `scripts/gerar-marca.mjs` para com erro se a imagem sair vazia (foi o que aconteceu no primeiro
  build: a barra do Android mostrava um espaço em branco).
- **App fechado no perfil `development`:** o toque no aviso abre o app, mas não a tela do aviso, porque o iniciador de
  desenvolvimento recria a abertura e perde os dados. Para testar esse caso, use o perfil `cabo` (nele, comunidade, Loja e
  estreia abriram a tela certa em 22/12/2026).
- **O aviso demora ou não chega no Android:** pode ser a conexão do aparelho com o Google, que morre parada e só se refaz no
  próximo sinal de vida (até uns 30 minutos). Para ver:
  `adb shell dumpsys activity service com.google.android.gms/.gcm.GcmService` (procure `Connected` e `Received`). Sem rede, o
  Google guarda só um aviso por aparelho; os outros ficam no sino.
- Das 21h às 8h (no fuso do aparelho) só o aviso de teste toca. Para testar de madrugada, `PUSH_SILENCIO=false` no
  `backend/.env`, e tire depois.

### Ligar no iPhone (uma vez)

1. O titular da conta aceita o contrato pendente em developer.apple.com.
2. O titular ou um Admin cria a chave do push. No primeiro build, o EAS cria sozinho se quem estiver no terminal entrar com
   um Apple ID que tenha esse papel. Com o papel de Developer, não dá: peça o papel de Admin ou peça a chave (`.p8`, que só
   pode ser baixada uma vez) e envie-a em expo.dev, Credentials, iOS.
3. Registre o iPhone de teste e gere o app:

```powershell
npx.cmd eas-cli@latest device:create
```

```powershell
npx.cmd eas-cli@latest build --profile development --platform ios
```

### Ao publicar

No Railway, `PUSH_PROVEDOR=expo`, com o servidor publicado antes do app.

## Depois

- Conferir num celular a vibração leve dos botões no formato final (o tablet de teste não vibra): o Android avisa que o
  `expo-haptics` pode falhar com o código encurtado. Se falhar, os botões funcionam do mesmo jeito, só não vibram.
- O player próprio (HLS) quando o plano do Vimeo permitir; até lá, o Vimeo toca dentro de `player-do-app.html`.
- Imagem dentro do aviso (a capa do conteúdo): no iPhone, pede uma extensão própria.
