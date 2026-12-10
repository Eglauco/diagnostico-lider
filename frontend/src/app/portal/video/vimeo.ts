import { Video } from '../catalogo';

/**
 * O que vale para todo player do Vimeo no portal: sem rastrear quem assiste (dnt, pela LGPD), sem o
 * nome, a foto e o título do dono do vídeo por cima, tocando dentro da página no iPhone e sem pausar
 * quando outro vídeo começa.
 */
const BASE: Record<string, number> = { dnt: 1, title: 0, byline: 0, portrait: 0, playsinline: 1, autopause: 0, pip: 0 };

/** Só números no id e letras e números no hash: o endereço do iframe nunca recebe outra coisa. */
const valido = (v: Video) => !!v.vimeo && /^\d+$/.test(v.vimeo) && (!v.hash || /^[0-9a-zA-Z]+$/.test(v.hash));

/**
 * O iframe do player do Vimeo para um vídeo (nulo se o vídeo não é do Vimeo). O vídeo precisa
 * permitir a incorporação no domínio do portal (Vimeo > Privacidade > Onde pode ser incorporado).
 */
export function iframeDoVimeo(video: Video, parametros: Record<string, number | string>, titulo: string): HTMLIFrameElement | null {
  if (!valido(video)) return null;
  const busca = new URLSearchParams();
  if (video.hash) busca.set('h', video.hash);
  for (const [chave, valor] of Object.entries({ ...BASE, ...parametros })) busca.set(chave, String(valor));
  const iframe = document.createElement('iframe');
  iframe.src = `https://player.vimeo.com/video/${video.vimeo}?${busca}`;
  iframe.allow = 'autoplay; fullscreen; picture-in-picture; encrypted-media';
  // O Vimeo confere o domínio pelo Referer: manda a origem mesmo se o site endurecer a política.
  iframe.referrerPolicy = 'strict-origin-when-cross-origin';
  iframe.title = titulo;
  return iframe;
}

/** O SDK do Vimeo só carrega quando aparece o primeiro vídeo de lá. */
export const carregarSdkDoVimeo = () => import('@vimeo/player').then((m) => m.default);
