import { Titulo } from '../../portal/catalogo';
import { EvolucaoDoLider, SituacaoNoPortal, soma, sorteio } from './dados-exemplo';

/**
 * O resto do desenvolvimento de exemplo de cada líder: as notas de exemplo, o horário de estudo, os pontos
 * (para a ordem "Mais pontos" e o nível na planilha) e o risco de parar. Fixo por líder (cada parte com o
 * seu sorteio) e coerente com o uso do portal: quem acelera tira notas melhores. O horário e o risco vêm do
 * uso de verdade (uso-real) e entram por cima na aba. As competências, o PDI, a pesquisa com a equipe, as
 * mentorias ao vivo, as medalhas e os conteúdos obrigatórios eram de exemplo e saíram com o modo do gestor
 * (19/12/2026).
 */

// ---------------------------------------------------------------- pontos e níveis

export const NIVEIS_DO_PORTAL = [
  { numero: 1, nome: 'Iniciante', minimo: 0 },
  { numero: 2, nome: 'Aprendiz', minimo: 300 },
  { numero: 3, nome: 'Praticante', minimo: 900 },
  { numero: 4, nome: 'Referência', minimo: 1800 },
  { numero: 5, nome: 'Inspirador', minimo: 3000 },
];

export function nivelDosPontos(pontos: number) {
  let i = 0;
  while (i < NIVEIS_DO_PORTAL.length - 1 && pontos >= NIVEIS_DO_PORTAL[i + 1].minimo) i++;
  const atual = NIVEIS_DO_PORTAL[i];
  const proximo = NIVEIS_DO_PORTAL[i + 1] ?? null;
  return {
    atual,
    proximo,
    parte: proximo ? (pontos - atual.minimo) / (proximo.minimo - atual.minimo) : 1,
    faltam: proximo ? proximo.minimo - pontos : 0,
  };
}

export interface EventoDePontos {
  rotulo: string;
  pontos: number;
  ha: number;
}

// ---------------------------------------------------------------- dias e horários

export const DIAS_DA_SEMANA = [
  'Segunda',
  'Terça',
  'Quarta',
  'Quinta',
  'Sexta',
  'Sábado',
  'Domingo',
];
export const BLOCOS_DO_DIA = [
  '0h–6h',
  '6h–9h',
  '9h–12h',
  '12h–14h',
  '14h–18h',
  '18h–21h',
  '21h–24h',
];
export const PESO_DOS_DIAS = [1.1, 1.3, 1.2, 1.25, 0.8, 0.35, 0.55];
export const PESO_DOS_BLOCOS = [0.05, 0.9, 0.4, 1.3, 0.45, 0.8, 1];

// ---------------------------------------------------------------- risco de parar

export type NivelDeRisco = 'alto' | 'medio' | 'baixo';

export interface Risco {
  nivel: NivelDeRisco;
  valor: number;
  motivos: string[];
}

export const RISCOS: Record<
  NivelDeRisco,
  { rotulo: string; cor: string; fundo: string; texto: string }
> = {
  alto: { rotulo: 'Risco alto', cor: 'var(--color-travada)', fundo: '#FDEDEF', texto: '#A52B40' },
  medio: { rotulo: 'Risco médio', cor: 'var(--color-plato)', fundo: '#FBF0DC', texto: '#855300' },
  baixo: {
    rotulo: 'Risco baixo',
    cor: 'var(--color-ascensao)',
    fundo: '#E2F2EA',
    texto: '#17714A',
  },
};

// ---------------------------------------------------------------- tudo junto

export interface ExtrasDoLider {
  eventos: EventoDePontos[];
  pontos: number;
  avaliacoes: { titulo: Titulo; nota: number; ha: number; final: boolean }[];
  horario: { dia: number; bloco: number; celular: number } | null;
  risco: Risco | null;
}

const porSituacao = <T>(s: SituacaoNoPortal, valores: Record<SituacaoNoPortal, T>): T => valores[s];
const limitar = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const umaCasa = (v: number) => Math.round(v * 10) / 10;

function sortearPeso(r: () => number, pesos: number[]): number {
  let alvo = r() * soma(pesos);
  for (let i = 0; i < pesos.length; i++) {
    alvo -= pesos[i];
    if (alvo <= 0) return i;
  }
  return pesos.length - 1;
}

export function extrasDoLider(empresaId: number, e: EvolucaoDoLider): ExtrasDoLider {
  const base = empresaId * 7919 + e.lider.id * 104_729;
  const s = e.situacao;
  const comConta = e.contaHa !== null;

  // Avaliações dos conteúdos: no fim de cada módulo e uma final ao concluir.
  const ra = sorteio(base + 11);
  const notaBase = porSituacao(s, {
    ACELERANDO: 8.6,
    EM_RITMO: 8,
    DESACELEROU: 7.3,
    PAROU: 6.8,
    NAO_COMECOU: 7,
    SEM_CONTA: 7,
  });
  const avaliacoes = e.conteudos
    .filter((t) => t.progresso >= 0.2)
    .map((t) => {
      const sorte = ra();
      const dez = ra() < 0.3;
      const nota =
        s === 'ACELERANDO' && t.concluidoHa !== null && dez
          ? 10
          : umaCasa(limitar(notaBase + sorte * 2.6 - 1.4, 4, 10));
      return { titulo: t.titulo, nota, ha: t.ultimaHa, final: t.concluidoHa !== null };
    });

  // Quando costuma estudar.
  const rh = sorteio(base + 83);
  const dia = sortearPeso(rh, PESO_DOS_DIAS);
  const bloco = sortearPeso(rh, PESO_DOS_BLOCOS);
  const horario =
    comConta && e.minutosTotal > 0 ? { dia, bloco, celular: umaCasa(0.35 + rh() * 0.55) } : null;

  // Pontos: os minutos (1 por minuto, contados por semana) e os conteúdos concluídos.
  const eventos: EventoDePontos[] = e.conteudos
    .filter((t) => t.concluidoHa !== null && t.categoria.pontos > 0)
    .map((t) => ({
      rotulo: `Concluiu ${t.titulo.nome}`,
      pontos: t.categoria.pontos,
      ha: t.concluidoHa!,
    }));
  const pontos = e.minutosTotal + soma(eventos.map((x) => x.pontos));

  // Risco de parar: só de quem já começou e ainda não parou. Os sinais somam.
  let risco: Risco | null = null;
  if (comConta && s !== 'PAROU' && s !== 'NAO_COMECOU') {
    const sinais: { peso: number; texto: string }[] = [];
    const u = e.ultimoAcessoHa ?? 0;
    if (u >= 7) sinais.push({ peso: u >= 10 ? 35 : 25, texto: `Não entra há ${u} dias` });
    const v =
      e.minutosMesAnterior > 0 ? (e.minutosMes - e.minutosMesAnterior) / e.minutosMesAnterior : 0;
    if (v <= -0.25)
      sinais.push({
        peso: v <= -0.45 ? 30 : 20,
        texto: `O tempo no portal caiu ${Math.round(-v * 100)}% no mês`,
      });
    let seguidas = 0;
    for (let i = 10; i >= 0 && e.semanas[i] > 0; i--) seguidas++;
    if (e.semanas[11] === 0 && seguidas >= 3)
      sinais.push({ peso: 15, texto: `Quebrou uma sequência de ${seguidas} semanas` });
    const parada = e.conteudos.find((t) => t.concluidoHa === null && t.ultimaHa >= 10);
    if (parada)
      sinais.push({
        peso: 15,
        texto: `Sem avançar em ${parada.titulo.nome} há ${parada.ultimaHa} dias`,
      });
    const valor = Math.min(100, soma(sinais.map((x) => x.peso)) + (s === 'DESACELEROU' ? 10 : 0));
    risco = {
      nivel: valor >= 60 ? 'alto' : valor >= 30 ? 'medio' : 'baixo',
      valor,
      motivos: sinais.sort((a, b) => b.peso - a.peso).map((x) => x.texto),
    };
  }

  return { eventos, pontos, avaliacoes, horario, risco };
}

/** Os pontos de um período de k semanas (desloc: quantas semanas antes, para comparar). */
export function pontosNoPeriodo(
  e: EvolucaoDoLider,
  x: ExtrasDoLider,
  semanas: number,
  desloc = 0,
): number {
  const minutos = soma(e.semanas.slice(12 - semanas - desloc, 12 - desloc));
  const eventos = x.eventos.filter((ev) => ev.ha >= 7 * desloc && ev.ha < 7 * (semanas + desloc));
  return minutos + soma(eventos.map((ev) => ev.pontos));
}
