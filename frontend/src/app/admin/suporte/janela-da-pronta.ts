import {
  Component,
  computed,
  ElementRef,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';

import { SessaoPainel } from '../acesso/sessao';
import { preencher, primeiroNome } from './contas-do-suporte';
import type { Pronta } from './dados-do-suporte';
import { JanelaDaCentral } from './janela-da-central';
import { mudouDesdeQueAbriu } from './mudou-desde-que-abriu';
import { OsAjustes } from './os-ajustes';

const PECAS = [
  { chave: '{nome}', nome: 'Nome do líder' },
  { chave: '{atendente}', nome: 'Nome de quem atende' },
  { chave: '{protocolo}', nome: 'Protocolo' },
];

/** Uma resposta pronta: o atalho, o nome na lista e o texto, com a prévia de como o líder lê. */
@Component({
  selector: 'app-janela-da-pronta',
  imports: [JanelaDaCentral],
  styleUrls: ['./suporte.css', './formulario-da-central.css'],
  styles: `
    .com-barra {
      position: relative;
    }
    .com-barra::before {
      content: '/';
      position: absolute;
      top: 12px;
      left: 15px;
      color: var(--color-abeto-2);
      font-size: 16px;
      line-height: 1.45;
    }
    .com-barra input.linha {
      padding-left: 25px;
    }
    .pecas {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-top: 8px;
    }
    .previa {
      margin-top: 18px;
      padding: 16px;
      border-radius: 18px;
      background: var(--color-nevoa-2);
    }
    .previa small {
      color: var(--color-abeto-2);
      font-size: 13.5px;
    }
    .previa p {
      width: fit-content;
      max-width: 34rem;
      margin-top: 8px;
      padding: 10px 14px;
      border-radius: 18px 18px 18px 5px;
      background: #fff;
      box-shadow: inset 0 0 0 1px var(--color-linha);
      font-size: 15.5px;
      line-height: 1.45;
      overflow-wrap: anywhere;
      white-space: pre-wrap;
    }
  `,
  template: `
    <app-janela-da-central
      larga
      [titulo]="pronta() ? 'Mudar a resposta' : 'Nova resposta pronta'"
      [ocupada]="!!a.gravando()"
      [porSalvar]="porSalvar()"
      (fechou)="fechou.emit()"
    >
      <label class="nome-do-campo" for="titulo-da-pronta">Nome na lista</label>
      <input
        id="titulo-da-pronta"
        class="linha"
        maxlength="60"
        autocapitalize="sentences"
        placeholder="Pedir um print"
        [value]="titulo()"
        [attr.aria-invalid]="falha('titulo') ? true : null"
        (input)="a.semFalha(); titulo.set($any($event.target).value)"
      />
      @if (falha('titulo'); as e) {
        <p class="falha" role="alert">{{ e }}</p>
      }
      <label class="nome-do-campo" for="atalho-da-pronta">Atalho</label>
      <div class="com-barra">
        <input
          id="atalho-da-pronta"
          class="linha"
          maxlength="30"
          autocapitalize="none"
          autocomplete="off"
          spellcheck="false"
          placeholder="print"
          [value]="atalho()"
          [attr.aria-invalid]="falha('atalho') ? true : null"
          (input)="a.semFalha(); atalho.set($any($event.target).value)"
        />
      </div>
      @if (falha('atalho'); as e) {
        <p class="falha" role="alert">{{ e }}</p>
      }
      <label class="nome-do-campo" for="texto-da-pronta">Texto</label>
      <textarea
        #campo
        id="texto-da-pronta"
        rows="5"
        maxlength="1500"
        autocapitalize="sentences"
        [value]="texto()"
        [attr.aria-invalid]="falha('texto') ? true : null"
        (input)="a.semFalha(); texto.set($any($event.target).value)"
      ></textarea>
      <div class="pecas" role="group" aria-label="Pôr no texto">
        @for (p of pecas; track p.chave) {
          <button type="button" class="botao-mesa" (click)="por(p.chave)">+ {{ p.nome }}</button>
        }
      </div>
      @if (falha('texto'); as e) {
        <p class="falha" role="alert">{{ e }}</p>
      }
      @if (previa(); as t) {
        <div class="previa">
          <small>Como o líder lê</small>
          <p>{{ t }}</p>
        </div>
      }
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
            {{ a.gravando() ? 'Excluindo…' : 'Excluir resposta' }}
          </button>
          <button type="button" class="botao-mesa grande" (click)="excluindo.set(false)">
            Não excluir
          </button>
          <p class="confirma" role="status">Ela some da lista de toda a equipe.</p>
        } @else {
          <button
            type="button"
            class="botao-mesa forte grande"
            [disabled]="!!a.gravando()"
            (click)="salvar()"
          >
            {{ a.gravando() ? 'Salvando…' : 'Salvar resposta' }}
          </button>
          @if (pronta()) {
            <button type="button" class="botao-mesa perigo grande" (click)="excluindo.set(true)">
              Excluir…
            </button>
          }
        }
      </div>
    </app-janela-da-central>
  `,
})
export class JanelaDaPronta {
  protected readonly a = inject(OsAjustes);
  private readonly sessao = inject(SessaoPainel);
  private readonly janela = viewChild.required(JanelaDaCentral);
  private readonly campo = viewChild.required<ElementRef<HTMLTextAreaElement>>('campo');

  /** Nula: uma resposta nova. */
  readonly pronta = input.required<Pronta | null>();
  readonly fechou = output();

  protected readonly pecas = PECAS;
  protected readonly atalho = linkedSignal(() => this.pronta()?.atalho ?? '');
  protected readonly titulo = linkedSignal(() => this.pronta()?.titulo ?? '');
  protected readonly texto = linkedSignal(() => this.pronta()?.texto ?? '');
  protected readonly excluindo = signal(false);
  private readonly escrito = computed(() => ({
    atalho: this.atalho(),
    titulo: this.titulo(),
    texto: this.texto(),
  }));
  protected readonly porSalvar = mudouDesdeQueAbriu(this.escrito);
  protected readonly previa = computed(() =>
    preencher(this.texto(), {
      lider: 'Beatriz',
      atendente: primeiroNome(this.sessao.usuario()?.nome ?? 'Ana'),
      protocolo: `${new Date().getFullYear()}-000123`,
    }),
  );
  /** O que deu errado sem ser num campo desta janela. */
  protected readonly falhaGeral = computed(() =>
    ['atalho', 'titulo', 'texto'].some((c) => this.falha(c)) ? null : this.a.falha('pronta'),
  );

  protected falha(campo: string): string | null {
    return this.a.falha('pronta', campo);
  }

  /** Põe a peça onde o cursor está. */
  protected por(peca: string): void {
    const campo = this.campo().nativeElement;
    campo.setRangeText(peca, campo.selectionStart, campo.selectionEnd, 'end');
    this.a.semFalha();
    this.texto.set(campo.value);
    campo.focus();
  }

  protected async salvar(): Promise<void> {
    const pronta = this.escrito();
    const id = this.pronta()?.id ?? null;
    if (await this.a.gravar('pronta', (api) => api.salvarPronta(id, pronta))) {
      this.janela().fechar();
    } else {
      this.janela().mostrarAFalha();
    }
  }

  protected async excluir(): Promise<void> {
    const id = this.pronta()!.id;
    if (await this.a.gravar('pronta', (api) => api.tirarPronta(id))) this.janela().fechar();
    else this.excluindo.set(false);
  }
}
