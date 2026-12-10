import { HttpClient } from '@angular/common/http';
import { inject, Service, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { numero } from '../../compartilhado/formatos';
import { Titulo } from '../../portal/catalogo';
import { primeiroNome } from '../rh-api';
import { conquistaRecente, EvolucaoDoLider } from './dados-exemplo';

export type TipoDeMensagem = 'lembrar' | 'reconhecer' | 'convidar' | 'indicar' | 'prazo' | 'mentoria' | 'pauta';

/** O que o gestor quer mandar, e para quem (um líder ou vários). */
export interface PedidoDeMensagem {
  tipo: TipoDeMensagem;
  lideres: EvolucaoDoLider[];
  /** O conteúdo indicado (no "indicar") ou o obrigatório (no "prazo"). */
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
  const quem = p.lideres.length === 1 ? primeiroNome(p.lideres[0].lider.nome) : `${numero(p.lideres.length)} líderes`;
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
 * A mensagem pronta. Com um líder só (ou no WhatsApp de cada um), vai com o nome e o conteúdo dele;
 * para vários de uma vez (o e-mail em cópia oculta), sai sem nome.
 */
export function mensagemDoPortal(p: PedidoDeMensagem, e: EvolucaoDoLider | null, origem: string): { assunto: string; corpo: string } {
  const nome = e ? primeiroNome(e.lider.nome) : null;
  const ola = nome ? `Olá, ${nome}!` : 'Olá!';
  const portal = `${origem}/portal-lider`;
  switch (p.tipo) {
    case 'lembrar': {
      // Do painel de um conteúdo: o lembrete é daquele conteúdo (para vários de uma vez, sem a parte de cada um).
      if (p.titulo) {
        const t = p.titulo;
        const nele = e?.conteudos.find((x) => x.titulo.id === t.id && x.concluidoHa === null);
        return {
          assunto: `Seu próximo passo em ${t.nome}`,
          corpo: nele
            ? `${ola} Passando para lembrar do conteúdo "${t.nome}" no Portal do Líder: você está em ${Math.round(nele.progresso * 100)}%. Que tal separar 15 minutos esta semana para ${nele.aula ? 'a próxima aula' : 'terminar'}?\n\n${portal}?t=${t.id}`
            : `${ola} Passando para lembrar do conteúdo "${t.nome}" no Portal do Líder: ele continua de onde você parou. Que tal separar 15 minutos esta semana para a próxima aula?\n\n${portal}?t=${t.id}`,
        };
      }
      const atual = e?.conteudos.filter((t) => t.concluidoHa === null).sort((a, b) => a.ultimaHa - b.ultimaHa)[0];
      return {
        assunto: 'Seu próximo passo no Portal do Líder',
        corpo: atual
          ? `${ola} Passando para lembrar do Portal do Líder: o conteúdo "${atual.titulo.nome}" está em ${Math.round(atual.progresso * 100)}%. Que tal separar 15 minutos esta semana para ${atual.aula ? 'a próxima aula' : 'terminar'}?\n\n${portal}?t=${atual.titulo.id}`
          : `${ola} Passando para lembrar do Portal do Líder: os conteúdos continuam de onde você parou. Que tal separar 15 minutos esta semana?\n\n${portal}`,
      };
    }
    case 'reconhecer': {
      if (p.titulo) {
        const t = p.titulo;
        return {
          assunto: `Parabéns por concluir ${t.nome}`,
          corpo: nome
            ? `Parabéns, ${nome}! Você concluiu o conteúdo "${t.nome}" no Portal do Líder. É muito bom ver você investindo no seu desenvolvimento. Conte comigo para colocar isso em prática!`
            : `Parabéns! Vocês concluíram o conteúdo "${t.nome}" no Portal do Líder. É muito bom ver o time investindo no próprio desenvolvimento. Contem comigo para colocar isso em prática!`,
        };
      }
      const conquista = e ? conquistaRecente(e) : null;
      return {
        assunto: 'Parabéns pelo conteúdo concluído',
        corpo: conquista
          ? `Parabéns, ${nome}! Você concluiu o conteúdo "${conquista.titulo.nome}" no Portal do Líder. É muito bom ver você investindo no seu desenvolvimento. Conte comigo para colocar isso em prática!`
          : `Parabéns! Vocês concluíram conteúdos no Portal do Líder esta semana. É muito bom ver o time investindo no próprio desenvolvimento. Contem comigo para colocar isso em prática!`,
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
      const andamento = e?.conteudos.find((x) => x.titulo.id === t.id);
      const onde = andamento ? ` Você está em ${Math.round(andamento.progresso * 100)}%.` : nome ? ' Ainda dá tempo de começar.' : '';
      return {
        assunto: `Prazo de ${t.nome}: ${p.prazo ?? 'está chegando'}`,
        corpo: `${ola} O conteúdo "${t.nome}" faz parte do desenvolvimento dos líderes e o prazo ${p.prazo ?? 'está chegando'}.${onde} Que tal reservar 20 minutos nesta semana?\n\n${portal}?t=${t.id}`,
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
 * Os conteúdos que o gestor indicou a cada líder, guardados no servidor: o líder vê a fileira
 * "Indicados pelo seu gestor" no topo do portal. Chegam com o uso da aba; indicar e tirar mudam na
 * hora e voltam atrás se o servidor recusar. No painel do administrador, só para ver.
 */
@Service()
export class IndicacoesRh {
  private readonly http = inject(HttpClient);
  private readonly porLider = signal<Record<number, Indicacao[]>>({});
  /** O endereço da empresa no Portal do Gestor (null no painel: lá não se indica). */
  private base: string | null = null;

  usar(base: string | null, lideres: { id: number; indicacoes: { conteudo: string; em: string }[] }[]): void {
    this.base = base;
    this.porLider.set(Object.fromEntries(lideres.map((l) => [l.id, l.indicacoes.map((i) => ({ tituloId: i.conteudo, quando: Date.parse(i.em) }))])));
  }

  de(liderId: number): Indicacao[] {
    return this.porLider()[liderId] ?? [];
  }

  async indicar(liderIds: number[], tituloId: string): Promise<void> {
    if (!this.base || !liderIds.length) return;
    const antes = this.porLider();
    const agora = Date.now();
    this.porLider.update((atual) => {
      const novo = { ...atual };
      for (const id of liderIds) novo[id] = [{ tituloId, quando: agora }, ...(atual[id] ?? []).filter((i) => i.tituloId !== tituloId)];
      return novo;
    });
    try {
      await firstValueFrom(this.http.post(`${this.base}/indicacoes`, { lideres: liderIds, conteudo: tituloId }));
    } catch (erro) {
      this.porLider.set(antes);
      throw erro;
    }
  }

  async remover(liderId: number, tituloId: string): Promise<void> {
    if (!this.base) return;
    const antes = this.porLider();
    this.porLider.update((atual) => ({ ...atual, [liderId]: (atual[liderId] ?? []).filter((i) => i.tituloId !== tituloId) }));
    try {
      await firstValueFrom(this.http.delete(`${this.base}/indicacoes/${liderId}/${encodeURIComponent(tituloId)}`));
    } catch (erro) {
      this.porLider.set(antes);
      throw erro;
    }
  }
}
