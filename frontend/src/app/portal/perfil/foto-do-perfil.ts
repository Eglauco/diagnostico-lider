import {
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

import { problemaDe } from '../../api/diagnostico-api';
import { ContaPortal } from '../conta/conta-portal';
import { Icone } from '../icone';
import { Perfil, PerfilDoPortal } from './perfil-do-portal';
import { prepararFoto } from './preparar-foto';

/**
 * A foto de perfil: o mesmo quadrado do topo do portal, em tamanho grande (sem foto, a inicial no
 * degradê da marca). Escolher uma foto já envia: o navegador recorta o quadrado e reduz antes.
 */
@Component({
  selector: 'app-foto-do-perfil',
  imports: [Icone],
  template: `
    <section class="j-cartao" aria-labelledby="foto-titulo">
      <h2 id="foto-titulo" class="j-sobre">Foto de perfil</h2>
      <div class="identidade">
        <span class="avatar" [class.ocupado]="!!enviando()" aria-hidden="true">
          @if (previa() ?? perfil().foto?.grande; as endereco) {
            <img [src]="endereco" alt="" width="480" height="480" />
          } @else {
            <span class="inicial">{{ inicial() }}</span>
          }
        </span>
        <div class="quem">
          <p class="nome">{{ perfil().nome }}</p>
          <!-- Se não couber, o e-mail quebra antes do @ (e não na última letra). -->
          <p class="email">{{ partesDoEmail()[0] }}<wbr />{{ partesDoEmail()[1] }}</p>
        </div>
      </div>
      <input #arquivo type="file" accept="image/*" hidden (change)="escolheu(arquivo)" />
      <div class="j-acoes">
        <button
          #botaoFoto
          type="button"
          class="j-botao j-botao-verde"
          [attr.aria-disabled]="!!enviando()"
          [attr.aria-busy]="enviando() === 'foto'"
          (click)="escolher(arquivo)"
        >
          <app-icone nome="camera" [tamanho]="20" />{{
            enviando() === 'foto'
              ? 'Enviando a foto…'
              : perfil().foto
                ? 'Trocar a foto'
                : 'Escolher uma foto'
          }}
        </button>
        @if (perfil().foto) {
          <button
            type="button"
            class="j-botao j-botao-cinza"
            [attr.aria-disabled]="!!enviando()"
            [attr.aria-busy]="enviando() === 'tirar'"
            (click)="tirar()"
          >
            <app-icone nome="lixeira" [tamanho]="20" />{{
              enviando() === 'tirar' ? 'Tirando…' : 'Tirar a foto'
            }}
          </button>
        }
      </div>
      <p class="status" [class.ok]="!falhou()" [class.erro]="falhou()" role="status">
        {{ status() }}
      </p>
      <p class="j-quem">
        <app-icone nome="cadeado" [tamanho]="16" />
        @if (mentor()) {
          Ela aparece só para você, no topo do portal. Nas respostas e na comunidade fica a foto do
          seu cadastro de mentor: para mudar, fale com o Suporte.
        } @else {
          Ela aparece no topo do portal, no lugar da sua inicial, e na comunidade, para os líderes e
          mentores do portal e a equipe que cuida dela. Nenhuma empresa vê.
        }
      </p>
    </section>
  `,
  styleUrls: ['../jornada/jornada-base.css', './perfil.css'],
  styles: `
    .identidade {
      display: flex;
      align-items: center;
      gap: 16px;
      margin-top: 16px;
    }
    /* O avatar do topo (34 px, cantos de 8 px) em tamanho grande, na mesma proporção. */
    .avatar {
      position: relative;
      display: grid;
      place-items: center;
      flex: none;
      width: 96px;
      height: 96px;
      overflow: hidden;
      border-radius: 22px;
      background: linear-gradient(140deg, #2fcb6b 0%, #0b2a55 92%);
      color: #fff;
    }
    .avatar img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    .inicial {
      font: 800 44px/1 var(--pl-fonte-titulo);
    }
    .avatar.ocupado::after {
      content: '';
      position: absolute;
      inset: 0;
      background: rgba(17, 18, 20, 0.5);
      animation: pulsar 1.1s ease-in-out infinite alternate;
    }
    @keyframes pulsar {
      from {
        opacity: 0.35;
      }
      to {
        opacity: 0.8;
      }
    }
    .quem {
      min-width: 0;
    }
    .nome {
      margin: 0;
      font: 600 20px/1.2 var(--pl-fonte-titulo);
      overflow-wrap: anywhere;
    }
    .email {
      margin: 4px 0 0;
      color: var(--pl-texto-2);
      font-size: 14px;
      line-height: 1.4;
      overflow-wrap: anywhere;
    }
    [aria-disabled='true'] {
      opacity: 0.7;
      cursor: progress;
    }
    @media (min-width: 64rem) {
      .avatar {
        width: 120px;
        height: 120px;
        border-radius: 28px;
      }
      .inicial {
        font-size: 56px;
      }
      .nome {
        font-size: 24px;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .avatar.ocupado::after {
        animation: none;
      }
    }
  `,
})
export class FotoDoPerfil {
  protected readonly mentor = inject(ContaPortal).cadastroDeMentor;
  private readonly perfis = inject(PerfilDoPortal);
  private readonly botaoFoto = viewChild<ElementRef<HTMLButtonElement>>('botaoFoto');

  readonly perfil = input.required<Perfil>();
  readonly mudou = output<Perfil>();

  protected readonly enviando = signal<'foto' | 'tirar' | null>(null);
  /** A foto escolhida, já no aparelho: aparece na hora, antes de o envio terminar. */
  protected readonly previa = signal<string | null>(null);
  protected readonly status = signal('');
  protected readonly falhou = signal(false);
  protected readonly partesDoEmail = computed(() => {
    const email = this.perfil().email;
    const arroba = email.lastIndexOf('@');
    return arroba > 0 ? [email.slice(0, arroba), email.slice(arroba)] : [email, ''];
  });
  protected readonly inicial = computed(
    () => this.perfil().nome.trim().charAt(0).toLocaleUpperCase('pt-BR') || '?',
  );

  constructor() {
    inject(DestroyRef).onDestroy(() => this.soltarPrevia());
  }

  protected escolher(campo: HTMLInputElement): void {
    if (!this.enviando()) campo.click();
  }

  protected async escolheu(campo: HTMLInputElement): Promise<void> {
    const arquivo = campo.files?.[0];
    // Limpa o campo: escolher a mesma foto de novo também dispara.
    campo.value = '';
    if (!arquivo || this.enviando()) return;
    this.status.set('');
    this.falhou.set(false);
    this.enviando.set('foto');
    try {
      const foto = await prepararFoto(arquivo);
      this.soltarPrevia();
      this.previa.set(URL.createObjectURL(foto.tamanhos[480]));
      this.mudou.emit(await this.perfis.trocarFoto(foto));
      this.status.set('Foto salva. Ela já aparece no topo do portal e na comunidade.');
    } catch (e) {
      this.soltarPrevia();
      this.falhou.set(true);
      this.status.set(
        e instanceof Error
          ? e.message
          : (problemaDe(e).detail ?? 'Não deu para enviar a foto. Tente de novo.'),
      );
    } finally {
      this.enviando.set(null);
    }
  }

  protected async tirar(): Promise<void> {
    if (this.enviando()) return;
    this.status.set('');
    this.falhou.set(false);
    this.enviando.set('tirar');
    try {
      this.mudou.emit(await this.perfis.tirarFoto());
      this.soltarPrevia();
      this.status.set('Foto tirada. No portal e na comunidade volta a aparecer a sua inicial.');
      // O botão de tirar some: o foco vai para o de escolher uma foto.
      this.botaoFoto()?.nativeElement.focus();
    } catch (e) {
      this.falhou.set(true);
      this.status.set(problemaDe(e).detail ?? 'Não deu para tirar a foto. Tente de novo.');
    } finally {
      this.enviando.set(null);
    }
  }

  private soltarPrevia(): void {
    const atual = this.previa();
    if (atual) URL.revokeObjectURL(atual);
    this.previa.set(null);
  }
}
