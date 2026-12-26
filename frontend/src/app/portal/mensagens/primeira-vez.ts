import { Component, computed, inject, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { primeiroNome } from '../catalogo';
import { AvatarDaComunidade } from '../comunidade/avatar-da-comunidade';
import { Icone } from '../icone';
import { AceiteDasRegras } from './aceite-das-regras';
import { MensagensDoPortal } from './mensagens-do-portal';
import { juntarNomes } from './regras-das-mensagens';

const ITENS = [
  {
    icone: 'acenar',
    nome: 'Você decide com quem conversa',
    texto: 'Quem ainda não fala com você manda um pedido, e você aceita ou não.',
  },
  {
    icone: 'cadeado',
    nome: 'A conversa é só de vocês dois',
    texto:
      'A nossa equipe não lê as suas conversas. Se alguém denunciar, vê só as mensagens que a pessoa escolher. Nenhuma empresa vê nada.',
  },
  {
    icone: 'chave',
    nome: 'Desligue quando quiser',
    texto: 'O que você já conversou continua guardado.',
  },
] as const;

/**
 * A primeira vez: antes de mandar ou abrir qualquer mensagem, a pessoa decide se quer usar. Diz quem lê, quem pode
 * escrever para ela e como desligar. Ativar aceita junto as regras da comunidade (se ainda faltava) e segue para onde
 * ela ia; "Agora não" deixa desligado. Sair sem escolher não guarda nada.
 */
@Component({
  selector: 'app-primeira-vez',
  imports: [RouterLink, Icone, AceiteDasRegras, AvatarDaComunidade],
  template: `
    <div class="conta">
      <div class="amostra" aria-hidden="true">
        <p class="dela">Como você começa uma conversa difícil?</p>
        <p class="minha">Pelos fatos. Te mando a aula que me destravou.</p>
      </div>
      <h2>Fale direto com quem lidera como você.</h2>
      @if (quem(); as q) {
        <p class="esperam">
          <span class="rostos" aria-hidden="true">
            @for (p of rostos(); track p.codigo) {
              <app-avatar-da-comunidade
                [nome]="p.nome"
                [cor]="p.pessoa?.cor ?? '#4a4d55'"
                [foto]="p.pessoa?.foto ?? null"
                [foco]="p.pessoa?.foco ?? null"
                [tamanho]="32"
              />
            }
          </span>
          {{ q }}
        </p>
      }
      <ul>
        @for (i of itens; track i.nome) {
          <li>
            <span class="caixa"
              ><app-icone [nome]="i.icone" [tamanho]="24" [espessura]="1.8"
            /></span>
            <div>
              <h3>{{ i.nome }}</h3>
              <p>{{ i.texto }}</p>
            </div>
          </li>
        }
      </ul>
      <p class="cuidados">
        <a class="m-texto" routerLink="/portal-lider/mensagens/ajustes/cuidados"
          >Como cuidamos das suas mensagens</a
        >
      </p>
    </div>
    <div class="pe">
      <!-- Junto do botão: no celular, o resto do texto rola por baixo. -->
      <app-aceite-das-regras class="aceite" ao="ativar" />
      @if (falha(); as f) {
        <p class="m-falha" role="alert"><app-icone nome="alerta" [tamanho]="18" /> {{ f }}</p>
      }
      <div class="acoes">
        <button
          type="button"
          class="m-botao m-verde"
          [attr.aria-disabled]="fazendo() || null"
          (click)="escolher(true)"
        >
          @if (fazendo()) {
            <span class="m-girando" aria-hidden="true"></span>
          }
          Ativar mensagens
        </button>
        <button type="button" class="m-botao nao" (click)="escolher(false)">Agora não</button>
      </div>
    </div>
  `,
  styleUrls: ['./mensagens-base.css', './primeira-vez.css'],
})
export class PrimeiraVez {
  /** Com quem a pessoa ia falar, quando veio de um perfil ou de um pedido. */
  readonly para = input<string | null>(null);
  /** Ativou: segue para onde ia. */
  readonly ativou = output<void>();
  readonly deixou = output<void>();

  private readonly mensagens = inject(MensagensDoPortal);
  protected readonly itens = ITENS;
  protected readonly fazendo = signal(false);
  protected readonly falha = signal<string | null>(null);

  protected readonly rostos = computed(() => this.mensagens.pedidos().slice(0, 3));
  /** Quem já está esperando: o melhor motivo para ativar. */
  protected readonly quem = computed(() => {
    const nomes = this.mensagens.pedidos().map((p) => primeiroNome(p.nome));
    const para = this.para();
    if (!nomes.length) return para ? `Ative para escrever para ${primeiroNome(para)}.` : null;
    return `${juntarNomes(nomes)} ${nomes.length === 1 ? 'quer' : 'querem'} falar com você.`;
  });

  protected async escolher(ligadas: boolean): Promise<void> {
    if (this.fazendo()) return;
    this.fazendo.set(true);
    const falha = await this.mensagens.salvarAjustes(
      ligadas ? { ligadas, aceitoAsRegras: true } : { ligadas },
    );
    this.fazendo.set(false);
    this.falha.set(falha);
    if (falha) return;
    if (ligadas) this.ativou.emit();
    else {
      this.mensagens.dizer('Você liga quando quiser, no ícone de mensagens.');
      this.deixou.emit();
    }
  }
}
