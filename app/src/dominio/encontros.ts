/**
 * CÓPIA de frontend/src/app/portal/loja/encontros.ts, com os estados de cartao-do-encontro.ts, item-da-loja-pagina.ts e
 * pedidos-pagina.ts (mude juntos). Os encontros ao vivo da Loja: a data em palavras, quanto falta e como cada um está para você. O
 * servidor decide as vagas e os prazos; aqui fica só o que depende da hora de agora. Tudo no horário de Brasília, como o servidor
 * escreve. Os nomes dos dias e dos meses são daqui, e não do aparelho: cada Android abrevia de um jeito.
 */
import type { EncontroDaLoja, ItemDaLoja, Loja, OpcaoDaLoja, PedidoDaLoja } from '@/api/tipos';
import type { NomeDoIcone } from '@/ui/icones';

import { numero } from './formatos';
import { creditos, maiuscula } from './loja';

const FUSO = 'America/Sao_Paulo';
/** "2027-01-14", em Brasília. */
const DATA = new Intl.DateTimeFormat('en-CA', { timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit' });
/** "19:00", em Brasília. */
const HORA = new Intl.DateTimeFormat('en-GB', {
  timeZone: FUSO,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

const MESES = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];
const SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

const MINUTO = 60_000;
const DIA = 86_400_000;

const dois = (n: number) => String(n).padStart(2, '0');
const dataEm = (instante: string | number) => DATA.format(new Date(instante));

/** O dia do calendário de Brasília em partes. */
function diaEm(iso: string): { dia: number; mes: string; semana: string } {
  const [ano, mes, dia] = dataEm(iso).split('-').map(Number);
  return { dia, mes: MESES[mes - 1], semana: SEMANA[new Date(Date.UTC(ano, mes - 1, dia)).getUTCDay()] };
}

function horaEm(iso: string): { h: number; m: number; texto: string } {
  const [h, m] = HORA.format(new Date(iso)).split(':').map(Number);
  const hora = h % 24;
  return { h: hora, m, texto: m ? `${hora}h${dois(m)}` : `${hora}h` };
}

/** O item é um encontro ao vivo: você escolhe a data. */
export const ehEncontro = (i: Pick<ItemDaLoja, 'escolha'>) => i.escolha === 'turma';

/** O encontro individual tem horários; os outros, datas. */
export const comHorario = (i: Pick<ItemDaLoja, 'etapas'>) => !!i.etapas[0]?.startsWith('Horário');

/** Tem data na agenda: a sua, uma com vaga ou uma que já encheu. */
export const temData = (i: ItemDaLoja) => !!i.minhaVaga || i.opcoes.length > 0 || i.esgotadas.length > 0;

/** Os encontros com data vêm primeiro, do mais perto para o mais longe; as turmas cheias, depois deles. */
export function porData(a: ItemDaLoja, b: ItemDaLoja): number {
  const vez = (i: ItemDaLoja) => (i.minhaVaga || i.opcoes.length ? 0 : i.esgotadas.length ? 1 : 2);
  const dia = (i: ItemDaLoja) => {
    const d = i.minhaVaga ?? i.opcoes[0]?.inicio ?? i.esgotadas[0]?.inicio;
    return d ? Date.parse(d) : 0;
  };
  return vez(a) - vez(b) || dia(a) - dia(b) || a.preco - b.preco;
}

/** "das 19h às 20h", "da 1h às 2h30", "das 23h à meia-noite". */
export function faixa(inicio: string, fim: string): string {
  const a = horaEm(inicio);
  const b = horaEm(fim);
  const de = a.texto === '0h' ? 'da meia-noite' : `${a.h === 1 ? 'da' : 'das'} ${a.texto}`;
  const ate = b.texto === '0h' ? 'à meia-noite' : `${b.h < 2 ? 'à' : 'às'} ${b.texto}`;
  return `${de} ${ate}`;
}

/** "quinta, 14 de janeiro" (e "sexta, 1º de janeiro"). */
export function diaPorExtenso(iso: string): string {
  const { dia, mes, semana } = diaEm(iso);
  return `${semana}, ${dia === 1 ? '1º' : dia} de ${mes}`;
}

/** O que a folha do calendário mostra: "jan", "14" e "qui". */
export function folhaDe(iso: string): { mes: string; dia: string; semana: string } {
  const { dia, mes, semana } = diaEm(iso);
  return { mes: mes.slice(0, 3), dia: String(dia), semana: semana.slice(0, 3) };
}

/** "45 minutos", "1 hora", "2 horas", "1 h 30 min". */
export function duracao(minutos: number): string {
  if (minutos < 60) return `${minutos} minutos`;
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  if (m) return `${h} h ${m} min`;
  return h === 1 ? '1 hora' : `${h} horas`;
}

/** Quantos dias do calendário faltam (0: é hoje). */
export function diasAte(iso: string, agora: number): number {
  return Math.round((Date.parse(dataEm(iso)) - Date.parse(dataEm(agora))) / DIA);
}

/** "Faltam 5 dias", "É amanhã", "É hoje", "Começa em 40 minutos", "Está acontecendo agora". */
export function quantoFalta(e: Pick<EncontroDaLoja, 'inicio' | 'fim'>, agora: number): string {
  if (agora >= Date.parse(e.fim)) return 'Já terminou';
  const minutos = Math.ceil((Date.parse(e.inicio) - agora) / MINUTO);
  if (minutos <= 0) return 'Está acontecendo agora';
  if (minutos <= 60) return minutos === 1 ? 'Começa em 1 minuto' : `Começa em ${minutos} minutos`;
  const dias = diasAte(e.inicio, agora);
  if (dias === 0) return 'É hoje';
  return dias === 1 ? 'É amanhã' : `Faltam ${dias} dias`;
}

/** Para quem não está no horário de Brasília: "18h no seu relógio" (nulo: é a mesma hora). */
export function noSeuRelogio(iso: string): string | null {
  const d = new Date(iso);
  const la = horaEm(iso);
  const mesmoDia = `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}` === dataEm(iso);
  if (mesmoDia && d.getHours() === la.h && d.getMinutes() === la.m) return null;
  const hora = d.getMinutes() ? `${d.getHours()}h${dois(d.getMinutes())}` : `${d.getHours()}h`;
  return mesmoDia ? `${hora} no seu relógio` : `${hora} de ${SEMANA[d.getDay()]} no seu relógio`;
}

/** "Restam 3 vagas", "Resta 1 vaga" (nulo: há vagas de sobra ou não há limite). */
export function vagasQueRestam(o: OpcaoDaLoja | undefined): string | null {
  if (!o?.restam) return null;
  return o.restam === 1 ? 'Resta 1 vaga' : `Restam ${o.restam} vagas`;
}

/** Uma data inteira, para o leitor de tela: "Quinta, 14 de janeiro, das 19h às 20h. Restam 3 vagas". */
export function dizerData(o: OpcaoDaLoja, cheia = false): string {
  const vagas = cheia ? 'Vagas esgotadas' : vagasQueRestam(o);
  return [`${maiuscula(diaPorExtenso(o.inicio))}, ${faixa(o.inicio, o.fim)}`, noSeuRelogio(o.inicio), vagas]
    .filter(Boolean)
    .join('. ');
}

/** O que a folha do cartão mostra: a data da sua vaga, a próxima com lugar ou a próxima que encheu. */
export function dataDoCartao(it: ItemDaLoja): { inicio: string; faixa: string; outras: number } | null {
  if (it.minhaVaga) {
    const fim = new Date(Date.parse(it.minhaVaga) + (it.duracao ?? 120) * MINUTO).toISOString();
    return { inicio: it.minhaVaga, faixa: faixa(it.minhaVaga, fim), outras: 0 };
  }
  const o = it.opcoes[0] ?? it.esgotadas[0];
  return o ? { inicio: o.inicio, faixa: faixa(o.inicio, o.fim), outras: Math.max(0, it.opcoes.length - 1) } : null;
}

export interface SeloDoEncontro {
  /** bom: dá para pedir, ou a vaga é sua; pouco: restam poucas vagas; falta: ainda não dá. */
  tom: 'bom' | 'pouco' | 'falta';
  icone: NomeDoIcone;
  texto: string;
}

/** O estado do encontro no cartão. Sem data aberta, não há o que dizer: o "Avise-me" já diz. */
export function seloDoEncontro(it: ItemDaLoja, saldo: number): SeloDoEncontro | null {
  const b = it.bloqueio;
  if (it.minhaVaga && b) return { tom: 'bom', icone: 'check', texto: b.titulo };
  if (b?.situacao === 'esgotado')
    return it.esgotadas.length ? { tom: 'falta', icone: 'comunidade', texto: b.titulo } : null;
  if (b?.situacao === 'consulta') return null;
  if (b) return { tom: 'falta', icone: 'info', texto: b.titulo };
  const faltam = it.preco - saldo;
  if (faltam > 0)
    return { tom: 'falta', icone: 'relogio', texto: `${faltam === 1 ? 'Falta' : 'Faltam'} ${creditos(faltam)}` };
  const poucas = vagasQueRestam(it.opcoes[0]);
  return poucas
    ? { tom: 'pouco', icone: 'comunidade', texto: poucas }
    : { tom: 'bom', icone: 'check', texto: 'Dá para pedir' };
}

/** O cartão inteiro, para o leitor de tela. */
export function dizerCartao(it: ItemDaLoja, saldo: number): string {
  const d = dataDoCartao(it);
  const selo = seloDoEncontro(it, saldo);
  return [
    it.nome,
    d
      ? `${maiuscula(diaPorExtenso(d.inicio))}, ${d.faixa}${d.outras ? `, e mais ${d.outras} ${d.outras === 1 ? 'data' : 'datas'}` : ''}`
      : 'Ainda sem data',
    `${numero(it.preco)} créditos`,
    selo?.texto,
  ]
    .filter(Boolean)
    .join('. ');
}

/** O botão "Avise-me" na página do item. */
export function textoDoAviso(it: ItemDaLoja, ligado: boolean): string {
  if (ligado) return 'Vamos avisar você';
  if (it.bloqueio?.situacao !== 'esgotado') return 'Avise-me quando abrir';
  if (!ehEncontro(it)) return 'Avise-me quando voltar';
  return it.esgotadas.length ? 'Avise-me se abrir uma vaga' : 'Avise-me quando abrir uma data';
}

/** A frase embaixo de "Encontros ao vivo" e a de "Próximos temas". */
export function textoDosEncontros(loja: Pick<Loja, 'trocas'>, haData: boolean): string {
  const comQuem = 'Com o Alê e os mentores, pelo Zoom.';
  if (!haData) return `${comQuem} ${textoSemData(loja)}`;
  return loja.trocas.ligadas ? `${comQuem} Escolha a data e use os seus créditos.` : comQuem;
}

export const textoSemData = ({ trocas }: Pick<Loja, 'trocas'>) =>
  trocas.motivo === 'equipe' || trocas.motivo === 'mentor'
    ? 'Ainda sem data marcada.'
    : 'Ainda sem data marcada. Toque em Avise-me, e você fica sabendo quando ela abrir.';

/** "Faltam 5 dias", ou o que o pedido espera antes disso. */
export const faltaDoPedido = (p: PedidoDaLoja, e: EncontroDaLoja, agora: number) =>
  p.reservado ? 'Esperando a equipe confirmar' : quantoFalta(e, agora);

/** O link da sala ainda não apareceu: quando ele chega. */
export function textoDaSala(p: PedidoDaLoja, e: EncontroDaLoja): string {
  if (p.reservado) return 'Com a vaga confirmada, o link da sala chega um dia antes.';
  if (e.semLink) return 'O link da sala ainda não chegou. Assim que a equipe colocar, você recebe um aviso.';
  return 'O link da sala aparece aqui um dia antes e também chega por e-mail.';
}
