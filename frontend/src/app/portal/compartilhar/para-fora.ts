import { type Aula, type Titulo, umVideoSo } from '../catalogo';
import { tempoDoVideo } from '../mensagens/regras-das-mensagens';

/**
 * O que sai do portal quando alguém compartilha: o nome, a frase e o link, que abre a página do conteúdo ou a aula, já no
 * ponto escolhido (segundos nulos: do começo). O mesmo que compartilharFora() de app/src/ui/compartilhar.ts, que troca só o
 * nome no fim da frase.
 */
export function paraFora(
  origem: string,
  t: Titulo,
  aula: Aula | null,
  segundos: number | null,
): { title: string; text: string; url: string } {
  // Num conteúdo de um vídeo só, a aula é o próprio conteúdo.
  const nome = aula && !umVideoSo(t) ? `“${aula.nome}”, aula de ${t.nome}` : t.nome;
  const ponto = segundos ? `, a partir de ${tempoDoVideo(segundos)}` : '';
  const daAula = aula && { aula: aula.id, ...(segundos ? { em: `${segundos}` } : {}) };
  return {
    title: nome,
    text: `${nome}${ponto}, no Portal do Líder`,
    url: daAula
      ? `${origem}/portal-lider/assistir/${encodeURIComponent(t.id)}?${new URLSearchParams(daAula)}`
      : `${origem}/portal-lider?${new URLSearchParams({ t: t.id })}`,
  };
}
