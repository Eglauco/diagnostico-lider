import { Component, computed, inject, input, linkedSignal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { numero } from '../../compartilhado/formatos';
import { ABRIR_ESCREVER_DE_FORA } from '../comunidade/abrir-escrever';
import { AvatarDaComunidade } from '../comunidade/avatar-da-comunidade';
import { ComunidadeDoPortal, PerfilDoLider } from '../comunidade/comunidade-do-portal';
import { contar, PostResumo, quando } from '../comunidade/dados-da-comunidade';
import { SeloDoMentor } from '../comunidade/selo-do-mentor';
import { Icone } from '../icone';

/** Quantas conversas ou respostas aparecem antes do "Ver mais". */
const DE_INICIO = 4;

/**
 * O que o mentor faz na comunidade: as conversas que ele começou e as respostas que deu, cada uma com o caminho para a
 * conversa. Quem ainda não entrou na comunidade (as regras vêm antes de ler) vê o convite no lugar.
 */
@Component({
  selector: 'app-mentor-comunidade',
  imports: [AvatarDaComunidade, Icone, RouterLink, SeloDoMentor],
  template: `
    <section id="comunidade" class="mp-parte" aria-labelledby="mp-comunidade" tabindex="-1">
      <div class="mp-topo">
        <h2 id="mp-comunidade">{{ sua() ? 'Você' : nome() }} na comunidade</h2>
        @if (mandarPara(); as codigo) {
          <a class="mandar" [routerLink]="['/portal-lider/mensagens', codigo]">
            <app-icone nome="mensagem" [tamanho]="19" [espessura]="1.9" /> Mandar mensagem
          </a>
        }
        <a class="mp-link mural" routerLink="/portal-lider/comunidade">Ir para o mural</a>
      </div>

      @if (estado.boasVindas()) {
        <div class="mp-cartao entrar">
          <p>
            {{ nome() }} e os líderes conversam na comunidade. Entre para ler as conversas e
            escrever.
          </p>
          <a class="acao" routerLink="/portal-lider/comunidade">Entrar na comunidade</a>
        </div>
      } @else if (!conversas().length && !respostas().length) {
        <div class="mp-cartao entrar">
          <p>
            Você ainda não escreveu na comunidade. O que você escrever lá aparece aqui para os
            líderes.
          </p>
          <a
            class="acao"
            routerLink="/portal-lider/comunidade"
            [queryParams]="{ escrever: 1 }"
            [state]="abrirEscrever"
            >Escrever no mural</a
          >
        </div>
      } @else {
        @if (conversas().length && respostas().length) {
          <div class="escolha" role="group" aria-label="O que mostrar">
            <button
              type="button"
              [attr.aria-pressed]="aba() === 'conversas'"
              (click)="aba.set('conversas')"
            >
              Conversas · {{ numero(conversas().length) }}
            </button>
            <button
              type="button"
              [attr.aria-pressed]="aba() === 'respostas'"
              (click)="aba.set('respostas')"
            >
              Respostas · {{ numero(respostas().length) }}
            </button>
          </div>
        }

        <ul class="lista" role="list">
          @if (aba() === 'conversas') {
            @for (c of conversasNaTela(); track c.id) {
              <li>
                <a
                  class="mp-cartao item"
                  [routerLink]="['/portal-lider/comunidade/conversa', c.id]"
                >
                  <span class="quem">
                    <app-avatar-da-comunidade
                      [nome]="membro().nome"
                      [cor]="membro().cor"
                      [foto]="estado.fotoDe(membro())"
                      [foco]="membro().foco"
                    />
                    <span>
                      <span class="nome">{{ membro().nome }} <app-selo-do-mentor /></span>
                      <span class="quando">{{ quando(c.criadoEm) }}{{ sobre(c) }}</span>
                    </span>
                  </span>
                  <span class="texto">{{ c.texto }}</span>
                  <span class="pe">
                    @if (c.ajudou) {
                      <span
                        ><app-icone nome="polegar" [tamanho]="18" /> Ajudou
                        {{ numero(c.ajudou) }}</span
                      >
                    }
                    <span
                      ><app-icone nome="conversa" [tamanho]="18" />
                      {{
                        c.respostas
                          ? contar(c.respostas, 'resposta', 'respostas')
                          : 'Seja a primeira pessoa a responder'
                      }}</span
                    >
                  </span>
                </a>
              </li>
            }
          } @else {
            @for (r of respostasNaTela(); track r.resposta.id) {
              <li>
                <a
                  class="mp-cartao item"
                  [routerLink]="['/portal-lider/comunidade/conversa', r.post.id]"
                  [fragment]="'resposta-' + r.resposta.id"
                >
                  <span class="a-quem">Respondeu a: {{ r.post.texto }}</span>
                  <span class="texto">{{ r.resposta.texto }}</span>
                  <span class="pe">
                    @if (r.resposta.ajudou) {
                      <span
                        ><app-icone nome="polegar" [tamanho]="18" /> Ajudou
                        {{ numero(r.resposta.ajudou) }}</span
                      >
                    }
                    <span>{{ quando(r.resposta.criadoEm) }}</span>
                    <span class="ver">Ver a conversa</span>
                  </span>
                </a>
              </li>
            }
          }
        </ul>
        @if (faltam() > 0) {
          <button type="button" class="mp-mais" (click)="tudo.set(true)">
            Ver mais {{ numero(faltam()) }} <app-icone nome="seta-baixo" [tamanho]="18" />
          </button>
        }
      }
    </section>
  `,
  styleUrls: ['./mentor-partes.css', './mentor-comunidade.css'],
})
export class MentorComunidade {
  readonly perfil = input.required<PerfilDoLider>();
  /** O primeiro nome do mentor. */
  readonly nome = input.required<string>();
  /** A página é de quem está vendo. */
  readonly sua = input(false);
  /** O código para onde a mensagem vai (nulo: o mentor não ligou as mensagens). */
  readonly mandarPara = input<string | null>(null);

  protected readonly estado = inject(ComunidadeDoPortal);
  protected readonly numero = numero;
  protected readonly contar = contar;
  protected readonly quando = quando;
  protected readonly abrirEscrever = ABRIR_ESCREVER_DE_FORA;

  protected readonly membro = computed(() => this.perfil().membro);
  protected readonly conversas = computed(() => this.perfil().conversas);
  protected readonly respostas = computed(() => this.perfil().respostas);

  /** Trocar de mentor volta para as conversas (ou as respostas, quando só há elas) e encolhe a lista. */
  protected readonly aba = linkedSignal<string, 'conversas' | 'respostas'>({
    source: () => this.membro().codigo,
    computation: () => (this.conversas().length ? 'conversas' : 'respostas'),
  });
  protected readonly tudo = linkedSignal<string, boolean>({
    source: () => `${this.membro().codigo} ${this.aba()}`,
    computation: () => false,
  });
  protected readonly conversasNaTela = computed(() =>
    this.tudo() ? this.conversas() : this.conversas().slice(0, DE_INICIO),
  );
  protected readonly respostasNaTela = computed(() =>
    this.tudo() ? this.respostas() : this.respostas().slice(0, DE_INICIO),
  );
  protected readonly faltam = computed(() =>
    this.aba() === 'conversas'
      ? this.conversas().length - this.conversasNaTela().length
      : this.respostas().length - this.respostasNaTela().length,
  );

  /** " · sobre Liderança na era da IA", quando a conversa fala de um conteúdo. */
  protected sobre(c: PostResumo): string {
    const conteudo = this.estado.conteudo(c.conteudo);
    return conteudo ? ` · sobre ${conteudo.titulo.nome}` : '';
  }
}
