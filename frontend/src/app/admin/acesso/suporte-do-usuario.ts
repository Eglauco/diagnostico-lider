import {
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  type OnInit,
  signal,
} from '@angular/core';

import { falhaDe, falhaDoCampo } from '../../portal/comunidade/falhas-da-comunidade';
import { Icone } from '../../portal/icone';
import { prepararFoto } from '../../portal/perfil/preparar-foto';
import { preencher, primeiroNome } from '../suporte/contas-do-suporte';
import type { NaEquipe } from '../suporte/dados-do-suporte';
import { Interruptor } from '../suporte/interruptor';
import { Rosto } from '../suporte/rosto';
import { SuporteApi } from '../suporte/suporte-api';

const PADRAO = 'Não deu para salvar o Suporte. Confira a internet e tente de novo.';

/**
 * O Suporte dentro do cadastro de um usuário: se a pessoa atende e o que o líder vê dela (o nome, a foto e a primeira mensagem).
 * Quem salva é o formulário de fora, com {@link salvar}: uma pessoa, um cadastro.
 */
@Component({
  selector: 'app-suporte-do-usuario',
  imports: [Icone, Interruptor, Rosto],
  styleUrl: '../admin.css',
  styles: `
    section {
      padding: 6px 16px;
      border-radius: 18px;
      background: var(--color-nevoa-2);
      box-shadow: inset 0 0 0 1px rgb(210 221 216 / 0.7);
    }
    section.ligado {
      padding-bottom: 16px;
    }
    .saindo {
      padding-bottom: 12px;
      color: #7a4d00;
      font-size: 14px;
      line-height: 1.45;
    }
    .foto {
      display: flex;
      align-items: center;
      gap: 14px;
      padding: 8px 0 14px;
    }
    .botoes {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .botoes button {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      background: #fff;
    }
    .ajuda {
      margin-top: 6px;
      color: var(--color-abeto-2);
      font-size: 13.5px;
      line-height: 1.45;
    }
    .erro {
      margin-top: 6px;
      color: var(--color-travada);
      font-size: 14px;
      font-weight: 500;
    }
    .campo-rotulo {
      margin-top: 14px;
    }
    textarea.campo {
      display: block;
      min-height: 92px;
      padding: 13px 18px;
      font-size: 16px;
      line-height: 1.45;
      resize: vertical;
    }
    .de-sempre {
      min-height: 44px;
      color: var(--color-abeto);
      font-size: 14.5px;
      font-weight: 600;
      text-decoration: underline;
      text-decoration-color: var(--color-abeto-3);
      text-underline-offset: 4px;
    }
    .previa {
      margin-top: 12px;
    }
    .previa div {
      display: flex;
      align-items: flex-end;
      gap: 8px;
      margin-top: 8px;
    }
    .previa p {
      min-width: 0;
      padding: 10px 14px;
      border-radius: 18px 18px 18px 5px;
      background: #fff;
      box-shadow: inset 0 0 0 1px var(--color-linha);
      font-size: 15px;
      line-height: 1.45;
      overflow-wrap: anywhere;
      white-space: pre-wrap;
    }
  `,
  template: `
    <section [class.ligado]="atende()" aria-label="Suporte">
      <app-interruptor
        nome="Atende no Suporte"
        ajuda="Conversa ao vivo com os líderes, na aba Suporte do painel."
        [ligado]="atende()"
        [ocupado]="ocupado()"
        (mudou)="ligar($event)"
      />
      @if (atual()?.atende && !atende()) {
        <p class="saindo" role="status">
          Ao salvar, {{ atual()!.nome }} sai do atendimento. Quem espera uma resposta volta para a
          fila com prioridade, com a conversa guardada.
        </p>
      }
      @if (atende()) {
        <div class="foto">
          <app-rosto [nome]="nome() || 'Equipe'" [foto]="foto()" [lado]="68" [equipe]="true" />
          <div>
            <div class="botoes">
              <button type="button" class="chip" [disabled]="ocupado()" (click)="arquivo.click()">
                <app-icone nome="camera" [tamanho]="18" />{{
                  foto() ? 'Trocar a foto' : 'Escolher uma foto'
                }}
              </button>
              @if (foto()) {
                <button type="button" class="chip" [disabled]="ocupado()" (click)="tirarFoto()">
                  Tirar a foto
                </button>
              }
            </div>
            @if (erros().foto; as e) {
              <p class="erro" role="alert">{{ e }}</p>
            } @else {
              <p class="ajuda">O líder vê ao lado das mensagens. Sem foto, ficam as iniciais.</p>
            }
          </div>
          <input #arquivo type="file" accept="image/*" hidden (change)="escolheu(arquivo)" />
        </div>

        <label for="suporte-nome" class="campo-rotulo mt-0!">Nome que o líder vê</label>
        <input
          id="suporte-nome"
          class="campo"
          type="text"
          maxlength="40"
          autocomplete="off"
          autocapitalize="words"
          [value]="nome()"
          [attr.aria-invalid]="erros().nome ? true : null"
          [attr.aria-describedby]="erros().nome ? 'suporte-nome-erro' : null"
          (input)="escreveu('nome', $any($event.target).value)"
        />
        @if (erros().nome; as e) {
          <p id="suporte-nome-erro" class="erro" role="alert">{{ e }}</p>
        }

        <label for="suporte-saudacao" class="campo-rotulo">
          Primeira mensagem <span class="font-normal text-abeto-2">(opcional)</span>
        </label>
        <textarea
          id="suporte-saudacao"
          class="campo"
          rows="3"
          maxlength="400"
          autocapitalize="sentences"
          aria-describedby="suporte-saudacao-ajuda"
          [value]="saudacao()"
          [attr.aria-invalid]="erros().saudacao ? true : null"
          (input)="escreveu('saudacao', $any($event.target).value)"
        ></textarea>
        @if (erros().saudacao; as e) {
          <p class="erro" role="alert">{{ e }}</p>
        }
        <p id="suporte-saudacao-ajuda" class="ajuda">
          Sai sozinha quando a pessoa assume uma conversa. {{ '{nome}' }} vira o nome do líder, e
          {{ '{atendente}' }}, o nome de quem atende.
        </p>
        @if (previa(); as t) {
          <div class="previa">
            <p class="sr-only">Como o líder lê:</p>
            <div>
              <app-rosto [nome]="nome() || 'Equipe'" [foto]="foto()" [lado]="30" [equipe]="true" />
              <p>{{ t }}</p>
            </div>
          </div>
        } @else {
          <button type="button" class="de-sempre" (click)="usarADeSempre()">
            Usar a mensagem de sempre
          </button>
        }
      }
    </section>
  `,
})
export class SuporteDoUsuario implements OnInit {
  private readonly api = inject(SuporteApi);

  /** Como a pessoa está no Suporte (nula: um usuário novo). */
  readonly atual = input.required<NaEquipe | null>();
  /** O nome no cadastro, enquanto é escrito: o primeiro nome vira o nome que o líder vê. */
  readonly nomeNoCadastro = input('');
  readonly ocupado = input(false);

  /** O que a pessoa mudou aqui (nulo: não mexeu, e a tela mostra o que está salvo). */
  private readonly atendeEscolhido = signal<boolean | null>(null);
  protected readonly atende = computed(
    () => this.atendeEscolhido() ?? this.atual()?.atende ?? false,
  );
  private readonly nomeEscrito = signal<string | null>(null);
  protected readonly nome = computed(
    () => this.nomeEscrito() ?? this.atual()?.nome ?? primeiroNome(this.nomeNoCadastro()),
  );
  private readonly saudacaoEscrita = signal<string | null>(null);
  protected readonly saudacao = computed(
    () => this.saudacaoEscrita() ?? this.atual()?.saudacao ?? '',
  );
  /** A foto escolhida agora, ainda só no navegador; "tirar" apaga a que está no ar. */
  private readonly fotoNova = signal<{ endereco: string; arquivo: Blob } | 'tirar' | null>(null);
  protected readonly foto = computed(() => {
    const nova = this.fotoNova();
    if (nova === 'tirar') return null;
    return nova?.endereco ?? this.atual()?.foto ?? null;
  });
  protected readonly erros = signal<{ nome?: string; saudacao?: string; foto?: string }>({});
  protected readonly previa = computed(() =>
    preencher(this.saudacao(), {
      lider: 'Beatriz',
      atendente: this.nome().trim() || '…',
      protocolo: '',
    }),
  );

  constructor() {
    inject(DestroyRef).onDestroy(() => this.soltarAFoto());
  }

  ngOnInit(): void {
    // Um usuário novo começa com a mensagem de sempre, que é do servidor.
    if (!this.atual()) void this.usarADeSempre();
  }

  protected async usarADeSempre(): Promise<void> {
    try {
      const { saudacao } = await this.api.modeloDaEquipe();
      if (!this.saudacao()) this.saudacaoEscrita.set(saudacao);
    } catch {
      // Sem ela, o campo fica vazio e a pessoa escreve a sua.
    }
  }

  protected ligar(sim: boolean): void {
    this.atendeEscolhido.set(sim);
    this.erros.set({});
  }

  protected escreveu(campo: 'nome' | 'saudacao', texto: string): void {
    if (campo === 'nome') this.nomeEscrito.set(texto);
    else this.saudacaoEscrita.set(texto);
    this.erros.update(({ [campo]: _, ...resto }) => resto);
  }

  protected async escolheu(campo: HTMLInputElement): Promise<void> {
    const arquivo = campo.files?.[0];
    campo.value = '';
    if (!arquivo) return;
    try {
      const pronta = (await prepararFoto(arquivo)).tamanhos[480];
      this.soltarAFoto();
      this.fotoNova.set({ endereco: URL.createObjectURL(pronta), arquivo: pronta });
      this.erros.update(({ foto: _, ...resto }) => resto);
    } catch (e) {
      const frase = e instanceof Error ? e.message : 'Não conseguimos abrir essa foto.';
      this.erros.update((antes) => ({ ...antes, foto: frase }));
    }
  }

  protected tirarFoto(): void {
    this.soltarAFoto();
    this.fotoNova.set(this.atual()?.foto ? 'tirar' : null);
  }

  /** Confere antes de o formulário sair. Falso: o campo que falta já está marcado e com o cursor. */
  confere(): boolean {
    if (!this.atende() || this.nome().trim()) return true;
    this.erros.set({ nome: 'Escreva o nome que o líder vê.' });
    setTimeout(() => document.getElementById('suporte-nome')?.focus());
    return false;
  }

  /** Grava o que mudou e conta como a equipe ficou a cada passo (os dados e a foto vão separados). Numa falha, a frase vai na exceção. */
  async salvar(usuario: number, ficou: (equipe: NaEquipe[]) => void): Promise<void> {
    try {
      const mudanca = this.mudanca();
      if (Object.keys(mudanca).length) ficou(await this.api.salvarNaEquipe(usuario, mudanca));
      const foto = this.fotoNova();
      // Tirar a foto vale mesmo para quem deixa de atender: ela sai do armazenamento.
      if (foto === 'tirar' || (foto && this.atende())) {
        ficou(
          foto === 'tirar'
            ? await this.api.tirarFotoDaEquipe(usuario)
            : await this.api.fotoDaEquipe(usuario, foto.arquivo),
        );
        this.soltarAFoto();
      }
    } catch (e) {
      const nome = falhaDoCampo(e, 'nome');
      const saudacao = falhaDoCampo(e, 'saudacao');
      const foto = falhaDoCampo(e, 'foto');
      this.erros.set({
        ...(nome && { nome }),
        ...(saudacao && { saudacao }),
        ...(foto && { foto }),
      });
      throw new Error(nome ?? saudacao ?? foto ?? falhaDe(e, PADRAO));
    }
  }

  /** Só o que esta pessoa mudou: o que outra mudou com a janela aberta fica como está. */
  private mudanca(): { atende?: boolean; nome?: string; saudacao?: string } {
    const antes = this.atual();
    const atende = this.atende();
    const nome = this.nome().trim();
    const saudacao = this.saudacao().trim();
    return {
      ...(atende !== (antes?.atende ?? false) && { atende }),
      ...(atende && nome !== antes?.nome && { nome }),
      ...(atende && (!antes || saudacao !== (antes.saudacao ?? '')) && { saudacao }),
    };
  }

  private soltarAFoto(): void {
    const foto = this.fotoNova();
    if (foto && foto !== 'tirar') URL.revokeObjectURL(foto.endereco);
    this.fotoNova.set(null);
  }
}
