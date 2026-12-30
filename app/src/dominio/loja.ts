import type { FotoDaLoja, ItemDaLoja, Loja, PedidoDaLoja } from '@/api/tipos';
import type { NomeDoIcone } from '@/ui/icones';

import { numero } from './formatos';

/*
 * As contas e os textos da Loja: CÓPIA de frontend/src/app/portal/loja/dados-da-loja.ts, loja-pagina.ts e
 * troca-dialogo.ts (mude juntos). O saldo, os limites, a tiragem e as vagas saem do servidor.
 */

/**
 * A Loja aparece no app. Com `false`, ela some inteira daqui, sem deixar rastro: as telas (um link para elas volta para o
 * Início), o atalho da Minha jornada, os créditos no ranking, os avisos dela e as frases que falam dela. O site não muda. Mude junto
 * com `LOJA_NO_APP` de backend/.../portal/AssuntoDoPush.java, que não manda ao celular os avisos dela (um teste confere).
 */
export const LOJA_NO_APP: boolean = false;

/** "1 crédito", "540 créditos". */
export const creditos = (n: number) => `${numero(n)} ${Math.abs(n) === 1 ? 'crédito' : 'créditos'}`;

/** Sem histórico, a conta usa um conteúdo concluído por semana (100 pontos = 10 créditos). */
export const RITMO_PADRAO = 10;

/** "cerca de 2 semanas no seu ritmo", "cerca de 4 meses concluindo um conteúdo por semana". */
export function prazo(faltam: number, porSemana: number | null): string {
  const ritmo = porSemana ?? RITMO_PADRAO;
  const semanas = Math.max(1, Math.ceil(faltam / ritmo));
  const como = porSemana ? 'no seu ritmo' : 'concluindo um conteúdo por semana';
  if (semanas === 1) return `cerca de 1 semana ${como}`;
  if (semanas <= 8) return `cerca de ${semanas} semanas ${como}`;
  const meses = Math.round(semanas / 4.35);
  if (meses <= 24) return `cerca de ${meses} meses ${como}`;
  return `mais de 2 anos ${como}`;
}

/** "Restam N" só aparece quando é escassez de verdade: um quinto da tiragem ou 5, o que for maior. */
export const restamPoucos = (e: { total: number; restam: number }) =>
  e.restam > 0 && e.restam <= Math.max(5, Math.round(e.total * 0.2));

/** A primeira letra maiúscula, para começar uma frase. */
export const maiuscula = (s: string) => s.charAt(0).toLocaleUpperCase('pt-BR') + s.slice(1);

/** A meta: "Você já juntou 180 de 600" até a metade; depois, "Faltam 120 créditos". */
export function contaDaMeta(item: ItemDaLoja, saldo: number, porSemana: number | null) {
  const faltam = Math.max(0, item.preco - saldo);
  const juntou = Math.min(saldo, item.preco);
  if (!faltam) return { titulo: 'Seus créditos já bastam', prazo: 'Já dá para fazer o pedido.', juntou };
  const titulo =
    juntou / item.preco < 0.5
      ? `Você já juntou ${numero(juntou)} de ${numero(item.preco)}`
      : `Faltam ${creditos(faltam)}`;
  return { titulo, prazo: `${maiuscula(prazo(faltam, porSemana))}.`, juntou };
}

export const prazoDe = (item: ItemDaLoja, saldo: number, porSemana: number | null) => {
  const faltam = Math.max(0, item.preco - saldo);
  return `Faltam ${numero(faltam)}, ${prazo(faltam, porSemana)}.`;
};

/** Os itens do mais barato ao mais caro: a escada dos créditos. */
export const escada = (itens: ItemDaLoja[]) => [...itens].sort((a, b) => a.preco - b.preco);

export function textoDaEscada(itens: ItemDaLoja[], saldo: number): string {
  const total = itens.length;
  const n = itens.filter((i) => i.preco <= saldo).length;
  const p = escada(itens).find((i) => i.preco > saldo);
  if (!p) return `Seu saldo alcança os ${total} itens da Loja.`;
  if (!n) return `Seu primeiro item está a ${creditos(p.preco)}: ${p.nome}.`;
  return `Seu saldo alcança ${n} dos ${total} itens. O próximo é ${p.nome}, a ${creditos(p.preco)}.`;
}

/** Um degrau por preço: itens com o mesmo preço dividem o degrau. */
export interface Degrau {
  id: string;
  /** De 0,2 a 1: a altura do degrau. */
  altura: number;
  /** De 0 a 1: quanto do degrau o saldo já cobre. */
  cheio: number;
  proximo: boolean;
  rotulo: string | null;
}

export function degraus(itens: ItemDaLoja[], saldo: number): Degrau[] {
  const lista = escada([...new Map(itens.map((i) => [i.preco, i])).values()]);
  const n = lista.length;
  let proximo = lista.findIndex((i) => i.preco > saldo);
  if (proximo < 0) proximo = n - 1;
  const mostrar = new Set([0, n - 1, proximo]);
  if (proximo === 1) mostrar.delete(0);
  if (proximo === n - 2) mostrar.delete(n - 1);
  return lista.map((item, i) => {
    const antes = i ? lista[i - 1].preco : 0;
    const cheio = saldo >= item.preco ? 1 : saldo <= antes ? 0 : (saldo - antes) / (item.preco - antes);
    return {
      id: item.id,
      altura: n > 1 ? 0.2 + (0.8 * i) / (n - 1) : 1,
      cheio,
      proximo: i === proximo,
      rotulo: mostrar.has(i) ? numero(item.preco) : null,
    };
  });
}

/**
 * O "Avise-me" é para o líder, quando o item não dá para pedir agora: falta data, vaga ou unidade, ou a Loja está fechada. O aviso só
 * sai quando der mesmo para pedir.
 */
export function podePedirAviso(item: ItemDaLoja, loja: Pick<Loja, 'trocas'>): boolean {
  if (loja.trocas.motivo === 'equipe' || loja.trocas.motivo === 'mentor') return false;
  const s = item.bloqueio?.situacao;
  return s === 'esgotado' || s === 'em-breve' || s === 'consulta';
}

/** Por que os pedidos estão fechados para você. */
export function lojaFechada(loja: Pick<Loja, 'trocas'>): { titulo: string; texto: string } | null {
  if (loja.trocas.ligadas) return null;
  if (loja.trocas.motivo === 'equipe')
    return {
      titulo: 'Sua conta é da equipe do painel',
      texto:
        'Contas da equipe só consultam a Loja: quem faz pedidos são os líderes. O catálogo é o mesmo para todos eles.',
    };
  if (loja.trocas.motivo === 'mentor')
    return {
      titulo: 'Sua conta é de mentor',
      texto:
        'Contas de mentor só consultam a Loja: quem faz pedidos são os líderes, com os créditos que juntam estudando.',
    };
  return {
    titulo: 'Os pedidos ainda não estão abertos',
    texto: 'Você já junta créditos estudando, e avisamos por aqui se os pedidos abrirem, com o regulamento.',
  };
}

/** A validade dos créditos, por inteiro (no "Como a Loja funciona") e numa linha. Só promete o que vale hoje. */
export const VALIDADE =
  'Hoje os créditos não têm data para vencer. Se isso mudar, avisamos antes, e a mudança não vale para o que você já juntou. Eles não são dinheiro e não podem ser passados para outra pessoa.';
export const VALIDADE_CURTA = 'Hoje, os créditos não têm data para vencer.';

/** O ícone de cada item (os nomes do painel) no conjunto de ícones do app. */
const ICONES: Record<string, NomeDoIcone> = {
  arquivo: 'material',
  aulas: 'aulas',
  caderno: 'caderno',
  conversa: 'conversa',
  curva: 'jornada',
  envelope: 'envelope',
  livro: 'livro',
  microfone: 'microfone',
  pessoa: 'pessoa',
  pessoas: 'comunidade',
  relogio: 'relogio',
};
export const iconeDoItem = (icone: string): NomeDoIcone => ICONES[icone] ?? 'loja';

/** A foto grande (1.200 px) do srcset "<480> 480w, <1200> 1200w"; sem ela, a de 480. */
export function fotoGrandeDaLoja(foto: FotoDaLoja): string {
  const grande = foto.srcset
    ?.split(',')
    .map((p) => p.trim().split(/\s+/))
    .find(([, w]) => w === '1200w')?.[0];
  return grande ?? foto.src;
}

/** Vale também para o que você quer levar a um encontro. */
export const LIMITE_DA_PERGUNTA = 280;
export const LIMITE_DA_DEDICATORIA = 40;

export const TITULO_DA_FALHA: Record<string, string> = {
  acabou: 'Este item acabou enquanto você confirmava',
  'sem-vaga': 'As vagas acabaram enquanto você confirmava',
  'sem-saldo': 'Seu saldo não basta para este item',
  limite: 'Você chegou ao limite deste item',
  consulta: 'Os pedidos fecharam',
  'em-breve': 'Este item ainda não abriu',
};

/** O que acontece depois de confirmar, por tipo de item. */
export function passosDoPedido(it: ItemDaLoja, comDedicatoria: boolean): string[] {
  const confirma = it.aprovacao
    ? [
        'A equipe confirma este pedido em até 2 dias úteis. Até lá, os créditos ficam reservados; se não der, eles voltam na hora.',
      ]
    : [];
  switch (it.entrega) {
    case 'na-hora':
      return it.aprovacao
        ? [...confirma, 'Depois da confirmação, o acesso abre em Meus pedidos e o link vai para o seu e-mail.']
        : ['O acesso abre na hora, aqui e em Meus pedidos.', 'O link também vai para o seu e-mail.'];
    case 'fisico':
      return [
        ...confirma,
        ...(it.escolha === 'dedicatoria'
          ? [
              comDedicatoria
                ? 'O mentor autografa o seu exemplar e escreve a dedicatória à mão.'
                : 'O mentor autografa o seu exemplar à mão.',
            ]
          : []),
        `Prazo: ${it.quando.charAt(0).toLocaleLowerCase('pt-BR')}${it.quando.slice(1)}.`,
        'Você acompanha cada etapa em Meus pedidos e recebe os avisos por e-mail.',
      ];
    default:
      if (it.escolha === 'pergunta')
        return [
          ...confirma,
          'O mentor recebe a sua pergunta antes da live.',
          'Se não der tempo ao vivo, a resposta chega depois, num vídeo curto.',
        ];
      if (it.escolha === 'destinatario') return [...confirma, 'A carta sai em até 2 dias úteis, por e-mail.'];
      if (it.escolha === 'turma')
        return [
          it.aprovacao
            ? 'A vaga fica reservada na hora, e a equipe confirma em até 2 dias úteis. Até lá, os créditos ficam reservados.'
            : 'A vaga é sua assim que você confirmar.',
          'O convite da agenda vai por e-mail.',
          'Um dia antes, o link do Zoom aparece em Meus pedidos e chega por e-mail.',
        ];
      return [...confirma, `${it.quando}.`];
  }
}

export const tituloDoFeito = (p: PedidoDaLoja) => (p.encontro && !p.reservado ? 'Vaga garantida' : 'Pedido feito');

/** Para o pedido feito: o que acontece agora, numa frase. */
export function textoDoFeito(it: ItemDaLoja, p: PedidoDaLoja): string {
  if (p.reservado)
    return `O número é ${p.numero}. A equipe confirma em até 2 dias úteis e avisa você aqui no sino e por e-mail.`;
  if (p.link) return 'Pronto: o acesso já está em Meus pedidos, e o link foi para o seu e-mail.';
  if (p.encontro)
    return `${maiuscula(p.encontro.quando)}. O link da sala chega um dia antes, por e-mail e em Meus pedidos.`;
  if (it.entrega === 'fisico') return `O número é ${p.numero}. Avisamos você aqui no sino e por e-mail a cada etapa.`;
  return `O número é ${p.numero}. ${p.detalhe ?? ''}`.trim();
}

/** As siglas dos estados, na ordem do seletor. */
export const UFS = [
  'AC',
  'AL',
  'AP',
  'AM',
  'BA',
  'CE',
  'DF',
  'ES',
  'GO',
  'MA',
  'MT',
  'MS',
  'MG',
  'PA',
  'PB',
  'PR',
  'PE',
  'PI',
  'RJ',
  'RN',
  'RS',
  'RO',
  'RR',
  'SC',
  'SP',
  'SE',
  'TO',
];

const DIA_E_MES = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long', timeZone: 'America/Sao_Paulo' });

/** "3 de dezembro" (e "1º de abril"). */
export function diaEMes(iso: string): string {
  const t = DIA_E_MES.format(new Date(iso));
  return t.startsWith('1 ') ? t.replace(/^1 /, '1º ') : t;
}

const DIA_CURTO = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short', timeZone: 'America/Sao_Paulo' });

/** "3 dez". */
export const diaCurto = (iso: string) => DIA_CURTO.format(new Date(iso)).replace(/\./g, '').replace(' de ', ' ');

/** A situação do pedido, numa frase (a mesma do site). */
export function situacaoDoPedido(p: PedidoDaLoja): string {
  const voltaram = `Os ${creditos(p.preco)} voltaram para o seu saldo.`;
  if (p.situacao === 'recusado') return `Não deu para atender (${diaEMes(p.cancelado ?? p.feitoEm)}). ${voltaram}`;
  if (p.situacao === 'cancelado') return `Cancelado em ${diaEMes(p.cancelado ?? p.feitoEm)}. ${voltaram}`;
  const ultima = p.etapas.length - 1;
  if (p.situacao === 'concluido' || p.etapa >= ultima)
    return `${p.etapas[ultima]} em ${diaEMes(p.datas[ultima] ?? p.feitoEm)}`;
  const atual = p.etapas[p.etapa];
  if (p.encontro && !p.reservado) return 'Vaga garantida';
  if (!p.previsto) return atual;
  const quando = diaEMes(p.previsto);
  if (p.reservado) return `${atual} · a equipe confirma até ${quando}`;
  const proxima = p.etapas[p.etapa + 1];
  const previsao: Record<string, string> = {
    Entregue: 'entrega prevista até',
    Autografado: 'autógrafo previsto até',
    'A caminho': 'envio previsto até',
    'Carta enviada': 'envio previsto até',
    'Conteúdo liberado': 'abre para você em',
  };
  return `${atual} · ${previsao[proxima] ?? 'próxima etapa até'} ${quando}`;
}

/** A data de cada etapa: quando aconteceu, ou a previsão da próxima. */
export function dataDaEtapa(p: PedidoDaLoja, i: number): string {
  const d = p.datas[i];
  if (d) return diaCurto(d);
  if (i === p.etapa + 1 && p.previsto && !p.reservado) return `Previsto até ${diaCurto(p.previsto)}`;
  return '';
}

export const pedidoAberto = (p: PedidoDaLoja) => p.situacao === 'aberto';
