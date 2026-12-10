import { HttpClient, httpResource } from '@angular/common/http';
import { Component, computed, effect, inject, resource, signal, untracked } from '@angular/core';
import { form, FormField, maxLength, validate } from '@angular/forms/signals';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { problemaDe } from '../../api/diagnostico-api';
import { whatsappLegivel } from '../../compartilhado/formatos';
import { modoDaLogo } from '../../compartilhado/logo-no-escuro';
import { SessaoPainel } from '../acesso/sessao';
import { API_ADMIN } from '../admin-modelos';
import { Apresentador } from '../apresentacao/roteiro';
import { TelaApresentacao } from '../apresentacao/tela-apresentacao';
import { TEMA_PADRAO } from '../cores/cores';
import { CampoLogo, MudancaLogo } from '../logo/campo-logo';
import { logoEmPrevia } from '../logo/salvar-logo';
import { roteiroDeExemplo } from './roteiro-exemplo';

type CampoContato = 'site';

/**
 * Sua marca: a marca dona do Diagnóstico do Líder, uma só para o painel. Assina todas as
 * apresentações para a diretoria (na capa, no rodapé de cada tela e no encerramento, ao lado da
 * marca de cada cliente) e traz o site da última tela. O e-mail e o WhatsApp do fim são os de quem
 * apresenta (o usuário logado). Ao lado, a prévia das telas muda enquanto você edita.
 */
@Component({
  selector: 'app-sua-marca-pagina',
  imports: [CampoLogo, FormField, RouterLink, TelaApresentacao],
  styleUrl: '../admin.css',
  template: `
    <main class="mx-auto max-w-pagina px-4 pt-8 pb-24 sm:px-6 lg:px-8 sm:pt-10">
      <div class="max-w-2xl">
        <p class="rotulo text-brasa-escura">Dona do diagnóstico</p>
        <h1 class="display mt-2 text-[40px] leading-none font-bold sm:text-[52px]">Sua marca</h1>
        <p class="mt-3 text-[16px] text-abeto-2">
          A marca que assina todas as apresentações para a diretoria: na capa, no rodapé de cada tela e no encerramento, ao lado da marca de cada cliente. Cadastre uma vez e ela vale para todas as empresas.
        </p>
      </div>

      @if (marca.error() && !marca.hasValue()) {
        <div class="cartao mt-8 p-6" role="alert">
          <p class="font-semibold">Não foi possível carregar a sua marca.</p>
          <button type="button" class="botao-secundario mt-4" (click)="marca.reload()">Tentar de novo</button>
        </div>
      } @else if (!marca.hasValue()) {
        <div class="grid min-h-[40dvh] place-items-center" aria-busy="true">
          <span class="size-8 animate-spin rounded-full border-[3px] border-linha border-t-abeto" aria-hidden="true"></span>
          <span class="sr-only">Carregando a sua marca…</span>
        </div>
      } @else {
        <div class="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)] lg:items-start lg:gap-8">
          <!-- A prévia: no celular vem primeiro (é o que muda); no computador, ao lado do formulário. -->
          <aside class="surgir lg:sticky lg:top-24 lg:order-2" style="--i: 0" aria-labelledby="sua-marca-previa">
            <p id="sua-marca-previa" class="rotulo text-abeto-2">Como fica nas telas</p>
            @if (exemplo(); as rt) {
              <figure class="mt-3">
                <span class="block overflow-hidden rounded-2xl bg-abeto shadow-[0_24px_48px_-30px_rgb(15_43_38/0.7)]">
                  <span class="ap-palco ap-miniatura" aria-hidden="true">
                    <app-tela-apresentacao [tela]="rt.telas[0]" [roteiro]="rt" [numero]="1" [total]="16" pos="agora" [estatico]="true" />
                  </span>
                </span>
                <figcaption class="mt-2 text-[13.5px] text-abeto-2">A capa: "Apresentado por" com a sua logo, ao lado da marca do cliente.</figcaption>
              </figure>
              <div class="mt-4 grid grid-cols-2 gap-3">
                <figure>
                  <span class="block overflow-hidden rounded-xl bg-abeto">
                    <span class="ap-palco ap-miniatura" aria-hidden="true">
                      <app-tela-apresentacao [tela]="rt.telas[1]" [roteiro]="rt" [numero]="2" [total]="16" pos="agora" [estatico]="true" />
                    </span>
                  </span>
                  <figcaption class="mt-2 text-[13px] leading-snug text-abeto-2">O rodapé de cada tela.</figcaption>
                </figure>
                <figure>
                  <span class="block overflow-hidden rounded-xl bg-abeto">
                    <span class="ap-palco ap-miniatura" aria-hidden="true">
                      <app-tela-apresentacao [tela]="rt.telas[2]" [roteiro]="rt" [numero]="16" [total]="16" pos="agora" [estatico]="true" />
                    </span>
                  </span>
                  <figcaption class="mt-2 text-[13px] leading-snug text-abeto-2">O encerramento, com o contato de quem apresenta.</figcaption>
                </figure>
              </div>
              <p class="mt-3 text-[13px] text-abeto-2">
                @if (modo() === 'branca') {
                  A sua logo é vazada e de uma cor só: nas telas escuras, ela aparece em branco.
                } @else if (logoPrevia()) {
                  A sua logo tem mais de uma cor ou fundo: nas telas escuras, ela vai numa placa clara. Uma versão vazada, de uma cor só, aparece em branco.
                } @else {
                  As telas usam as cores de cada cliente. Aqui, o exemplo usa as cores do Diagnóstico do Líder.
                }
              </p>
            }
          </aside>

          <form class="cartao surgir p-5 sm:p-7 lg:order-1" style="--i: 1" novalidate (submit)="salvar($event)">
            <section aria-labelledby="sua-marca-identidade">
              <h2 id="sua-marca-identidade" class="text-[17px] font-semibold">Identidade</h2>
              <div class="mt-4">
                <label for="sua-marca-nome" class="campo-rotulo">Nome da sua empresa</label>
                <input
                  id="sua-marca-nome"
                  class="campo"
                  type="text"
                  autocomplete="organization"
                  autocapitalize="words"
                  enterkeyhint="next"
                  placeholder="Como você assina as apresentações"
                  aria-describedby="sua-marca-nome-ajuda"
                  [formField]="formulario.nome"
                />
                <p id="sua-marca-nome-ajuda" class="mt-1.5 text-[14px] text-abeto-2">Com uma logo que já traz o nome, ele não se repete na capa.</p>
              </div>
              <div class="mt-6">
                <app-campo-logo
                  [(mudanca)]="logo"
                  [atual]="logoAtual()"
                  [tema]="tema"
                  [comCores]="false"
                  descricao="PNG com fundo transparente ou SVG ficam melhores. Vazada e de uma cor só, a logo aparece em branco sobre as telas escuras; senão, vai numa placa clara."
                  legenda="À direita, a logo na placa clara, como fica nas telas quando ela não é vazada."
                />
              </div>
            </section>

            <!-- O contato da última tela, depois do "Obrigado.": o site da marca e o contato de quem apresenta. -->
            <fieldset class="mt-6 border-t border-linha pt-6">
              <legend class="text-[17px] font-semibold">Contato no encerramento</legend>
              <p class="mt-1 text-[14px] text-abeto-2">Na última tela, depois do “Obrigado.”, vão o nome, o e-mail e o WhatsApp de quem está apresentando, e o site da marca.</p>

              @if (vendedor(); as v) {
                <div class="mt-4 rounded-2xl bg-nevoa-2 px-4 py-3.5 ring-1 ring-linha/70">
                  <p class="text-[13px] font-semibold tracking-[0.12em] text-abeto-2 uppercase">Quem apresenta: você</p>
                  <p class="mt-1 text-[15px] font-semibold">{{ v.nome }}</p>
                  <p class="text-[14.5px] text-abeto-2">{{ v.email }}{{ v.whatsapp ? ' · ' + whatsappLegivel(v.whatsapp) : '' }}</p>
                  <p class="mt-2 text-[14px]">
                    @if (!v.whatsapp) {
                      <span class="text-abeto-2">Sem WhatsApp, o fim mostra só o e-mail.</span>
                    }
                    <a routerLink="/administrador/usuarios" class="font-semibold text-abeto underline decoration-linha underline-offset-4 hover:decoration-abeto">{{ v.whatsapp ? 'Mudar o seu contato em Usuários' : 'Cadastrar o seu WhatsApp em Usuários' }}</a>
                  </p>
                  <p class="mt-1.5 text-[13px] text-abeto-2">Cada usuário do painel aparece com o próprio contato nas apresentações que fizer.</p>
                </div>
              }

              <div class="mt-4">
                <label for="sua-marca-site" class="campo-rotulo">Site da marca</label>
                <input id="sua-marca-site" class="campo" type="url" inputmode="url" autocomplete="url" autocapitalize="none" spellcheck="false" enterkeyhint="done" placeholder="suaempresa.com.br" [attr.aria-invalid]="!!erroCampo('site')" aria-describedby="sua-marca-site-erro" [formField]="formulario.site" (input)="editou('site')" />
                <p id="sua-marca-site-erro" class="mt-1.5 min-h-5 text-[14px] font-medium text-travada" aria-live="polite">{{ erroCampo('site') }}</p>
              </div>
            </fieldset>

            <div class="mt-4 flex flex-col gap-3 border-t border-linha pt-5 sm:flex-row sm:items-center sm:justify-between">
              <p class="min-h-6 text-[14.5px]" aria-live="polite">
                @if (erro(); as e) {
                  <span class="font-medium text-travada" role="alert">{{ e }}</span>
                } @else if (salvou() && !mudou()) {
                  <span class="inline-flex items-center gap-2 font-medium text-[#17714A]">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" stroke-linecap="round" stroke-linejoin="round" /></svg>
                    Salvo. Já vale para todas as apresentações.
                  </span>
                } @else if (mudou()) {
                  <span class="text-abeto-2">Há mudanças ainda não salvas.</span>
                }
              </p>
              <button type="submit" class="botao-primario w-full shrink-0 whitespace-nowrap sm:w-auto" [attr.aria-busy]="salvando()" [disabled]="salvando() || !mudou()">
                {{ salvando() ? 'Salvando…' : 'Salvar a marca' }}
              </button>
            </div>
          </form>
        </div>
      }
    </main>
  `,
})
export class SuaMarcaPagina {
  private readonly http = inject(HttpClient);
  /** Quem está logado: o contato do encerramento é o dessa pessoa. */
  protected readonly vendedor = inject(SessaoPainel).usuario;
  protected readonly whatsappLegivel = whatsappLegivel;

  /** A marca salva no servidor. */
  protected readonly marca = httpResource<Apresentador>(() => `${API_ADMIN}/apresentador`);

  protected readonly tema = TEMA_PADRAO;
  protected readonly modelo = signal({ nome: '', site: '' });
  protected readonly formulario = form(this.modelo, (c) => {
    maxLength(c.nome, 80, { message: 'Use até 80 caracteres.' });
    maxLength(c.site, 120, { message: 'Use até 120 caracteres.' });
    validate(c.site, ({ value }) => {
      const v = value().trim();
      return v && (/\s/.test(v) || !v.includes('.')) ? { kind: 'site', message: 'Confira o site: algo como suaempresa.com.br.' } : null;
    });
  });
  protected readonly logo = signal<MudancaLogo>(null);
  protected readonly logoAtual = signal<Apresentador['logo']>(null);
  protected readonly salvando = signal(false);
  protected readonly salvou = signal(false);
  protected readonly erro = signal<string | null>(null);
  /** Os erros só aparecem depois de tentar salvar (e os do servidor, no campo certo). */
  private readonly tentou = signal(false);
  private readonly errosServidor = signal<Partial<Record<CampoContato, string>>>({});
  /** O que está salvo, para saber se algo mudou. */
  private readonly salvo = signal({ nome: '', site: '' });

  protected readonly logoPrevia = computed(() => logoEmPrevia(this.logo(), this.logoAtual()));

  protected readonly mudou = computed(() => {
    const m = this.modelo();
    const s = this.salvo();
    return this.logo() !== null || m.nome.trim() !== s.nome || m.site.trim() !== s.site;
  });

  /** Branca (vazada, de uma cor) ou na placa: lido da própria imagem, também da que ainda não foi salva. */
  private readonly modos = resource({
    params: () => ({ url: this.logoPrevia()?.url ?? null }),
    loader: ({ params }) => modoDaLogo(params.url),
  });
  protected readonly modo = computed(() => (this.modos.hasValue() ? this.modos.value() : 'placa'));

  /** As telas de exemplo com o que está no formulário agora (salvo ou não). */
  protected readonly exemplo = computed(() => {
    const m = this.modelo();
    const site = m.site.trim().replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/+$/, '');
    return roteiroDeExemplo({ nome: m.nome.trim() || null, logo: this.logoPrevia(), site: site || null }, this.modo(), this.vendedor());
  });

  constructor() {
    // A marca salva enche o formulário quando chega (e de novo depois de salvar).
    effect(() => {
      if (!this.marca.hasValue()) return;
      const a = this.marca.value();
      untracked(() => this.preencher(a));
    });
  }

  protected erroCampo(campo: CampoContato): string | null {
    return this.errosServidor()[campo] ?? (this.tentou() ? (this.formulario[campo]().errors()[0]?.message ?? null) : null);
  }

  protected editou(campo: CampoContato) {
    this.salvou.set(false);
    if (this.errosServidor()[campo]) this.errosServidor.update(({ [campo]: _, ...resto }) => resto);
  }

  private preencher(a: Apresentador) {
    const valores = { nome: a.nome ?? '', site: a.site ?? '' };
    this.modelo.set(valores);
    this.salvo.set(valores);
    this.logoAtual.set(a.logo);
    this.logo.set(null);
  }

  protected async salvar(evento: Event) {
    evento.preventDefault();
    if (this.salvando() || !this.mudou()) return;
    this.tentou.set(true);
    if (this.formulario.site().invalid()) {
      document.getElementById('sua-marca-site')?.focus();
      return;
    }
    this.salvando.set(true);
    this.erro.set(null);
    try {
      const { nome, site } = this.modelo();
      let marca = await firstValueFrom(this.http.put<Apresentador>(`${API_ADMIN}/apresentador`, { nome: nome.trim(), site: site.trim() }));
      const mudanca = this.logo();
      if (mudanca?.tipo === 'nova') {
        const corpo = new FormData();
        corpo.append('arquivo', mudanca.logo.png, 'logomarca.png');
        marca = await firstValueFrom(this.http.put<Apresentador>(`${API_ADMIN}/apresentador/logo`, corpo));
      } else if (mudanca?.tipo === 'remover') {
        marca = await firstValueFrom(this.http.delete<Apresentador>(`${API_ADMIN}/apresentador/logo`));
      }
      this.marca.set(marca);
      this.tentou.set(false);
      this.salvou.set(true);
    } catch (e) {
      const problema = problemaDe(e);
      const campos = (problema.campos ?? {}) as Partial<Record<CampoContato, string>>;
      if (campos.site) {
        this.errosServidor.set(campos);
        document.getElementById('sua-marca-site')?.focus();
      } else {
        this.erro.set(problema.detail ?? 'Não foi possível salvar a marca agora. Tente de novo.');
      }
    } finally {
      this.salvando.set(false);
    }
  }
}
