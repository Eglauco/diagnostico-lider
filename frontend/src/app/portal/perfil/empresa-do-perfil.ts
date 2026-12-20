import { Component, inject, input, output, signal } from '@angular/core';

import { Icone } from '../icone';
import { Perfil, PerfilDoPortal } from './perfil-do-portal';

/**
 * A empresa de onde o líder veio (a do diagnóstico mais recente) e a chave "Mostrar minha empresa": ligada, ela
 * aparece ao lado do nome na comunidade e no Top 10 do ranking (quando o nome aparece lá). Só para quem veio de
 * uma empresa: a empresa digitada por quem veio sem empresa não é conferida e nunca aparece.
 */
@Component({
  selector: 'app-empresa-do-perfil',
  imports: [Icone],
  template: `
    <section class="j-cartao" aria-labelledby="empresa-titulo">
      <h2 id="empresa-titulo" class="j-sobre">Sua empresa</h2>
      <div class="chave-linha">
        <div class="chave-textos">
          <p class="j-titulo" id="empresa-nome">Mostrar minha empresa</p>
          <p class="j-texto" id="empresa-descricao">
            Sua empresa: {{ perfil().empresa }}. Ligado, ela aparece ao lado do seu nome na
            comunidade e no Top 10 do ranking, se o seu nome aparecer lá.
          </p>
        </div>
        <button
          type="button"
          role="switch"
          class="chave"
          [attr.aria-checked]="perfil().empresaVisivel"
          aria-labelledby="empresa-nome"
          aria-describedby="empresa-descricao"
          [disabled]="salvando()"
          (click)="alternar()"
        >
          <span class="chave-trilho" aria-hidden="true"><span class="chave-bola"></span></span>
        </button>
      </div>
      @if (falhou()) {
        <p class="erro" role="alert">
          <app-icone nome="alerta" [tamanho]="16" />Não deu para guardar agora. Confira a conexão e
          tente de novo.
        </p>
      }
      <p class="j-quem">
        <app-icone nome="olho" [tamanho]="16" />
        Nenhuma empresa vê o seu uso do portal, os seus pontos ou o que você escreve. A empresa só
        conta aos outros líderes de onde você veio.
      </p>
      <p class="sr-only" role="status">{{ status() }}</p>
    </section>
  `,
  styleUrls: ['../jornada/jornada-base.css'],
  styles: `
    .chave-linha {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 16px;
      margin-top: 6px;
    }
    .chave-textos .j-titulo {
      margin-top: 0;
    }
    .chave {
      display: grid;
      place-items: center;
      flex: none;
      width: 64px;
      height: 48px;
      padding: 0;
      border: 0;
      border-radius: 999px;
      background: none;
      cursor: pointer;
    }
    .chave:disabled {
      cursor: progress;
    }
    .chave-trilho {
      position: relative;
      width: 52px;
      height: 32px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.22);
      box-shadow: inset 0 0 0 1.5px rgba(255, 255, 255, 0.5);
      transition: background-color 180ms;
    }
    .chave-bola {
      position: absolute;
      top: 4px;
      left: 4px;
      width: 24px;
      height: 24px;
      border-radius: 50%;
      background: #fff;
      transition: transform 180ms var(--pl-curva);
    }
    .chave[aria-checked='true'] .chave-trilho {
      background: var(--pl-destaque);
      box-shadow: none;
    }
    .chave[aria-checked='true'] .chave-bola {
      transform: translateX(20px);
      background: var(--pl-sobre-destaque);
    }
    @media (prefers-reduced-motion: reduce) {
      .chave-trilho,
      .chave-bola {
        transition: none;
      }
    }
    .erro {
      display: flex;
      align-items: flex-start;
      gap: 8px;
      margin: 12px 0 0;
      color: #ff8f85;
      font-size: 14px;
    }
  `,
})
export class EmpresaDoPerfil {
  private readonly perfis = inject(PerfilDoPortal);

  readonly perfil = input.required<Perfil>();
  readonly mudou = output<Perfil>();

  protected readonly salvando = signal(false);
  protected readonly falhou = signal(false);
  protected readonly status = signal('');

  protected async alternar(): Promise<void> {
    if (this.salvando()) return;
    const mostrar = !this.perfil().empresaVisivel;
    this.falhou.set(false);
    this.salvando.set(true);
    // A chave muda na hora; se o servidor não guardar, volta como estava.
    this.mudou.emit({ ...this.perfil(), empresaVisivel: mostrar });
    try {
      this.mudou.emit(await this.perfis.mostrarEmpresa(mostrar));
      this.status.set(
        mostrar ? 'A sua empresa aparece ao lado do seu nome.' : 'A sua empresa ficou escondida.',
      );
    } catch {
      this.mudou.emit({ ...this.perfil(), empresaVisivel: !mostrar });
      this.falhou.set(true);
    } finally {
      this.salvando.set(false);
    }
  }
}
