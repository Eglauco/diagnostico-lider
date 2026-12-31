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
import { BotaoDeCopiar } from '../../compartilhado/botao-de-copiar';
import {
  CENTRALIZADO,
  comPrevia,
  Enquadramento,
  fecharFoto,
  Foto,
  FotoAberta,
  fotoPara,
  lerFoto,
  recortarFoto,
} from '../recorte/recortar-foto';
import { RecorteDaFoto } from '../recorte/recorte-da-foto';
import { ConteudoDetalhe, ConteudosApi, Imagem, urlDaImagem } from './conteudos-api';
import {
  IMAGENS_DO_CONTEUDO,
  LugarDaImagem,
  lugarDoTamanho,
  MedidaDaImagem,
  medidaDe,
  tamanhoEmPixels,
  textoParaODesigner,
} from './imagens-do-conteudo';
import { ModoDaPrevia, PreviaDaImagem } from './previa-da-imagem';

const ACEITA = 'image/jpeg,image/png,image/webp,image/avif';

const MODOS: { id: ModoDaPrevia; nome: string }[] = [
  { id: 'tela', nome: 'Como aparece' },
  { id: 'area', nome: 'Área segura' },
  { id: 'limpa', nome: 'Só a imagem' },
];

/** O recorte que o arquivo pede quando chega em outra proporção. */
interface ACortar {
  medida: MedidaDaImagem;
  foto: FotoAberta;
}

/**
 * As imagens do conteúdo: uma para cada lugar do portal e do app, no tamanho exato dele. A equipe envia uma por vez ou as quatro juntas (cada
 * arquivo vai para o seu lugar pela proporção), vê como cada uma fica com o nome e os botões por cima, e copia as medidas para o designer. Um
 * arquivo em outra proporção abre o recorte. Enquanto falta uma, o portal corta a do cartão, e a prévia mostra esse corte.
 */
@Component({
  selector: 'app-conteudo-imagens',
  imports: [BotaoDeCopiar, PreviaDaImagem, RecorteDaFoto],
  styleUrls: ['../admin.css', './conteudos.css'],
  template: `
    @let c = conteudo();
    <section
      class="bloco"
      aria-labelledby="titulo-imagens"
      [class.solte]="arrastando()"
      (dragover)="passou($event)"
      (dragleave)="saiu($event)"
      (drop)="soltou($event)"
    >
      <h2 id="titulo-imagens" class="bloco-titulo" tabindex="-1">Imagens</h2>
      <p class="ajuda mt-1">
        Cada lugar tem a sua, no tamanho exato dele. Sem texto nem logotipo: o nome, os selos e os
        botões entram por cima.
      </p>
      <div class="mt-4 flex flex-wrap items-center gap-2">
        <label class="botao-pequeno cursor-pointer" [class.opacity-50]="ocupado()">
          <input
            type="file"
            multiple
            class="sr-only"
            [accept]="aceita"
            [disabled]="ocupado()"
            (change)="escolheuVarias($event)"
          />
          <svg
            width="17"
            height="17"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2.2"
            aria-hidden="true"
          >
            <path
              d="M12 16V5m0 0L7.5 9.5M12 5l4.5 4.5M5 19.5h14"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
          Enviar as quatro juntas
        </label>
        <app-botao-de-copiar
          rotulo="Copiar as medidas para o designer"
          feito="Medidas copiadas"
          classe="min-h-12! px-4! text-[14.5px]!"
          [texto]="medidasEmTexto"
        />
      </div>

      @if (recusados().length) {
        <div
          class="mt-4 rounded-2xl bg-[#FBF0DC] px-4 py-3 text-[14px] text-[#6b4300]"
          role="alert"
        >
          <p class="font-semibold text-[#855300]">
            {{ recusados().length === 1 ? 'Esta não entrou:' : 'Estas não entraram:' }}
          </p>
          <ul class="mt-1 space-y-1">
            @for (r of recusados(); track $index) {
              <li class="break-words">
                <b>{{ r.arquivo }}</b>: {{ r.motivo }}
              </li>
            }
          </ul>
        </div>
      }

      <fieldset class="modos">
        <legend class="sr-only">O que as prévias mostram</legend>
        @for (o of modos; track o.id) {
          <label class="modo">
            <input
              type="radio"
              name="modo-da-previa"
              class="sr-only"
              [checked]="modo() === o.id"
              (change)="modo.set(o.id)"
            />
            {{ o.nome }}
          </label>
        }
      </fieldset>
      @if (modo() === 'area') {
        <ul class="legenda">
          <li><span class="cor rosto"></span>O rosto fica aqui</li>
          <li><span class="cor atras"></span>Atrás do nome, dos selos e dos botões</li>
          <li><span class="cor corte"></span>Pode ser cortado em alguma tela</li>
        </ul>
      }

      <ul class="lugares">
        @for (m of medidas; track m.lugar) {
          @let imagem = c.imagens[m.lugar];
          <li class="lugar" [class.em-pe]="m.altura > m.largura">
            <app-previa-da-imagem
              class="previa"
              [medida]="m"
              [url]="urlDe(m)"
              [posicao]="posicaoDe(m)"
              [nome]="nomeCurto()"
              [tema]="c.temas.slice(0, 2).join(' • ')"
              [modo]="modo()"
            />
            <div class="min-w-0">
              <h3 class="text-[17px] leading-tight font-bold">{{ m.nome }}</h3>
              <p class="mt-1 text-[15px] font-semibold tabular-nums">{{ tamanho(m) }}</p>
              <p class="mt-1 text-[14px] leading-snug text-abeto-2">{{ m.onde }}</p>
              @if (!imagem) {
                <p class="situacao falta">
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2.2"
                    aria-hidden="true"
                  >
                    <path
                      d="M12 4.5l8.5 15h-17zM12 10v4.2M12 16.9v.1"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                    />
                  </svg>
                  {{
                    m.lugar === 'cartao'
                      ? 'Falta. Sem ela, o conteúdo não pode ser publicado.'
                      : c.imagens.cartao
                        ? 'Falta. Até ela chegar, aparece um corte do cartão.'
                        : 'Falta.'
                  }}
                </p>
              } @else if (imagem.largura < m.largura) {
                <p class="situacao falta">
                  Menor que o ideal: tem {{ tamanho(imagem) }} e pode ficar um pouco borrada numa
                  tela grande.
                </p>
              } @else {
                <p class="situacao certa">
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2.6"
                    aria-hidden="true"
                  >
                    <path
                      d="M5 12.5l4.5 4.5L19 7.5"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                    />
                  </svg>
                  No tamanho certo
                </p>
              }
              <div class="mt-3 flex flex-wrap gap-2">
                <label class="botao-pequeno cursor-pointer" [class.opacity-50]="ocupado()">
                  <input
                    type="file"
                    class="sr-only"
                    [accept]="aceita"
                    [disabled]="ocupado()"
                    (change)="escolheu(m, $event)"
                  />
                  @if (enviando() === m.lugar) {
                    Enviando…
                  } @else {
                    {{ imagem ? 'Trocar' : 'Escolher' }}
                    <span class="sr-only">a imagem: {{ m.nome }}</span>
                  }
                </label>
                @if (imagem && (m.lugar !== 'cartao' || c.estado === 'RASCUNHO')) {
                  <button
                    type="button"
                    class="botao-pequeno perigo"
                    [disabled]="ocupado()"
                    (click)="pedirRemocao(m)"
                  >
                    Tirar <span class="sr-only">a imagem: {{ m.nome }}</span>
                  </button>
                }
              </div>
              @if (erros()[m.lugar]; as e) {
                <p class="erro-campo" role="alert">{{ e }}</p>
              }
            </div>
          </li>
        }
      </ul>
      <p class="sr-only" aria-live="polite">{{ aviso() }}</p>
    </section>

    <!-- O arquivo veio em outra proporção: a equipe escolhe a parte que fica. -->
    <dialog
      #dialogoCorte
      class="dialogo dialogo-largo dialogo-medio"
      aria-labelledby="titulo-corte"
      (close)="fechouCorte()"
    >
      <form
        class="flex h-full flex-col"
        (submit)="$event.preventDefault(); enviarCorte()"
        novalidate
      >
        <div class="relative min-h-0 flex-1 overflow-y-auto px-5 pt-5 pb-4 sm:px-7 sm:pt-7">
          @if (aCortar(); as a) {
            <h2 id="titulo-corte" class="display text-[26px] leading-tight font-bold">
              Escolha o que aparece
            </h2>
            <p class="ajuda mt-2">
              O lugar “{{ a.medida.nome }}” pede {{ tamanho(a.medida) }}, e o arquivo tem
              {{ a.foto.largura }} × {{ a.foto.altura }}.
            </p>
            <app-recorte-da-foto class="mt-4" [foto]="a.foto" [(enquadramento)]="enquadramento" />
          }
          @if (erroDoCorte(); as e) {
            <p class="erro-campo" role="alert">{{ e }}</p>
          }
        </div>
        <div
          class="flex flex-col-reverse gap-2 border-t border-linha px-5 py-4 sm:flex-row sm:justify-end sm:px-7"
        >
          <button type="button" class="botao-secundario" (click)="dialogoCorte.close()">
            Cancelar
          </button>
          <button
            type="submit"
            class="botao-primario"
            [disabled]="ocupado()"
            [attr.aria-busy]="ocupado()"
          >
            {{ ocupado() ? 'Enviando…' : 'Enviar a imagem' }}
          </button>
        </div>
      </form>
    </dialog>

    <dialog
      #dialogoTirar
      class="dialogo"
      aria-labelledby="titulo-tirar-imagem"
      aria-describedby="texto-tirar-imagem"
      (close)="aTirar.set(null)"
    >
      <div class="dialogo-corpo">
        <h2 id="titulo-tirar-imagem" class="display text-[24px] leading-tight font-bold">
          Tirar esta imagem?
        </h2>
        <p id="texto-tirar-imagem" class="ajuda mt-2">
          @if (aTirar()?.lugar === 'cartao') {
            Sem a do cartão, o conteúdo não pode ser publicado.
          } @else {
            No lugar dela volta a aparecer um corte da imagem do cartão.
          }
          Para ter esta de volta, é preciso enviar de novo.
        </p>
        @if (erroDaRemocao(); as e) {
          <p class="erro-campo" role="alert">{{ e }}</p>
        }
        <div class="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" class="botao-secundario" (click)="dialogoTirar.close()">
            Cancelar
          </button>
          <button
            type="button"
            class="botao-retirar"
            [disabled]="ocupado()"
            [attr.aria-busy]="ocupado()"
            (click)="tirar()"
          >
            {{ ocupado() ? 'Tirando…' : 'Tirar a imagem' }}
          </button>
        </div>
      </div>
    </dialog>
  `,
  styles: `
    .solte {
      box-shadow: inset 0 0 0 2px var(--color-abeto);
      background: var(--color-nevoa-2);
    }
    label:has(:focus-visible) {
      outline: 2px solid var(--color-abeto);
      outline-offset: 2px;
    }

    .modos {
      display: flex;
      width: fit-content;
      max-width: 100%;
      margin-top: 20px;
      padding: 4px;
      border-radius: 999px;
      background: var(--color-nevoa);
    }
    .modo {
      display: inline-flex;
      min-height: 48px;
      align-items: center;
      padding: 0 16px;
      border-radius: 999px;
      color: var(--color-abeto-2);
      font-size: 14.5px;
      font-weight: 600;
      line-height: 1.15;
      text-align: center;
      cursor: pointer;
    }
    .modo:has(:checked) {
      background: #fff;
      box-shadow: 0 1px 4px rgb(15 43 38 / 0.18);
      color: var(--color-abeto);
    }
    @media (max-width: 479px) {
      .modos {
        width: 100%;
      }
      .modo {
        flex: 1;
        justify-content: center;
        padding: 0 8px;
        font-size: 13.5px;
      }
    }

    .legenda {
      display: flex;
      flex-wrap: wrap;
      gap: 6px 18px;
      margin-top: 12px;
      color: var(--color-abeto-2);
      font-size: 13.5px;
    }
    .legenda li {
      display: inline-flex;
      align-items: center;
      gap: 8px;
    }
    .cor {
      width: 16px;
      height: 16px;
      flex: none;
      border-radius: 4px;
    }
    .cor.rosto {
      border: 1.5px dashed var(--color-abeto);
      background: #a9cfbd;
    }
    .cor.atras {
      background: #dc96a1;
    }
    .cor.corte {
      background: #4b5c58;
    }

    .lugares {
      margin-top: 8px;
    }
    .lugar {
      display: grid;
      gap: 14px;
      padding: 20px 0;
      border-top: 1px solid var(--color-linha);
    }
    .lugar:first-child {
      border-top: 0;
    }
    .lugar:last-child {
      padding-bottom: 0;
    }
    /* No celular, um lugar em pé não ocupa a tela toda. */
    .em-pe .previa {
      width: min(100%, 220px);
    }
    @media (min-width: 640px) {
      .lugar {
        grid-template-columns: minmax(0, 11fr) minmax(0, 9fr);
        align-items: center;
        gap: 24px;
      }
      .em-pe .previa {
        justify-self: center;
      }
    }

    .situacao {
      display: flex;
      align-items: flex-start;
      gap: 6px;
      margin-top: 8px;
      font-size: 14px;
      font-weight: 600;
      line-height: 1.35;
    }
    .situacao svg {
      flex: none;
      margin-top: 1px;
    }
    .falta {
      color: #855300;
    }
    .certa {
      color: #17714a;
    }
  `,
})
export class ConteudoImagens {
  readonly conteudo = input.required<ConteudoDetalhe>();
  readonly mudou = output<ConteudoDetalhe>();

  private readonly api = inject(ConteudosApi);
  private readonly dialogoCorte = viewChild.required<ElementRef<HTMLDialogElement>>('dialogoCorte');
  private readonly dialogoTirar = viewChild.required<ElementRef<HTMLDialogElement>>('dialogoTirar');

  protected readonly medidas = IMAGENS_DO_CONTEUDO;
  protected readonly modos = MODOS;
  protected readonly aceita = ACEITA;
  protected readonly tamanho = tamanhoEmPixels;

  protected readonly modo = signal<ModoDaPrevia>('tela');
  /** O lugar que está recebendo uma imagem, para o botão dele dizer. */
  protected readonly enviando = signal<LugarDaImagem | null>(null);
  protected readonly ocupado = signal(false);
  protected readonly arrastando = signal(false);
  protected readonly aviso = signal('');
  protected readonly erros = signal<Partial<Record<LugarDaImagem, string>>>({});
  protected readonly recusados = signal<{ arquivo: string; motivo: string }[]>([]);

  protected readonly aCortar = signal<ACortar | null>(null);
  protected readonly enquadramento = signal<Enquadramento>(CENTRALIZADO);
  protected readonly erroDoCorte = signal<string | null>(null);

  protected readonly aTirar = signal<MedidaDaImagem | null>(null);
  protected readonly erroDaRemocao = signal<string | null>(null);

  /** O nome como nas capas: a parte antes dos dois-pontos. */
  protected readonly nomeCurto = computed(() => this.conteudo().nome.split(': ')[0]);
  protected readonly medidasEmTexto = () => textoParaODesigner(this.conteudo().nome);

  constructor() {
    inject(DestroyRef).onDestroy(() => fecharFoto(this.aCortar()?.foto ?? null));
  }

  /** A imagem do lugar ou, sem ela, a do cartão, que a prévia corta como o portal corta. */
  private imagemDe(m: MedidaDaImagem): Imagem | null {
    const { imagens } = this.conteudo();
    return imagens[m.lugar] ?? imagens.cartao ?? null;
  }

  protected urlDe(m: MedidaDaImagem): string | null {
    const imagem = this.imagemDe(m);
    return imagem && urlDaImagem(imagem, 1000);
  }

  protected posicaoDe(m: MedidaDaImagem): string {
    const imagem = this.imagemDe(m);
    return imagem ? `${imagem.focoX}% ${imagem.focoY}%` : '50% 50%';
  }

  // ---------------------------------------------------------------- escolher

  protected escolheu(m: MedidaDaImagem, evento: Event): void {
    const [arquivo] = arquivosDe(evento);
    if (arquivo) void this.umaPara(m, arquivo);
  }

  protected escolheuVarias(evento: Event): void {
    const arquivos = arquivosDe(evento);
    if (arquivos.length) void this.varias(arquivos);
  }

  protected passou(evento: DragEvent): void {
    if (!evento.dataTransfer?.types.includes('Files')) return;
    evento.preventDefault();
    this.arrastando.set(true);
  }

  protected saiu(evento: DragEvent): void {
    const secao = evento.currentTarget as HTMLElement;
    if (!secao.contains(evento.relatedTarget as Node | null)) this.arrastando.set(false);
  }

  protected soltou(evento: DragEvent): void {
    const arquivos = [...(evento.dataTransfer?.files ?? [])];
    if (!arquivos.length) return;
    evento.preventDefault();
    this.arrastando.set(false);
    if (!this.ocupado()) void this.varias(arquivos);
  }

  /** Um arquivo para um lugar: na proporção dele, vai direto; em outra, abre o recorte. */
  private async umaPara(m: MedidaDaImagem, arquivo: File): Promise<void> {
    this.comecar();
    this.enviando.set(m.lugar);
    let bitmap: ImageBitmap | null = null;
    try {
      bitmap = await lerFoto(arquivo);
      const foto = fotoPara(bitmap, recorteDe(m));
      if (lugarDoTamanho(foto.largura, foto.altura) === m) {
        await this.enviar(m, foto, CENTRALIZADO);
      } else {
        this.aCortar.set({ medida: m, foto: await comPrevia(foto) });
        bitmap = null;
        this.enquadramento.set(CENTRALIZADO);
        this.erroDoCorte.set(null);
        this.dialogoCorte().nativeElement.showModal();
      }
    } catch (e) {
      this.erros.set({ [m.lugar]: mensagemDe(e, 'Não deu para enviar a imagem. Tente de novo.') });
    } finally {
      bitmap?.close();
      this.acabou();
    }
  }

  /** Vários arquivos de uma vez: cada um vai para o lugar que tem a proporção dele. O que não é de nenhum fica na lista, com o motivo. */
  private async varias(arquivos: File[]): Promise<void> {
    this.comecar();
    const feitos: LugarDaImagem[] = [];
    for (const arquivo of arquivos) {
      let bitmap: ImageBitmap | null = null;
      try {
        bitmap = await lerFoto(arquivo);
        const m = lugarDoTamanho(bitmap.width, bitmap.height);
        if (!m) {
          throw new Error(
            `tem ${tamanhoEmPixels({ largura: bitmap.width, altura: bitmap.height })}, e nenhum dos quatro lugares tem essa proporção. Use o botão do lugar dela para recortar.`,
          );
        }
        if (feitos.includes(m.lugar)) {
          throw new Error(`outro arquivo já ocupou o lugar “${m.nome}”.`);
        }
        this.enviando.set(m.lugar);
        await this.enviar(m, fotoPara(bitmap, recorteDe(m)), CENTRALIZADO);
        feitos.push(m.lugar);
      } catch (e) {
        const motivo = mensagemDe(e, 'não deu para enviar. Tente de novo.');
        this.recusados.update((lista) => [...lista, { arquivo: arquivo.name, motivo }]);
      } finally {
        bitmap?.close();
      }
    }
    if (feitos.length) {
      this.aviso.set(
        feitos.length === 1
          ? `Uma imagem enviada: ${medidaDe(feitos[0]).nome}.`
          : `${feitos.length} imagens enviadas.`,
      );
    }
    this.acabou();
  }

  // ---------------------------------------------------------------- recortar

  protected async enviarCorte(): Promise<void> {
    const a = this.aCortar();
    if (!a || this.ocupado()) return;
    this.comecar();
    this.erroDoCorte.set(null);
    this.enviando.set(a.medida.lugar);
    try {
      await this.enviar(a.medida, a.foto, this.enquadramento());
      this.dialogoCorte().nativeElement.close();
    } catch (e) {
      this.erroDoCorte.set(mensagemDe(e, 'Não deu para enviar a imagem. Tente de novo.'));
    } finally {
      this.acabou();
    }
  }

  protected fechouCorte(): void {
    fecharFoto(this.aCortar()?.foto ?? null);
    this.aCortar.set(null);
  }

  // ---------------------------------------------------------------- tirar

  protected pedirRemocao(m: MedidaDaImagem): void {
    this.aTirar.set(m);
    this.erroDaRemocao.set(null);
    this.dialogoTirar().nativeElement.showModal();
  }

  protected async tirar(): Promise<void> {
    const m = this.aTirar();
    if (!m || this.ocupado()) return;
    this.comecar();
    this.erroDaRemocao.set(null);
    try {
      this.mudou.emit(await this.api.removerImagem(this.conteudo().id, m.lugar));
      this.dialogoTirar().nativeElement.close();
      this.aviso.set(`Imagem tirada: ${m.nome}.`);
      // O botão que abriu a janela saiu com a imagem.
      document.getElementById('titulo-imagens')?.focus();
    } catch (e) {
      this.erroDaRemocao.set(mensagemDe(e, 'Não deu para tirar a imagem.'));
    } finally {
      this.acabou();
    }
  }

  // ---------------------------------------------------------------- enviar

  private async enviar(m: MedidaDaImagem, foto: Foto, e: Enquadramento): Promise<void> {
    const tamanhos = await recortarFoto(foto, e, m.larguras);
    this.mudou.emit(await this.api.enviarImagem(this.conteudo().id, m.lugar, tamanhos));
    this.aviso.set(`Imagem enviada: ${m.nome}.`);
  }

  private comecar(): void {
    this.ocupado.set(true);
    this.aviso.set('');
    this.erros.set({});
    this.recusados.set([]);
  }

  private acabou(): void {
    this.enviando.set(null);
    this.ocupado.set(false);
  }
}

const recorteDe = (m: MedidaDaImagem) => ({
  proporcao: m.largura / m.altura,
  minima: m.minima,
  ideal: m.largura,
});

/** Os arquivos escolhidos num campo, que já fica pronto para escolher os mesmos de novo. */
function arquivosDe(evento: Event): File[] {
  const campo = evento.target as HTMLInputElement;
  const arquivos = [...(campo.files ?? [])];
  campo.value = '';
  return arquivos;
}

/** As falhas do preparo no navegador vêm como Error; as do servidor, como resposta HTTP. */
const mensagemDe = (e: unknown, padrao: string): string =>
  e instanceof Error ? e.message : (problemaDe(e).detail ?? padrao);
