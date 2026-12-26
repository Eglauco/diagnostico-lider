import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { contagem } from '../../compartilhado/contagem';
import { MANTER_ROLAGEM } from '../../compartilhado/rolagem';
import { Icone } from '../../portal/icone';
import { CentralDoSuporte } from './central-do-suporte';
import {
  asHoras,
  desde,
  parouDeResponder,
  quantoTempo,
  resumoNaLista,
  tempoCurto,
  tomDaEspera,
} from './contas-do-suporte';
import type { NaMesa } from './dados-do-suporte';
import { Rosto } from './rosto';

/** Uma linha das listas da mesa: quem é, o que pediu e há quanto tempo espera. */
@Component({
  selector: 'app-item-da-mesa',
  imports: [Icone, Rosto, RouterLink],
  styleUrl: './suporte.css',
  styles: `
    a {
      position: relative;
      display: grid;
      grid-template-columns: auto minmax(0, 1fr) auto;
      gap: 2px 11px;
      padding: 11px 12px;
      border-radius: 16px;
      transition: background-color 140ms;
    }
    a:hover {
      background: rgb(255 255 255 / 0.75);
    }
    a:focus-visible {
      outline: 2px solid var(--color-abeto);
      outline-offset: -2px;
    }
    a[aria-current] {
      background: #fff;
      box-shadow:
        inset 0 0 0 1px var(--color-linha),
        0 10px 24px -18px rgb(15 43 38 / 0.55);
    }
    app-rosto {
      grid-row: span 2;
      align-self: start;
      margin-top: 1px;
    }
    .nome {
      overflow: hidden;
      font-size: 15px;
      font-weight: 650;
      line-height: 1.3;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .tempo {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      align-self: center;
      color: var(--color-abeto-2);
      font-size: 13px;
      font-variant-numeric: tabular-nums;
      line-height: 1.3;
      white-space: nowrap;
    }
    .tempo.atencao,
    .tempo.urgente {
      font-weight: 700;
    }
    .tempo.atencao {
      color: var(--tom-atencao);
    }
    .tempo.urgente {
      color: var(--tom-urgente);
    }
    .resumo {
      display: -webkit-box;
      overflow: hidden;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 1;
      color: var(--color-abeto-2);
      font-size: 14px;
      line-height: 1.35;
      overflow-wrap: anywhere;
    }
    .na-fila .resumo {
      -webkit-line-clamp: 2;
    }
    .com-novas .resumo {
      color: var(--color-abeto);
      font-weight: 600;
    }
    .resumo.digitando {
      color: var(--tom-bom);
      font-weight: 600;
    }
    .conta {
      align-self: start;
      justify-self: end;
    }
    .pe {
      display: flex;
      min-width: 0;
      grid-column: 2 / -1;
      flex-wrap: wrap;
      align-items: center;
      gap: 5px 6px;
      margin-top: 4px;
      color: var(--color-abeto-2);
      font-size: 13px;
      line-height: 1.3;
    }
  `,
  template: `
    @let i = item();
    <a
      [routerLink]="[]"
      [queryParams]="{ atendimento: i.id }"
      [replaceUrl]="trocando()"
      [state]="manter"
      [attr.data-atendimento]="i.id"
      [class.na-fila]="lista() === 'fila'"
      [class.com-novas]="i.novas > 0 && lista() === 'minhas'"
      [attr.aria-current]="aberto() ? 'true' : null"
      [attr.aria-label]="rotulo()"
    >
      <app-rosto
        [nome]="i.nome"
        [foto]="i.foto"
        [lado]="40"
        [situacao]="i.naTela ? 'na-tela' : null"
      />
      <span class="nome">{{ i.nome }}</span>
      @if (tempo(); as t) {
        <span class="tempo" [class]="tom()">
          @if (tom() !== 'calmo') {
            <app-icone nome="relogio" [tamanho]="14" [espessura]="2.4" />
          }
          {{ t }}
        </span>
      } @else {
        <span></span>
      }
      @if (digitando()) {
        <span class="resumo digitando">escrevendo…</span>
      } @else {
        <span class="resumo">{{ resumo() }}</span>
      }
      @if (i.novas && lista() === 'minhas') {
        <span class="conta">{{ i.novas > 99 ? '99+' : i.novas }}</span>
      }
      @if (temPe()) {
        <span class="pe">
          @if (lista() === 'time' && i.atendente; as quem) {
            <span>Com {{ quem.nome }}</span>
          }
          @if (lista() === 'fila') {
            <span>{{ i.assunto ?? 'Sem assunto' }}</span>
          }
          @if (i.recado) {
            <span class="etiqueta">Recado</span>
          }
          @if (i.voltou) {
            <span class="etiqueta atencao">Voltou para a fila</span>
          }
          @if (i.encerraEm) {
            <span class="etiqueta atencao">encerra em {{ encerra() }}</span>
          } @else if (calado(); as ha) {
            <span class="etiqueta">sem resposta há {{ ha }}</span>
          } @else if (i.perguntou) {
            <span class="etiqueta">perguntamos se resolveu</span>
          }
          @if (i.teste) {
            <span class="etiqueta">Teste</span>
          }
        </span>
      }
    </a>
  `,
})
export class ItemDaMesa {
  private readonly central = inject(CentralDoSuporte);

  readonly item = input.required<NaMesa>();
  readonly lista = input.required<'fila' | 'minhas' | 'time'>();
  readonly aberto = input(false);
  /** Já há uma conversa aberta: trocar não enche o voltar do navegador. */
  readonly trocando = input(false);
  protected readonly manter = MANTER_ROLAGEM;

  /** Desde quando o líder espera (nulo: a vez é dele). */
  private readonly espera = computed(() => {
    const i = this.item();
    return this.lista() === 'fila' ? i.naFilaDesde : i.esperandoDesde;
  });
  protected readonly tempo = computed(() => {
    const quando = this.espera();
    return quando ? tempoCurto(desde(quando, this.central.relogio())) : null;
  });
  protected readonly tom = computed(() => {
    const quando = this.espera();
    return quando ? tomDaEspera(quando, this.item().recado, this.central.relogio()) : 'calmo';
  });
  protected readonly encerra = computed(
    () => contagem(this.item().encerraEm ?? '', this.central.relogio()) ?? 'instantes',
  );
  /** Há quanto tempo o líder não responde, quando já dá para encerrar por isso (um recado espera ele voltar). */
  protected readonly calado = computed(() => {
    const i = this.item();
    const agora = this.central.relogio();
    const minutos = this.central.mesa()?.prazos.podeEncerrarEm ?? 10;
    if (this.lista() !== 'minhas' || i.recado || !parouDeResponder(i, minutos, agora)) return null;
    return quantoTempo(desde(i.silencioDesde!, agora));
  });
  protected readonly resumo = computed(() => resumoNaLista(this.item()));
  protected readonly digitando = computed(() => this.central.quemDigita().has(this.item().id));
  protected readonly temPe = computed(() => {
    const i = this.item();
    return (
      this.lista() !== 'minhas' ||
      i.recado ||
      i.voltou ||
      i.teste ||
      i.perguntou ||
      !!i.encerraEm ||
      this.calado() !== null
    );
  });
  /** Muda só de minuto em minuto: o leitor de tela não relê a lista a cada segundo. */
  protected readonly rotulo = computed(() => {
    const i = this.item();
    const quando = this.espera();
    const partes = [i.nome, i.assunto ?? 'sem assunto'];
    if (i.ordem) partes.push(`${i.ordem}º da fila`);
    if (quando) partes.push(`esperando há ${quantoTempo(desde(quando, this.central.relogio()))}`);
    if (i.novas) partes.push(i.novas === 1 ? '1 mensagem nova' : `${i.novas} mensagens novas`);
    if (this.lista() === 'time' && i.atendente) partes.push(`com ${i.atendente.nome}`);
    if (i.recado) partes.push('recado');
    if (i.voltou) partes.push('voltou para a fila');
    if (i.encerraEm) partes.push(`encerra ${asHoras(i.encerraEm)}`);
    else if (this.calado()) partes.push(`sem resposta há ${this.calado()}`);
    else if (i.perguntou) partes.push('perguntamos se resolveu');
    if (i.teste) partes.push('teste');
    if (i.naTela) partes.push('com o Suporte aberto agora');
    if (this.digitando()) partes.push('escrevendo');
    else if (i.resumo) partes.push(resumoNaLista(i));
    return partes.join(', ');
  });
}
