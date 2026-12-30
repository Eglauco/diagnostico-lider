import { Component, computed, ElementRef, inject, output, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { DIAGNOSTICO_INDIVIDUAL } from '../../compartilhado/nomes';
import { CentralDoSuporte } from '../suporte/central-do-suporte';
import { ContasDeTeste } from './contas-de-teste';
import { iniciais, ROTA_ENTRAR, SessaoPainel } from './sessao';

/**
 * Avatar no cabeçalho: quem está logado, sua marca, usuários do painel, trocar senha, ver as contas de
 * teste, abrir o Portal do Líder (a equipe entra lá com a mesma senha) e sair. Com o diagnóstico individual desligado, as
 * respostas de antes dele ficam aqui, no lugar de abrir o link geral.
 */
@Component({
  selector: 'app-menu-conta',
  imports: [RouterLink],
  styleUrl: '../admin.css',
  host: {
    class: 'relative block',
    '(document:click)': 'cliqueFora($event)',
    '(document:keydown.escape)': 'fechar(true)',
  },
  template: `
    <!-- O círculo tem 40 px; o toque pega 48 px (a borda invisível do ::before). -->
    <button
      #botao
      type="button"
      class="avatar relative size-10 text-[14px] ring-2 ring-white transition-transform before:absolute before:-inset-1 hover:scale-105"
      aria-controls="menu-conta"
      [attr.aria-expanded]="aberto()"
      [attr.aria-label]="rotulo()"
      (click)="alternar()"
    >
      {{ sigla() }}
      <!-- Enquanto a aba Suporte não cabe no menu, o número dela fica aqui. -->
      @if (esperando(); as n) {
        <span class="absolute -top-1 -right-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-white px-1 text-[12px] font-bold text-abeto tabular-nums ring-2 ring-abeto min-[52rem]:hidden" aria-hidden="true">{{ n > 99 ? '99+' : n }}</span>
      }
      <!-- O cabeçalho fica preso e a faixa do alto, não: com a página rolada, é isto que diz de quem são os dados. -->
      @if (contas.ligada()) {
        <span class="absolute -bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-[#855300] px-1.5 text-[11.5px] leading-[17px] font-bold text-white ring-2 ring-white" aria-hidden="true">Teste</span>
      }
    </button>

    @if (aberto() && usuario(); as u) {
      <div id="menu-conta" [style.max-height]="'calc(100dvh - ' + ate() + 'px)'" class="aparecer absolute top-12 right-0 z-40 w-72 overflow-y-auto overscroll-contain rounded-2xl bg-white shadow-2xl ring-1 ring-linha">
        <div class="flex items-center gap-3 px-4 pt-4 pb-3.5">
          <span class="avatar size-10 text-[14px]" aria-hidden="true">{{ sigla() }}</span>
          <div class="min-w-0">
            <p class="truncate text-[15px] font-semibold">{{ u.nome }}</p>
            <p class="truncate text-[13px] text-abeto-2">{{ u.email }}</p>
          </div>
        </div>
        <ul class="border-t border-linha py-1.5">
          @if (comDiagnostico) {
            <li class="sm:hidden">
              <a routerLink="/administrador/geral" class="flex min-h-12 items-center gap-3 px-4 text-[15px] font-medium hover:bg-nevoa-2" (click)="fechar()">
                <svg class="text-abeto-2" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 19V5" stroke-linecap="round" /><path d="M4 19h16" stroke-linecap="round" /><path d="M7 15c3 0 4-7 7-7s3.5 2 5 2" stroke-linecap="round" stroke-linejoin="round" /></svg>
                Diagnóstico Geral
              </a>
            </li>
          }
          <li class="sm:hidden">
            <a routerLink="/administrador/conteudos" class="flex min-h-12 items-center gap-3 px-4 text-[15px] font-medium hover:bg-nevoa-2" (click)="fechar()">
              <svg class="text-abeto-2" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3.5" y="5" width="17" height="12" rx="2" /><path d="M10.5 8.8v4.4l3.8-2.2z" fill="currentColor" stroke="none" /><path d="M8 20h8" stroke-linecap="round" /></svg>
              Conteúdos
            </a>
          </li>
          <li class="xl:hidden">
            <a routerLink="/administrador/planos" class="flex min-h-12 items-center gap-3 px-4 text-[15px] font-medium hover:bg-nevoa-2" (click)="fechar()">
              <svg class="text-abeto-2" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 10.5h12v9.5H6z" stroke-linejoin="round" /><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" stroke-linecap="round" /></svg>
              Planos
            </a>
          </li>
          <li class="lg:hidden">
            <a routerLink="/administrador/loja" class="flex min-h-12 items-center gap-3 px-4 text-[15px] font-medium hover:bg-nevoa-2" (click)="fechar()">
              <svg class="text-abeto-2" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M5 8h14l-1.2 11.2a1 1 0 0 1-1 .8H7.2a1 1 0 0 1-1-.8z" stroke-linejoin="round" /><path d="M9 8V6.5a3 3 0 0 1 6 0V8" stroke-linecap="round" /></svg>
              Loja e ranking
            </a>
          </li>
          <li class="min-[52rem]:hidden">
            <a routerLink="/administrador/suporte" class="flex min-h-12 items-center gap-3 px-4 text-[15px] font-medium hover:bg-nevoa-2" (click)="fechar()">
              <svg class="text-abeto-2" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4.5 13.6V12a7.5 7.5 0 0 1 15 0v1.6M4.5 13.2h2.3a1 1 0 0 1 1 1v3.3a1 1 0 0 1-1 1H6A1.5 1.5 0 0 1 4.5 17zM19.5 13.2h-2.3a1 1 0 0 0-1 1v3.3a1 1 0 0 0 1 1h.8a1.5 1.5 0 0 0 1.5-1.5zM18.6 18.4a4 4 0 0 1-3.7 2.5H13" stroke-linecap="round" stroke-linejoin="round" /></svg>
              <span class="flex-1">Suporte</span>
              @if (esperando(); as n) {
                <span class="grid h-6 min-w-6 place-items-center rounded-full bg-abeto px-1.5 text-[13px] font-bold text-white tabular-nums">{{ n > 99 ? '99+' : n }}<span class="sr-only"> esperando</span></span>
              }
            </a>
          </li>
          <li class="min-[70rem]:hidden">
            <a routerLink="/administrador/comunidade" class="flex min-h-12 items-center gap-3 px-4 text-[15px] font-medium hover:bg-nevoa-2" (click)="fechar()">
              <svg class="text-abeto-2" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3.5 5h11v8H8l-3.5 3v-3h-1z" stroke-linejoin="round" /><path d="M14.5 9h6v8h-1v3l-3.5-3H11v-4" stroke-linejoin="round" /></svg>
              Comunidade
            </a>
          </li>
          <li>
            <a routerLink="/administrador/sua-marca" class="flex min-h-12 items-center gap-3 px-4 text-[15px] font-medium hover:bg-nevoa-2" (click)="fechar()">
              <svg class="text-abeto-2" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3.5 18.5C7 18.5 7.8 6.5 12 6.5s5.5 4 8.5 6" stroke-linecap="round" /><circle cx="12" cy="6.5" r="1.6" fill="currentColor" stroke="none" /></svg>
              Sua marca
            </a>
          </li>
          <li>
            <a routerLink="/administrador/usuarios" class="flex min-h-12 items-center gap-3 px-4 text-[15px] font-medium hover:bg-nevoa-2" (click)="fechar()">
              <svg class="text-abeto-2" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="9" cy="8" r="3.5" /><path d="M3 19.5c.8-3 3.2-4.5 6-4.5s5.2 1.5 6 4.5M16 4.8a3.5 3.5 0 0 1 0 6.4M18 15.3c1.4.7 2.5 2.1 3 4.2" stroke-linecap="round" /></svg>
              Usuários do painel
            </a>
          </li>
          <li>
            <button type="button" class="flex min-h-12 w-full items-center gap-3 px-4 text-left text-[15px] font-medium hover:bg-nevoa-2" (click)="pedirTrocaDeSenha()">
              <svg class="text-abeto-2" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" stroke-linecap="round" /></svg>
              Trocar minha senha
            </button>
          </li>
          <li>
            <button type="button" class="flex min-h-12 w-full items-center gap-3 px-4 text-left text-[15px] font-medium hover:bg-nevoa-2" (click)="contas.trocar(!contas.ligada())">
              @if (contas.ligada()) {
                <svg class="text-abeto-2" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M9 14L4 9l5-5" stroke-linecap="round" stroke-linejoin="round" /><path d="M4 9h10a6 6 0 0 1 0 12h-3" stroke-linecap="round" stroke-linejoin="round" /></svg>
                Voltar aos líderes
              } @else {
                <svg class="text-abeto-2" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M9.5 3.5v6L4.4 18a1.7 1.7 0 0 0 1.5 2.5h12.2a1.7 1.7 0 0 0 1.5-2.5l-5.1-8.5v-6" stroke-linejoin="round" /><path d="M8 3.5h8M7.3 14.5h9.4" stroke-linecap="round" /></svg>
                Ver as contas de teste
              }
            </button>
          </li>
          <li>
            @if (comDiagnostico) {
              <a href="/diagnostico" target="_blank" rel="noopener" class="flex min-h-12 items-center gap-3 px-4 text-[15px] font-medium hover:bg-nevoa-2" (click)="fechar()">
                <svg class="text-abeto-2" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M7 17L17 7M9 7h8v8" stroke-linecap="round" stroke-linejoin="round" /></svg>
                Abrir o diagnóstico<span class="sr-only"> (abre em nova aba)</span>
              </a>
            } @else {
              <a routerLink="/administrador/geral" class="flex min-h-12 items-center gap-3 px-4 text-[15px] font-medium hover:bg-nevoa-2" (click)="fechar()">
                <svg class="text-abeto-2" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4.5 12a7.5 7.5 0 1 0 2.3-5.4M4.5 4.5v4h4" stroke-linecap="round" stroke-linejoin="round" /><path d="M12 8v4.3l2.8 1.7" stroke-linecap="round" stroke-linejoin="round" /></svg>
                Respostas do Diagnóstico Geral
              </a>
            }
          </li>
          <li>
            <!-- A equipe entra no portal com o e-mail e a senha do painel. -->
            <a href="/portal-lider" target="_blank" rel="noopener" class="flex min-h-12 items-center gap-3 px-4 text-[15px] font-medium hover:bg-nevoa-2" (click)="fechar()">
              <svg class="text-abeto-2" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M7 17L17 7M9 7h8v8" stroke-linecap="round" stroke-linejoin="round" /></svg>
              Abrir o Portal do Líder<span class="sr-only"> (abre em nova aba)</span>
            </a>
          </li>
        </ul>
        <div class="border-t border-linha py-1.5">
          <button type="button" class="flex min-h-12 w-full items-center gap-3 px-4 text-left text-[15px] font-semibold text-[#A52B40] hover:bg-travada-suave" [disabled]="saindo()" (click)="sair()">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 16l-4-4 4-4M6 12h10" stroke-linecap="round" stroke-linejoin="round" /></svg>
            {{ saindo() ? 'Saindo…' : 'Sair' }}
          </button>
          @if (naoSaiu()) {
            <p class="px-4 pt-1 pb-2.5 text-[14px] leading-snug text-[#A52B40]" role="alert">
              A sua conta continua aberta: o servidor não respondeu. Confira a internet e tente sair de novo.
            </p>
          }
        </div>
      </div>
    }
  `,
})
export class MenuConta {
  private readonly sessao = inject(SessaoPainel);
  private readonly router = inject(Router);
  private readonly suporte = inject(CentralDoSuporte);
  protected readonly contas = inject(ContasDeTeste);
  protected readonly comDiagnostico = DIAGNOSTICO_INDIVIDUAL;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly botao = viewChild.required<ElementRef<HTMLButtonElement>>('botao');

  readonly trocarSenha = output();

  protected readonly usuario = this.sessao.usuario;
  protected readonly sigla = computed(() => iniciais(this.usuario()?.nome ?? ''));
  protected readonly esperando = this.suporte.numero;
  protected readonly rotulo = computed(() => {
    const n = this.esperando();
    const teste = this.contas.ligada() ? '. Vendo só as contas de teste' : '';
    return `Sua conta: ${this.usuario()?.nome ?? ''}${n ? `. Suporte: ${n} esperando` : ''}${teste}`;
  });
  protected readonly aberto = signal(false);
  protected readonly saindo = signal(false);
  protected readonly naoSaiu = signal(false);
  /** O que o menu desconta da altura da tela: onde ele começa (a faixa das contas de teste empurra o cabeçalho) e uma folga embaixo. */
  protected readonly ate = signal(72);

  protected alternar() {
    this.naoSaiu.set(false);
    this.ate.set(Math.round(this.host.nativeElement.getBoundingClientRect().top) + 60);
    this.aberto.update((a) => !a);
  }

  protected cliqueFora(evento: MouseEvent) {
    if (this.aberto() && !this.host.nativeElement.contains(evento.target as Node)) this.aberto.set(false);
  }

  protected fechar(devolverFoco = false) {
    if (!this.aberto()) return;
    this.aberto.set(false);
    if (devolverFoco) this.botao().nativeElement.focus();
  }

  protected pedirTrocaDeSenha() {
    this.fechar();
    this.trocarSenha.emit();
  }

  protected async sair() {
    this.saindo.set(true);
    this.naoSaiu.set(false);
    // Quem atende sai do atendimento antes: quem espera uma resposta volta para a fila na hora.
    await this.suporte.antesDeSair();
    try {
      await this.sessao.sair();
    } catch {
      // A sessão continua valendo: mostrar a tela de entrar deixaria a conta aberta para o próximo sem ninguém saber.
      this.suporte.continuaNaConta();
      this.naoSaiu.set(true);
      return;
    } finally {
      this.saindo.set(false);
    }
    this.suporte.saiuDaConta();
    this.aberto.set(false);
    await this.router.navigateByUrl(ROTA_ENTRAR, { replaceUrl: true });
  }
}
