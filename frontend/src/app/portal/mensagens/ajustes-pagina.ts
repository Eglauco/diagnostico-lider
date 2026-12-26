import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Icone } from '../icone';
import { AbrindoOuErro } from './abrindo-ou-erro';
import { AceiteDasRegras } from './aceite-das-regras';
import { AvisosDoEstado } from './avisos-do-estado';
import { Chave } from './chave';
import { MensagensDoPortal } from './mensagens-do-portal';

type ChaveDosAjustes = 'mostrarLeitura' | 'textoNoAviso' | 'porEmail';

const CHAVES: { id: ChaveDosAjustes; nome: string; texto: string }[] = [
  {
    id: 'mostrarLeitura',
    nome: 'Mostrar quando eu li',
    texto: 'Só aparece quando os dois ligam. Desligado, você também não vê se os outros leram.',
  },
  {
    id: 'textoNoAviso',
    nome: 'Mostrar o texto no aviso',
    texto: 'Desligado, o celular mostra só quem escreveu.',
  },
  {
    id: 'porEmail',
    nome: 'Avisar por e-mail',
    texto: 'No máximo um por dia, só com os nomes, quando uma mensagem passa horas sem ser aberta.',
  },
];

/**
 * Ajustes das mensagens: a chave que liga e desliga (o pedido do dono: cada líder decide), o que os outros veem, os
 * avisos e quem está bloqueado. Cada escolha salva na hora.
 */
@Component({
  selector: 'app-ajustes-pagina',
  imports: [RouterLink, Icone, Chave, AceiteDasRegras, AvisosDoEstado, AbrindoOuErro],
  template: `
    <header class="m-topo">
      <a
        class="m-icone m-volta"
        routerLink="/portal-lider/mensagens"
        aria-label="Voltar para as mensagens"
      >
        <app-icone nome="voltar" [tamanho]="24" [espessura]="1.8" />
      </a>
      <h2>Ajustes das mensagens</h2>
    </header>
    <div class="rolagem">
      <div class="miolo">
        @if (mensagens.ajustes(); as a) {
          @if (a.suspensaAte) {
            <app-avisos-do-estado />
          }
          <section class="principal" [class.ligada]="ligadas()">
            <app-icone nome="mensagem" [tamanho]="26" [cheio]="ligadas()" [espessura]="1.8" />
            <div>
              <h3 id="aj-ligadas">
                {{ ligadas() ? 'Mensagens ligadas' : 'Mensagens desligadas' }}
              </h3>
              <p id="aj-ligadas-texto">
                {{
                  ligadas()
                    ? 'Você manda e recebe. Quem ainda não conversa com você manda um pedido, e você decide.'
                    : 'Você não manda nem recebe. O que já foi conversado continua guardado.'
                }}
              </p>
            </div>
            <app-chave
              nome="aj-ligadas"
              descricao="aj-ligadas-texto"
              [ligada]="ligadas()"
              [ocupada]="mudandoTudo()"
              (mudou)="ligar($event)"
            />
          </section>
          @if (falha(); as f) {
            <p class="m-falha" role="alert"><app-icone nome="alerta" [tamanho]="18" /> {{ f }}</p>
          }
          <p class="explica">
            @if (ligadas()) {
              Se você desligar, ninguém manda mensagem para você, e você também não manda. O que já
              foi conversado fica guardado.
            } @else {
              Você liga de novo quando quiser.
            }
          </p>
          @if (!ligadas()) {
            <app-aceite-das-regras class="aceite" ao="ligar" />
          }

          <section class="grupo" aria-label="O que os outros veem e os avisos">
            @for (c of chaves; track c.id) {
              <div class="linha">
                <div>
                  <h3 [id]="'aj-' + c.id">{{ c.nome }}</h3>
                  <p [id]="'aj-' + c.id + '-texto'">{{ c.texto }}</p>
                </div>
                <app-chave
                  [nome]="'aj-' + c.id"
                  [descricao]="'aj-' + c.id + '-texto'"
                  [ligada]="a[c.id]"
                  (mudou)="mudar(c.id, $event)"
                />
              </div>
            }
          </section>

          <nav class="grupo" aria-label="Mais sobre as mensagens">
            <a class="linha" routerLink="/portal-lider/avisos/preferencias">
              <app-icone nome="sino" [tamanho]="22" [espessura]="1.8" />
              <span>Avisos e e-mails do portal</span>
              <app-icone nome="seta-direita" [tamanho]="20" [espessura]="1.8" />
            </a>
            <a class="linha" routerLink="/portal-lider/mensagens/ajustes/bloqueadas">
              <app-icone nome="bloquear" [tamanho]="22" [espessura]="1.8" />
              <span>Pessoas bloqueadas</span>
              <app-icone nome="seta-direita" [tamanho]="20" [espessura]="1.8" />
            </a>
            <a class="linha" routerLink="/portal-lider/mensagens/ajustes/cuidados">
              <app-icone nome="cadeado" [tamanho]="22" [espessura]="1.8" />
              <span>Como cuidamos das suas mensagens</span>
              <app-icone nome="seta-direita" [tamanho]="20" [espessura]="1.8" />
            </a>
          </nav>

          <p class="m-nota">
            <app-icone nome="cadeado" [tamanho]="18" [espessura]="1.8" />
            As mensagens são só de vocês dois. A equipe da plataforma só lê o que alguém denunciar,
            e nenhuma empresa lê nada.
          </p>
        } @else {
          <app-abrindo-ou-erro abrindo="Abrindo os ajustes…" />
        }
      </div>
    </div>
  `,
  styleUrls: ['./mensagens-base.css', './tela-de-dentro.css', './ajustes-pagina.css'],
})
export class AjustesPagina {
  protected readonly mensagens = inject(MensagensDoPortal);
  protected readonly chaves = CHAVES;
  protected readonly ligadas = computed(() => this.mensagens.ajustes()?.ligadas === true);
  protected readonly mudandoTudo = signal(false);
  protected readonly falha = signal<string | null>(null);

  protected async ligar(ligadas: boolean): Promise<void> {
    if (this.mudandoTudo()) return;
    this.mudandoTudo.set(true);
    this.falha.set(
      await this.mensagens.salvarAjustes(ligadas ? { ligadas, aceitoAsRegras: true } : { ligadas }),
    );
    this.mudandoTudo.set(false);
    if (!this.falha())
      this.mensagens.anunciar(ligadas ? 'Mensagens ligadas.' : 'Mensagens desligadas.');
  }

  protected async mudar(chave: ChaveDosAjustes, valor: boolean): Promise<void> {
    this.falha.set(await this.mensagens.salvarAjustes({ [chave]: valor }));
  }
}
