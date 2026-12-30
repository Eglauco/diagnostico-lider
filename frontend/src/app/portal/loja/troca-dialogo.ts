import { Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { form, FormField, validate } from '@angular/forms/signals';
import { RouterLink } from '@angular/router';

import { problemaEmail } from '../../compartilhado/email';
import { ContaPortal } from '../conta/conta-portal';
import { Icone } from '../icone';
import { creditos, Endereco, fmt, ItemDaLoja, Pedido, prazo, UFS } from './dados-da-loja';
import { diaPorExtenso, duracao, faixa, maiuscula, noSeuRelogio, vagasQueRestam } from './encontros';
import { EscolherData } from './escolher-data';
import { FolhaDaData } from './folha-da-data';
import { PreviaDaDedicatoria } from './previa-da-dedicatoria';
import { EscolhaDaTroca, LojaDoPortal } from './loja-do-portal';
import { MiniaturaDoItem } from './miniatura-do-item';
import { PorNaAgenda } from './por-na-agenda';

type Fase = 'confirmar' | 'enviando' | 'feito' | 'falha';

/** Como está a busca do endereço pelo CEP. */
type BuscaDoCep = 'parado' | 'buscando' | 'achou' | 'nao-achou' | 'falhou';

interface Modelo {
  opcao: string;
  /** O que você quer levar a um encontro (opcional). */
  levar: string;
  pergunta: string;
  semNome: boolean;
  destino: 'voce' | 'mais-um';
  email: string;
  /** O livro autografado: com dedicatória (e para quem) ou só o autógrafo. */
  comDedicatoria: boolean;
  dedicatoria: string;
  nome: string;
  cep: string;
  rua: string;
  numero: string;
  complemento: string;
  bairro: string;
  cidade: string;
  uf: string;
  guardar: boolean;
}

type Campo = 'opcao' | 'levar' | 'pergunta' | 'dedicatoria' | 'email' | 'nome' | 'cep' | 'rua' | 'numero' | 'complemento' | 'bairro' | 'cidade' | 'uf';

const CAMPOS_DO_ENDERECO: Campo[] = ['nome', 'cep', 'rua', 'numero', 'complemento', 'bairro', 'cidade', 'uf'];

const VAZIO: Modelo = {
  opcao: '',
  levar: '',
  pergunta: '',
  semNome: false,
  destino: 'voce',
  email: '',
  comDedicatoria: true,
  dedicatoria: '',
  nome: '',
  cep: '',
  rua: '',
  numero: '',
  complemento: '',
  bairro: '',
  cidade: '',
  uf: '',
  guardar: false,
};

/** Os mesmos limites do servidor (LojaDoLider). O da pergunta vale também para o que você quer levar a um encontro. */
const LIMITE_DA_PERGUNTA = 280;
const LIMITE_DA_DEDICATORIA = 40;

/** O que a busca do CEP devolve (ViaCEP). */
interface RespostaDoCep {
  erro?: boolean | string;
  logradouro?: string;
  bairro?: string;
  localidade?: string;
  uf?: string;
}

/** Os títulos da falha, pelo código do servidor. */
const TITULO_DA_FALHA: Record<string, string> = {
  acabou: 'Este item acabou enquanto você confirmava',
  'sem-vaga': 'As vagas acabaram enquanto você confirmava',
  'sem-saldo': 'Seu saldo não basta para este item',
  limite: 'Você chegou ao limite deste item',
  consulta: 'Os pedidos fecharam',
  'em-breve': 'Este item ainda não abriu',
};

/**
 * A confirmação do pedido, sem carrinho: o preço, o saldo antes e depois, a escolha do item (a data do encontro, a
 * pergunta, para quem vai a carta, a dedicatória), o endereço no item físico (a rua, o bairro e a
 * cidade vêm do CEP, e dá para corrigir), o que acontece agora e a saída que não gasta nada. Depois, o
 * sucesso com as próximas metas, ou a falha sem crédito usado. No celular sobe de baixo; no computador fica
 * no meio.
 */
@Component({
  selector: 'app-troca-dialogo',
  imports: [Icone, EscolherData, FolhaDaData, PorNaAgenda, PreviaDaDedicatoria, MiniaturaDoItem, RouterLink, FormField],
  templateUrl: './troca-dialogo.html',
  styleUrls: [
    '../jornada/jornada-base.css',
    '../jornada/dialogo-da-jornada.css',
    '../perfil/perfil.css',
    './loja-base.css',
    './troca-dialogo.css',
  ],
})
export class TrocaDialogo {
  protected readonly loja = inject(LojaDoPortal);
  private readonly conta = inject(ContaPortal);
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');
  private readonly tituloDoFim = viewChild<ElementRef<HTMLElement>>('tituloDoFim');
  private origem: HTMLElement | null = null;
  private buscaAtual: AbortController | null = null;

  protected readonly fmt = fmt;
  protected readonly creditos = creditos;
  protected readonly duracao = duracao;
  protected readonly faixa = faixa;
  protected readonly diaPorExtenso = diaPorExtenso;
  protected readonly maiuscula = maiuscula;
  protected readonly noSeuRelogio = noSeuRelogio;
  protected readonly vagasQueRestam = vagasQueRestam;
  protected readonly ufs = UFS;
  protected readonly limiteDaPergunta = LIMITE_DA_PERGUNTA;
  protected readonly limiteDaDedicatoria = LIMITE_DA_DEDICATORIA;

  /** O item como estava ao abrir; depois de cada leitura da vitrine, vale o de agora (as vagas, as turmas). */
  private readonly aberto = signal<ItemDaLoja | null>(null);
  protected readonly item = computed(() => {
    const a = this.aberto();
    return a ? (this.loja.item(a.id) ?? a) : null;
  });
  protected readonly fase = signal<Fase>('confirmar');
  protected readonly pedido = signal<Pedido | null>(null);
  protected readonly falha = signal<{ codigo: string; texto: string } | null>(null);
  /** O erro que o servidor apontou num campo (vale enquanto o campo não muda). */
  private readonly erroDoServidor = signal<{ campo: Campo; texto: string; valor: string } | null>(null);
  /** O saldo no momento em que a janela abriu (o "antes" da conta). */
  protected readonly saldoAntes = signal(0);
  protected readonly tentou = signal(false);
  /** A lista de datas aberta: quando nenhuma veio escolhida da página, ou depois de "Mudar". */
  protected readonly escolhendoData = signal(false);
  protected readonly editandoEndereco = signal(false);
  protected readonly comComplemento = signal(false);
  protected readonly busca = signal<BuscaDoCep>('parado');

  protected readonly modelo = signal<Modelo>({ ...VAZIO });
  protected readonly formulario = form(this.modelo, (c) => {
    validate(c.opcao, ({ value }) => {
      if (this.item()?.escolha === 'turma' && !value()) return { kind: 'opcao', message: 'Escolha uma data.' };
      return null;
    });
    validate(c.levar, ({ value }) =>
      this.item()?.escolha === 'turma' && value().trim().length > LIMITE_DA_PERGUNTA
        ? { kind: 'levar', message: `O texto passou de ${LIMITE_DA_PERGUNTA} letras. Encurte um pouco.` }
        : null,
    );
    validate(c.pergunta, ({ value }) => {
      if (this.item()?.escolha !== 'pergunta') return null;
      const t = value().trim();
      if (t.length < 10) return { kind: 'pergunta', message: 'Escreva a sua pergunta, com pelo menos 10 letras.' };
      if (t.length > LIMITE_DA_PERGUNTA) {
        return { kind: 'pergunta', message: `A pergunta passou de ${LIMITE_DA_PERGUNTA} letras. Encurte um pouco.` };
      }
      return null;
    });
    validate(c.dedicatoria, ({ value }) => {
      if (this.item()?.escolha !== 'dedicatoria' || !this.modelo().comDedicatoria) return null;
      const t = value().trim();
      if (t.length < 2) return { kind: 'dedicatoria', message: 'Escreva o nome para a dedicatória.' };
      if (t.length > LIMITE_DA_DEDICATORIA) {
        return { kind: 'dedicatoria', message: `O nome passou de ${LIMITE_DA_DEDICATORIA} letras. Encurte um pouco.` };
      }
      return null;
    });
    validate(c.email, ({ value }) => {
      if (this.item()?.escolha !== 'destinatario' || this.modelo().destino !== 'mais-um') return null;
      const problema = problemaEmail(value());
      return problema ? { kind: 'email', message: problema } : null;
    });
    validate(c.nome, ({ value }) =>
      this.pedeEndereco() && value().trim().length < 3 ? { kind: 'nome', message: 'Escreva o nome de quem recebe.' } : null,
    );
    validate(c.cep, ({ value }) =>
      this.pedeEndereco() && value().replace(/\D/g, '').length !== 8
        ? { kind: 'cep', message: 'Escreva o CEP com os 8 números.' }
        : null,
    );
    validate(c.rua, ({ value }) =>
      this.pedeEndereco() && value().trim().length < 2 ? { kind: 'rua', message: 'Escreva a rua.' } : null,
    );
    validate(c.numero, ({ value }) =>
      this.pedeEndereco() && !value().trim() ? { kind: 'numero', message: 'Escreva o número. Sem número, escreva "s/n".' } : null,
    );
    validate(c.bairro, ({ value }) =>
      this.pedeEndereco() && value().trim().length < 2 ? { kind: 'bairro', message: 'Escreva o bairro.' } : null,
    );
    validate(c.cidade, ({ value }) =>
      this.pedeEndereco() && value().trim().length < 2 ? { kind: 'cidade', message: 'Escreva a cidade.' } : null,
    );
    validate(c.uf, ({ value }) =>
      this.pedeEndereco() && !UFS.includes(value()) ? { kind: 'uf', message: 'Escolha o estado.' } : null,
    );
  });

  protected readonly saldoDepois = computed(() => this.saldoAntes() - (this.item()?.preco ?? 0));
  protected readonly fisico = computed(() => this.item()?.entrega === 'fisico');
  /** O formulário de endereço aparece no primeiro item físico (ou quando você pede para alterar). */
  protected readonly pedeEndereco = computed(() => this.fisico() && (!this.loja.endereco() || this.editandoEndereco()));
  /** A rua, o bairro e a cidade aparecem depois da busca do CEP (ou já preenchidos, ao alterar o guardado). */
  protected readonly mostrarRua = computed(() => {
    const b = this.busca();
    return b === 'achou' || b === 'nao-achou' || b === 'falhou' || !!this.modelo().rua;
  });
  protected readonly tamanhoDaPergunta = computed(() => this.modelo().pergunta.trim().length);
  protected readonly tamanhoDoLevar = computed(() => this.modelo().levar.trim().length);
  /** A data escolhida (nula: nenhuma ainda, ou ela saiu da lista). */
  protected readonly data = computed(() => this.item()?.opcoes.find((o) => o.id === this.modelo().opcao) ?? null);
  protected readonly tamanhoDaDedicatoria = computed(() => this.modelo().dedicatoria.trim().length);
  /** As turmas de um encontro individual são "horários". */
  protected readonly horario = computed(() => !!this.item()?.etapas[0]?.startsWith('Horário'));
  protected readonly tituloDaFalha = computed(() => TITULO_DA_FALHA[this.falha()?.codigo ?? ''] ?? 'Não deu para fazer o pedido agora');

  protected erro(campo: Campo): string | null {
    const s = this.erroDoServidor();
    if (s && s.campo === campo && s.valor === String(this.modelo()[campo])) return s.texto;
    return this.tentou() ? (this.formulario[campo]().errors()[0]?.message ?? null) : null;
  }

  /** O que acontece depois de confirmar, por tipo de item. */
  protected readonly passos = computed<string[]>(() => {
    const it = this.item();
    if (!it) return [];
    const confirma = it.aprovacao
      ? ['A equipe confirma este pedido em até 2 dias úteis. Até lá, os créditos ficam reservados; se não der, eles voltam na hora.']
      : [];
    switch (it.entrega) {
      case 'na-hora':
        return it.aprovacao
          ? [...confirma, 'Depois da confirmação, o acesso abre em Meus pedidos e o link vai para o seu e-mail.']
          : ['O acesso abre na hora, aqui e em Meus pedidos.', 'O link também vai para o seu e-mail.'];
      case 'fisico':
        return [
          ...confirma,
          ...(it.escolha === 'dedicatoria'
            ? [
                this.modelo().comDedicatoria
                  ? 'O mentor autografa o seu exemplar e escreve a dedicatória à mão.'
                  : 'O mentor autografa o seu exemplar à mão.',
              ]
            : []),
          `Prazo: ${it.quando.charAt(0).toLowerCase()}${it.quando.slice(1)}.`,
          'Você acompanha cada etapa em Meus pedidos e recebe os avisos por e-mail.',
        ];
      default:
        if (it.escolha === 'pergunta') {
          return [
            ...confirma,
            'O mentor recebe a sua pergunta antes da live.',
            'Se não der tempo ao vivo, a resposta chega depois, num vídeo curto.',
          ];
        }
        if (it.escolha === 'destinatario') return [...confirma, 'A carta sai em até 2 dias úteis, por e-mail.'];
        if (it.escolha === 'turma') {
          return [
            it.aprovacao
              ? 'A vaga fica reservada na hora, e a equipe confirma em até 2 dias úteis. Até lá, os créditos ficam reservados.'
              : 'A vaga é sua assim que você confirmar.',
            'O convite da agenda vai por e-mail.',
            'Um dia antes, o link do Zoom aparece em Meus pedidos e chega por e-mail.',
          ];
        }
        return [...confirma, `${it.quando}.`];
    }
  });

  protected readonly tituloDoFeito = computed(() => {
    const p = this.pedido();
    return p?.encontro && !p.reservado ? 'Vaga garantida' : 'Pedido feito';
  });

  /** Para o sucesso: o que o líder ganhou, numa frase. */
  protected readonly textoDoFeito = computed(() => {
    const it = this.item();
    const p = this.pedido();
    if (!it || !p) return '';
    if (p.reservado) return `O número é ${p.numero}. A equipe confirma em até 2 dias úteis e avisa você aqui no sino e por e-mail.`;
    if (p.link) return 'Pronto: o acesso já está em Meus pedidos, e o link foi para o seu e-mail.';
    if (p.encontro) return `${maiuscula(p.encontro.quando)}. O link da sala chega um dia antes, por e-mail e em Meus pedidos.`;
    if (it.entrega === 'fisico') return `O número é ${p.numero}. Avisamos você aqui no sino e por e-mail a cada etapa.`;
    return `O número é ${p.numero}. ${p.detalhe ?? ''}`.trim();
  });

  protected readonly proximas = computed(() => (this.fase() === 'feito' ? this.loja.sugestoes(this.item()?.id ?? null) : []));

  protected prazoDe(it: ItemDaLoja): string {
    const faltam = Math.max(0, it.preco - this.loja.saldo());
    return `Faltam ${fmt(faltam)}, ${prazo(faltam, this.loja.porSemana())}`;
  }

  /** Abre a confirmação para `item`; `origem` recebe o foco de volta ao fechar. `opcao`: a data já escolhida na página. */
  abrir(item: ItemDaLoja, origem?: EventTarget | null, opcao = ''): void {
    this.origem = origem instanceof HTMLElement ? origem : null;
    const salvo = this.loja.endereco();
    this.aberto.set(item);
    this.fase.set('confirmar');
    this.pedido.set(null);
    this.falha.set(null);
    this.erroDoServidor.set(null);
    this.tentou.set(false);
    const data = opcao || (item.opcoes.length === 1 ? item.opcoes[0].id : '');
    this.escolhendoData.set(!data);
    this.editandoEndereco.set(false);
    this.comComplemento.set(!!salvo?.complemento);
    this.busca.set('parado');
    this.saldoAntes.set(this.loja.saldo());
    this.modelo.set({
      ...VAZIO,
      opcao: data,
      // A dedicatória já vem com o seu primeiro nome; dá para mudar ou pedir só o autógrafo.
      dedicatoria: (this.conta.pessoa()?.nome ?? '').split(' ')[0],
      nome: salvo?.nome ?? this.conta.pessoa()?.nome ?? '',
      cep: salvo?.cep ?? '',
      rua: salvo?.rua ?? '',
      numero: salvo?.numero ?? '',
      complemento: salvo?.complemento ?? '',
      bairro: salvo?.bairro ?? '',
      cidade: salvo?.cidade ?? '',
      uf: salvo?.uf ?? '',
    });
    this.dialogo().nativeElement.showModal();
  }

  protected fechar(): void {
    if (this.fase() === 'enviando') return;
    this.dialogo().nativeElement.close();
  }

  protected aoCancelar(evento: Event): void {
    if (this.fase() === 'enviando') evento.preventDefault();
  }

  protected fecharPeloFundo(evento: MouseEvent): void {
    if (evento.target === this.dialogo().nativeElement) this.fechar();
  }

  protected devolverOFoco(): void {
    this.buscaAtual?.abort();
    const origem = this.origem;
    this.origem = null;
    if (origem?.isConnected) origem.focus();
  }

  protected escolher<K extends keyof Modelo>(campo: K, valor: Modelo[K]): void {
    this.modelo.update((m) => ({ ...m, [campo]: valor }));
  }

  /** "Mudar": a lista de datas aparece no lugar da escolhida, com o foco nela. */
  protected mudarData(): void {
    this.escolhendoData.set(true);
    setTimeout(() => (document.querySelector('#troca-form input[name="troca-opcao"]:checked') as HTMLElement | null)?.focus());
  }

  /** O CEP com a máscara 00000-000 enquanto você digita; com os 8 números, a busca do endereço. */
  protected digitarCep(evento: Event): void {
    const campo = evento.target as HTMLInputElement;
    const d = campo.value.replace(/\D/g, '').slice(0, 8);
    const valor = d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
    campo.value = valor;
    const antes = this.modelo().cep.replace(/\D/g, '');
    this.escolher('cep', valor);
    if (d.length === 8 && d !== antes) {
      void this.buscarCep(d);
    } else if (d.length < 8) {
      this.buscaAtual?.abort();
      if (this.busca() === 'buscando') this.busca.set('parado');
    }
  }

  /**
   * Busca a rua, o bairro, a cidade e o estado do CEP (ViaCEP, direto do navegador, só com o CEP). Sem
   * resposta em 6 segundos ou sem achar, os campos ficam abertos para você preencher.
   */
  private async buscarCep(cep: string): Promise<void> {
    this.buscaAtual?.abort();
    const controle = new AbortController();
    this.buscaAtual = controle;
    const tempo = setTimeout(() => controle.abort(), 6000);
    this.busca.set('buscando');
    try {
      const r = await fetch(`https://viacep.com.br/ws/${cep}/json/`, { signal: controle.signal, credentials: 'omit' });
      const dados = (await r.json()) as RespostaDoCep;
      if (this.buscaAtual !== controle) return;
      if (!r.ok || dados.erro) {
        this.busca.set('nao-achou');
        return;
      }
      this.modelo.update((m) => ({
        ...m,
        rua: dados.logradouro || m.rua,
        bairro: dados.bairro || m.bairro,
        cidade: dados.localidade || m.cidade,
        uf: dados.uf && UFS.includes(dados.uf) ? dados.uf : m.uf,
      }));
      this.busca.set('achou');
    } catch {
      if (this.buscaAtual === controle) this.busca.set('falhou');
    } finally {
      clearTimeout(tempo);
    }
  }

  protected alterarEndereco(): void {
    this.editandoEndereco.set(true);
    setTimeout(() => document.getElementById('troca-cep')?.focus());
  }

  protected mostrarComplemento(): void {
    this.comComplemento.set(true);
    setTimeout(() => document.getElementById('troca-complemento')?.focus());
  }

  private enderecoDaTroca(): Endereco | undefined {
    if (!this.fisico()) return undefined;
    if (!this.pedeEndereco()) return this.loja.endereco() ?? undefined;
    const m = this.modelo();
    return {
      nome: m.nome.trim(),
      cep: m.cep,
      rua: m.rua.trim(),
      numero: m.numero.trim(),
      complemento: this.comComplemento() ? m.complemento.trim() || null : null,
      bairro: m.bairro.trim(),
      cidade: m.cidade.trim(),
      uf: m.uf,
    };
  }

  private escolhaDaTroca(it: ItemDaLoja): EscolhaDaTroca {
    const m = this.modelo();
    const e: EscolhaDaTroca = { endereco: this.enderecoDaTroca(), guardarEndereco: this.pedeEndereco() && m.guardar };
    switch (it.escolha) {
      case 'turma':
        return { ...e, opcao: m.opcao, texto: m.levar.trim() || undefined };
      case 'pergunta':
        return { ...e, texto: m.pergunta.trim(), semNome: m.semNome };
      case 'dedicatoria':
        return { ...e, comDedicatoria: m.comDedicatoria, texto: m.comDedicatoria ? m.dedicatoria.trim() : undefined };
      case 'destinatario':
        return { ...e, texto: m.destino === 'mais-um' ? m.email.trim() : undefined };
      default:
        return e;
    }
  }

  /** O campo da tela para o campo que o servidor apontou ("texto" muda conforme o item). */
  private campoDaTela(campo: string | null, it: ItemDaLoja): Campo | null {
    if (campo === 'texto') {
      return it.escolha === 'turma' ? 'levar' : it.escolha === 'pergunta' || it.escolha === 'dedicatoria' ? it.escolha : 'email';
    }
    if (campo === 'opcao') return 'opcao';
    return CAMPOS_DO_ENDERECO.includes(campo as Campo) ? (campo as Campo) : null;
  }

  /** Volta para a confirmação com o erro no campo certo (e o foco nele). */
  private apontar(campo: Campo, texto: string): void {
    if (CAMPOS_DO_ENDERECO.includes(campo)) {
      this.editandoEndereco.set(true);
      if (campo === 'complemento') this.comComplemento.set(true);
      if (this.busca() === 'parado' && campo !== 'nome' && campo !== 'cep' && campo !== 'numero') this.busca.set('nao-achou');
    }
    if (campo === 'opcao') this.escolhendoData.set(true);
    this.erroDoServidor.set({ campo, texto, valor: String(this.modelo()[campo]) });
    this.tentou.set(true);
    this.fase.set('confirmar');
    setTimeout(() => (document.querySelector('#troca-form [aria-invalid="true"]') as HTMLElement | null)?.focus());
  }

  protected tentarDeNovo(): void {
    this.falha.set(null);
    this.fase.set('confirmar');
  }

  protected async confirmar(evento: Event): Promise<void> {
    evento.preventDefault();
    const it = this.item();
    if (!it || this.fase() !== 'confirmar') return;
    this.tentou.set(true);
    this.erroDoServidor.set(null);
    if (this.formulario().invalid()) {
      // O foco vai para o primeiro campo com erro (a mensagem está ligada a ele).
      setTimeout(() => (document.querySelector('#troca-form [aria-invalid="true"]') as HTMLElement | null)?.focus());
      return;
    }
    this.fase.set('enviando');
    const resultado = await this.loja.trocar(it, this.escolhaDaTroca(it));
    if (resultado.tipo === 'feito') {
      this.pedido.set(resultado.pedido);
      this.fase.set('feito');
    } else {
      const campo = this.campoDaTela(resultado.campo, it);
      if (campo) return this.apontar(campo, resultado.texto);
      if (resultado.codigo === 'acabou' && it.escolha === 'turma') {
        // A data que fechou ou lotou: volta para a escolha, com as turmas de agora.
        if (this.loja.item(it.id)?.opcoes.length) {
          this.escolher('opcao', '');
          return this.apontar('opcao', resultado.texto);
        }
        this.falha.set({
          codigo: 'sem-vaga',
          texto: 'Não há outra data aberta agora. Toque em Avise-me, e você fica sabendo quando abrir uma vaga.',
        });
      } else {
        this.falha.set({ codigo: resultado.codigo, texto: resultado.texto });
      }
      this.fase.set('falha');
    }
    setTimeout(() => this.tituloDoFim()?.nativeElement.focus());
  }
}
