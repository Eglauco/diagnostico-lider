import { afterNextRender, Component, computed, ElementRef, inject, Injector, signal, viewChild } from '@angular/core';
import { form, FormField, validate } from '@angular/forms/signals';
import { RouterLink } from '@angular/router';

import { CAMINHO_DA_CURVA } from '../../certificado/certificado-publico';
import { numero } from '../../compartilhado/formatos';
import { Icone } from '../icone';
import {
  CertificadoPendente,
  DadosDosCertificados,
  oQueFalta,
  quemVeOsCertificados,
} from './dados-dos-certificados';
import { MiniCertificado } from './mini-certificado';
import { VisaoDaJornada } from './visao-da-jornada';

const limpar = (nome: string) => nome.trim().replace(/\s+/g, ' ');

/**
 * Seus certificados: o nome que sai neles (a pessoa corrige aqui, e vale para todos), os ganhos, do
 * mais recente para o mais antigo, os que faltam pouco (a avaliação que falta) e como o certificado
 * funciona.
 */
@Component({
  selector: 'app-certificados-pagina',
  imports: [RouterLink, Icone, FormField, MiniCertificado],
  template: `
    <a class="voltar" routerLink="/portal-lider/minha-jornada"
      ><app-icone nome="seta-esquerda" [tamanho]="20" />Minha jornada</a
    >
    <header class="cabeca">
      <h1>Seus certificados</h1>
      <p>
        Cada conteúdo concluído vira um certificado com código de verificação. Baixe o PDF, ponha no
        LinkedIn ou mande o link: quem abrir confere que ele é seu.
      </p>
    </header>

    @if (c.dados(); as d) {
      <section class="nome-certificado" aria-labelledby="nome-titulo">
        @if (editando()) {
          <form class="editor" novalidate (submit)="salvarNome($event)">
            <h2 id="nome-titulo" class="rotulo">
              <label for="certificado-nome">Nome nos certificados</label>
            </h2>
            <input
              #campoNome
              id="certificado-nome"
              class="campo"
              type="text"
              autocomplete="name"
              autocapitalize="words"
              enterkeyhint="done"
              [formField]="formulario.nome"
              [attr.aria-invalid]="!!erroDoNome()"
              aria-describedby="certificado-nome-ajuda"
              (input)="erroDoServidor.set(null)"
            />
            <p id="certificado-nome-ajuda" class="ajuda" [class.erro]="!!erroDoNome()" aria-live="polite">
              {{
                erroDoNome() ??
                  'Como você quer ser chamado no certificado. Vale para todos, inclusive os que você já abriu.'
              }}
            </p>
            <div class="j-acoes">
              <button type="submit" class="j-botao j-botao-verde" [disabled]="salvando()">
                {{ salvando() ? 'Salvando…' : 'Salvar o nome' }}
              </button>
              <button type="button" class="j-botao j-botao-cinza" (click)="cancelar()">Cancelar</button>
            </div>
          </form>
        } @else {
          <h2 id="nome-titulo" class="rotulo">Nome nos certificados</h2>
          <p class="nome-atual">
            <strong>{{ d.nome }}</strong>
            <button #botaoCorrigir type="button" class="corrigir" (click)="editar(d.nome)">
              Corrigir<span class="sr-only"> o nome nos certificados</span>
            </button>
          </p>
        }
        <p class="aviso" role="status">{{ aviso() }}</p>
      </section>

      @if (c.erroAoAbrir(); as erro) {
        <p class="falha-abrir" role="alert">
          <app-icone nome="alerta" [tamanho]="18" />{{ erro }}
        </p>
      }

      @if (d.certificados.length) {
        <section class="secao" aria-labelledby="ganhos-titulo">
          <h2 id="ganhos-titulo" class="secao-titulo">
            {{ numero(d.certificados.length) }}
            {{ d.certificados.length === 1 ? 'certificado' : 'certificados' }}
          </h2>
          <ul class="papeis">
            @for (cert of d.certificados; track cert.conteudo) {
              <li><app-mini-certificado [certificado]="cert" /></li>
            }
          </ul>
        </section>
      }

      @if (d.pendentes.length) {
        <section class="secao" aria-labelledby="pouco-titulo">
          <h2 id="pouco-titulo" class="secao-titulo">Falta pouco</h2>
          <p class="secao-texto">
            Você concluiu as aulas destes conteúdos. O certificado sai com 7,0 na avaliação de cada
            módulo, e você pode refazer quantas vezes quiser.
          </p>
          <ul class="linhas">
            @for (p of d.pendentes; track p.conteudo) {
              <li class="linha">
                <span class="linha-nome">
                  <strong>{{ p.nome }}</strong>
                  <span>{{ oQueFalta(p) }}</span>
                </span>
                @if (p.faltam[0]; as f) {
                  <a
                    class="j-botao j-botao-verde"
                    [routerLink]="['/portal-lider/avaliacao', p.conteudo, f.modulo]"
                  >
                    {{ f.melhorEmDecimos === null ? 'Fazer a avaliação' : 'Refazer a avaliação'
                    }}<span class="sr-only"> do módulo {{ f.modulo }} de {{ p.nome }}</span>
                  </a>
                }
              </li>
            }
          </ul>
        </section>
      }

      @if (!d.certificados.length && !d.pendentes.length) {
        <section class="vazio" aria-labelledby="vazio-titulo">
          <div class="fantasma" aria-hidden="true">
            <svg viewBox="0 0 1000 100" preserveAspectRatio="none" focusable="false">
              <path [attr.d]="caminho" />
            </svg>
          </div>
          <div>
            <h2 id="vazio-titulo" class="j-titulo">Seu primeiro certificado vem ao concluir um conteúdo</h2>
            <p class="j-texto">
              Termine as aulas (e, se o conteúdo tiver, passe com 7,0 nas avaliações dos módulos). O
              certificado aparece aqui, com o seu nome e um código para quem quiser conferir.
            </p>
            <div class="j-acoes">
              <a class="j-botao j-botao-verde" routerLink="/portal-lider/minha-jornada"
                >Ver o seu próximo passo</a
              >
            </div>
          </div>
        </section>
      }

      <section class="secao" aria-labelledby="como-titulo">
        <div class="grade">
          <details class="j-cartao largo como">
            <summary><h2 id="como-titulo" class="j-titulo">Como o certificado funciona</h2></summary>
            <ul>
              <li>
                Ao terminar as aulas de um conteúdo, ele vira certificado. Se o conteúdo tem
                avaliações, o certificado pede 7,0 na melhor tentativa de cada módulo.
              </li>
              <li>
                A data é a do dia em que você cumpriu tudo. A carga horária é a soma das aulas do
                conteúdo.
              </li>
              <li>
                Cada certificado tem um código e um QR Code. Quem abrir o link vê o seu nome, o
                conteúdo e as datas, e confere que ele é verdadeiro. O seu e-mail não aparece.
              </li>
              <li>
                Corrigiu o nome? Vale para todos os certificados. Se você já tinha baixado algum,
                baixe de novo para ter o PDF com o nome novo.
              </li>
            </ul>
          </details>
        </div>
      </section>
      <p class="quem"><app-icone nome="olho" [tamanho]="16" />{{ quemVe() }}</p>
    } @else if (c.erro()) {
      <div class="falha" role="alert">
        <p>Não deu para carregar os seus certificados agora. Confira a conexão e tente de novo.</p>
        <button type="button" class="j-botao j-botao-verde" (click)="c.atualizar(true)">
          Tentar de novo
        </button>
      </div>
    } @else {
      <div class="grade" aria-busy="true">
        <p class="sr-only" role="status">Carregando os seus certificados</p>
        <div class="esqueleto" aria-hidden="true"></div>
      </div>
    }
  `,
  styleUrls: ['./jornada-base.css', './pagina-de-detalhe.css', './certificados-pagina.css'],
})
export class CertificadosPagina {
  protected readonly c = inject(DadosDosCertificados);
  private readonly v = inject(VisaoDaJornada);
  private readonly injector = inject(Injector);
  protected readonly numero = numero;
  protected readonly caminho = CAMINHO_DA_CURVA;
  protected readonly oQueFalta: (p: CertificadoPendente) => string = oQueFalta;
  protected readonly quemVe = computed(() => quemVeOsCertificados(this.v.empresas()));

  private readonly campoNome = viewChild<ElementRef<HTMLInputElement>>('campoNome');
  private readonly botaoCorrigir = viewChild<ElementRef<HTMLButtonElement>>('botaoCorrigir');

  protected readonly editando = signal(false);
  protected readonly salvando = signal(false);
  protected readonly tentou = signal(false);
  protected readonly erroDoServidor = signal<string | null>(null);
  /** "Nome corrigido…", para quem vê e para o leitor de tela. */
  protected readonly aviso = signal('');

  protected readonly modelo = signal({ nome: '' });
  protected readonly formulario = form(this.modelo, (campo) => {
    validate(campo.nome, ({ value }) => {
      const nome = limpar(value());
      if (!nome) return { kind: 'obrigatorio', message: 'Escreva o seu nome.' };
      if (nome.length < 2) return { kind: 'curto', message: 'Escreva o nome inteiro.' };
      return nome.length > 120 ? { kind: 'longo', message: 'Use até 120 caracteres.' } : null;
    });
  });
  protected readonly erroDoNome = computed(
    () =>
      this.erroDoServidor() ??
      (this.tentou() ? (this.formulario.nome().errors()[0]?.message ?? null) : null),
  );

  constructor() {
    void this.c.atualizar();
    this.v.atualizar();
  }

  protected editar(nome: string): void {
    this.modelo.set({ nome });
    this.tentou.set(false);
    this.erroDoServidor.set(null);
    this.aviso.set('');
    this.editando.set(true);
    // O foco vai para o campo, com o nome selecionado (para trocar de uma vez ou só ajustar).
    afterNextRender(
      () => {
        const campo = this.campoNome()?.nativeElement;
        campo?.focus();
        campo?.select();
      },
      { injector: this.injector },
    );
  }

  protected cancelar(): void {
    this.editando.set(false);
    this.voltarOFoco();
  }

  protected async salvarNome(evento: Event): Promise<void> {
    evento.preventDefault();
    if (this.salvando()) return;
    this.tentou.set(true);
    if (this.erroDoNome()) {
      this.campoNome()?.nativeElement.focus();
      return;
    }
    const nome = limpar(this.modelo().nome);
    if (nome === this.c.dados()?.nome) {
      this.editando.set(false);
      this.voltarOFoco();
      return;
    }
    this.salvando.set(true);
    const erro = await this.c.corrigirNome(nome);
    this.salvando.set(false);
    if (erro) {
      this.erroDoServidor.set(erro);
      this.campoNome()?.nativeElement.focus();
      return;
    }
    this.editando.set(false);
    this.aviso.set('Nome corrigido em todos os certificados.');
    this.voltarOFoco();
  }

  private voltarOFoco(): void {
    afterNextRender(() => this.botaoCorrigir()?.nativeElement.focus(), { injector: this.injector });
  }
}
