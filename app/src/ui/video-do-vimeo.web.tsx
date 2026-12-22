import { useEffect, useEffectEvent, useImperativeHandle, useRef } from 'react';

import { SITE } from '@/api/cliente';

import type { EventoDoPlayer, PropsDoVideo } from './video-do-vimeo';

export type { ComandoDoPlayer, ControleDoVideo, EventoDoPlayer } from './video-do-vimeo';

const ORIGEM_DO_SITE = new URL(SITE).origin;

/**
 * O vídeo do Vimeo no navegador (o app aberto na web, para desenvolver e testar): a mesma página do player do
 * site, num iframe, conversando por mensagens só com ela.
 */
export function VideoDoVimeo({ endereco, aoEvento, ref }: PropsDoVideo) {
  const quadro = useRef<HTMLIFrameElement>(null);
  const ouvir = useEffectEvent((evento: EventoDoPlayer) => aoEvento(evento));

  useImperativeHandle(ref, () => ({
    enviar(comando) {
      quadro.current?.contentWindow?.postMessage({ paraOPlayer: comando }, ORIGEM_DO_SITE);
    },
  }));

  useEffect(() => {
    const receber = (e: MessageEvent) => {
      if (e.source !== quadro.current?.contentWindow || e.origin !== ORIGEM_DO_SITE) return;
      const mensagem = (e.data as { playerDoApp?: EventoDoPlayer } | null)?.playerDoApp;
      if (mensagem) ouvir(mensagem);
    };
    window.addEventListener('message', receber);
    return () => window.removeEventListener('message', receber);
  }, []);

  return (
    <iframe
      ref={quadro}
      src={endereco}
      title="Vídeo da aula"
      allow="autoplay; fullscreen; encrypted-media"
      tabIndex={-1}
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 0, pointerEvents: 'none' }}
    />
  );
}
