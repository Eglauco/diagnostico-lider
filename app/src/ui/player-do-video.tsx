import { useImperativeHandle, useRef, type Ref } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';

import { SITE } from '@/api/cliente';

/** O que o app manda para a página do player (frontend/src/player-do-app/pagina.ts). */
export interface ComandoDoPlayer {
  tipo: 'play' | 'pause' | 'ir' | 'som' | 'velocidade' | 'clipe';
  segundos?: number;
  /** Do 'som' e do 'clipe': ligado ou mudo. */
  ligado?: boolean;
  /** Da 'velocidade': 1 é a normal. */
  valor?: number;
  /** Do 'clipe': o vídeo desta página (outro: troca sem recarregar; ver qualVideo), se é a vez dele e se volta ao começo ao parar. */
  em?: string;
  v?: string;
  h?: string;
  d?: number;
  tocar?: boolean;
  voltar?: boolean;
}

/** O que a página do player avisa ao app. */
export interface EventoDoPlayer {
  /** 'pagina': a página abriu e já escuta os comandos (o vídeo ainda carrega). */
  tipo: 'pagina' | 'pronto' | 'tempo' | 'tocando' | 'pausado' | 'fim' | 'carregando' | 'carregado' | 'erro';
  /** De que vídeo o aviso fala (a página dos clipes troca de vídeo). */
  video?: string;
  segundos?: number;
  duracao?: number;
  /** No 'pronto': se dá para mudar a velocidade deste vídeo. */
  velocidade?: boolean;
  /** No 'pausado': o aparelho não deixou tocar sozinho (é a pessoa que toca). */
  recusado?: boolean;
  mensagem?: string;
  /** No 'erro': a aula é de um conteúdo do plano pago, e esta abertura não provou que pode tocar. */
  fechada?: boolean;
  /** No 'erro': a permissão desta abertura venceu. É só pedir outra. */
  vencido?: boolean;
}

export interface ControleDoVideo {
  enviar(comando: ComandoDoPlayer): void;
}

export interface PropsDoVideo {
  /** O endereço da página do player, com o vídeo no hash. */
  endereco: string;
  aoEvento: (evento: EventoDoPlayer) => void;
  ref?: Ref<ControleDoVideo>;
}

/** Só a página do player e quem toca o vídeo abrem dentro da WebView; qualquer outro endereço é recusado. */
const PERMITIDOS = [`${SITE}/`, 'https://player.vimeo.com/', 'https://f.vimeocdn.com/'];
const DA_PANDA = /^https:\/\/player(-vz-[\w-]+)?(\.tv)?\.pandavideo\.com(\.br)?\//;
const podeAbrir = (url: string) =>
  url === 'about:blank' || DA_PANDA.test(url) || PERMITIDOS.some((lugar) => url.startsWith(lugar));

/**
 * No iPhone, a página de um vídeo não consegue mudar o volume, e a Panda Video não tem a ordem de tirar o som. Este script entra no
 * quadro dela e faz isso no próprio vídeo, quando a nossa página pede (noVideo() em frontend/src/app/portal/video/panda.ts).
 */
const TIRA_O_SOM = `(function () {
  if (!/\\.pandavideo\\.com(\\.br)?$/.test(location.hostname)) return;
  addEventListener('message', function (e) {
    var video = document.querySelector('video');
    if (video && e.data && typeof e.data.tirarOSom === 'boolean') video.muted = e.data.tirarOSom;
  });
})();
true;`;

/**
 * O vídeo no celular: a página do player do site numa WebView, porque a Panda Video e o Vimeo conferem o endereço de quem os abre. Os
 * toques ficam com os controles do app, por cima; a WebView só toca.
 */
export function PlayerDoVideo({ endereco, aoEvento, ref }: PropsDoVideo) {
  const webView = useRef<WebView<object>>(null);
  useImperativeHandle(ref, () => ({
    enviar(comando) {
      webView.current?.injectJavaScript(`window.receber && window.receber(${JSON.stringify(comando)}); true;`);
    },
  }));
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <WebView<object>
        ref={webView}
        source={{ uri: endereco }}
        style={estilos.web}
        containerStyle={estilos.web}
        originWhitelist={['https://*', 'http://*']}
        onShouldStartLoadWithRequest={(pedido) => podeAbrir(pedido.url)}
        javaScriptEnabled
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction={false}
        allowsFullscreenVideo={false}
        allowsAirPlayForMediaPlayback
        allowsBackForwardNavigationGestures={false}
        scrollEnabled={false}
        bounces={false}
        {...(Platform.OS === 'android'
          ? { setSupportMultipleWindows: false, overScrollMode: 'never', androidLayerType: 'hardware' }
          : {
              injectedJavaScriptBeforeContentLoaded: TIRA_O_SOM,
              injectedJavaScriptBeforeContentLoadedForMainFrameOnly: false,
            })}
        incognito
        onMessage={(e) => {
          try {
            aoEvento(JSON.parse(e.nativeEvent.data) as EventoDoPlayer);
          } catch {
            /* mensagem que não é do player */
          }
        }}
        // Sem a página de erro do aparelho: a mensagem e o "Tentar de novo" são os do player do app.
        renderError={() => <View style={[StyleSheet.absoluteFill, estilos.web]} />}
        onError={() =>
          aoEvento({ tipo: 'erro', mensagem: 'O vídeo não carregou. Confira a internet e tente de novo.' })
        }
        // O Android e o iOS fecham a página quando falta memória: sem isto, ficaria um quadro preto.
        onRenderProcessGone={() => aoEvento({ tipo: 'erro', mensagem: 'O vídeo parou. Tente de novo.' })}
        onContentProcessDidTerminate={() => aoEvento({ tipo: 'erro', mensagem: 'O vídeo parou. Tente de novo.' })}
        onHttpError={() => aoEvento({ tipo: 'erro', mensagem: 'O vídeo não carregou agora. Tente de novo.' })}
      />
    </View>
  );
}

const estilos = StyleSheet.create({
  web: { flex: 1, backgroundColor: '#000' },
});
