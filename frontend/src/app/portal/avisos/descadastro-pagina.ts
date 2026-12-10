import { NgOptimizedImage } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { afterNextRender, Component, ElementRef, inject, Injector, signal, viewChild } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';

const API = '/api/public/avisos/descadastro';

interface Descadastro {
  /** O e-mail mascarado ("cl•••@empresa.com.br"). */
  email: string;
  inscrito: boolean;
}

type Fase = 'carregando' | 'invalido' | 'falhou' | 'perguntar' | 'inscrito' | 'parado' | 'continuando';

/**
 * O link do fim do resumo semanal (/portal-lider/descadastro?t=…), sem login. Pede um toque antes de
 * desligar: os filtros de segurança das empresas abrem os links dos e-mails sozinhos, e abrir a página não
 * pode desligar nada. Com &continuar=1, é a resposta do "Ainda quer receber?".
 */
@Component({
  selector: 'app-descadastro-pagina',
  imports: [NgOptimizedImage, RouterLink],
  template: `
    <main class="pagina">
      <div class="cartao">
        <img class="marca" ngSrc="marca/ale-prates-plataforma.png" width="222" height="68" priority disableOptimizedSrcset alt="Alê Prates" />
        <p class="sobre">Portal do Líder · Resumo semanal</p>
        @switch (fase()) {
          @case ('carregando') {
            <p class="texto" role="status">Carregando…</p>
          }
          @case ('invalido') {
            <h1 tabindex="-1" #titulo>Este link não vale mais</h1>
            <p class="texto">Para mudar o que você recebe, entre no Portal do Líder e abra Avisos e e-mails.</p>
            <a class="botao" routerLink="/portal-lider/avisos/preferencias">Entrar no portal</a>
          }
          @case ('falhou') {
            <h1 tabindex="-1" #titulo>Não deu para abrir agora</h1>
            <p class="texto">Confira a conexão e tente de novo.</p>
            <button type="button" class="botao" (click)="ler()">Tentar de novo</button>
          }
          @case ('perguntar') {
            <h1 tabindex="-1" #titulo>Quer continuar recebendo o resumo semanal?</h1>
            <p class="texto">
              O “Sua semana” chega às segundas de manhã em <strong>{{ email() }}</strong>, só quando há estudo ou novidade
              para você.
            </p>
            <div class="acoes">
              <button type="button" class="botao" [disabled]="enviando()" (click)="continuar()">Sim, quero continuar</button>
              <button type="button" class="botao botao-contorno" [disabled]="enviando()" (click)="parar()">Não, pode parar</button>
            </div>
          }
          @case ('inscrito') {
            <h1 tabindex="-1" #titulo>Parar de receber o resumo semanal?</h1>
            <p class="texto">
              O e-mail “Sua semana”, que chega às segundas em <strong>{{ email() }}</strong>. Os avisos do sino continuam no
              portal.
            </p>
            <div class="acoes">
              <button type="button" class="botao" [disabled]="enviando()" (click)="parar()">Parar de receber</button>
              <a class="botao botao-contorno" routerLink="/portal-lider/avisos/preferencias">Escolher o que recebo</a>
            </div>
          }
          @case ('parado') {
            <h1 tabindex="-1" #titulo>Pronto: o resumo semanal parou</h1>
            <p class="texto">
              Você não vai mais receber o “Sua semana” em <strong>{{ email() }}</strong>. Os avisos do sino continuam no portal.
            </p>
            <div class="acoes">
              <button type="button" class="botao botao-contorno" [disabled]="enviando()" (click)="desfazer()">Voltar a receber</button>
            </div>
          }
          @case ('continuando') {
            <h1 tabindex="-1" #titulo>Combinado: o resumo continua</h1>
            <p class="texto">O próximo chega numa segunda de manhã, quando houver estudo ou novidade para você.</p>
            <a class="botao" routerLink="/portal-lider">Abrir o Portal do Líder</a>
          }
        }
        <p class="erro" role="alert">{{ erro() }}</p>
      </div>
    </main>
  `,
  styles: `
    :host {
      --pl-destaque: #2fcb6b;
      --pl-sobre-destaque: #07101f;
      display: block;
      min-height: 100dvh;
      background: #111214;
      color: #fff;
      font-family: var(--font-sans);
      -webkit-font-smoothing: antialiased;
    }
    .pagina {
      display: grid;
      place-items: center;
      min-height: 100dvh;
      padding: max(24px, env(safe-area-inset-top)) 16px max(24px, env(safe-area-inset-bottom));
    }
    .cartao {
      width: min(100%, 480px);
      padding: 28px 24px;
      border-radius: 20px;
      background: #1b1c1f;
    }
    /* O logo é escuro: em branco, como no cabeçalho do portal. */
    .marca {
      display: block;
      width: auto;
      height: 36px;
      filter: brightness(0) invert(1);
    }
    .sobre {
      margin: 18px 0 0;
      color: rgba(255, 255, 255, 0.6);
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.14em;
      text-transform: uppercase;
    }
    h1 {
      margin: 8px 0 0;
      font-family: var(--font-display);
      font-size: 26px;
      font-weight: 700;
      line-height: 1.2;
      text-wrap: balance;
      outline: none;
    }
    .texto {
      margin: 12px 0 0;
      color: rgba(255, 255, 255, 0.78);
      font-size: 16px;
      line-height: 1.5;
      overflow-wrap: anywhere;
    }
    .texto strong {
      color: #fff;
    }
    .acoes {
      display: flex;
      flex-direction: column;
      gap: 10px;
      margin-top: 22px;
    }
    .botao {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-height: 52px;
      margin-top: 22px;
      padding: 0 22px;
      border: 0;
      border-radius: 999px;
      background: var(--pl-destaque);
      color: var(--pl-sobre-destaque);
      font: 700 16px/1.1 var(--font-sans);
      text-align: center;
      text-decoration: none;
      cursor: pointer;
    }
    .acoes .botao {
      margin-top: 0;
    }
    .botao:disabled {
      opacity: 0.6;
      cursor: progress;
    }
    .botao-contorno {
      background: none;
      box-shadow: inset 0 0 0 2px rgba(255, 255, 255, 0.7);
      color: #fff;
    }
    .erro:not(:empty) {
      margin: 16px 0 0;
      color: #ffb4a8;
      font-size: 15px;
      line-height: 1.45;
    }
    .erro:empty {
      margin: 0;
    }
    a:focus-visible,
    button:focus-visible {
      outline: 2px solid #fff;
      outline-offset: 3px;
    }
  `,
})
export class DescadastroPagina {
  private readonly http = inject(HttpClient);
  private readonly rota = inject(ActivatedRoute);
  private readonly injector = inject(Injector);
  private readonly titulo = viewChild<ElementRef<HTMLElement>>('titulo');

  private readonly token = this.rota.snapshot.queryParamMap.get('t') ?? '';
  private readonly perguntando = this.rota.snapshot.queryParamMap.get('continuar') === '1';

  protected readonly fase = signal<Fase>('carregando');
  protected readonly email = signal('');
  protected readonly enviando = signal(false);
  protected readonly erro = signal('');

  constructor() {
    this.ler();
  }

  protected ler(): void {
    if (!/^[\w-]{20,64}$/.test(this.token)) {
      this.ir('invalido');
      return;
    }
    this.fase.set('carregando');
    this.http.get<Descadastro>(API, { params: { t: this.token } }).subscribe({
      next: (d) => {
        this.email.set(d.email);
        this.ir(this.perguntando ? 'perguntar' : d.inscrito ? 'inscrito' : 'parado');
      },
      error: (e: HttpErrorResponse) => this.ir(e.status === 404 ? 'invalido' : 'falhou'),
    });
  }

  protected parar(): void {
    void this.enviar(API, 'parado');
  }

  protected desfazer(): void {
    void this.enviar(`${API}/desfazer`, 'continuando');
  }

  protected continuar(): void {
    void this.enviar(`${API}/continuar`, 'continuando');
  }

  private async enviar(url: string, depois: Fase): Promise<void> {
    this.enviando.set(true);
    this.erro.set('');
    try {
      const d = await firstValueFrom(this.http.post<Descadastro>(url, null, { params: { t: this.token } }));
      this.email.set(d.email);
      this.ir(depois);
    } catch (e) {
      if (e instanceof HttpErrorResponse && e.status === 404) this.ir('invalido');
      else this.erro.set('Não deu para salvar agora. Confira a conexão e tente de novo.');
    } finally {
      this.enviando.set(false);
    }
  }

  /** Troca a fase e leva o foco ao título novo (quem usa leitor de tela ouve o que mudou). */
  private ir(fase: Fase): void {
    const primeira = this.fase() === 'carregando';
    this.fase.set(fase);
    if (!primeira) {
      afterNextRender(() => this.titulo()?.nativeElement.focus(), { injector: this.injector });
    }
  }
}
