import type {
  Contexto,
  MensagemNaMesa,
  NaMesa,
  Nota,
  SituacaoDeQuemAtende,
} from './dados-do-suporte';

const MINUTO = 60_000;
/** A partir daqui a espera de quem está ao vivo chama a atenção, e daqui fica urgente (ms). */
const ESPERA_LONGA = 5 * MINUTO;
const ESPERA_DEMAIS = 10 * MINUTO;
/** Quem assume e não escreve: a conversa volta para a fila depois disto (RegrasDoSuporte.SEM_PRIMEIRA_RESPOSTA). */
const SEM_PRIMEIRA_RESPOSTA = 10 * MINUTO;
/** Mensagens seguidas da mesma pessoa dentro deste tempo ficam juntas (ms). */
const JUNTAS = 5 * MINUTO;

const HORA = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' });
const DIA = new Intl.DateTimeFormat('pt-BR', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});
const DIA_COM_ANO = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long' });

/** "14:35". */
export function hora(iso: string): string {
  return HORA.format(new Date(iso));
}

/** "às 14h35", "à 1h", "à meia-noite": a hora numa frase, como o servidor escreve. O espaço não deixa a linha quebrar no meio. */
export function asHoras(quando: string | number): string {
  const d = new Date(quando);
  const h = d.getHours();
  const m = d.getMinutes();
  if (!h && !m) return 'à\u00a0meia-noite';
  return `${h < 2 ? 'à' : 'às'}\u00a0${h}h${m ? String(m).padStart(2, '0') : ''}`;
}

const EM_BRASILIA = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  day: 'numeric',
  hour: 'numeric',
  minute: 'numeric',
  hourCycle: 'h23',
});

/**
 * "até as 18h", "até a 0h43" (esta noite), "até amanhã, às 13h": quando o Suporte fecha, no relógio de Brasília e com as palavras do
 * servidor (FrasesDoSuporte.ateQuando).
 */
export function ateAs(quando: string, agora: number): string {
  const no = (t: number) => {
    const partes = EM_BRASILIA.formatToParts(t);
    const parte = (qual: string) => Number(partes.find((p) => p.type === qual)?.value);
    return { dia: parte('day'), h: parte('hour'), m: parte('minute') };
  };
  const { dia, h, m } = no(Date.parse(quando));
  const escrita = !h && !m ? 'meia-noite' : `${h}h${m ? String(m).padStart(2, '0') : ''}`;
  if (h >= 6 && dia !== no(agora).dia) return `até amanhã, às\u00a0${escrita}`;
  return `até ${h < 2 ? 'a' : 'as'}\u00a0${escrita}`;
}

/** "menos de 1 min", "4 min", "1 h 05 min", "2 dias". */
export function quantoTempo(ms: number): string {
  const minutos = Math.floor(Math.max(0, ms) / MINUTO);
  if (minutos < 1) return 'menos de 1 min';
  if (minutos < 60) return `${minutos} min`;
  const horas = Math.floor(minutos / 60);
  if (horas < 24) {
    const resto = minutos % 60;
    return resto ? `${horas} h ${String(resto).padStart(2, '0')} min` : `${horas} h`;
  }
  const dias = Math.floor(horas / 24);
  return dias === 1 ? '1 dia' : `${dias} dias`;
}

/** O mesmo, no canto da lista: "agora", "4 min", "1 h", "2 d". */
export function tempoCurto(ms: number): string {
  const minutos = Math.floor(Math.max(0, ms) / MINUTO);
  if (minutos < 1) return 'agora';
  if (minutos < 60) return `${minutos} min`;
  const horas = Math.floor(minutos / 60);
  return horas < 24 ? `${horas} h` : `${Math.floor(horas / 24)} d`;
}

export function desde(iso: string, agora: number): number {
  return agora - Date.parse(iso);
}

/** "2:14": onde o líder estava no vídeo. */
export function tempoDoVideo(segundos: number): string {
  const minutos = Math.floor(segundos / 60);
  return `${minutos}:${String(Math.floor(segundos % 60)).padStart(2, '0')}`;
}

/**
 * Quantas conversas ocupam quem atende: a do líder que parou de responder há mais de podeEncerrarEm minutos não conta
 * (FilaDoSuporte.agora).
 */
export function emAndamento(
  conversas: readonly NaMesa[],
  podeEncerrarEm: number,
  agora: number,
): number {
  return conversas.filter((c) => !parouDeResponder(c, podeEncerrarEm, agora)).length;
}

export function parouDeResponder(c: NaMesa, minutos: number, agora: number): boolean {
  return !!c.silencioDesde && desde(c.silencioDesde, agora) >= minutos * MINUTO;
}

export type TomDaEspera = 'calmo' | 'atencao' | 'urgente';

/** Um recado não tem pressa de relógio: a ordem da fila já o adianta quando ele passa do ponto. */
export function tomDaEspera(quando: string, recado: boolean, agora: number): TomDaEspera {
  const espera = desde(quando, agora);
  if (recado || espera < ESPERA_LONGA) return 'calmo';
  return espera < ESPERA_DEMAIS ? 'atencao' : 'urgente';
}

/**
 * Até quando quem assumiu precisa escrever para a conversa não voltar para a fila (nulo: já escreveu, ou a vez é do líder).
 * Vale do último "assumiu" para cá; a saudação automática, que sai no mesmo instante, não conta como resposta.
 */
export function prazoParaEscrever(
  mensagens: readonly MensagemNaMesa[],
  esperandoDesde: string | null,
): number | null {
  if (!esperandoDesde) return null;
  for (let i = mensagens.length - 1; i >= 0; i--) {
    const m = mensagens[i];
    if (m.de === 'sistema' && ENTRADAS.has(m.aviso ?? '')) {
      const depois = mensagens.slice(i + 1);
      const escreveu = depois.some((x) => x.de === 'equipe' && Date.parse(x.em) > Date.parse(m.em));
      return escreveu ? null : Date.parse(m.em) + SEM_PRIMEIRA_RESPOSTA;
    }
  }
  return null;
}
const ENTRADAS = new Set(['entrou', 'trocou', 'continuou']);

/** O que aparece num dia da conversa: uma mensagem ou uma nota da equipe, no lugar em que foi escrita. */
export type NoFio =
  | { id: string; nota: null; m: MensagemNaMesa; continua: boolean; ultima: boolean }
  | { id: string; nota: Nota };

/** Um dia da conversa. continua: a mensagem é da mesma pessoa que a de cima, logo depois (sem nome nem espaço). */
export interface DiaDaConversa {
  chave: string;
  nome: string;
  itens: NoFio[];
}

export function emDias(
  mensagens: readonly MensagemNaMesa[],
  notas: readonly Nota[],
  agora: number,
): DiaDaConversa[] {
  const dias: DiaDaConversa[] = [];
  const pendentes = [...notas].sort((a, b) => Date.parse(a.em) - Date.parse(b.em));
  const doDia = (em: string): DiaDaConversa => {
    const chave = chaveDoDia(new Date(em));
    const ultimo = dias.at(-1);
    if (ultimo?.chave === chave) return ultimo;
    const novo = { chave, nome: nomeDoDia(em, agora), itens: [] };
    dias.push(novo);
    return novo;
  };
  const porNotasAte = (limite: number) => {
    while (pendentes.length && Date.parse(pendentes[0].em) < limite) {
      const nota = pendentes.shift()!;
      doDia(nota.em).itens.push({ id: `nota-${nota.id}`, nota });
    }
  };
  for (const m of mensagens) {
    porNotasAte(Date.parse(m.em));
    const itens = doDia(m.em).itens;
    const antes = itens.at(-1);
    const continua = !!antes && antes.nota === null && daMesmaPessoa(antes.m, m);
    if (continua) antes.ultima = false;
    itens.push({ id: `${m.seq}`, nota: null, m, continua, ultima: true });
  }
  porNotasAte(Infinity);
  return dias;
}

function daMesmaPessoa(a: MensagemNaMesa, b: MensagemNaMesa): boolean {
  return (
    a.de !== 'sistema' &&
    a.de === b.de &&
    a.usuario === b.usuario &&
    Date.parse(b.em) - Date.parse(a.em) < JUNTAS
  );
}

function chaveDoDia(d: Date): string {
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

/** "Hoje", "Ontem", "segunda-feira, 21 de dezembro" ou, de outro ano, "21 de dezembro de 2025". */
export function nomeDoDia(iso: string, agora: number): string {
  const d = new Date(iso);
  const hoje = new Date(agora);
  if (chaveDoDia(d) === chaveDoDia(hoje)) return 'Hoje';
  const ontem = new Date(agora);
  ontem.setDate(hoje.getDate() - 1);
  if (chaveDoDia(d) === chaveDoDia(ontem)) return 'Ontem';
  return (d.getFullYear() === hoje.getFullYear() ? DIA : DIA_COM_ANO).format(d);
}

/** O que muda no texto de uma resposta pronta. */
export interface DaConversa {
  lider: string;
  atendente: string;
  protocolo: string;
}

/** {nome}, {atendente} e {protocolo}, como na saudação que o servidor manda (MesaDoSuporte.preencher). */
export function preencher(modelo: string, c: DaConversa): string {
  const nome = primeiroNome(c.lider);
  const texto = nome
    ? modelo.replaceAll('{nome}', nome)
    : modelo.replaceAll(', {nome}', '').replaceAll('{nome}', '');
  return texto.replaceAll('{atendente}', c.atendente).replaceAll('{protocolo}', c.protocolo).trim();
}

export function primeiroNome(nome: string): string {
  const limpo = nome.trim();
  const primeiro = limpo.split(/\s+/)[0] ?? '';
  return primeiro.length < 2 ? limpo : primeiro;
}

export const NOME_DA_SITUACAO: Record<SituacaoDeQuemAtende, string> = {
  disponivel: 'Disponível',
  pausa: 'Em pausa',
  fora: 'Fora do atendimento',
};

/** De onde a pessoa escreve: "App no Android", "Site no computador". */
export function deOnde(c: Contexto): string {
  const lugar = c.app ? 'App' : 'Site';
  return c.aparelho ? `${lugar} · ${c.aparelho}` : lugar;
}

/** Quem escreveu por último, na linha da lista: "Você: …" só quando foi a equipe. */
export function resumoNaLista(item: NaMesa): string {
  if (!item.resumo) return item.assunto ?? 'Sem assunto';
  return item.escreveu === 'equipe' ? `Equipe: ${item.resumo}` : item.resumo;
}
