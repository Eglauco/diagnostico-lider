import { primeiroNome } from '../dados-rh';
import { EvolucaoDoLider, SituacaoNoPortal } from './dados-exemplo';

/** "2,5 h", "42 h" ou "45 min". */
export function horas(minutos: number): string {
  if (minutos < 60) return `${Math.round(minutos)} min`;
  const h = minutos / 60;
  return `${h < 10 ? h.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) : Math.round(h)} h`;
}

/** "hoje", "ontem", "há 3 dias", "há 2 semanas", "há 1 mês". */
export function haQuanto(dias: number | null): string {
  if (dias === null) return 'nunca';
  if (dias <= 0) return 'hoje';
  if (dias === 1) return 'ontem';
  if (dias < 14) return `há ${dias} dias`;
  if (dias < 45) return `há ${Math.round(dias / 7)} semanas`;
  const meses = Math.round(dias / 30);
  return meses === 1 ? 'há 1 mês' : `há ${meses} meses`;
}

/** O nome de cada coluna das últimas 12 semanas (a última é a atual). */
export function nomeDaSemana(i: number, total = 12): string {
  const atras = total - 1 - i;
  return atras === 0 ? 'Esta semana' : atras === 1 ? 'Semana passada' : `Há ${atras} semanas`;
}

/** "+12% no mês" ou "−8% no mês" contra o mês anterior; curto: só "−8%" (null: sem base para comparar). */
export function variacao(atual: number, anterior: number): { texto: string; curto: string; subiu: boolean } | null {
  if (anterior <= 0) return null;
  const v = Math.round(((atual - anterior) / anterior) * 100);
  if (v === 0) return { texto: 'igual ao mês anterior', curto: 'igual', subiu: true };
  const curto = `${v > 0 ? '+' : '−'}${Math.abs(v)}%`;
  return { texto: `${curto} no mês`, curto, subiu: v > 0 };
}

export const porcentagem = (parte: number) => `${Math.round(parte * 100)}%`;

/** "7,5" ou "10,0": as notas e as médias, sempre com uma casa. */
export const decimal = (v: number) => v.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export interface EstiloSituacao {
  rotulo: string;
  /** O ponto e a barra (nunca o texto). */
  cor: string;
  fundo: string;
  texto: string;
}

/** As mesmas famílias de cor da Participação: verde vai bem, âmbar esfriando, vermelho parado, cinza sem acesso ou sem começar. */
export const SITUACOES: Record<SituacaoNoPortal, EstiloSituacao> = {
  ACELERANDO: { rotulo: 'Acelerando', cor: 'var(--color-ascensao)', fundo: '#E2F2EA', texto: '#17714A' },
  EM_RITMO: { rotulo: 'Em ritmo', cor: 'var(--color-abeto-2)', fundo: 'var(--color-nevoa-2)', texto: 'var(--color-abeto)' },
  DESACELEROU: { rotulo: 'Diminuiu o ritmo', cor: 'var(--color-plato)', fundo: '#FBF0DC', texto: '#855300' },
  PAROU: { rotulo: 'Parou', cor: 'var(--color-travada)', fundo: '#FDEDEF', texto: '#A52B40' },
  NAO_COMECOU: { rotulo: 'Não começou', cor: 'var(--color-abeto-3)', fundo: 'var(--color-nevoa)', texto: 'var(--color-abeto)' },
  SEM_CONTA: { rotulo: 'Sem acesso ainda', cor: 'var(--color-abeto-3)', fundo: 'var(--color-nevoa)', texto: 'var(--color-abeto-2)' },
};

/** Onde o líder está e o que isso quer dizer, numa frase. */
export function fraseDaSituacao(e: EvolucaoDoLider): string {
  const nome = primeiroNome(e.lider.nome);
  // Quem abriu o portal há pouco, sem assistir, não "deixou de entrar".
  const sumiu = (e.ultimoAcessoHa ?? 0) >= 7;
  const presenca = `${nome} ${sumiu ? 'não entra no portal' : 'esteve no portal'} ${haQuanto(e.ultimoAcessoHa)}`;
  switch (e.situacao) {
    case 'ACELERANDO':
      return `${nome} esteve no portal ${haQuanto(e.ultimoAcessoHa)} e está assistindo mais a cada semana.`;
    case 'EM_RITMO':
      // Só a semana atual com estudo (a primeira): ainda não há "últimas semanas" para manter.
      if (e.semanas.slice(0, -1).every((m) => m < 0.5)) {
        return `${nome} esteve no portal ${haQuanto(e.ultimoAcessoHa)} e começou a estudar esta semana.`;
      }
      return `${nome} esteve no portal ${haQuanto(e.ultimoAcessoHa)} e mantém o ritmo das últimas semanas.`;
    case 'DESACELEROU':
      return `${presenca}${sumiu ? ' e' : ', mas'} o ritmo caiu nas últimas semanas. Um lembrete agora costuma bastar.`;
    case 'PAROU':
      return `${presenca}${sumiu ? '' : ', mas não assiste a uma aula há 3 semanas ou mais'}. Vale um lembrete com o conteúdo em que parou.`;
    case 'NAO_COMECOU':
      return `${nome} criou a conta ${haQuanto(e.contaHa)} e ainda não assistiu a nenhuma aula. Uma indicação ajuda a começar.`;
    case 'SEM_CONTA':
      return `${nome} ainda não criou a conta no Portal do Líder.`;
  }
}

export function iniciais(nome: string): string {
  return nome
    .split(/\s+/)
    .filter(Boolean)
    .filter((_, i, todos) => i === 0 || i === todos.length - 1)
    .map((p) => p.charAt(0).toUpperCase())
    .join('');
}
