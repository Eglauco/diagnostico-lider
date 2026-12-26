import { Component, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { Icone } from '../icone';

/**
 * "Como cuidamos das suas mensagens": quem lê e quando, o filtro automático, por quanto tempo cada coisa fica guardada e o
 * que muda quando alguém exclui a conta. Não promete criptografia de ponta a ponta: diz com clareza quem pode ler.
 */
@Component({
  selector: 'app-cuidados-pagina',
  imports: [RouterLink, Icone],
  template: `
    <header class="m-topo">
      <a
        class="m-icone"
        [routerLink]="volta"
        [attr.aria-label]="veioDaConversa ? 'Voltar' : 'Voltar para os ajustes'"
      >
        <app-icone nome="voltar" [tamanho]="24" [espessura]="1.8" />
      </a>
      <h2 id="cuidados-titulo">Como cuidamos das suas mensagens</h2>
    </header>
    <!-- Nada aqui dentro recebe foco: sem o tabindex, quem usa só o teclado não rola o texto. -->
    <div class="rolagem" role="region" aria-labelledby="cuidados-titulo" tabindex="0">
      <div class="miolo">
        <section>
          <h3>Quem lê</h3>
          <p>
            Vocês dois. A nossa equipe não lê as suas conversas. Se alguém denunciar, a equipe vê só
            as mensagens que a pessoa escolheu enviar na denúncia, e cada leitura fica registrada.
          </p>
          <p>
            Nenhuma empresa vê nada, nem a sua. Fora isso, só um juiz pode mandar entregar
            mensagens.
          </p>
        </section>
        <section>
          <h3>O que o sistema faz sozinho</h3>
          <p>
            Um filtro automático procura ofensas graves e, nas mensagens de quem você acabou de
            conhecer, links, pedidos de pix e convites para falar em outro lugar. Ele só avisa quem
            recebe: não pune ninguém e não mostra a conversa à equipe.
          </p>
          <p>
            Num pedido de conversa, não passam links, telefones, e-mails nem ofensas: primeiro a
            pessoa decide se quer conversar.
          </p>
        </section>
        <section>
          <h3>Por quanto tempo guardamos</h3>
          <dl>
            <div>
              <dt>As conversas</dt>
              <dd>Enquanto as duas contas existirem e ninguém apagar.</dd>
            </div>
            <div>
              <dt>Mensagens apagadas</dt>
              <dd>
                Somem na hora para os dois. Ficam 14 dias numa área restrita, só para o caso de uma
                denúncia.
              </dd>
            </div>
            <div>
              <dt>Mensagens de quem exclui a conta</dt>
              <dd>
                Somem na hora para os dois. Ficam 30 dias na área restrita, só para o caso de uma
                denúncia.
              </dd>
            </div>
            <div>
              <dt>O que foi denunciado</dt>
              <dd>Até 6 meses depois da decisão, ou até 3 anos nos casos graves.</dd>
            </div>
          </dl>
        </section>
        <section>
          <h3>O que você controla</h3>
          <ul>
            <li><b>Recusar</b> um pedido: a pessoa não fica sabendo.</li>
            <li><b>Silenciar</b> uma conversa: ela continua, sem avisos.</li>
            <li>
              <b>Arquivar</b> tira a conversa da lista. Ela volta quando chegar mensagem nova.
            </li>
            <li>
              <b>Bloquear</b>: vocês deixam de se falar e de se ver na comunidade. A equipe da
              comunidade fica sabendo do bloqueio; a pessoa, não.
            </li>
            <li><b>Denunciar</b>: a equipe analisa as mensagens que você marcar.</li>
            <li>
              <b>Desligar as mensagens</b>: ninguém escreve para você, e o que já foi conversado
              fica guardado.
            </li>
          </ul>
        </section>
        <section>
          <h3>O que não fazemos</h3>
          <p>
            O texto das suas mensagens não entra em relatórios, em anúncios nem em ferramentas de
            inteligência artificial.
          </p>
        </section>
      </div>
    </div>
  `,
  styleUrls: ['./mensagens-base.css', './tela-de-dentro.css'],
  styles: `
    .m-topo {
      padding-left: 10px;
    }
    .rolagem:focus-visible {
      outline: 2px solid #fff;
      outline-offset: -2px;
    }
    section + section {
      margin-top: 30px;
    }
    h3 {
      margin: 0 0 8px;
      font: 700 20px/1.25 var(--pl-fonte-titulo);
      letter-spacing: -0.01em;
    }
    p,
    dd,
    li {
      margin: 0;
      color: rgba(255, 255, 255, 0.78);
      font-size: 16px;
      line-height: 1.6;
      text-wrap: pretty;
    }
    p + p {
      margin-top: 10px;
    }
    dl {
      margin: 0;
    }
    dl > div {
      padding: 12px 0;
      border-top: 1px solid rgba(255, 255, 255, 0.1);
    }
    dl > div:last-child {
      border-bottom: 1px solid rgba(255, 255, 255, 0.1);
    }
    dt,
    li b {
      color: #fff;
      font-size: 16px;
      font-weight: 600;
    }
    ul {
      display: grid;
      gap: 8px;
      margin: 0;
      padding: 0 0 0 20px;
      list-style: disc;
    }
    li::marker {
      color: var(--pl-destaque);
    }
  `,
})
export class CuidadosPagina {
  private readonly router = inject(Router);
  private readonly antes =
    this.router.currentNavigation()?.previousNavigation?.finalUrl?.toString() ?? '';
  /** Veio de uma conversa (ou da primeira vez): volta para ela. */
  protected readonly veioDaConversa = /^\/portal-lider\/mensagens(?!\/ajustes)/.test(this.antes);
  protected readonly volta = this.router.parseUrl(
    this.veioDaConversa ? this.antes : '/portal-lider/mensagens/ajustes',
  );
}
