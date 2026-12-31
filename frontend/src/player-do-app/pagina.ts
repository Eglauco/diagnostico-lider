import type { Video } from '../app/portal/catalogo';
import { montarTocador } from '../app/portal/video/montar-tocador';
import type { AvisoDoTocador, OpcoesDoTocador, Tocador } from '../app/portal/video/tocador';

/*
 * A página do player do app Liderança Adulta (21/12/2026). O app a abre numa WebView (no celular) ou num iframe (no navegador, em
 * desenvolvimento), para o vídeo tocar com o endereço do portal: a Panda Video e o Vimeo só tocam nos sites liberados na conta.
 *
 * Os controles são os do app. Esta página só toca, com as mesmas peças do site (../app/portal/video), e avisa o app: pagina, pronto,
 * tempo, tocando, pausado, fim, carregando, carregado e erro. O app manda play, pause, ir, som, velocidade e clipe.
 *
 * O endereço traz o vídeo no hash: #em=<provedor>&v=<código>&h=<chave>, com &t=<segundo de onde começa>, &d=<segundos que o vídeo tem no
 * cadastro> e &mudo=1 (o trailer que toca sozinho na página do conteúdo). Sem "em", é do Vimeo: o app 1.3.0 e os anteriores não o mandam.
 *
 * A tela Clipes usa a mesma página com &clipe=1: o vídeo em pé recomeça quando acaba e, com &parado=1, espera a vez no primeiro quadro.
 * O comando clipe (em, v, h, d, tocar, ligado, voltar) troca o vídeo sem recarregar a página; os avisos trazem o vídeo de que falam.
 *
 * Uma aula exclusiva (só de quem tem o plano) vem com #b=<bilhete> no lugar do vídeo: o servidor dá o bilhete a quem pode assistir, ele
 * vale por minutos, e a página o troca pelo vídeo. Aberta só com o código de uma aula exclusiva, a página fecha o vídeo: um link copiado
 * não abre a aula para ninguém (backend/.../conteudos/BilhetesDoPlayer.java).
 *
 * O arquivo publicado (public/player-do-app.html) sai daqui: depois de mudar algo, rode `node scripts/player/gerar.mjs`.
 */

interface Comando {
  tipo?: 'play' | 'pause' | 'ir' | 'som' | 'velocidade' | 'clipe';
  segundos?: number;
  ligado?: boolean;
  valor?: number;
  em?: string;
  v?: string;
  h?: string;
  d?: number;
  tocar?: boolean;
  voltar?: boolean;
}

declare global {
  interface Window {
    ReactNativeWebView?: { postMessage(texto: string): void };
    receber?: (comando: Comando) => void;
  }
}

/** Um clipe que não apareceu depois disso não vai aparecer. */
const ESPERA_DO_CLIPE = 12_000;
/** De quanto em quanto tempo o app fica sabendo onde o vídeo está. */
const PASSO_DO_TEMPO = 240;
const NAO_CARREGOU = 'O vídeo não carregou. Confira a internet e tente de novo.';
const NAO_ABRE = 'Não conseguimos abrir este vídeo.';

const nativo = !!window.ReactNativeWebView;
const sozinha = !nativo && window.parent === window;
const tela = document.getElementById('tela')!;

let tocador: Tocador | null = null;
/** O vídeo na tela e a vez dele: o que chega de um que já saiu não conta. */
let atual: Video | null = null;
let vez = 0;
let duracao = 0;
let ultimoTempo = 0;
let mostrou = false;
/** O vídeo de agora não abriu: o próximo comando tenta de novo. */
let falhou = false;
/** O navegador só deixou sem som (nunca acontece no app instalado): espera o toque, e volta com som. */
let faltaOSom = false;

/** Nos clipes: se é para tocar (o próximo da fila espera parado) e se é com som. */
let clipe = false;
let tocar = true;
let comSom = false;

function avisar(mensagem: Record<string, unknown>): void {
  if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(mensagem));
  else if (!sozinha) window.parent.postMessage({ playerDoApp: mensagem }, '*');
}

const videoDe = (em?: string | null, v?: string | null, h?: string | null): Video => ({
  provedor: em === 'panda' || em === 's3' ? em : 'vimeo',
  id: v ?? '',
  chave: h || null,
});

function abrir(video: Video, inicio: number, mudo: boolean, esperado?: number): void {
  const minha = ++vez;
  atual = video;
  duracao = 0;
  ultimoTempo = 0;
  mostrou = false;
  falhou = false;
  faltaOSom = false;
  const opcoes: OpcoesDoTocador = {
    titulo: 'Vídeo',
    tocar: !clipe || tocar,
    noPrimeiroQuadro: clipe,
    inicio,
    mudo,
    repetir: clipe,
    esperado: esperado || undefined,
    somLivre: true,
  };
  if (!tocador?.trocar(video, opcoes)) {
    tocador?.desmontar();
    tocador = montarTocador(video, tela, opcoes, ouvir);
  }
  if (!tocador) {
    falhou = true;
    avisar({ tipo: 'erro', video: video.id, mensagem: NAO_ABRE });
  } else if (clipe)
    setTimeout(() => {
      if (minha === vez && !mostrou && !falhou) naoCarregou(NAO_CARREGOU);
    }, ESPERA_DO_CLIPE);
}

function naoCarregou(mensagem: string): void {
  falhou = true;
  avisar({ tipo: 'erro', video: atual?.id, mensagem });
}

function ouvir(aviso: AvisoDoTocador): void {
  const video = atual?.id;
  switch (aviso.tipo) {
    case 'pronto':
      duracao = aviso.duracao;
      avisar({ tipo: 'pronto', video, duracao, velocidade: aviso.velocidades && !clipe });
      if (clipe && tocar && comSom) tocador?.som(false);
      break;
    case 'tocando':
      avisar({ tipo: 'tocando', video });
      break;
    case 'pausado':
      avisar({ tipo: 'pausado', video, recusado: aviso.recusado });
      break;
    case 'esperando':
      avisar({ tipo: 'carregando', video });
      break;
    case 'andou':
      falhou = false;
      avisar({ tipo: 'carregado', video });
      break;
    case 'tempo': {
      if (aviso.duracao) duracao = aviso.duracao;
      if (!mostrou && !aviso.segundos) return;
      mostrou = true;
      const agora = Date.now();
      if (agora - ultimoTempo < PASSO_DO_TEMPO) return;
      ultimoTempo = agora;
      avisar({ tipo: 'tempo', video, segundos: aviso.segundos, duracao });
      break;
    }
    case 'mudo':
      if (clipe) break;
      faltaOSom = true;
      tocador?.pausar();
      avisar({ tipo: 'pausado', video, recusado: true });
      break;
    case 'acabou':
      avisar({ tipo: 'fim', video, duracao });
      break;
    case 'falhou':
      naoCarregou(aviso.motivo === 'equipe' ? NAO_ABRE : NAO_CARREGOU);
      break;
  }
}

/** Aberta fora do app, por um link copiado: diz para onde ir. */
function dizerParaOndeIr(): void {
  if (sozinha) document.getElementById('fechada')!.hidden = false;
}

/** A aula é só de quem tem o plano, e esta página não provou que pode abrir. */
function fechar(v: string): void {
  vez++;
  tocador?.desmontar();
  tocador = null;
  atual = null;
  avisar({
    tipo: 'erro',
    video: v,
    fechada: true,
    mensagem: 'Esta aula não está aberta na sua conta.',
  });
  dizerParaOndeIr();
}

/** Enquanto o vídeo carrega, confere se ele toca só pelo código. Sem resposta, o próprio vídeo diz se há internet. */
const conferidos = new Set<string>();
async function conferir(v: string): Promise<void> {
  if (!v || conferidos.has(v)) return;
  conferidos.add(v);
  try {
    const { status } = await fetch('/api/public/player/video/' + encodeURIComponent(v));
    if ((status === 403 || status === 404) && atual?.id === v) fechar(v);
  } catch {
    conferidos.delete(v);
  }
}

/** Troca o bilhete pelo vídeo. Vencido (a página reabriu muito depois), o app pede outro. */
async function comBilhete(
  bilhete: string,
  inicio: number,
  mudo: boolean,
  esperado: number,
): Promise<void> {
  let vencido = false;
  try {
    const resposta = await fetch('/api/public/player/bilhete/' + encodeURIComponent(bilhete));
    vencido = resposta.status === 404;
    if (!resposta.ok) throw new Error('sem o vídeo');
    const { em, v, h } = (await resposta.json()) as { em?: string; v: string; h?: string };
    abrir(videoDe(em, v, h), inicio, mudo, esperado);
  } catch {
    avisar({ tipo: 'erro', vencido, mensagem: NAO_CARREGOU });
    dizerParaOndeIr();
  }
}

/**
 * O clipe desta página e como ele fica. Outro vídeo: troca (o app usa a mesma página para um clipe depois do outro). O mesmo: só
 * toca, para (voltar: no começo, para quando a pessoa rolar de volta) e liga ou tira o som.
 */
function receberClipe(c: Comando): void {
  clipe = true;
  tocar = !!c.tocar;
  comSom = !!c.ligado;
  const video = videoDe(c.em, c.v, c.h);
  if (!tocador || falhou || atual?.id !== video.id || atual.chave !== video.chave) {
    abrir(video, 0, true, c.d);
    void conferir(video.id);
    return;
  }
  tocador.som(!(tocar && comSom));
  if (tocar) tocador.tocar();
  else {
    tocador.pausar();
    if (c.voltar) tocador.ir(0);
  }
}

function receber(comando: Comando | null): void {
  if (!comando || typeof comando !== 'object') return;
  if (comando.tipo === 'clipe') return receberClipe(comando);
  if (!tocador) return;
  switch (comando.tipo) {
    case 'play':
      if (faltaOSom) tocador.som(false);
      faltaOSom = false;
      tocador.tocar();
      break;
    case 'pause':
      tocador.pausar();
      break;
    case 'som':
      tocador.som(!comando.ligado);
      break;
    case 'velocidade':
      if (Number.isFinite(comando.valor))
        tocador.velocidade(Math.min(2, Math.max(0.5, comando.valor!)));
      break;
    case 'ir':
      // Um pulo direto para o último instante pode não avisar o fim: um segundo antes, ele acontece tocando.
      if (Number.isFinite(comando.segundos))
        tocador.ir(
          duracao > 2
            ? Math.min(Math.max(0, comando.segundos!), duracao - 1)
            : Math.max(0, comando.segundos!),
        );
      break;
  }
}

// No celular, o app chama window.receber; no navegador, manda uma mensagem do app que abriu esta página.
window.receber = receber;
window.addEventListener('message', (e: MessageEvent) => {
  const dados = e.data as { paraOPlayer?: Comando } | null;
  if (e.source === window.parent && dados?.paraOPlayer) receber(dados.paraOPlayer);
});

const busca = new URLSearchParams(location.hash.slice(1));
clipe = busca.get('clipe') === '1';
tocar = busca.get('parado') !== '1';
const inicio = Number(busca.get('t')) || 0;
const esperado = Number(busca.get('d')) || 0;
const mudo = clipe || busca.get('mudo') === '1';
const bilhete = busca.get('b');
if (bilhete) void comBilhete(bilhete, inicio, mudo, esperado);
else {
  const video = videoDe(busca.get('em'), busca.get('v'), busca.get('h'));
  abrir(video, inicio, mudo, esperado);
  void conferir(video.id);
}
// Quem abriu a página num clipe pode já querer outro (a pessoa rolou enquanto ela carregava): agora ela escuta.
avisar({ tipo: 'pagina' });
