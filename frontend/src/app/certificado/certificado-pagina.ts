import { NgTemplateOutlet } from '@angular/common';
import { HttpErrorResponse, httpResource } from '@angular/common/http';
import {
  afterNextRender,
  Component,
  computed,
  DOCUMENT,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { Title } from '@angular/platform-browser';
import { Router, RouterLink } from '@angular/router';

import { MarcaDaLideranca } from '../compartilhado/marca-da-lideranca';
import { Icone } from '../portal/icone';
import {
  CertificadoPublico,
  dataPorExtenso,
  enderecoDoPdf,
  linkDoLinkedin,
} from './certificado-publico';
import { FolhaDoCertificado } from './folha-do-certificado';
import { ProcuraDoCertificado } from './procura-do-certificado';

/**
 * A verificação pública de um certificado (/certificado/{código}), sem login: o selo de verificado no
 * topo, o certificado como papel e, embaixo, quem emitiu, quando, o código e o PDF. Para a dona (a
 * sessão do portal neste aparelho é a dela), também o LinkedIn, o compartilhar e o caminho de volta aos
 * certificados. Sem código (/certificado), ou com um que não existe, o campo para digitar o código.
 */
@Component({
  selector: 'app-certificado-pagina',
  imports: [
    MarcaDaLideranca,
    NgTemplateOutlet,
    RouterLink,
    Icone,
    FolhaDoCertificado,
    ProcuraDoCertificado,
  ],
  template: `
    @if (certificado()?.seu) {
      <nav class="barra so-no-site" aria-label="Portal do Líder">
        <a class="voltar" routerLink="/portal-lider/minha-jornada/certificados"
          ><app-icone nome="seta-esquerda" [tamanho]="20" />Seus certificados</a
        >
      </nav>
    }

    <main class="corpo" [class.centro]="centro()">
      @switch (estado()) {
        @case ('pronto') {
          @let c = certificado()!;
          <p #resultado class="verificado" tabindex="-1" [class.demonstracao]="c.demonstracao">
            <span class="verificado-icone" aria-hidden="true"
              ><app-icone [nome]="c.demonstracao ? 'info' : 'ok'" [tamanho]="16" [espessura]="3"
            /></span>
            <strong>{{
              c.demonstracao ? 'Certificado de demonstração' : 'Certificado verificado'
            }}</strong>
            <span class="verificado-codigo">Código {{ c.codigo }}</span>
          </p>
          <app-folha-do-certificado [certificado]="c" />
          <div class="abaixo">
            <section class="cartao verificacao" aria-labelledby="verificado-titulo">
              <div class="texto">
                <h2 id="verificado-titulo">Sobre este certificado</h2>
                @if (c.demonstracao) {
                  <p>
                    Esta conta é fictícia e existe para mostrar o Portal do Líder. O certificado é um
                    exemplo e não comprova a conclusão de um conteúdo.
                  </p>
                } @else {
                  <p>
                    Emitido por {{ c.emissor.nome ?? 'Alê Prates' }}, no Portal do Líder, em
                    {{ emitidoEm() }}. Este endereço confirma a autenticidade a qualquer momento:
                    quem abrir vê o nome, o conteúdo e as datas, nunca o e-mail.
                  </p>
                }
                <p class="codigo">Código <strong>{{ c.codigo }}</strong></p>
                @if (c.emissor.cnpj) {
                  <p class="emissor">{{ c.emissor.nome }} · CNPJ {{ c.emissor.cnpj }}</p>
                }
                @if (!c.seu) {
                  <a class="botao" [href]="pdf()" download
                    ><app-icone nome="baixar" [tamanho]="20" />Baixar o PDF</a
                  >
                }
              </div>
            </section>
            @if (c.seu) {
              <section class="cartao acoes" aria-labelledby="acoes-titulo">
                <h2 id="acoes-titulo">Mostre o que você concluiu</h2>
                <p>O certificado leva o código: quem abrir confere aqui que ele é seu.</p>
                <div class="botoes">
                  <a class="botao principal" [href]="linkedin()" target="_blank" rel="noopener"
                    ><app-icone nome="linkedin" [tamanho]="20" />Adicionar ao LinkedIn<span
                      class="sr-only"
                    >
                      (abre em outra aba)</span
                    ></a
                  >
                  <button type="button" class="botao" (click)="compartilhar()">
                    <app-icone nome="compartilhar" [tamanho]="20" />Compartilhar o link
                  </button>
                  <a class="botao" [href]="pdf()" download
                    ><app-icone nome="baixar" [tamanho]="20" />Baixar o PDF</a
                  >
                </div>
                <p class="aviso" role="status">{{ aviso() }}</p>
                <p class="dica so-no-site">
                  O nome saiu diferente do que você usa?
                  <a routerLink="/portal-lider/minha-jornada/certificados">Corrija em Seus certificados</a>.
                </p>
              </section>
            }
          </div>
        }
        @case ('procurar') {
          <section class="cartao falha" aria-labelledby="falha-titulo">
            <ng-container [ngTemplateOutlet]="marca" />
            <h1 id="falha-titulo">Confira um certificado</h1>
            <p>
              Todo certificado do Portal do Líder tem um código, impresso embaixo do QR. Digite o
              código para ver o certificado e quem o concluiu.
            </p>
            <app-procura-do-certificado (procurou)="focarNoResultado = true" />
          </section>
        }
        @case ('nao-achou') {
          <section class="cartao falha" aria-labelledby="falha-titulo">
            <ng-container [ngTemplateOutlet]="marca" />
            <h1 #resultado id="falha-titulo" tabindex="-1">Não encontramos este certificado</h1>
            <p>Confira o código no PDF ou no link que você recebeu e corrija aqui embaixo.</p>
            <app-procura-do-certificado
              [inicial]="codigo() ?? ''"
              (procurou)="focarNoResultado = true"
            />
          </section>
        }
        @case ('erro') {
          <section class="cartao falha" aria-labelledby="falha-titulo">
            <ng-container [ngTemplateOutlet]="marca" />
            <h1 #resultado id="falha-titulo" tabindex="-1">Não deu para conferir o certificado agora</h1>
            <p>Confira a conexão e tente de novo.</p>
            <button type="button" class="botao principal" (click)="consulta.reload()">
              Tentar de novo
            </button>
          </section>
        }
        @default {
          <div class="esqueleto" aria-busy="true">
            <p class="sr-only" role="status">Conferindo o certificado</p>
          </div>
        }
      }
    </main>

    <footer class="rodape">Portal do Líder · Liderança Adulta</footer>

    <ng-template #marca>
      <app-marca-da-lideranca class="marca" [altura]="48" />
    </ng-template>
  `,
  styleUrl: './certificado-pagina.css',
})
export class CertificadoPagina {
  /** O código do endereço (/certificado/7KQ9-M2XD-4TBW); sem ele, a página de conferir. */
  readonly codigo = input<string>();

  private readonly documento = inject(DOCUMENT);
  private readonly titulo = inject(Title);
  private readonly injector = inject(Injector);
  private readonly resultado = viewChild<ElementRef<HTMLElement>>('resultado');
  /**
   * Quem digitou o código: o campo some com a troca de tela, então o foco vai para o resultado
   * ("Certificado verificado" ou "Não encontramos"), e o leitor de tela o anuncia.
   */
  protected focarNoResultado = !!inject(Router).currentNavigation()?.extras.state?.['procurou'];

  protected readonly consulta = httpResource<CertificadoPublico>(() => {
    const codigo = this.codigo();
    return codigo ? `/api/public/certificados/${encodeURIComponent(codigo)}` : undefined;
  });
  protected readonly certificado = computed(() =>
    this.consulta.hasValue() ? this.consulta.value() : null,
  );
  protected readonly estado = computed<'procurar' | 'carregando' | 'pronto' | 'nao-achou' | 'erro'>(() => {
    if (!this.codigo()) return 'procurar';
    if (this.certificado()) return 'pronto';
    const erro = this.consulta.error();
    if (!erro) return 'carregando';
    return erro instanceof HttpErrorResponse && erro.status === 404 ? 'nao-achou' : 'erro';
  });

  /** Os cartões de conferir, de "não encontramos" e de erro ficam no meio da tela. */
  protected readonly centro = computed(() => {
    const estado = this.estado();
    return estado === 'procurar' || estado === 'nao-achou' || estado === 'erro';
  });

  protected readonly emitidoEm = computed(() => {
    const c = this.certificado();
    return c ? dataPorExtenso(c.emitidoEm) : '';
  });
  protected readonly pdf = computed(() => enderecoDoPdf(this.certificado()?.codigo ?? ''));
  protected readonly linkedin = computed(() => {
    const c = this.certificado();
    return c ? linkDoLinkedin(c) : null;
  });
  /** O que aconteceu no compartilhar ("Link copiado."), para o leitor de tela também. */
  protected readonly aviso = signal('');

  constructor() {
    effect(() => {
      const c = this.certificado();
      const estado = this.estado();
      if (c) this.titulo.setTitle(`Certificado de ${c.nome} · ${c.conteudoNome}`);
      else if (estado === 'nao-achou') this.titulo.setTitle('Certificado não encontrado · Portal do Líder');
    });
    effect(() => {
      const estado = this.estado();
      if (!this.focarNoResultado || estado === 'procurar' || estado === 'carregando') return;
      this.focarNoResultado = false;
      afterNextRender(() => this.resultado()?.nativeElement.focus(), { injector: this.injector });
    });
  }

  /** No celular, a folha de compartilhar do sistema; sem ela, copia o link. */
  protected async compartilhar(): Promise<void> {
    const c = this.certificado();
    const navegador = this.documento.defaultView?.navigator;
    if (!c || !navegador) return;
    this.aviso.set('');
    const dados = {
      title: `Certificado: ${c.conteudoNome}`,
      text: `Concluí ${c.conteudoNome} no Portal do Líder, do Alê Prates.`,
      url: c.endereco,
    };
    if (typeof navegador.share === 'function') {
      try {
        await navegador.share(dados);
      } catch {
        /* a pessoa fechou a folha de compartilhar */
      }
      return;
    }
    try {
      await navegador.clipboard.writeText(c.endereco);
      this.aviso.set('Link copiado. É só colar onde quiser.');
    } catch {
      this.aviso.set(`Copie o link: ${c.endereco}`);
    }
  }
}
