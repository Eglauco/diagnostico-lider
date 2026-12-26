import { Platform, Share } from 'react-native';
import { create } from 'zustand';

import { SITE } from '@/api/cliente';
import { aulasDe, disponivel, umVideoSo, type Aula, type Titulo } from '@/dominio/catalogo';
import { formatarTempo } from '@/dominio/formatos';

import { useMensagensNoAr } from './mensagens/icone';

interface Compartilhando {
  aberta: boolean;
  /** No meio de um envio, a folha espera para fechar. */
  mandando: boolean;
  /** Fechou para a pessoa seguir para outro lugar (as conversas, os outros apps): o player não volta a tocar por baixo. */
  saiu: boolean;
  titulo: Titulo | null;
  /** No player, a aula que está na tela e o ponto dela, em segundos. */
  aula?: Aula;
  ponto?: number;
}

/** A folha de compartilhar é uma só, na raiz (FolhaDeCompartilhar): qualquer tela abre a mesma. */
export const useCompartilhando = create<Compartilhando>(() => ({
  aberta: false,
  mandando: false,
  saiu: false,
  titulo: null,
}));

/**
 * O que o botão Compartilhar faz: abre a folha, com as conversas e os outros apps. Vão direto para os outros apps quem não
 * tem as Mensagens (a equipe) e o que ainda vai estrear, que não entra numa conversa.
 */
export function useCompartilhar(): (t: Titulo, aula?: Aula, ponto?: number) => void {
  const comMensagens = useMensagensNoAr();
  return (titulo, aula, ponto) => {
    if (comMensagens && disponivel(titulo) && aulasDe(titulo).length)
      useCompartilhando.setState({ aberta: true, saiu: false, titulo, aula, ponto });
    else void compartilharFora(titulo, aula);
  };
}

/** O compartilhar do aparelho, com o nome e o link no portal: a página do conteúdo ou a aula, já no ponto escolhido. */
export async function compartilharFora(t: Titulo, aula?: Aula, ponto?: number): Promise<void> {
  const endereco = aula
    ? `${SITE}/portal-lider/assistir/${encodeURIComponent(t.id)}?aula=${encodeURIComponent(aula.id)}${ponto ? `&em=${ponto}` : ''}`
    : `${SITE}/portal-lider?t=${encodeURIComponent(t.id)}`;
  // Num conteúdo de um vídeo só, a aula é o próprio conteúdo.
  const nome = aula && !umVideoSo(t) ? `“${aula.nome}”, aula de ${t.nome}` : t.nome;
  const frase = `${nome}${ponto ? `, a partir de ${formatarTempo(ponto)}` : ''}, no Liderança Adulta`;
  try {
    await Share.share(
      Platform.OS === 'ios' ? { message: frase, url: endereco } : { message: `${frase}: ${endereco}`, title: nome },
    );
  } catch {
    /* a pessoa fechou o compartilhar */
  }
}
