import { IdDaCrianca } from './criancas';
import capa from '../imagens/giro-capa.filme' with { loader: 'file' };
import catavento from '../imagens/giro-catavento.filme' with { loader: 'file' };
import cesta from '../imagens/giro-cesta.filme' with { loader: 'file' };
import desenho from '../imagens/giro-desenho.filme' with { loader: 'file' };
import medalha from '../imagens/giro-medalha.filme' with { loader: 'file' };
import sanduiche from '../imagens/giro-sanduiche.filme' with { loader: 'file' };
import semaforo from '../imagens/giro-semaforo.filme' with { loader: 'file' };
import telefone from '../imagens/giro-telefone.filme' with { loader: 'file' };
import urso from '../imagens/giro-urso.filme' with { loader: 'file' };
import fotoCapa from '../imagens/objeto-capa.webp' with { loader: 'file' };
import fotoCatavento from '../imagens/objeto-catavento.webp' with { loader: 'file' };
import fotoCesta from '../imagens/objeto-cesta.webp' with { loader: 'file' };
import fotoDesenho from '../imagens/objeto-desenho.webp' with { loader: 'file' };
import fotoMedalha from '../imagens/objeto-medalha.webp' with { loader: 'file' };
import fotoSanduiche from '../imagens/objeto-sanduiche.webp' with { loader: 'file' };
import fotoSemaforo from '../imagens/objeto-semaforo.webp' with { loader: 'file' };
import fotoTelefone from '../imagens/objeto-telefone.webp' with { loader: 'file' };
import fotoUrso from '../imagens/objeto-urso.webp' with { loader: 'file' };
import { daRaiz } from '../motor/aparelho';

/** O objeto de uma das nove crianças: o giro dele (40 fotos em volta), a foto parada e como ele fica na mesa. */
export interface ObjetoDaRoda {
  giro: string;
  foto: string;
  /** Altura e folga entre ele e o tampo (1: a altura de um objeto inteiro na frente). */
  alto: number;
  flutua: number;
  /** Para que lado o filme do giro anda: 1, a frente vai para a direita. */
  sentido: 1 | -1;
}

const objeto = (
  giro: string,
  foto: string,
  alto: number,
  flutua: number,
  sentido: 1 | -1,
): ObjetoDaRoda => ({ giro: daRaiz(giro), foto: daRaiz(foto), alto, flutua, sentido });

export const OBJETOS: Record<IdDaCrianca, ObjetoDaRoda> = {
  'deixa-que-eu-faco': objeto(capa, fotoCapa, 0.94, 0.16, 1),
  sanduiche: objeto(sanduiche, fotoSanduiche, 0.86, 0, -1),
  'quer-ser-amada': objeto(urso, fotoUrso, 0.88, 0, -1),
  'fiz-o-meu-melhor': objeto(medalha, fotoMedalha, 1.08, 0.08, -1),
  'vou-falar-com-o-rh': objeto(telefone, fotoTelefone, 0.72, 0.1, -1),
  'espera-permissao': objeto(semaforo, fotoSemaforo, 1.12, 0, -1),
  'familia-feliz': objeto(desenho, fotoDesenho, 0.84, 0.16, 1),
  'meta-elastica': objeto(cesta, fotoCesta, 1.1, 0, 1),
  incoerente: objeto(catavento, fotoCatavento, 1.1, 0.03, -1),
};
