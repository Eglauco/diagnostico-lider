import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  DOCUMENT,
  ElementRef,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { form, FormField, maxLength } from '@angular/forms/signals';

import { DIAGNOSTICO_INDIVIDUAL } from '../../compartilhado/nomes';
import { Icone } from '../icone';
import { ComunidadeDoPortal } from './comunidade-do-portal';
import { Cargo } from './dados-da-comunidade';
import { emOrdem, MAXIMO_DE_CARGOS, MAXIMO_DE_TEMAS, periodo } from './perfis-da-comunidade';

/** Os tamanhos máximos dos campos (os do servidor, PUT /perfil). */
const LIMITES = { papel: 120, sobre: 1000, tema: 40, cargo: 60, detalhe: 60 } as const;
/** O ano mais antigo aceito numa trajetória. */
const PRIMEIRO_ANO = 1960;

/**
 * "Editar perfil" numa janela por cima do seu perfil (?editar=1), no mesmo molde da janela de escrever: no computador,
 * no meio da tela com o "Salvar" embaixo; no celular, a tela inteira com o "Salvar" no alto, à direita. A linha do
 * perfil, o "Sobre", o "Pergunte-me sobre" (até 5 temas) e a trajetória (até 10 cargos). A foto e o nome ficam no Meu
 * perfil, que vale para o portal inteiro. Salvar manda para o servidor (PUT /perfil, com o momento e os certificados
 * como estavam); se não der, a janela fica aberta com o que deu errado. Fechar sem salvar descarta o que mudou.
 *
 * O mentor só escolhe os temas: a página dele mostra a bio e a especialidade do cadastro do painel, uma vez só.
 */
@Component({
  selector: 'app-editar-perfil',
  imports: [FormField, Icone],
  templateUrl: './editar-perfil.html',
  styleUrls: [
    '../jornada/jornada-base.css',
    './comunidade-base.css',
    './janela-de-escrever.css',
    './editar-perfil.css',
  ],
})
export class EditarPerfil {
  readonly fechou = output<void>();
  readonly salvou = output<void>();

  protected readonly estado = inject(ComunidadeDoPortal);
  protected readonly soOsTemas = !!this.estado.voce()?.mentor;
  protected readonly comDiagnostico = DIAGNOSTICO_INDIVIDUAL;
  protected readonly limites = LIMITES;
  protected readonly maximoDeTemas = MAXIMO_DE_TEMAS;
  protected readonly maximoDeCargos = MAXIMO_DE_CARGOS;
  protected readonly anoAtual = new Date().getFullYear();
  protected readonly periodo = (c: Cargo) => periodo(c, this.anoAtual);

  protected readonly largo = signal(false);

  private readonly inicial = this.estado.meuPerfil() ?? {
    linha: this.estado.voce()?.linha ?? '',
    sobre: '',
    temas: [],
    trajetoria: [],
    momento: this.estado.voce()?.momento ?? null,
    mostrarCertificados: false,
  };
  private readonly modelo = signal({
    papel: this.inicial.linha,
    sobre: this.inicial.sobre,
    tema: '',
    cargo: '',
    detalhe: '',
    inicio: '',
    fim: '',
  });
  protected readonly campos = form(this.modelo, (c) => {
    maxLength(c.papel, LIMITES.papel);
    maxLength(c.sobre, LIMITES.sobre);
    maxLength(c.tema, LIMITES.tema);
    maxLength(c.cargo, LIMITES.cargo);
    maxLength(c.detalhe, LIMITES.detalhe);
    maxLength(c.inicio, 4);
    maxLength(c.fim, 4);
  });
  protected readonly temas = signal<string[]>([...this.inicial.temas]);
  protected readonly trajetoria = signal<Cargo[]>(emOrdem(this.inicial.trajetoria));

  protected readonly salvando = signal(false);
  protected readonly falha = signal<string | null>(null);
  protected readonly pronto = computed(() => !this.salvando());
  protected readonly cabeMaisTema = computed(() => this.temas().length < MAXIMO_DE_TEMAS);
  protected readonly cabeMaisCargo = computed(() => this.trajetoria().length < MAXIMO_DE_CARGOS);
  /** O que falta para o cargo entrar na trajetória (vazio: pode adicionar). */
  protected readonly erroDoCargo = signal('');
  /** O aviso para quem usa leitor de tela quando um tema ou cargo entra ou sai. */
  protected readonly anuncio = signal('');

  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');
  private readonly papel = viewChild<ElementRef<HTMLInputElement>>('papel');
  private readonly documento = inject(DOCUMENT);
  private readonly origem =
    this.documento.activeElement instanceof HTMLElement &&
    this.documento.activeElement !== this.documento.body
      ? this.documento.activeElement
      : null;
  private aberta = true;

  constructor() {
    const consulta = this.documento.defaultView?.matchMedia('(min-width: 64rem)');
    this.largo.set(!!consulta?.matches);
    const mudou = (e: MediaQueryListEvent) => this.largo.set(e.matches);
    consulta?.addEventListener('change', mudou);

    const raiz = this.documento.documentElement;
    const antes = { overflow: raiz.style.overflow, calha: raiz.style.scrollbarGutter };
    raiz.style.overflow = 'hidden';
    raiz.style.scrollbarGutter = 'stable';

    inject(DestroyRef).onDestroy(() => {
      this.aberta = false;
      consulta?.removeEventListener('change', mudou);
      raiz.style.overflow = antes.overflow;
      raiz.style.scrollbarGutter = antes.calha;
      if (this.origem?.isConnected) this.origem.focus({ preventScroll: true });
    });

    afterNextRender(() => {
      this.dialogo().nativeElement.showModal();
      // No celular, o teclado não abre sozinho: o foco vai para o primeiro campo só no computador.
      if (this.largo()) this.papel()?.nativeElement.focus();
    });
  }

  protected fechar(): void {
    this.dialogo().nativeElement.close();
  }

  protected fechouADialogo(): void {
    if (this.aberta) this.fechou.emit();
  }

  protected fecharPeloFundo(evento: MouseEvent): void {
    if (evento.target === this.dialogo().nativeElement) this.fechar();
  }

  /** Enter no campo do tema adiciona o tema (e não salva a janela). */
  protected adicionarTema(evento?: Event): void {
    evento?.preventDefault();
    const tema = this.modelo().tema.trim().replace(/\s+/g, ' ');
    if (!tema || !this.cabeMaisTema()) return;
    const repetido = this.temas().some(
      (t) => t.toLocaleLowerCase('pt-BR') === tema.toLocaleLowerCase('pt-BR'),
    );
    if (!repetido) {
      this.temas.update((lista) => [...lista, tema]);
      this.anuncio.set(`Tema ${tema} adicionado.`);
    }
    this.modelo.update((m) => ({ ...m, tema: '' }));
  }

  protected tirarTema(tema: string): void {
    this.temas.update((lista) => lista.filter((t) => t !== tema));
    this.anuncio.set(`Tema ${tema} removido.`);
  }

  protected adicionarCargo(evento?: Event): void {
    evento?.preventDefault();
    const { cargo, detalhe, inicio, fim } = this.modelo();
    const nome = cargo.trim();
    const comeco = Number(inicio);
    const termino = fim.trim() ? Number(fim) : undefined;
    if (!nome) return this.erroDoCargo.set('Escreva o cargo, como "Coordenadora de logística".');
    if (!/^\d{4}$/.test(inicio.trim()) || comeco < PRIMEIRO_ANO || comeco > this.anoAtual) {
      return this.erroDoCargo.set(
        `Escreva o ano em que você começou, com 4 números, até ${this.anoAtual}.`,
      );
    }
    if (
      termino !== undefined &&
      (!/^\d{4}$/.test(fim.trim()) || termino < comeco || termino > this.anoAtual)
    ) {
      return this.erroDoCargo.set(
        `O ano de saída vai de ${comeco} a ${this.anoAtual}. Ainda está no cargo? Deixe em branco.`,
      );
    }
    if (!this.cabeMaisCargo()) {
      return this.erroDoCargo.set(
        `A trajetória cabe ${MAXIMO_DE_CARGOS} cargos. Para trocar um, tire outro antes.`,
      );
    }
    this.erroDoCargo.set('');
    const novo: Cargo = {
      cargo: nome,
      inicio: comeco,
      fim: termino ?? null,
      detalhe: detalhe.trim() || null,
    };
    this.trajetoria.update((lista) => emOrdem([...lista, novo]));
    this.modelo.update((m) => ({ ...m, cargo: '', detalhe: '', inicio: '', fim: '' }));
    this.anuncio.set(`Cargo ${nome} adicionado à trajetória.`);
  }

  protected tirarCargo(c: Cargo): void {
    this.trajetoria.update((lista) => lista.filter((x) => x !== c));
    this.anuncio.set(`Cargo ${c.cargo} removido da trajetória.`);
  }

  protected async salvar(evento: Event): Promise<void> {
    evento.preventDefault();
    if (!this.pronto()) return;
    // O tema ou o cargo escrito e não adicionado entra junto (com o cargo incompleto, a janela fica e diz o que falta).
    if (this.modelo().tema.trim()) this.adicionarTema();
    const pendente = this.modelo();
    if (pendente.cargo.trim() || pendente.inicio.trim() || pendente.fim.trim()) {
      this.adicionarCargo();
      if (this.erroDoCargo()) return;
    }
    const m = this.modelo();
    this.salvando.set(true);
    this.falha.set(null);
    const falha = await this.estado.salvarPerfil({
      linha: m.papel.trim().replace(/\s+/g, ' '),
      sobre: m.sobre.trim(),
      temas: this.temas(),
      trajetoria: this.trajetoria(),
      momento: this.inicial.momento,
      mostrarCertificados: this.inicial.mostrarCertificados,
    });
    this.salvando.set(false);
    if (falha) {
      this.falha.set(falha);
      return;
    }
    this.salvou.emit();
  }
}
