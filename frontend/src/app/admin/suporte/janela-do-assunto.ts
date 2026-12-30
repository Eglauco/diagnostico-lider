import {
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';

import { IconeDoAssunto, NOMES_DOS_ICONES } from '../../compartilhado/assuntos-do-suporte';
import { Icone } from '../../portal/icone';
import type { Assunto } from './dados-do-suporte';
import { DesenhoDoAssunto } from './icone-do-assunto';
import { Interruptor } from './interruptor';
import { JanelaDaCentral } from './janela-da-central';
import { mudouDesdeQueAbriu } from './mudou-desde-que-abriu';
import { OsAjustes } from './os-ajustes';

interface DicaNaTela {
  id: number;
  pergunta: string;
  resposta: string;
  link: string;
  linkTexto: string;
}

/** Para onde o botão de uma dica pode levar: páginas que existem no portal e no app. */
const DESTINOS = [
  { link: '/portal-lider', nome: 'Início', botao: 'Ir para o Início' },
  { link: '/portal-lider/meu-perfil', nome: 'Meu perfil', botao: 'Abrir Meu perfil' },
  { link: '/portal-lider/minha-jornada', nome: 'Minha jornada', botao: 'Ver a minha jornada' },
  {
    link: '/portal-lider/minha-jornada/certificados',
    nome: 'Certificados',
    botao: 'Ver os meus certificados',
  },
  {
    link: '/portal-lider/minha-jornada/avaliacoes',
    nome: 'Avaliações',
    botao: 'Ver as minhas avaliações',
  },
  {
    link: '/portal-lider/minhas-perguntas',
    nome: 'Minhas perguntas',
    botao: 'Ver Minhas perguntas',
  },
  { link: '/portal-lider/ranking', nome: 'Ranking', botao: 'Ver os meus pontos' },
  { link: '/portal-lider/meu-plano', nome: 'Meu plano', botao: 'Abrir Meu plano' },
  { link: '/portal-lider/loja', nome: 'Loja', botao: 'Abrir a Loja' },
  { link: '/portal-lider/loja/pedidos', nome: 'Pedidos da Loja', botao: 'Ver os meus pedidos' },
  { link: '/portal-lider/comunidade', nome: 'Comunidade', botao: 'Ir para a Comunidade' },
  {
    link: '/portal-lider/mensagens/ajustes',
    nome: 'Ajustes das Mensagens',
    botao: 'Abrir os ajustes',
  },
  {
    link: '/portal-lider/avisos/preferencias',
    nome: 'Avisos e e-mails',
    botao: 'Escolher os avisos',
  },
];
/** O mesmo limite do servidor (PainelDosAjustes.java). */
const DICAS = 3;
let proxima = 0;

/** Um assunto: o nome e o desenho que o líder vê, se está no ar, e até três dicas que aparecem antes da conversa. */
@Component({
  selector: 'app-janela-do-assunto',
  imports: [DesenhoDoAssunto, Icone, Interruptor, JanelaDaCentral],
  styleUrls: ['./suporte.css', './formulario-da-central.css'],
  styles: `
    .icones {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 8px;
    }
    .icone {
      position: relative;
      display: grid;
      min-height: 72px;
      place-content: center;
      justify-items: center;
      gap: 5px;
      border-radius: 16px;
      box-shadow: inset 0 0 0 1px var(--color-linha);
      cursor: pointer;
      font-size: 13px;
      font-weight: 550;
    }
    .icone:hover {
      box-shadow: inset 0 0 0 1px var(--color-abeto-3);
    }
    .icone:has(:checked) {
      background: var(--color-nevoa-2);
      box-shadow: inset 0 0 0 2px var(--color-abeto);
    }
    .icone:has(:focus-visible) {
      outline: 2px solid var(--color-abeto);
      outline-offset: 2px;
    }
    .icone input {
      position: absolute;
      inset: 0;
      cursor: pointer;
      opacity: 0;
    }
    .sobre-o-desenho {
      margin-top: 8px;
      color: var(--color-abeto-2);
      font-size: 13.5px;
      line-height: 1.4;
    }
    .grupo {
      margin-top: 20px;
    }
    .dica {
      display: grid;
      gap: 8px;
      margin-top: 10px;
      padding: 14px;
      border-radius: 18px;
      background: var(--color-nevoa-2);
    }
    .dica-topo {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 14.5px;
      font-weight: 650;
    }
    .dica textarea {
      min-height: 84px;
    }
    .dica .falha {
      margin: 0;
    }
    .par {
      display: grid;
      gap: 8px;
    }
    @media (width >= 40rem) {
      .icone {
        min-height: 52px;
        grid-auto-flow: column;
        align-items: center;
        gap: 9px;
        font-size: 14px;
      }
      .par {
        grid-template-columns: 1fr 1fr;
      }
    }
  `,
  template: `
    <app-janela-da-central
      larga
      [titulo]="assunto() ? 'Mudar o assunto' : 'Novo assunto'"
      [ocupada]="!!a.gravando()"
      [porSalvar]="porSalvar()"
      (fechou)="fechou.emit()"
    >
      <label class="nome-do-campo" for="nome-do-assunto">Nome</label>
      <input
        id="nome-do-assunto"
        class="linha"
        maxlength="40"
        autocapitalize="sentences"
        placeholder="Aulas e vídeos"
        [value]="nome()"
        [attr.aria-invalid]="falha('nome') ? true : null"
        (input)="a.semFalha(); nome.set($any($event.target).value)"
      />
      @if (falha('nome'); as e) {
        <p class="falha" role="alert">{{ e }}</p>
      }

      <fieldset class="grupo">
        <legend>Desenho</legend>
        <div class="icones">
          @for (i of icones; track i.id) {
            <label class="icone">
              <input
                type="radio"
                name="icone-do-assunto"
                [checked]="icone() === i.id"
                (change)="icone.set(i.id)"
              />
              <app-icone-do-assunto [icone]="i.id" [tamanho]="24" />
              {{ i.nome }}
            </label>
          }
        </div>
        @if (icone() === 'plano') {
          <p class="sobre-o-desenho">
            Com este desenho, o assunto só aparece para o líder quando os conteúdos exclusivos estão
            ligados.
          </p>
        }
      </fieldset>

      <p class="nome-do-campo">
        Dicas <small>Até {{ maximo }}. O líder vê antes de escrever.</small>
      </p>
      @for (d of dicas(); track d.id; let i = $index) {
        <div class="dica" role="group" [attr.aria-label]="'Dica ' + (i + 1)">
          <div class="dica-topo">
            Dica {{ i + 1 }}
            <button
              type="button"
              class="botao-icone"
              [attr.aria-label]="'Tirar a dica ' + (i + 1)"
              (click)="tirarDica(i)"
            >
              <app-icone nome="lixeira" [tamanho]="19" />
            </button>
          </div>
          <input
            class="linha"
            maxlength="90"
            autocapitalize="sentences"
            placeholder="O vídeo trava ou não abre"
            [attr.aria-label]="'O que o líder perguntaria, dica ' + (i + 1)"
            [value]="d.pergunta"
            [attr.aria-invalid]="falha('dica' + i + '.pergunta') ? true : null"
            (input)="mudar(i, { pergunta: $any($event.target).value })"
          />
          @if (falha('dica' + i + '.pergunta'); as e) {
            <p class="falha" role="alert">{{ e }}</p>
          }
          <textarea
            rows="3"
            maxlength="600"
            autocapitalize="sentences"
            placeholder="A resposta, em poucas frases."
            [attr.aria-label]="'A resposta, dica ' + (i + 1)"
            [value]="d.resposta"
            [attr.aria-invalid]="falha('dica' + i + '.resposta') ? true : null"
            (input)="mudar(i, { resposta: $any($event.target).value })"
          ></textarea>
          @if (falha('dica' + i + '.resposta'); as e) {
            <p class="falha" role="alert">{{ e }}</p>
          }
          <div class="par">
            <select
              #destino
              class="linha"
              [attr.aria-label]="'O botão leva para, dica ' + (i + 1)"
              (change)="levar(i, destino.value)"
            >
              <option value="" [selected]="!d.link">Sem botão</option>
              @for (l of destinosDe(d); track l.link) {
                <option [value]="l.link" [selected]="d.link === l.link">
                  Leva para {{ l.nome }}
                </option>
              }
            </select>
            @if (d.link) {
              <input
                class="linha"
                maxlength="40"
                autocapitalize="sentences"
                placeholder="Nome do botão"
                [attr.aria-label]="'Nome do botão, dica ' + (i + 1)"
                [value]="d.linkTexto"
                [attr.aria-invalid]="falha('dica' + i + '.linkTexto') ? true : null"
                (input)="mudar(i, { linkTexto: $any($event.target).value })"
              />
            }
          </div>
          @if (falha('dica' + i + '.link') ?? falha('dica' + i + '.linkTexto'); as e) {
            <p class="falha" role="alert">{{ e }}</p>
          }
        </div>
      }
      @if (dicas().length < maximo) {
        <button type="button" class="botao-mesa mt-3" (click)="maisUma()">
          <app-icone nome="mais" [tamanho]="18" />
          {{ dicas().length ? 'Mais uma dica' : 'Escrever uma dica' }}
        </button>
      }

      <div class="grupo">
        <app-interruptor
          nome="No ar"
          ajuda="Fora do ar, o líder não vê mais este assunto. Os atendimentos que já o usaram continuam com ele."
          [ligado]="ativo()"
          (mudou)="ativo.set($event)"
        />
      </div>
      @if (falhaGeral(); as e) {
        <p class="falha" role="alert">{{ e }}</p>
      }

      <div pe class="botoes lado-a-lado">
        @if (excluindo()) {
          <button
            type="button"
            class="botao-mesa perigo grande"
            [disabled]="!!a.gravando()"
            (click)="excluir()"
          >
            {{ a.gravando() ? 'Excluindo…' : 'Excluir assunto' }}
          </button>
          <button type="button" class="botao-mesa grande" (click)="excluindo.set(false)">
            Não excluir
          </button>
          <p class="confirma" role="status">
            O assunto e as dicas somem. Os atendimentos antigos guardam o nome dele.
          </p>
        } @else {
          <button
            type="button"
            class="botao-mesa forte grande"
            [disabled]="!!a.gravando()"
            (click)="salvar()"
          >
            {{ a.gravando() ? 'Salvando…' : 'Salvar assunto' }}
          </button>
          @if (assunto()) {
            <button type="button" class="botao-mesa perigo grande" (click)="excluindo.set(true)">
              Excluir…
            </button>
          }
        }
      </div>
    </app-janela-da-central>
  `,
})
export class JanelaDoAssunto {
  protected readonly a = inject(OsAjustes);
  private readonly janela = viewChild.required(JanelaDaCentral);

  /** Nulo: um assunto novo. */
  readonly assunto = input.required<Assunto | null>();
  readonly fechou = output();

  protected readonly maximo = DICAS;
  protected readonly icones = Object.entries(NOMES_DOS_ICONES).map(([id, nome]) => ({
    id: id as IconeDoAssunto,
    nome,
  }));
  protected readonly nome = linkedSignal(() => this.assunto()?.nome ?? '');
  protected readonly icone = linkedSignal<IconeDoAssunto>(() => this.assunto()?.icone ?? 'outro');
  protected readonly ativo = linkedSignal(() => this.assunto()?.ativo ?? true);
  protected readonly dicas = linkedSignal<DicaNaTela[]>(() =>
    (this.assunto()?.dicas ?? []).map((d) => ({
      id: proxima++,
      pergunta: d.pergunta,
      resposta: d.resposta,
      link: d.link ?? '',
      linkTexto: d.linkTexto ?? '',
    })),
  );
  protected readonly excluindo = signal(false);
  private readonly escrito = computed(() => ({
    nome: this.nome(),
    icone: this.icone(),
    ativo: this.ativo(),
    dicas: this.dicas().map((d) => ({
      pergunta: d.pergunta,
      resposta: d.resposta,
      link: d.link || null,
      linkTexto: d.linkTexto.trim() || null,
    })),
  }));
  protected readonly porSalvar = mudouDesdeQueAbriu(this.escrito);
  /** O que deu errado sem ser num campo desta janela. */
  protected readonly falhaGeral = computed(() => {
    const campos = ['nome'];
    for (let i = 0; i < DICAS; i++) {
      for (const c of ['pergunta', 'resposta', 'link', 'linkTexto']) campos.push(`dica${i}.${c}`);
    }
    return campos.some((c) => this.falha(c)) ? null : this.a.falha('assunto');
  });

  protected falha(campo: string): string | null {
    return this.a.falha('assunto', campo);
  }

  /** Os destinos de sempre e, se a dica leva a outra página, ela também. */
  protected destinosDe(d: DicaNaTela): { link: string; nome: string }[] {
    if (!d.link || DESTINOS.some((x) => x.link === d.link)) return DESTINOS;
    return [...DESTINOS, { link: d.link, nome: d.link }];
  }

  protected levar(i: number, link: string): void {
    const antes = this.dicas()[i];
    const sugeridos = new Set(['', ...DESTINOS.map((x) => x.botao)]);
    const botao = DESTINOS.find((x) => x.link === link)?.botao ?? '';
    // O nome que a pessoa escreveu fica; o sugerido acompanha o destino.
    this.mudar(i, {
      link,
      linkTexto: !link ? '' : sugeridos.has(antes.linkTexto) ? botao : antes.linkTexto,
    });
  }

  protected mudar(i: number, mudanca: Partial<DicaNaTela>): void {
    this.a.semFalha();
    this.dicas.update((dicas) => dicas.map((d, j) => (j === i ? { ...d, ...mudanca } : d)));
  }

  protected maisUma(): void {
    this.dicas.update((d) => [
      ...d,
      { id: proxima++, pergunta: '', resposta: '', link: '', linkTexto: '' },
    ]);
  }

  protected tirarDica(i: number): void {
    // As falhas vêm pelo número da dica: ao tirar uma, elas ficariam na dica errada.
    this.a.semFalha();
    this.dicas.update((dicas) => dicas.filter((_, j) => j !== i));
  }

  protected async salvar(): Promise<void> {
    const assunto = this.escrito();
    const id = this.assunto()?.id ?? null;
    if (await this.a.gravar('assunto', (api) => api.salvarAssunto(id, assunto))) {
      this.janela().fechar();
    } else {
      this.janela().mostrarAFalha();
    }
  }

  protected async excluir(): Promise<void> {
    const id = this.assunto()!.id;
    if (await this.a.gravar('assunto', (api) => api.tirarAssunto(id))) this.janela().fechar();
    else this.excluindo.set(false);
  }
}
