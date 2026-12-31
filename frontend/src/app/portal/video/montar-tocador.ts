import type { Video } from '../catalogo';
import { daPanda, TocadorDaPanda } from './panda';
import { doS3, TocadorDoS3 } from './s3';
import type { Avisar, OpcoesDoTocador, Tocador } from './tocador';
import { doVimeo, TocadorDoVimeo } from './vimeo';

/** O player do vídeo, dentro do alvo, com quem o guarda. Nulo: o cadastro não tem um vídeo que dê para tocar. */
export function montarTocador(
  video: Video,
  alvo: HTMLElement,
  opcoes: OpcoesDoTocador,
  avisar: Avisar,
): Tocador | null {
  if (daPanda(video)) return new TocadorDaPanda(video, alvo, opcoes, avisar);
  if (doVimeo(video)) return new TocadorDoVimeo(video, alvo, opcoes, avisar);
  if (doS3(video)) return new TocadorDoS3(video, alvo, opcoes, avisar);
  return null;
}
