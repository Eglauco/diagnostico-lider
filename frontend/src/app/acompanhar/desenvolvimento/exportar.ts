import { primeiroNome } from '../rh-api';
import { EvolucaoDoLider } from './dados-exemplo';
import { nivelDosPontos } from './dados-lider';
import { LiderCompleto } from './dados-time';
import { horas, SITUACOES } from './situacoes';

/** Uma célula do CSV: entre aspas quando precisa, e sem virar fórmula no Excel (=, +, -, @ no começo). */
function celula(valor: string | number | null): string {
  let texto = valor === null ? '' : String(valor);
  if (/^[=+\-@]/.test(texto)) texto = `'${texto}`;
  return /[;"\r\n]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
}

/**
 * A planilha do time para a reunião: uma linha por líder. CSV com ponto e vírgula e BOM, que o Excel
 * em português abre direto, com os acentos certos.
 */
export function planilhaDoTime(lista: LiderCompleto[]): string {
  const cabecalho = [
    'Líder',
    'Cargo',
    'E-mail',
    'Situação no portal',
    'Último acesso (dias)',
    'Dias no portal (últimos 30)',
    'Horas no mês',
    'Semanas seguidas',
    'Plano indicado feito (%) (exemplo)',
    'Conteúdos em andamento',
    'Conteúdos concluídos',
    'Refez o diagnóstico (exemplo)',
    'Risco de parar',
    'Pontos (exemplo)',
    'Nível (exemplo)',
    'PDI: ações feitas (exemplo)',
    'PDI: ações atrasadas (exemplo)',
    'Conteúdos obrigatórios atrasados (exemplo)',
    'Nota média nas avaliações (exemplo)',
    'Desafio prático (exemplo)',
  ];
  const linhas = lista.map(({ e, x }) => [
    e.lider.nome,
    e.lider.cargo ?? '',
    e.lider.email,
    SITUACOES[e.situacao].rotulo,
    e.ultimoAcessoHa,
    e.diasAtivos,
    horas(e.minutosMes),
    e.sequencia,
    e.contaHa === null ? '' : Math.round((e.plano.feitos / e.plano.total) * 100),
    e.conteudos.filter((t) => t.concluidoHa === null).length,
    e.conteudos.filter((t) => t.concluidoHa !== null).length,
    e.refezHa === null ? 'Não' : 'Sim',
    x.risco ? { alto: 'Alto', medio: 'Médio', baixo: 'Baixo' }[x.risco.nivel] : '',
    e.contaHa === null ? '' : x.pontos,
    e.contaHa === null ? '' : nivelDosPontos(x.pontos).atual.nome,
    x.pdi ? x.pdi.feitas + ' de ' + x.pdi.total : '',
    x.pdi ? x.pdi.atrasadas : '',
    x.obrigatorias.filter((o) => o.estado === 'atrasado').map((o) => o.obrigatoria.titulo.nome).join(', '),
    x.avaliacoes.length ? (x.avaliacoes.reduce((t, a) => t + a.nota, 0) / x.avaliacoes.length).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) : '',
    x.desafio ? { 'sem-relato': 'Sem relato', aguardando: 'Esperando validação', validado: 'Validado', ajuste: 'Ajuste pedido' }[x.desafio.estado] : '',
  ]);
  return '﻿' + [cabecalho, ...linhas].map((l) => l.map(celula).join(';')).join('\r\n');
}

/** Baixa um texto como arquivo (a planilha), sem passar pelo servidor. */
export function baixar(documento: Document, nome: string, conteudo: string): void {
  const url = URL.createObjectURL(new Blob([conteudo], { type: 'text/csv;charset=utf-8' }));
  const link = documento.createElement('a');
  link.href = url;
  link.download = nome;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** "desenvolvimento-empresa-demonstracao-2026-12-01.csv". */
export function nomeDoArquivo(empresa: string, sufixo: string, extensao: string): string {
  const base = empresa
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  return `desenvolvimento-${base}${sufixo ? '-' + sufixo : ''}-${new Date().toISOString().slice(0, 10)}.${extensao}`;
}

/** "Ana, Bruno e Carla" ou "Ana, Bruno e mais 3". */
export function nomes(lista: EvolucaoDoLider[], ate = 3): string {
  const primeiros = lista.slice(0, ate).map((e) => primeiroNome(e.lider.nome));
  if (lista.length <= ate) return primeiros.length > 1 ? `${primeiros.slice(0, -1).join(', ')} e ${primeiros.at(-1)}` : (primeiros[0] ?? '');
  return `${primeiros.join(', ')} e mais ${lista.length - ate}`;
}
