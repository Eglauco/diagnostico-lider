import { Service, signal } from '@angular/core';

import { armazenamento } from '../../compartilhado/util';
import { Titulo } from '../../portal/catalogo';
import { primeiroNome } from '../rh-api';
import { conquistaRecente, EvolucaoDoLider } from './dados-exemplo';

export type TipoDeMensagem = 'lembrar' | 'reconhecer' | 'convidar' | 'indicar' | 'prazo' | 'mentoria' | 'pauta';

/** O que o gestor quer mandar, e para quem (um líder ou vários). */
export interface PedidoDeMensagem {
  tipo: TipoDeMensagem;
  lideres: EvolucaoDoLider[];
  /** A trilha indicada (no "indicar") ou a obrigatória (no "prazo"). */
  titulo?: Titulo;
  /** "vence em 18 de dezembro" (no "prazo"). */
  prazo?: string;
  /** A mentoria ao vivo e quando ("quinta, 4 de dezembro, às 19h"). */
  mentoria?: { titulo: string; mentor: string; quando: string; resumo: string };
  /** O texto pronto (a pauta do 1:1). */
  texto?: string;
}

/** O título da folha da mensagem: "Lembrar Ana" ou "Lembrar 4 líderes". */
export function tituloDoPedido(p: PedidoDeMensagem): string {
  const quem = p.lideres.length === 1 ? primeiroNome(p.lideres[0].lider.nome) : `${p.lideres.length} líderes`;
  switch (p.tipo) {
    case 'lembrar':
      return `Lembrar ${quem}`;
    case 'reconhecer':
      return `Parabenizar ${quem}`;
    case 'convidar':
      return `Convidar ${quem} para o portal`;
    case 'indicar':
      return `Avisar ${quem} da indicação`;
    case 'prazo':
      return `Lembrar ${quem} do prazo`;
    case 'mentoria':
      return `Convidar ${quem} para a mentoria`;
    case 'pauta':
      return `Mandar a pauta para ${quem}`;
  }
}

/**
 * A mensagem pronta. Com um líder só (ou no WhatsApp de cada um), vai com o nome e a trilha dele;
 * para vários de uma vez (o e-mail em cópia oculta), sai sem nome.
 */
export function mensagemDoPortal(p: PedidoDeMensagem, e: EvolucaoDoLider | null, origem: string): { assunto: string; corpo: string } {
  const nome = e ? primeiroNome(e.lider.nome) : null;
  const ola = nome ? `Olá, ${nome}!` : 'Olá!';
  const portal = `${origem}/portal-lider`;
  switch (p.tipo) {
    case 'lembrar': {
      const atual = e?.trilhas.filter((t) => t.concluidaHa === null).sort((a, b) => a.ultimaHa - b.ultimaHa)[0];
      return {
        assunto: 'Seu próximo passo no Portal do Líder',
        corpo: atual
          ? `${ola} Passando para lembrar do Portal do Líder: a trilha "${atual.titulo.nome}" está em ${Math.round(atual.progresso * 100)}%. Que tal separar 15 minutos esta semana para a próxima aula?\n\n${portal}?t=${atual.titulo.id}`
          : `${ola} Passando para lembrar do Portal do Líder: as trilhas continuam de onde você parou. Que tal separar 15 minutos esta semana?\n\n${portal}`,
      };
    }
    case 'reconhecer': {
      const conquista = e ? conquistaRecente(e) : null;
      return {
        assunto: 'Parabéns pela trilha concluída',
        corpo: conquista
          ? `Parabéns, ${nome}! Você concluiu a trilha "${conquista.titulo.nome}" no Portal do Líder. É muito bom ver você investindo no seu desenvolvimento. Conte comigo para colocar isso em prática!`
          : `Parabéns! Vocês concluíram trilhas no Portal do Líder esta semana. É muito bom ver o time investindo no próprio desenvolvimento. Contem comigo para colocar isso em prática!`,
      };
    }
    case 'convidar':
      return {
        assunto: 'Seu acesso ao Portal do Líder está liberado',
        corpo: e
          ? `${ola} O seu acesso ao Portal do Líder está liberado: trilhas e palestras da Alê Prates indicadas pelo resultado do seu diagnóstico. Crie a sua senha em um minuto:\n\n${portal}/criar-acesso?email=${encodeURIComponent(e.lider.email)}`
          : `${ola} O seu acesso ao Portal do Líder está liberado: trilhas e palestras da Alê Prates indicadas pelo resultado do seu diagnóstico. Crie a sua senha em um minuto, com o e-mail em que recebeu o diagnóstico:\n\n${portal}/criar-acesso`,
      };
    case 'indicar': {
      const t = p.titulo!;
      return {
        assunto: `Uma indicação para você: ${t.nome}`,
        corpo: `${ola} Indiquei ${nome ? 'para você' : 'para vocês'} "${t.nome}" no Portal do Líder. Acho que vai ajudar no ${nome ? 'seu próximo passo' : 'próximo passo de cada um'}.\n\n${portal}?t=${t.id}`,
      };
    }
    case 'prazo': {
      const t = p.titulo!;
      const andamento = e?.trilhas.find((x) => x.titulo.id === t.id);
      const onde = andamento ? ` Você está em ${Math.round(andamento.progresso * 100)}%.` : nome ? ' Ainda dá tempo de começar.' : '';
      return {
        assunto: `Prazo de ${t.nome}: ${p.prazo ?? 'está chegando'}`,
        corpo: `${ola} A trilha "${t.nome}" faz parte do desenvolvimento dos líderes e o prazo ${p.prazo ?? 'está chegando'}.${onde} Que tal reservar 20 minutos nesta semana?\n\n${portal}?t=${t.id}`,
      };
    }
    case 'mentoria': {
      const m = p.mentoria!;
      return {
        assunto: `Mentoria ao vivo: ${m.titulo}`,
        corpo: `${ola} ${m.quando.charAt(0).toUpperCase() + m.quando.slice(1)}, tem mentoria ao vivo com ${m.mentor} no Portal do Líder: "${m.titulo}". ${m.resumo} A inscrição é pelo portal:\n\n${portal}`,
      };
    }
    case 'pauta':
      return { assunto: 'Pauta do nosso 1:1', corpo: `${ola} Segue a pauta do nosso 1:1. Se quiser incluir algo, me fala.\n\n${p.texto ?? ''}` };
  }
}

export interface Indicacao {
  tituloId: string;
  /** Quando indicou (milissegundos). */
  quando: number;
}

/**
 * As trilhas que o gestor indicou a cada líder. De exemplo: ficam neste aparelho (por empresa) até o
 * portal guardar e mostrar a indicação ao líder.
 */
@Service()
export class IndicacoesRh {
  private readonly porLider = signal<Record<number, Indicacao[]>>({});
  private empresaId: number | null = null;

  usar(empresaId: number): void {
    if (this.empresaId === empresaId) return;
    this.empresaId = empresaId;
    this.porLider.set(armazenamento.ler<Record<number, Indicacao[]>>(this.chave()) ?? {});
  }

  de(liderId: number): Indicacao[] {
    return this.porLider()[liderId] ?? [];
  }

  indicar(liderIds: number[], tituloId: string): void {
    const agora = Date.now();
    this.porLider.update((atual) => {
      const novo = { ...atual };
      for (const id of liderIds) {
        novo[id] = [{ tituloId, quando: agora }, ...(atual[id] ?? []).filter((i) => i.tituloId !== tituloId)];
      }
      return novo;
    });
    armazenamento.gravar(this.chave(), this.porLider());
  }

  remover(liderId: number, tituloId: string): void {
    this.porLider.update((atual) => ({ ...atual, [liderId]: (atual[liderId] ?? []).filter((i) => i.tituloId !== tituloId) }));
    armazenamento.gravar(this.chave(), this.porLider());
  }

  private chave(): string {
    return `rh:indicacoes:${this.empresaId}`;
  }
}
