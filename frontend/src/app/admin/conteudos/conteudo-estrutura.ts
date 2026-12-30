import { Component, computed, inject, input, linkedSignal, output, signal } from '@angular/core';

import { problemaDe } from '../../api/diagnostico-api';
import { aindaNoVimeo, Alternativa, Aula, ConteudoDetalhe, ConteudosApi, duracaoDoVideo, duracaoTotal, Material, Modulo, Pergunta } from './conteudos-api';

/** Uma cópia de trabalho com uma chave fixa por item: o campo em edição não perde o foco ao mudar. */
interface AlternativaEditada extends Alternativa {
  chave: string;
}
interface PerguntaEditada extends Omit<Pergunta, 'alternativas'> {
  chave: string;
  alternativas: AlternativaEditada[];
}
interface AulaEditada extends Aula {
  chave: string;
}
interface ModuloEditado extends Omit<Modulo, 'aulas' | 'perguntas'> {
  chave: string;
  aulas: AulaEditada[];
  perguntas: PerguntaEditada[];
}

let contador = 0;
const chave = () => `k${++contador}`;

function editaveis(modulos: Modulo[]): ModuloEditado[] {
  return modulos.map((m) => ({
    ...m,
    chave: chave(),
    aulas: m.aulas.map((a) => ({ ...a, materiais: [...a.materiais], chave: chave() })),
    perguntas: m.perguntas.map((p) => ({ ...p, chave: chave(), alternativas: p.alternativas.map((a) => ({ ...a, chave: chave() })) })),
  }));
}

/** O que vai para a API (sem as chaves e sem os materiais, que têm endereço próprio). */
function paraApi(modulos: ModuloEditado[]): Modulo[] {
  return modulos.map((m) => ({
    id: m.id,
    nome: m.nome.trim(),
    aulas: m.aulas.map((a) => ({ id: a.id, nome: a.nome.trim(), resumo: a.resumo.trim(), video: a.video?.trim() || null, segundos: a.segundos, miniatura: a.miniatura, materiais: [] })),
    perguntas: m.perguntas.map((p) => ({
      id: p.id,
      enunciado: p.enunciado.trim(),
      explicacao: p.explicacao.trim(),
      alternativas: p.alternativas.map((a) => ({ id: a.id, texto: a.texto.trim(), correta: a.correta })),
    })),
  }));
}

/** A estrutura sem os ids (o servidor dá id ao que é novo): para saber se o salvo é o que estava aqui. */
function semIds(modulos: ModuloEditado[]) {
  return paraApi(modulos).map((m) => ({
    ...m,
    id: null,
    aulas: m.aulas.map((a) => ({ ...a, id: null })),
    perguntas: m.perguntas.map((p) => ({ ...p, id: null, alternativas: p.alternativas.map((a) => ({ ...a, id: null })) })),
  }));
}

/**
 * Os módulos e as aulas de um conteúdo, de qualquer categoria: o nome, o link do vídeo na Panda Video (a duração e a
 * imagem vêm sozinhas), a ordem, mudar a aula de módulo, os materiais de apoio e as perguntas do fim
 * de cada módulo. Tudo vai junto no "Salvar"; os materiais, na hora (numa aula já salva).
 */
@Component({
  selector: 'app-conteudo-estrutura',
  styleUrls: ['../admin.css', './conteudos.css', './estrutura.css'],
  templateUrl: './conteudo-estrutura.html',
})
export class ConteudoEstrutura {
  readonly conteudo = input.required<ConteudoDetalhe>();
  readonly mudou = output<ConteudoDetalhe>();

  private readonly api = inject(ConteudosApi);

  protected readonly duracaoDoVideo = duracaoDoVideo;
  protected readonly aindaNoVimeo = aindaNoVimeo;
  /**
   * A cópia de trabalho. Quando outra parte do conteúdo é salva (os dados, a capa), o conteúdo chega de novo:
   * o que estava sendo editado aqui fica; depois do "Salvar" daqui (ou sem mudanças), vale o do servidor.
   */
  protected readonly modulos = linkedSignal<ConteudoDetalhe, ModuloEditado[]>({
    source: this.conteudo,
    computation: (conteudo, anterior) => {
      if (!anterior) return editaveis(conteudo.modulos);
      const estavaSujo = JSON.stringify(paraApi(anterior.value)) !== JSON.stringify(paraApi(editaveis(anterior.source.modulos)));
      const salvou = JSON.stringify(semIds(anterior.value)) === JSON.stringify(semIds(editaveis(conteudo.modulos)));
      return estavaSujo && !salvou ? anterior.value : editaveis(conteudo.modulos);
    },
  });
  protected readonly sujo = computed(() => JSON.stringify(paraApi(this.modulos())) !== JSON.stringify(paraApi(editaveis(this.conteudo().modulos))));
  protected readonly total = computed(() => duracaoTotal(this.modulos().reduce((t, m) => t + m.aulas.reduce((s, a) => s + a.segundos, 0), 0)));
  protected readonly salvando = signal(false);
  protected readonly erro = signal<string | null>(null);
  /** Quantas aulas ainda tocam do Vimeo: o que falta para a mudança para a Panda Video acabar neste conteúdo. */
  protected readonly noVimeo = computed(() => this.modulos().reduce((t, m) => t + m.aulas.filter((a) => aindaNoVimeo(a.video)).length, 0));
  /** Por aula: buscando o vídeo, o erro da busca ou do material. */
  protected readonly buscando = signal<Record<string, boolean>>({});
  protected readonly errosDaAula = signal<Record<string, string>>({});
  protected readonly enviandoMaterial = signal<string | null>(null);

  // ---------------------------------------------------------------- módulos
  protected adicionarModulo(): void {
    this.modulos.update((ms) => [...ms, { id: null, chave: chave(), nome: `Módulo ${ms.length + 1}`, aulas: [], perguntas: [] }]);
  }

  protected removerModulo(mi: number): void {
    const m = this.modulos()[mi];
    if (m.aulas.length && !confirm(`Tirar o módulo "${m.nome}" e as ${m.aulas.length} aulas dele? Os materiais dessas aulas saem também, ao salvar.`)) return;
    this.modulos.update((ms) => ms.filter((_, i) => i !== mi));
  }

  protected moverModulo(mi: number, passo: number): void {
    this.modulos.update((ms) => trocar(ms, mi, mi + passo));
  }

  protected nomearModulo(mi: number, nome: string): void {
    this.modulos.update((ms) => ms.map((m, i) => (i === mi ? { ...m, nome } : m)));
  }

  // ---------------------------------------------------------------- aulas
  protected adicionarAula(mi: number): void {
    this.modulos.update((ms) =>
      ms.map((m, i) => (i === mi ? { ...m, aulas: [...m.aulas, { id: null, chave: chave(), nome: '', resumo: '', video: null, segundos: 0, miniatura: null, miniaturaUrl: null, materiais: [] }] } : m)),
    );
  }

  protected removerAula(mi: number, ai: number): void {
    const a = this.modulos()[mi].aulas[ai];
    if (a.materiais.length && !confirm(`Tirar a aula "${a.nome || 'sem nome'}"? Os ${a.materiais.length} materiais dela saem também, ao salvar.`)) return;
    this.modulos.update((ms) => ms.map((m, i) => (i === mi ? { ...m, aulas: m.aulas.filter((_, j) => j !== ai) } : m)));
  }

  protected moverAula(mi: number, ai: number, passo: number): void {
    this.modulos.update((ms) => ms.map((m, i) => (i === mi ? { ...m, aulas: trocar(m.aulas, ai, ai + passo) } : m)));
  }

  protected mudarDeModulo(mi: number, ai: number, campo: HTMLSelectElement): void {
    const destino = campo.value;
    campo.value = '';
    if (destino === '') return;
    const para = Number(destino);
    if (Number.isNaN(para) || para === mi) return;
    this.modulos.update((ms) => {
      const aula = ms[mi].aulas[ai];
      return ms.map((m, i) => (i === mi ? { ...m, aulas: m.aulas.filter((_, j) => j !== ai) } : i === para ? { ...m, aulas: [...m.aulas, aula] } : m));
    });
  }

  protected alterarAula(mi: number, ai: number, mudanca: Partial<AulaEditada>): void {
    this.modulos.update((ms) => ms.map((m, i) => (i === mi ? { ...m, aulas: m.aulas.map((a, j) => (j === ai ? { ...a, ...mudanca } : a)) } : m)));
  }

  /** Mudou o link: a duração e a imagem antigas não valem mais até a busca. */
  protected mudarLink(mi: number, ai: number, link: string): void {
    this.alterarAula(mi, ai, { video: link, segundos: 0, miniatura: null, miniaturaUrl: null });
  }

  /** Pergunta à Panda Video a duração, a imagem e o título (que vira o nome, se a aula ainda não tem). */
  protected async buscarVideo(mi: number, ai: number): Promise<void> {
    const aula = this.modulos()[mi].aulas[ai];
    const link = aula.video?.trim();
    this.limparErro(aula.chave);
    if (!link) return;
    this.buscando.update((b) => ({ ...b, [aula.chave]: true }));
    try {
      const info = await this.api.video(link);
      const indice = this.posicao(aula.chave);
      if (!indice) return;
      const atual = this.modulos()[indice[0]].aulas[indice[1]];
      // Colou outro link enquanto este era buscado: vale a busca do novo.
      if (atual.video?.trim() !== link) return;
      this.alterarAula(indice[0], indice[1], {
        video: info.link,
        segundos: info.segundos,
        miniatura: info.miniatura,
        miniaturaUrl: info.miniaturaUrl,
        nome: atual.nome.trim() ? atual.nome : (info.titulo ?? ''),
      });
    } catch (e) {
      this.errosDaAula.update((m) => ({ ...m, [aula.chave]: problemaDe(e).detail ?? 'Não deu para ler esse vídeo na Panda Video.' }));
    } finally {
      this.buscando.update((b) => ({ ...b, [aula.chave]: false }));
    }
  }

  protected alterarDuracao(mi: number, ai: number, texto: string): void {
    const partes = texto.split(':').map((p) => Number(p.trim()));
    if (partes.some((p) => Number.isNaN(p))) return;
    const segundos = partes.reduce((total, p) => total * 60 + p, 0);
    this.alterarAula(mi, ai, { segundos: Math.max(0, Math.round(segundos)) });
  }

  // ---------------------------------------------------------------- materiais (na hora, numa aula salva)
  protected async enviarMaterial(aula: AulaEditada, evento: Event): Promise<void> {
    const campo = evento.target as HTMLInputElement;
    const arquivo = campo.files?.[0];
    campo.value = '';
    if (!arquivo || aula.id === null) return;
    this.limparErro(aula.chave);
    this.enviandoMaterial.set(aula.chave);
    try {
      this.mudou.emit(await this.api.enviarMaterial(this.conteudo().id, aula.id, arquivo));
    } catch (e) {
      this.errosDaAula.update((m) => ({ ...m, [aula.chave]: problemaDe(e).detail ?? 'Não deu para enviar o material.' }));
    } finally {
      this.enviandoMaterial.set(null);
    }
  }

  protected async apagarMaterial(aula: AulaEditada, material: Material): Promise<void> {
    if (!confirm(`Apagar o material "${material.nome}"?`)) return;
    this.limparErro(aula.chave);
    try {
      this.mudou.emit(await this.api.apagarMaterial(this.conteudo().id, material.id));
    } catch (e) {
      this.errosDaAula.update((m) => ({ ...m, [aula.chave]: problemaDe(e).detail ?? 'Não deu para apagar o material.' }));
    }
  }

  protected tamanhoDo(material: Material): string {
    const kb = material.bytes / 1024;
    return kb < 1024 ? `${Math.max(1, Math.round(kb))} KB` : `${(kb / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`;
  }

  protected tipoDo(material: Material): string {
    if (material.tipo.includes('pdf')) return 'PDF';
    if (material.tipo.includes('sheet')) return 'Excel';
    if (material.tipo.includes('presentation')) return 'PowerPoint';
    return 'Word';
  }

  // ---------------------------------------------------------------- perguntas
  protected adicionarPergunta(mi: number): void {
    const nova: PerguntaEditada = {
      id: null,
      chave: chave(),
      enunciado: '',
      explicacao: '',
      alternativas: [0, 1, 2].map((i) => ({ id: null, chave: chave(), texto: '', correta: i === 0 })),
    };
    this.modulos.update((ms) => ms.map((m, i) => (i === mi ? { ...m, perguntas: [...m.perguntas, nova] } : m)));
  }

  protected alterarPergunta(mi: number, pi: number, mudanca: Partial<PerguntaEditada>): void {
    this.modulos.update((ms) => ms.map((m, i) => (i === mi ? { ...m, perguntas: m.perguntas.map((p, j) => (j === pi ? { ...p, ...mudanca } : p)) } : m)));
  }

  protected removerPergunta(mi: number, pi: number): void {
    this.modulos.update((ms) => ms.map((m, i) => (i === mi ? { ...m, perguntas: m.perguntas.filter((_, j) => j !== pi) } : m)));
  }

  protected alterarAlternativa(mi: number, pi: number, qi: number, texto: string): void {
    const p = this.modulos()[mi].perguntas[pi];
    this.alterarPergunta(mi, pi, { alternativas: p.alternativas.map((a, k) => (k === qi ? { ...a, texto } : a)) });
  }

  protected marcarCerta(mi: number, pi: number, qi: number): void {
    const p = this.modulos()[mi].perguntas[pi];
    this.alterarPergunta(mi, pi, { alternativas: p.alternativas.map((a, k) => ({ ...a, correta: k === qi })) });
  }

  protected adicionarAlternativa(mi: number, pi: number): void {
    const p = this.modulos()[mi].perguntas[pi];
    this.alterarPergunta(mi, pi, { alternativas: [...p.alternativas, { id: null, chave: chave(), texto: '', correta: false }] });
  }

  protected removerAlternativa(mi: number, pi: number, qi: number): void {
    const p = this.modulos()[mi].perguntas[pi];
    const restantes = p.alternativas.filter((_, k) => k !== qi);
    if (!restantes.some((a) => a.correta) && restantes.length) restantes[0] = { ...restantes[0], correta: true };
    this.alterarPergunta(mi, pi, { alternativas: restantes });
  }

  // ---------------------------------------------------------------- salvar
  protected descartar(): void {
    this.modulos.set(editaveis(this.conteudo().modulos));
    this.erro.set(null);
  }

  protected async salvar(): Promise<void> {
    const vazio = this.modulos().some((m) => !m.nome.trim() || m.aulas.some((a) => !a.nome.trim()));
    if (vazio) {
      this.erro.set('Todo módulo e toda aula precisam de um nome.');
      return;
    }
    const perguntaIncompleta = this.modulos().some((m) => m.perguntas.some((p) => !p.enunciado.trim() || p.alternativas.some((a) => !a.texto.trim())));
    if (perguntaIncompleta) {
      this.erro.set('Complete as perguntas (o enunciado e o texto de cada alternativa) ou tire as que sobraram.');
      return;
    }
    this.salvando.set(true);
    this.erro.set(null);
    try {
      const novo = await this.api.salvarEstrutura(this.conteudo().id, paraApi(this.modulos()));
      // O servidor devolve os ids novos e o link do vídeo no formato dele: a cópia passa a ser a salva.
      this.modulos.set(editaveis(novo.modulos));
      this.mudou.emit(novo);
    } catch (e) {
      this.erro.set(problemaDe(e).detail ?? 'Não deu para salvar. Tente de novo.');
    } finally {
      this.salvando.set(false);
    }
  }

  private posicao(chaveDaAula: string): [number, number] | null {
    const ms = this.modulos();
    for (let i = 0; i < ms.length; i++) {
      const j = ms[i].aulas.findIndex((a) => a.chave === chaveDaAula);
      if (j >= 0) return [i, j];
    }
    return null;
  }

  private limparErro(chaveDaAula: string): void {
    this.errosDaAula.update((m) => {
      const { [chaveDaAula]: _, ...resto } = m;
      return resto;
    });
  }
}

function trocar<T>(lista: T[], de: number, para: number): T[] {
  if (para < 0 || para >= lista.length) return lista;
  const nova = [...lista];
  [nova[de], nova[para]] = [nova[para], nova[de]];
  return nova;
}
