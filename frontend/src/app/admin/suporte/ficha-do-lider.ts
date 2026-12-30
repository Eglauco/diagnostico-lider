import {
  Component,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  untracked,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { numero, quando, whatsappLegivel } from '../../compartilhado/formatos';
import { Icone } from '../../portal/icone';
import { falhaDe } from '../../portal/comunidade/falhas-da-comunidade';
import { porqueAssiste, quandoVale, rotuloDaAssinatura } from '../planos/frases-do-plano';
import { dia, type EstadoDaAssinatura } from '../planos/planos-api';
import { CentralDoSuporte } from './central-do-suporte';
import { deOnde, desde, quantoTempo, tempoDoVideo } from './contas-do-suporte';
import type { ConversaAberta } from './conversa-aberta';
import { Copiar } from './copiar';
import { Lider, LIMITES } from './dados-do-suporte';
import { Rosto } from './rosto';
import { SuporteApi } from './suporte-api';

const DIA = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' });

/** O tom da etiqueta da assinatura. "Não pagou" pede atenção: é o que se procura em "paguei e não abriu". */
const TONS: Record<EstadoDaAssinatura, string> = {
  PENDENTE: 'etiqueta atencao',
  ATIVA: 'etiqueta bom',
  ATRASADA: 'etiqueta atencao',
  SUSPENSA: 'etiqueta urgente',
  CANCELADA: 'etiqueta atencao',
  ENCERRADA: 'etiqueta',
};

/**
 * Quem pediu ajuda, ao lado da conversa: como falar com a pessoa, de onde ela escreve, o plano, o que está estudando, os pedidos da
 * Loja, as notas da equipe e os atendimentos de antes. Tudo só para ler, menos as notas.
 */
@Component({
  selector: 'app-ficha-do-lider',
  imports: [Copiar, Icone, Rosto, RouterLink],
  styleUrls: ['./suporte.css', './ficha-do-lider.css'],
  templateUrl: './ficha-do-lider.html',
})
export class FichaDoLider {
  private readonly api = inject(SuporteApi);
  protected readonly central = inject(CentralDoSuporte);

  readonly conversa = input.required<ConversaAberta>();
  /** Aberta por cima da conversa: tem o botão de fechar. */
  readonly porCima = input(false);
  readonly fechar = output();

  protected readonly dados = computed(() => this.conversa().dados());
  protected readonly lider = linkedSignal<ConversaAberta, Lider | null>({
    source: this.conversa,
    computation: () => null,
  });
  protected readonly falha = signal<string | null>(null);
  private leitura = 0;

  protected readonly numero = numero;
  protected readonly quando = quando;
  protected readonly telefone = whatsappLegivel;
  protected readonly tempoDoVideo = tempoDoVideo;
  protected readonly deOnde = deOnde;
  protected readonly porque = porqueAssiste;
  protected readonly quandoVale = quandoVale;
  protected readonly diaDaCobranca = dia;
  protected readonly rotuloDaAssinatura = rotuloDaAssinatura;
  protected readonly tons = TONS;

  protected readonly aberto = computed(() => {
    const d = this.dados();
    if (!d || d.resumo.situacao === 'encerrado') return null;
    return quantoTempo(desde(d.detalhes.abertoEm, this.central.relogio()));
  });

  constructor() {
    // Uma conversa nova, ou ela encerrou: a ficha é lida de novo (os atendimentos de antes mudam).
    const situacao = computed(() => this.dados()?.resumo.situacao);
    effect(() => {
      const c = this.conversa();
      if (!situacao()) return;
      untracked(() => void this.ler(c));
    });
  }

  protected async ler(c = this.conversa()): Promise<void> {
    const vez = ++this.leitura;
    this.falha.set(null);
    try {
      const l = await this.api.lider(c.id);
      if (vez === this.leitura) this.lider.set(l);
    } catch (e) {
      if (vez === this.leitura) this.falha.set(falhaDe(e, 'Não deu para abrir a ficha.'));
    }
  }

  protected dia(iso: string): string {
    return DIA.format(new Date(iso));
  }

  // ——— As notas da equipe ———

  protected readonly limite = LIMITES.nota;
  /** O rascunho fica na central: fechar a ficha, ou ir a outra conversa, não o perde. */
  protected readonly nota = linkedSignal<ConversaAberta, string>({
    source: this.conversa,
    computation: (c) => this.central.nota(c.id),
  });
  protected readonly falhaDaNota = linkedSignal<ConversaAberta, string | null>({
    source: this.conversa,
    computation: () => null,
  });
  protected readonly notas = computed(() => [...(this.dados()?.notas ?? [])].reverse());
  protected readonly guardando = computed(() => this.conversa().fazendo() === 'anotar');

  protected escreveuANota(texto: string): void {
    this.nota.set(texto);
    this.central.guardarNota(this.conversa().id, texto);
  }

  protected async guardar(): Promise<void> {
    const c = this.conversa();
    if (!this.nota().trim() || c.fazendo()) return;
    this.falhaDaNota.set(null);
    const falha = await this.central.anotarORascunho(c);
    // A ficha já pode ser de outra conversa.
    if (this.conversa() !== c) return;
    this.falhaDaNota.set(falha);
    this.nota.set(this.central.nota(c.id));
  }
}
