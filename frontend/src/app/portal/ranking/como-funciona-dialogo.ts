import { Component, ElementRef, input, viewChild } from '@angular/core';

import { Icone } from '../icone';
import { Grupo, NAO_VALE, Regra, REGRAS, ValoresDasRegras } from './dados-do-ranking';

/**
 * Como o ranking funciona: o que vale pontos (e quanto), o que não vale, quando zera, o empate, quem
 * participa e os créditos. No celular sobe de baixo; no computador fica no meio.
 */
@Component({
  selector: 'app-como-funciona-dialogo',
  imports: [Icone],
  template: `
    <dialog
      #dialogo
      aria-labelledby="como-funciona-titulo"
      (click)="fecharPeloFundo($event)"
      (close)="devolverOFoco()"
    >
      <div class="d-corpo">
        <div class="d-topo">
          <h2 id="como-funciona-titulo" class="d-titulo">Como o ranking funciona</h2>
          <button type="button" class="d-fechar" aria-label="Fechar" (click)="fechar()">
            <app-icone nome="fechar" [tamanho]="22" />
          </button>
        </div>
        <p class="j-texto">
          Os pontos premiam o que você conclui, não o tempo de tela. Tudo é calculado pelo portal.
        </p>

        <h3>O que vale pontos</h3>
        <ul class="regras">
          @for (r of regras; track r.tipo) {
            <li>
              <span class="regra-icone" aria-hidden="true"
                ><app-icone [nome]="r.icone" [tamanho]="20"
              /></span>
              <span class="regra-texto">
                <strong>{{ r.nome }}</strong>
                <span>{{ r.como }}</span>
                @if (limite(r); as l) {
                  <span class="limite">{{ l }}</span>
                }
              </span>
              <span class="regra-vale">+{{ valores()[r.tipo] }}</span>
            </li>
          }
        </ul>

        <h3>O que não vale pontos</h3>
        <ul class="nao-vale">
          @for (item of naoVale; track item) {
            <li><app-icone nome="fechar" [tamanho]="16" [espessura]="2.5" />{{ item }}</li>
          }
        </ul>

        <h3>Quem participa</h3>
        <p class="j-texto">
          @if (grupo() === 'empresa') {
            Os líderes da {{ nomeDoGrupo() }} que pontuaram no mês. Cada empresa tem o seu ranking e
            ninguém de fora vê.
            @if (!ligado()) {
              O ranking da {{ nomeDoGrupo() }} ainda não foi ligado: até lá, você vê só os seus
              pontos e créditos, que já contam.
            }
          } @else {
            Os líderes que entraram no portal sem uma empresa (pelo link geral do diagnóstico ou de
            uma palestra). Os líderes das empresas têm rankings próprios.
          }
          Você entra no ranking com o primeiro ponto do mês. Os gestores e a equipe do painel não
          entram.
        </p>

        <h3>Quando recomeça</h3>
        <p class="j-texto">
          O ranking de {{ mes() }} fecha no dia {{ diasNoMes() }}, às 23h59 (horário de Brasília).
          No dia 1º, todos começam do zero. Os pontos de cada mês ficam no seu histórico.
        </p>

        <h3>Empate</h3>
        <p class="j-texto">Com os mesmos pontos, fica na frente quem chegou a eles primeiro.</p>

        <h3>Créditos</h3>
        <p class="j-texto">
          Créditos são a moeda da Loja. A cada {{ valores().pontosPorCredito }} pontos, você ganha
          1 crédito. Os pontos recomeçam todo mês; os créditos, não: ficam guardados até você usá-los
          na Loja.
        </p>

        <div class="j-acoes">
          <button type="button" class="j-botao j-botao-verde" (click)="fechar()">Entendi</button>
        </div>
      </div>
    </dialog>
  `,
  styleUrls: ['../jornada/jornada-base.css', '../jornada/dialogo-da-jornada.css'],
  styles: `
    h3 {
      margin: 24px 0 0;
      font-size: 16px;
      font-weight: 700;
    }
    .regras,
    .nao-vale {
      margin: 10px 0 0;
      padding: 0;
      list-style: none;
    }
    .regras li {
      display: flex;
      align-items: flex-start;
      gap: 12px;
      padding: 12px 0;
      border-bottom: 1px solid var(--pl-linha);
    }
    .regras li:last-child {
      border-bottom: 0;
    }
    .regra-icone {
      display: grid;
      flex: none;
      place-items: center;
      width: 36px;
      height: 36px;
      border-radius: 50%;
      background: rgba(47, 203, 107, 0.14);
      color: var(--pl-destaque);
    }
    .regra-texto {
      display: flex;
      flex: 1;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
      color: var(--pl-texto-2);
      font-size: 14px;
      line-height: 1.4;
    }
    .regra-texto strong {
      color: #fff;
      font-size: 15px;
    }
    .limite {
      color: var(--pl-texto-3);
      font-size: 13px;
    }
    .regra-vale {
      flex: none;
      padding-top: 2px;
      color: var(--pl-destaque);
      font-family: var(--pl-fonte-titulo);
      font-size: 18px;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
    }
    .nao-vale li {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 6px 0;
      color: var(--pl-texto-2);
      font-size: 15px;
    }
    .nao-vale app-icone {
      color: #ff8f85;
    }
    .j-acoes {
      margin-top: 24px;
    }
    .j-acoes .j-botao {
      width: 100%;
    }
  `,
})
export class ComoFuncionaDialogo {
  readonly grupo = input.required<Grupo>();
  readonly nomeDoGrupo = input.required<string>();
  readonly ligado = input(true);
  /** Quanto vale cada conquista, como o servidor conta. */
  readonly valores = input.required<ValoresDasRegras>();
  readonly mes = input.required<string>();
  readonly diasNoMes = input.required<number>();

  protected readonly regras = REGRAS;
  protected readonly naoVale = NAO_VALE;

  /** O limite de cada conquista, quando tem. */
  protected limite(r: Regra): string | null {
    switch (r.tipo) {
      case 'certificado':
        return 'Um por conteúdo.';
      case 'conteudo':
        return 'Uma vez por conteúdo. Rever não conta de novo.';
      case 'aula':
        return `Até ${this.valores().aulasPorDia} aulas por dia.`;
      default:
        return null;
    }
  }
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');
  private origem: HTMLElement | null = null;

  /** Abre a janela; `origem` é o botão que abriu (o foco volta para ele). */
  abrir(origem?: EventTarget | null): void {
    this.origem = origem instanceof HTMLElement ? origem : null;
    this.dialogo().nativeElement.showModal();
  }

  protected devolverOFoco(): void {
    const origem = this.origem;
    this.origem = null;
    if (origem?.isConnected) origem.focus();
  }

  protected fechar(): void {
    this.dialogo().nativeElement.close();
  }

  /** O toque no fundo escuro (fora da janela) fecha. */
  protected fecharPeloFundo(evento: MouseEvent): void {
    if (evento.target === this.dialogo().nativeElement) this.fechar();
  }
}
