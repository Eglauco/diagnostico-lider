import { ModoLogo } from '../../compartilhado/logo-no-escuro';
import { MarcaEmpresa } from '../../compartilhado/tema-marca';
import { Apresentador, contatosDoEncerramento, Roteiro, Vendedor } from '../apresentacao/roteiro';
import { TEMA_PADRAO } from '../cores/cores';

const DIA = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' });

/** Uma empresa cliente de mentira, só para a prévia: sem logo, com o monograma e a paleta padrão. */
const CLIENTE: MarcaEmpresa = {
  nome: 'Empresa cliente',
  sigla: 'EC',
  personalizada: false,
  tema: TEMA_PADRAO,
  logo: null,
  fundo: null,
  capa: null,
};

/**
 * As telas em que a sua marca aparece (a capa, uma tela com o rodapé e o encerramento), com uma
 * empresa cliente de exemplo: a prévia da página Sua marca, que muda enquanto você edita.
 */
export function roteiroDeExemplo(apresentador: Apresentador, modo: ModoLogo, vendedor: Vendedor | null): Roteiro {
  const quem = apresentador.nome || apresentador.logo ? apresentador : null;
  return {
    empresa: CLIENTE,
    apresentador: quem,
    logos: { empresa: 'placa', apresentador: modo },
    final: true,
    respostas: 24,
    data: DIA.format(new Date()),
    telas: [
      {
        tipo: 'abertura',
        id: 'exemplo-abertura',
        rotulo: 'Diagnóstico do Líder · Confidencial',
        titulo: 'A carreira dos seus líderes',
        subtitulo: '24 respostas, de 3 a 14 de novembro',
        foto: null,
        indiceGrupo: 58,
        capitulo: null,
        notas: [],
      },
      {
        tipo: 'agenda',
        id: 'exemplo-agenda',
        rotulo: 'Agenda',
        titulo: 'O que vamos ver',
        capitulos: [
          { numero: '01', titulo: 'O retrato do grupo', frase: 'Quantos responderam e onde o grupo está, na média.' },
          { numero: '02', titulo: 'A curva da carreira', frase: 'Onde cada líder está, sem nomes, e o que isso quer dizer.' },
          { numero: '03', titulo: 'Onde a carreira trava', frase: 'As dimensões e os níveis que mais pedem atenção.' },
          { numero: '04', titulo: 'O que fazer', frase: 'Um caminho para cada grupo de líderes.' },
        ],
        capitulo: null,
        notas: [],
      },
      {
        tipo: 'encerramento',
        id: 'exemplo-encerramento',
        rotulo: quem?.nome ?? 'Diagnóstico do Líder',
        titulo: 'Obrigado.',
        contatos: contatosDoEncerramento(apresentador, vendedor),
        capitulo: null,
        notas: [],
      },
    ],
  };
}
