import { afterNextRender, Component, computed, ElementRef, inject, Injector, linkedSignal, resource, signal, viewChild } from '@angular/core';

import { problemaDe } from '../../api/diagnostico-api';
import { DIAGNOSTICO_INDIVIDUAL } from '../../compartilhado/nomes';
import { ColecaoFundo } from './colecao-fundo';
import { ConteudosAbas } from './conteudos-abas';
import {
  CategoriaResumo,
  Colecao,
  ConteudoResumo,
  ConteudosApi,
  ESTADOS,
  FileiraParaSalvar,
  FileiraPersonalizada,
  Imagem,
  MentorResumo,
  TemaResumo,
  urlDaImagem,
} from './conteudos-api';
import { FileiraDialogo, FileiraEditada, MARCADOR_DO_NOME, rotuloDoNome } from './fileira-dialogo';

/** O código de uma fileira personalizada na lista: FILEIRA:{id}, ou FILEIRA:nova-N antes de salvar. */
const FILEIRA = 'FILEIRA:';
/** O código da fileira de um mentor (os conteúdos em que ele ensina): MENTOR:{id}. */
const MENTOR = 'MENTOR:';
/** O código da fileira de um tema (os conteúdos publicados dele): TEMA:{nome}. */
const TEMA = 'TEMA:';
/** O código da fileira de uma categoria (os conteúdos publicados dela): CATEGORIA:{slug}. */
const CATEGORIA = 'CATEGORIA:';

/** As fileiras automáticas da home do portal, com o que cada uma mostra. */
const FILEIRAS_AUTOMATICAS: Record<string, { nome: string; descricao: string }> = {
  CONTINUAR: { nome: 'Continue assistindo', descricao: 'Para cada líder, onde ele parou.' },
  INDICADOS: DIAGNOSTICO_INDIVIDUAL
    ? { nome: 'Porque o seu diagnóstico mostrou', descricao: 'Pela faixa e pela dimensão mais fraca de cada líder.' }
    : { nome: 'Para quem lidera líderes', descricao: 'Os conteúdos marcados com “Lidera líderes” e os do tema Gestão de pessoas.' },
  TOP10: { nome: 'Top 10', descricao: 'Os mais assistidos (por enquanto, pela força no Top 10 de cada conteúdo).' },
  AULAS: {
    nome: 'As aulas de cada conteúdo',
    descricao: 'Uma fileira por conteúdo, com as aulas na ordem, como os episódios de uma série. Segue a fileira numerada e, depois, os mais novos (até 6).',
  },
  NOVIDADES: { nome: 'Novidades', descricao: 'Os conteúdos com o selo Novidade ou Novo módulo.' },
  MINHA_LISTA: { nome: 'Minha lista', descricao: 'O que cada líder guardou para depois.' },
  ORIGINAIS: { nome: 'Conteúdos originais', descricao: 'Os conteúdos marcados como produção própria (Original).' },
};

interface ColecaoEditada {
  id: number | null;
  nome: string;
  nomeDeCima: string;
  nomeDeBaixo: string;
  descricao: string;
  publicada: boolean;
  conteudos: number[];
  /** Salvo na hora em que é escolhido (não espera o "Salvar"). */
  fundo: Imagem | null;
}

/** As fileiras personalizadas que vieram do servidor, pela chave que a lista usa (o id). */
function paraEdicao(lista: FileiraPersonalizada[]): Record<string, FileiraEditada> {
  return Object.fromEntries(lista.map((f) => [String(f.id), { nome: f.nome, frase: f.frase, numerada: f.numerada, conteudos: f.conteudos.map((c) => c.id) }]));
}

/** As personalizadas na ordem da lista (para saber se a home mudou). */
function naOrdem(fileiras: string[], mapa: Record<string, FileiraEditada>): (FileiraEditada | null)[] {
  return fileiras.filter((f) => f.startsWith(FILEIRA)).map((f) => mapa[f.slice(FILEIRA.length)] ?? null);
}

/**
 * A home do Portal do Líder: o conteúdo em destaque no topo (com uma frase), as fileiras na ordem em que
 * aparecem (as automáticas, as das coleções e as personalizadas, com os conteúdos que vocês escolhem) e as
 * coleções (seleções de conteúdos com o nome em duas linhas, como "Rota da / Ascensão", e uma imagem de
 * fundo para a faixa, se quiserem).
 */
@Component({
  selector: 'app-vitrine-pagina',
  imports: [ConteudosAbas, ColecaoFundo, FileiraDialogo],
  styleUrls: ['../admin.css', './conteudos.css'],
  styles: `
    .fileira {
      display: flex;
      min-height: 60px;
      align-items: center;
      gap: 8px;
      padding: 6px 6px 6px 14px;
      border-radius: 16px;
      background: var(--color-nevoa-2);
      box-shadow: inset 0 0 0 1px rgb(210 221 216 / 0.8);
    }
    .numero {
      display: grid;
      width: 28px;
      height: 28px;
      flex: none;
      place-items: center;
      border-radius: 9px;
      background: #fff;
      color: var(--color-abeto-2);
      font-size: 13px;
      font-weight: 700;
    }
    .miniatura-capa {
      width: 112px;
      flex: none;
      aspect-ratio: 16 / 9;
      overflow: hidden;
      border-radius: 10px;
      background: linear-gradient(135deg, #17403a, #0f2b26);
    }
    .miniatura-capa img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    .nome-colecao {
      font-family: var(--font-display);
      line-height: 0.95;
    }
    /* A miniatura do fundo da faixa (sem imagem, o fundo desenhado da marca). */
    .miniatura-fundo {
      width: 72px;
      flex: none;
      aspect-ratio: 16 / 9;
      overflow: hidden;
      border-radius: 9px;
      background:
        radial-gradient(ellipse 60% 70% at 74% 58%, rgba(47, 203, 107, 0.45), transparent 70%),
        linear-gradient(118deg, #0a1a38 0%, #0b2a55 42%, #0c3a44 72%, #07101f 100%);
    }
    .miniatura-fundo img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    /* A fileira que abre para editar (personalizada ou de coleção): o nome e o detalhe são o botão. */
    .editar-fileira {
      display: flex;
      min-width: 0;
      min-height: 48px;
      flex: 1;
      flex-direction: column;
      justify-content: center;
      margin: -2px 0 -2px -8px;
      padding: 4px 8px;
      border-radius: 12px;
      text-align: left;
      transition: background-color 160ms;
    }
    .editar-fileira:hover {
      background: rgb(255 255 255 / 0.75);
    }
    .editar-fileira:focus-visible {
      outline: 2px solid var(--color-abeto);
      outline-offset: 0;
    }
    .lapis {
      display: inline-block;
      margin-left: 2px;
      color: var(--color-abeto-3);
      vertical-align: -1px;
    }
    .controles {
      display: flex;
      flex: none;
      gap: 8px;
    }
    /* No celular, os botões descem para uma segunda linha: o nome e o detalhe ganham a largura toda. */
    @media (max-width: 479.98px) {
      .fileira-da-home {
        flex-wrap: wrap;
        row-gap: 0;
        padding-top: 10px;
        padding-bottom: 2px;
      }
      .fileira-da-home .texto-da-fileira {
        flex: 1 1 calc(100% - 40px);
      }
      .fileira-da-home .controles {
        gap: 4px;
        margin-left: auto;
      }
    }
    .editar-fileira:hover .lapis {
      color: var(--color-abeto);
    }
    /* Onde entra o primeiro nome de cada líder. */
    .nome-do-lider {
      display: inline-block;
      padding: 0 7px;
      border-radius: 999px;
      background: var(--color-abeto);
      color: #fff;
      font-size: 0.8em;
      font-weight: 600;
      line-height: 1.6;
      vertical-align: 0.1em;
      white-space: nowrap;
    }
    .criar-fileira {
      display: flex;
      width: 100%;
      min-height: 56px;
      align-items: center;
      justify-content: center;
      gap: 10px;
      margin-top: 12px;
      padding: 8px 18px;
      border: 1.5px dashed var(--color-abeto-3);
      border-radius: 16px;
      color: var(--color-abeto);
      font-size: 15.5px;
      font-weight: 600;
      text-align: center;
      text-wrap: balance;
      transition: background-color 160ms, border-color 160ms;
    }
    .criar-fileira:hover {
      border-color: var(--color-abeto);
      background: var(--color-nevoa);
    }
    .criar-fileira:focus-visible {
      outline: 2px solid var(--color-abeto);
      outline-offset: 2px;
    }
  `,
  template: `
    <main class="mx-auto max-w-pagina px-4 pt-6 pb-24 sm:px-6 lg:px-8 sm:pt-8">
      <app-conteudos-abas atual="home" />
      <div class="mt-6 max-w-2xl">
        <p class="rotulo text-brasa-escura">Portal do Líder</p>
        <h1 class="display mt-2 text-[40px] leading-none font-bold sm:text-[52px]">Home do portal</h1>
        <p class="mt-3 text-[16px] leading-snug text-abeto-2">O que o líder vê ao entrar: o conteúdo em destaque no topo e as fileiras, na ordem. As coleções são seleções que vocês montam.</p>
      </div>

      @if (falhou()) {
        <!-- Se um dos pedidos falha, a página diz e oferece tentar de novo (antes, o carregando girava para sempre). -->
        <div class="mt-10 rounded-[20px] bg-white px-6 py-8 text-center ring-1 ring-linha lg:mx-auto lg:max-w-xl" role="alert">
          <p class="text-[16px] font-semibold">Não deu para carregar a home do portal.</p>
          <p class="mt-1 text-[15px] text-abeto-2">Confira sua conexão e tente de novo.</p>
          <button type="button" class="botao-secundario mt-4" (click)="recarregar()">Tentar de novo</button>
        </div>
      } @else if (carregando()) {
        <div class="mt-10 grid place-items-center py-16" aria-busy="true">
          <span class="size-8 animate-spin rounded-full border-[3px] border-linha border-t-abeto" aria-hidden="true"></span>
          <span class="sr-only">Carregando a home…</span>
        </div>
      } @else {
        <div class="mt-8 grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start">
          <!-- O destaque e as fileiras: salvam juntos. -->
          <section class="bloco" aria-labelledby="titulo-destaque">
            <h2 id="titulo-destaque" class="bloco-titulo">Destaque do topo</h2>
            <p class="ajuda mt-1">O conteúdo que abre a home, grande, com o trailer tocando sem som. Só aparece se estiver publicado.</p>
            <label for="destaque" class="campo-rotulo mt-4">Conteúdo</label>
            <select #campoDestaque id="destaque" class="campo" (change)="destaque.set(campoDestaque.value ? +campoDestaque.value : null)">
              <option value="" [selected]="destaque() === null">Escolher sozinho (o mais popular publicado)</option>
              @for (c of conteudos(); track c.id) {
                <option [value]="c.id" [selected]="destaque() === c.id">{{ c.nome }}{{ c.estado !== 'PUBLICADO' ? ' (' + estados[c.estado].rotulo.toLowerCase() + ')' : '' }}</option>
              }
            </select>
            @if (conteudoEmDestaque(); as c) {
              <div class="mt-3 flex items-center gap-3">
                <div class="miniatura-capa">
                  @if (capaDe(c); as url) {
                    <img [src]="url" alt="" />
                  }
                </div>
                <p class="text-[14px] leading-snug">
                  <span class="font-semibold">{{ c.nome }}</span>
                  @if (c.estado !== 'PUBLICADO') {
                    <span class="aviso-falta mt-1 block">Ainda não está publicado: o portal escolhe outro até publicar.</span>
                  }
                </p>
              </div>
            }
            <label for="frase" class="campo-rotulo mt-4">Frase do destaque <span class="font-normal text-abeto-2">(opcional)</span></label>
            <input #campoFrase id="frase" class="campo" maxlength="200" placeholder="Ex.: O conteúdo mais visto pelos líderes no platô" [value]="frase()" (input)="frase.set(campoFrase.value)" />

            <h2 class="bloco-titulo mt-8">Fileiras, na ordem</h2>
            <p class="ajuda mt-1">De cima para baixo, como o líder vê. Uma fileira vazia (sem conteúdos para ele) não aparece. Toque numa fileira com o lápis para editar.</p>
            <ol class="mt-4 space-y-2">
              @for (f of fileiras(); track f; let i = $index; let primeiro = $first; let ultimo = $last) {
                <li class="fileira fileira-da-home">
                  <span class="numero" aria-hidden="true">{{ i + 1 }}</span>
                  @if (editavel(f)) {
                    <button type="button" class="editar-fileira texto-da-fileira" [attr.data-fileira]="f" data-acao="editar" (click)="editar(f)">
                      <span class="sr-only">Editar a fileira </span>
                      <span class="block text-[15px] leading-snug font-semibold"
                        >@for (p of pedacosDoNome(f); track $index) {@if (p.lider) {<span class="whitespace-nowrap"><span class="nome-do-lider">nome do líder</span>{{ p.texto }}</span>} @else {<span>{{ p.texto }}</span>}}<span class="whitespace-nowrap"
                          >&nbsp;<svg class="lapis" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4z" stroke-linejoin="round" /><path d="M13.5 6.5l4 4" /></svg></span
                      ></span>
                      <span class="block text-[12.5px] leading-snug text-abeto-2">{{ descricaoDaFileira(f) }}</span>
                    </button>
                  } @else {
                    <span class="texto-da-fileira min-w-0 flex-1">
                      <span class="block text-[15px] leading-snug font-semibold">{{ nomeDaFileira(f) }}</span>
                      <span class="block text-[12.5px] leading-snug text-abeto-2">{{ descricaoDaFileira(f) }}</span>
                    </span>
                  }
                  <span class="controles">
                    <button type="button" class="botao-icone" [attr.data-fileira]="f" data-acao="subir" [disabled]="primeiro" (click)="mover(i, -1)" [attr.aria-label]="'Subir ' + nomeDaFileira(f)">
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M6 15l6-6 6 6" stroke-linecap="round" stroke-linejoin="round" /></svg>
                    </button>
                    <button type="button" class="botao-icone" [attr.data-fileira]="f" data-acao="descer" [disabled]="ultimo" (click)="mover(i, 1)" [attr.aria-label]="'Descer ' + nomeDaFileira(f)">
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M6 9l6 6 6-6" stroke-linecap="round" stroke-linejoin="round" /></svg>
                    </button>
                    <button type="button" class="botao-icone perigo" [attr.data-fileira]="f" data-acao="tirar" (click)="tirar(i)" [attr.aria-label]="'Tirar ' + nomeDaFileira(f)">
                      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke-linecap="round" /></svg>
                    </button>
                  </span>
                </li>
              } @empty {
                <li class="ajuda rounded-2xl bg-nevoa-2 px-4 py-4">Nenhuma fileira: a home mostra só o destaque. Crie uma ou adicione uma pronta.</li>
              }
            </ol>
            <button #botaoCriar type="button" class="criar-fileira" (click)="criarFileira()">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M12 5v14M5 12h14" stroke-linecap="round" /></svg>
              Criar fileira personalizada
            </button>
            @if (gruposDisponiveis().length) {
              <label for="nova-fileira" class="sr-only">Adicionar uma fileira pronta</label>
              <select #campoNova id="nova-fileira" class="campo mt-2" (change)="adicionar(campoNova)">
                <option value="">+ Adicionar uma fileira pronta…</option>
                @for (g of gruposDisponiveis(); track g.rotulo) {
                  <optgroup [label]="g.rotulo">
                    @for (f of g.codigos; track f) {
                      <option [value]="f">{{ rotuloDaOpcao(f) }}</option>
                    }
                  </optgroup>
                }
              </select>
            }
            <p class="sr-only" aria-live="polite">{{ avisoDaLista() }}</p>

            @if (erroDaHome(); as e) {
              <p class="erro-campo" role="alert">{{ e }}</p>
            }
            @if (homeSuja()) {
              <div class="barra-salvar" role="region" aria-label="Alterações não salvas">
                <span>A home mudou: falta salvar.</span>
                <span class="flex gap-1">
                  <button type="button" class="descartar" (click)="desfazerHome()">Desfazer</button>
                  <button type="button" class="salvar" [disabled]="salvandoHome()" (click)="salvarHome()">{{ salvandoHome() ? 'Salvando…' : 'Salvar' }}</button>
                </span>
              </div>
            } @else if (salvouHome()) {
              <p class="mt-4 text-[14px] font-semibold text-[#17714A]" role="status">Home salva. Os líderes veem assim na próxima vez que abrirem o portal.</p>
            }
          </section>

          <!-- As coleções. -->
          <section class="bloco" aria-labelledby="titulo-colecoes">
            <div class="flex flex-wrap items-start justify-between gap-3">
              <div class="min-w-0">
                <h2 id="titulo-colecoes" class="bloco-titulo">Coleções</h2>
                <p class="ajuda mt-1">Uma seleção de conteúdos com nome próprio. Para aparecer, publique a coleção e ponha a fileira dela na home.</p>
              </div>
              <button type="button" class="botao-pequeno" (click)="abrirColecao(null)">Nova coleção</button>
            </div>
            <ul class="mt-4 space-y-2">
              @for (c of colecoes(); track c.id) {
                <li>
                  <button type="button" class="fileira w-full gap-3 text-left" (click)="abrirColecao(c)">
                    <span class="miniatura-fundo" aria-hidden="true">
                      @if (c.fundo) {
                        <img [src]="miniaturaDoFundo(c.fundo)" alt="" loading="lazy" [style.object-position]="c.fundo.focoX + '% ' + c.fundo.focoY + '%'" />
                      }
                    </span>
                    <span class="min-w-0 flex-1">
                      <span class="nome-colecao block">
                        @if (c.nomeDeCima) {
                          <span class="block text-[14px] font-semibold">{{ c.nomeDeCima }}</span>
                        }
                        <span class="block text-[22px] font-bold">{{ c.nomeDeBaixo || c.nome }}</span>
                      </span>
                      <span class="mt-1 block text-[12.5px] text-abeto-2">{{ c.conteudos.length === 1 ? '1 conteúdo' : c.conteudos.length + ' conteúdos' }} · {{ c.publicada ? 'publicada' : 'rascunho' }}{{ c.fundo ? ' · com imagem de fundo' : '' }}</span>
                    </span>
                    <svg class="mr-2 shrink-0 text-abeto-3" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M9 5l7 7-7 7" stroke-linecap="round" stroke-linejoin="round" /></svg>
                  </button>
                </li>
              } @empty {
                <li class="ajuda">Nenhuma coleção ainda.</li>
              }
            </ul>
          </section>
        </div>
      }
    </main>

    <!-- Editar uma coleção. -->
    <dialog #dialogo class="dialogo dialogo-largo dialogo-medio" aria-labelledby="titulo-colecao">
      @if (colecao(); as c) {
        <form class="flex h-full flex-col" (submit)="$event.preventDefault(); salvarColecao()">
          <div class="relative min-h-0 flex-1 overflow-y-auto px-5 pt-5 pb-4 sm:px-7 sm:pt-7">
            <h2 id="titulo-colecao" class="display text-[26px] leading-tight font-bold">{{ c.id ? 'Editar coleção' : 'Nova coleção' }}</h2>
            <label for="nome-colecao" class="campo-rotulo mt-5">Nome</label>
            <input #campoNomeColecao id="nome-colecao" class="campo" maxlength="80" [value]="c.nome" (input)="alterarColecao({ nome: campoNomeColecao.value })" />
            <div class="mt-4 grid gap-3 sm:grid-cols-2">
              <label class="block">
                <span class="campo-rotulo">Linha de cima <span class="font-normal text-abeto-2">(leve)</span></span>
                <input #campoCima class="campo" maxlength="40" placeholder="Rota da" [value]="c.nomeDeCima" (input)="alterarColecao({ nomeDeCima: campoCima.value })" />
              </label>
              <label class="block">
                <span class="campo-rotulo">Linha de baixo <span class="font-normal text-abeto-2">(grande)</span></span>
                <input #campoBaixo class="campo" maxlength="40" placeholder="Ascensão" [value]="c.nomeDeBaixo" (input)="alterarColecao({ nomeDeBaixo: campoBaixo.value })" />
              </label>
            </div>
            <label for="descricao-colecao" class="campo-rotulo mt-4">Descrição</label>
            <textarea #campoDescricao id="descricao-colecao" class="area" rows="3" maxlength="400" [value]="c.descricao" (input)="alterarColecao({ descricao: campoDescricao.value })"></textarea>
            <label class="mt-3 flex min-h-12 items-center gap-3 text-[15px] font-semibold">
              <input type="checkbox" class="size-5 accent-[var(--color-abeto)]" [checked]="c.publicada" (change)="alterarColecao({ publicada: $any($event.target).checked })" />
              Publicada (aparece no portal, se a fileira dela estiver na home)
            </label>

            <h3 class="campo-rotulo mt-5">Conteúdos, na ordem</h3>
            <ol class="space-y-2">
              @for (id of c.conteudos; track id; let i = $index; let primeiro = $first; let ultimo = $last) {
                @let conteudo = porId().get(id);
                <li class="fileira">
                  <span class="numero" aria-hidden="true">{{ i + 1 }}</span>
                  <span class="min-w-0 flex-1 text-[14.5px] leading-snug font-semibold">
                    {{ conteudo?.nome ?? 'Conteúdo apagado' }}
                    @if (conteudo && conteudo.estado !== 'PUBLICADO') {
                      <span class="block text-[12.5px] font-normal text-abeto-2">{{ estados[conteudo.estado].rotulo }}: só aparece depois de publicado</span>
                    }
                  </span>
                  <button type="button" class="botao-icone" [disabled]="primeiro" (click)="moverNaColecao(i, -1)" aria-label="Subir">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M6 15l6-6 6 6" stroke-linecap="round" stroke-linejoin="round" /></svg>
                  </button>
                  <button type="button" class="botao-icone" [disabled]="ultimo" (click)="moverNaColecao(i, 1)" aria-label="Descer">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M6 9l6 6 6-6" stroke-linecap="round" stroke-linejoin="round" /></svg>
                  </button>
                  <button type="button" class="botao-icone perigo" (click)="tirarDaColecao(i)" [attr.aria-label]="'Tirar ' + (conteudo?.nome ?? 'o conteúdo')">
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke-linecap="round" /></svg>
                  </button>
                </li>
              } @empty {
                <li class="ajuda">Nenhum conteúdo ainda.</li>
              }
            </ol>
            <label for="adicionar-conteudo" class="sr-only">Adicionar conteúdo à coleção</label>
            <select #campoConteudo id="adicionar-conteudo" class="campo mt-3" (change)="adicionarNaColecao(campoConteudo)">
              <option value="">+ Adicionar conteúdo…</option>
              @for (conteudo of conteudos(); track conteudo.id) {
                @if (!c.conteudos.includes(conteudo.id)) {
                  <option [value]="conteudo.id">{{ conteudo.nome }}</option>
                }
              }
            </select>

            <app-colecao-fundo
              [colecaoId]="c.id"
              [fundo]="c.fundo"
              [nomeDeCima]="c.nomeDeCima"
              [nomeDeBaixo]="c.nomeDeBaixo || c.nome"
              (mudou)="fundoMudou($event)"
            />

            @if (criada()) {
              <p class="mt-5 text-[14px] font-semibold text-[#17714A]" role="status">Coleção criada. Se quiser, escolha agora a imagem de fundo.</p>
            }
            @if (erroDaColecao(); as e) {
              <p class="erro-campo" role="alert">{{ e }}</p>
            }
          </div>
          <div class="flex flex-col-reverse gap-2 border-t border-linha px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-7">
            @if (c.id) {
              <button type="button" class="botao-pequeno perigo" [disabled]="salvandoColecao()" (click)="apagarColecao()">Apagar a coleção</button>
            } @else {
              <span></span>
            }
            <div class="flex flex-col-reverse gap-2 sm:flex-row">
              <button type="button" class="botao-secundario" (click)="dialogo.close()">Fechar</button>
              <button type="submit" class="botao-primario" [disabled]="salvandoColecao()">{{ salvandoColecao() ? 'Salvando…' : 'Salvar' }}</button>
            </div>
          </div>
        </form>
      }
    </dialog>

    <!-- Criar ou editar uma fileira personalizada (volta para a lista; vai ao servidor com a home). -->
    <app-fileira-dialogo [conteudos]="conteudos()" (pronta)="fileiraPronta($event)" />
  `,
})
export class VitrinePagina {
  private readonly api = inject(ConteudosApi);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');
  private readonly fileiraDialogo = viewChild.required(FileiraDialogo);
  private readonly botaoCriar = viewChild<ElementRef<HTMLButtonElement>>('botaoCriar');

  protected readonly estados = ESTADOS;

  private readonly lista = resource({ loader: () => this.api.lista() });
  private readonly vitrine = resource({ loader: () => this.api.vitrine() });
  private readonly todasAsColecoes = resource({ loader: () => this.api.colecoes() });
  private readonly todosOsMentores = resource({ loader: () => this.api.mentores() });
  private readonly todosOsTemas = resource({ loader: () => this.api.temas() });
  private readonly todasAsCategorias = resource({ loader: () => this.api.categorias() });
  private readonly recursos = [this.lista, this.vitrine, this.todasAsColecoes, this.todosOsMentores, this.todosOsTemas, this.todasAsCategorias];
  protected readonly falhou = computed(() => this.recursos.some((r) => !!r.error()));
  /** Pede de novo só o que falhou. */
  protected recarregar(): void {
    for (const r of this.recursos) if (r.error()) r.reload();
  }

  protected readonly carregando = computed(
    () =>
      !this.lista.hasValue() ||
      !this.vitrine.hasValue() ||
      !this.todasAsColecoes.hasValue() ||
      !this.todosOsMentores.hasValue() ||
      !this.todosOsTemas.hasValue() ||
      !this.todasAsCategorias.hasValue(),
  );
  protected readonly conteudos = computed(() => (this.lista.hasValue() ? [...this.lista.value()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')) : []));
  protected readonly porId = computed(() => new Map(this.conteudos().map((c) => [c.id, c])));
  protected readonly colecoes = computed(() => (this.todasAsColecoes.hasValue() ? this.todasAsColecoes.value() : []));
  /** Pelo nome, como a aba Mentores. */
  protected readonly mentores = computed<MentorResumo[]>(() => (this.todosOsMentores.hasValue() ? this.todosOsMentores.value() : []));
  /** Na ordem da aba Temas: pela dimensão do diagnóstico, depois pelo nome. */
  protected readonly temas = computed<TemaResumo[]>(() => (this.todosOsTemas.hasValue() ? this.todosOsTemas.value().temas : []));
  /** Na ordem da aba Categorias (a do menu do portal). */
  protected readonly categorias = computed<CategoriaResumo[]>(() => (this.todasAsCategorias.hasValue() ? this.todasAsCategorias.value() : []));

  // ---------------------------------------------------------------- destaque e fileiras
  protected readonly destaque = linkedSignal(() => (this.vitrine.hasValue() ? (this.vitrine.value().destaque?.id ?? null) : null));
  protected readonly frase = linkedSignal(() => (this.vitrine.hasValue() ? this.vitrine.value().frase : ''));
  protected readonly fileiras = linkedSignal(() => (this.vitrine.hasValue() ? [...this.vitrine.value().fileiras] : []));
  /** As fileiras personalizadas, pela chave do código na lista (o id, ou "nova-N" antes de salvar). */
  protected readonly personalizadas = linkedSignal(() => (this.vitrine.hasValue() ? paraEdicao(this.vitrine.value().personalizadas) : {}));
  /** A chave da personalizada aberta na janela (nula: criando uma nova). */
  private editando: string | null = null;
  private novas = 0;
  protected readonly avisoDaLista = signal('');
  protected readonly conteudoEmDestaque = computed(() => {
    const id = this.destaque();
    return id === null ? null : (this.porId().get(id) ?? null);
  });
  protected readonly homeSuja = computed(() => {
    if (!this.vitrine.hasValue()) return false;
    const v = this.vitrine.value();
    return (
      (v.destaque?.id ?? null) !== this.destaque() ||
      v.frase !== this.frase() ||
      JSON.stringify(v.fileiras) !== JSON.stringify(this.fileiras()) ||
      JSON.stringify(naOrdem(v.fileiras, paraEdicao(v.personalizadas))) !== JSON.stringify(naOrdem(this.fileiras(), this.personalizadas()))
    );
  });
  /** As fileiras prontas que ainda não estão na lista, em grupos (cada um com o seu título no select). */
  protected readonly gruposDisponiveis = computed(() => {
    const atuais = new Set(this.fileiras());
    const grupos = [
      { rotulo: 'Automáticas', codigos: Object.keys(FILEIRAS_AUTOMATICAS) },
      { rotulo: 'Categorias', codigos: this.categorias().map((k) => CATEGORIA + k.slug) },
      { rotulo: 'Mentores', codigos: this.mentores().map((m) => MENTOR + m.id) },
      { rotulo: 'Coleções', codigos: this.colecoes().map((c) => `COLECAO:${c.slug}`) },
      { rotulo: 'Temas', codigos: this.temas().map((t) => TEMA + t.nome) },
    ];
    return grupos.map((g) => ({ ...g, codigos: g.codigos.filter((f) => !atuais.has(f)) })).filter((g) => g.codigos.length);
  });
  protected readonly salvandoHome = signal(false);
  protected readonly salvouHome = signal(false);
  protected readonly erroDaHome = signal<string | null>(null);

  private personalizada(f: string): FileiraEditada | null {
    return f.startsWith(FILEIRA) ? (this.personalizadas()[f.slice(FILEIRA.length)] ?? null) : null;
  }

  private colecaoDa(f: string): Colecao | null {
    return f.startsWith('COLECAO:') ? (this.colecoes().find((x) => x.slug === f.slice(8)) ?? null) : null;
  }

  private mentorDa(f: string): MentorResumo | null {
    return f.startsWith(MENTOR) ? (this.mentores().find((m) => String(m.id) === f.slice(MENTOR.length)) ?? null) : null;
  }

  private categoriaDa(f: string): CategoriaResumo | null {
    return f.startsWith(CATEGORIA) ? (this.categorias().find((k) => k.slug === f.slice(CATEGORIA.length)) ?? null) : null;
  }

  private temaDa(f: string): TemaResumo | null {
    return f.startsWith(TEMA) ? (this.temas().find((t) => t.nome === f.slice(TEMA.length)) ?? null) : null;
  }

  /** O nome em texto (para os rótulos dos botões): o marcador vira "nome do líder". */
  protected nomeDaFileira(f: string): string {
    if (FILEIRAS_AUTOMATICAS[f]) return FILEIRAS_AUTOMATICAS[f].nome;
    if (f.startsWith(FILEIRA)) return rotuloDoNome(this.personalizada(f)?.nome ?? 'Fileira personalizada');
    if (f.startsWith(MENTOR)) return `Com ${this.mentorDa(f)?.nome ?? 'um mentor'}`;
    if (f.startsWith('COLECAO:')) return `Coleção: ${this.colecaoDa(f)?.nome ?? f.slice(8)}`;
    if (f.startsWith(CATEGORIA)) return `Categoria: ${this.categoriaDa(f)?.plural ?? f.slice(CATEGORIA.length)}`;
    return `Tema: ${f.slice(TEMA.length)}`;
  }

  /** O nome no select, dentro do grupo: sem o "Coleção:" e o "Tema:" da lista (o título do grupo já diz). */
  protected rotuloDaOpcao(f: string): string {
    if (f.startsWith('COLECAO:')) return this.colecaoDa(f)?.nome ?? f.slice(8);
    if (f.startsWith(CATEGORIA)) return this.categoriaDa(f)?.plural ?? f.slice(CATEGORIA.length);
    if (f.startsWith(TEMA)) return f.slice(TEMA.length);
    return this.nomeDaFileira(f);
  }

  /**
   * O nome em pedaços, para a lista mostrar o nome do líder como uma etiqueta. A pontuação logo depois
   * do marcador vai junto com a etiqueta (no texto dela), para a linha não começar com a vírgula.
   */
  protected pedacosDoNome(f: string): { texto: string; lider: boolean }[] {
    const nome = this.personalizada(f)?.nome;
    if (nome === undefined) return [{ texto: this.nomeDaFileira(f), lider: false }];
    return nome.split(MARCADOR_DO_NOME).flatMap((texto, i) => {
      const colada = i ? (/^[,.!?;:]+/.exec(texto)?.[0] ?? '') : '';
      const resto = texto.slice(colada.length);
      return [...(i ? [{ texto: colada, lider: true }] : []), ...(resto ? [{ texto: resto, lider: false }] : [])];
    });
  }

  protected descricaoDaFileira(f: string): string {
    if (FILEIRAS_AUTOMATICAS[f]) return FILEIRAS_AUTOMATICAS[f].descricao;
    if (f.startsWith(FILEIRA)) {
      const p = this.personalizada(f);
      const conteudos = (p?.conteudos ?? []).map((id) => this.porId().get(id)).filter((c): c is ConteudoResumo => !!c);
      if (!conteudos.length) return 'Nenhum conteúdo: não aparece no portal.';
      const rascunhos = conteudos.filter((c) => c.estado === 'RASCUNHO').length;
      const partes = [conteudos.length === 1 ? '1 conteúdo' : `${conteudos.length} conteúdos`];
      if (p?.numerada) partes.push('numerada');
      if (rascunhos === conteudos.length) partes.push('só rascunhos: não aparece ainda');
      else if (rascunhos) partes.push(rascunhos === 1 ? '1 em rascunho' : `${rascunhos} em rascunho`);
      return partes.join(' · ');
    }
    if (f.startsWith(MENTOR)) {
      const m = this.mentorDa(f);
      const publicados = m ? this.conteudos().filter((c) => c.estado === 'PUBLICADO' && c.mentores.includes(m.nome)).length : 0;
      if (!publicados) return 'Nenhum conteúdo publicado: não aparece.';
      return `${publicados === 1 ? '1 conteúdo publicado' : `${publicados} conteúdos publicados`}, os mais vistos primeiro.`;
    }
    if (f.startsWith('COLECAO:')) {
      const c = this.colecaoDa(f);
      return c && !c.publicada ? 'Coleção ainda não publicada: não aparece.' : 'Os conteúdos da coleção, na ordem escolhida.';
    }
    // A de uma categoria: aparece com o nome dela (o plural) e os conteúdos publicados, os mais vistos primeiro.
    if (f.startsWith(CATEGORIA)) {
      const publicados = this.categoriaDa(f)?.publicados ?? 0;
      if (!publicados) return 'Nenhum conteúdo publicado: não aparece.';
      return `${publicados === 1 ? '1 conteúdo publicado' : `${publicados} conteúdos publicados`}, os mais vistos primeiro.`;
    }
    // A de um tema: o título próprio (aba Temas), se tiver, e quantos conteúdos publicados ela mostra.
    const t = this.temaDa(f);
    const titulo = t?.nomeNaHome ? `Aparece como “${t.nomeNaHome}” · ` : '';
    const publicados = t?.publicados ?? 0;
    if (!publicados) return `${titulo}Nenhum conteúdo publicado: não aparece.`;
    return `${titulo}${publicados === 1 ? '1 conteúdo publicado' : `${publicados} conteúdos publicados`}, os mais vistos primeiro.`;
  }

  /** As personalizadas e as coleções abrem para editar (as automáticas e os temas não têm o que mudar). */
  protected editavel(f: string): boolean {
    return !!this.personalizada(f) || !!this.colecaoDa(f);
  }

  protected editar(f: string): void {
    const p = this.personalizada(f);
    if (p) {
      this.editando = f.slice(FILEIRA.length);
      this.fileiraDialogo().abrir(p);
      return;
    }
    const c = this.colecaoDa(f);
    if (c) this.abrirColecao(c);
  }

  protected criarFileira(): void {
    this.editando = null;
    this.fileiraDialogo().abrir(null);
  }

  /** A janela devolveu a fileira: entra na lista (nova, no fim) e a home fica por salvar. */
  protected fileiraPronta(f: FileiraEditada): void {
    const chave = this.editando ?? `nova-${++this.novas}`;
    const nova = this.editando === null;
    this.editando = null;
    this.salvouHome.set(false);
    this.erroDaHome.set(null);
    this.personalizadas.update((ps) => ({ ...ps, [chave]: f }));
    if (nova) {
      this.fileiras.update((fs) => [...fs, FILEIRA + chave]);
      this.avisoDaLista.set(`Fileira "${rotuloDoNome(f.nome)}" criada no fim da lista. Falta salvar a home.`);
    } else {
      this.avisoDaLista.set(`Fileira "${rotuloDoNome(f.nome)}" alterada. Falta salvar a home.`);
    }
  }

  protected mover(i: number, passo: number): void {
    const f = this.fileiras()[i];
    this.salvouHome.set(false);
    this.fileiras.update((fs) => trocar(fs, i, i + passo));
    this.avisoDaLista.set(`${this.nomeDaFileira(f)} foi para a posição ${i + passo + 1}.`);
    // A fileira muda de lugar: o foco segue com ela (no mesmo botão ou, na ponta, no outro).
    this.focarDepois(() => {
      const mesmo = this.naLista(f, passo < 0 ? 'subir' : 'descer');
      return mesmo && !mesmo.disabled ? mesmo : this.naLista(f, passo < 0 ? 'descer' : 'subir');
    });
  }

  protected tirar(i: number): void {
    const f = this.fileiras()[i];
    // Uma personalizada já salva é apagada ao salvar a home: pergunta antes (o X fica colado no "descer").
    if (f.startsWith(FILEIRA) && /^\d+$/.test(f.slice(FILEIRA.length))) {
      if (!confirm(`Tirar a fileira "${this.nomeDaFileira(f)}" da home? Ela é apagada quando você salvar.`)) return;
    }
    this.salvouHome.set(false);
    this.fileiras.update((fs) => fs.filter((_, j) => j !== i));
    this.avisoDaLista.set(`${this.nomeDaFileira(f)} saiu da home.`);
    this.focarDepois(() => {
      const botoes = this.host.nativeElement.querySelectorAll<HTMLButtonElement>('[data-fileira][data-acao="tirar"]');
      return botoes[Math.min(i, botoes.length - 1)] ?? this.botaoCriar()?.nativeElement ?? null;
    });
  }

  protected adicionar(campo: HTMLSelectElement): void {
    const f = campo.value;
    campo.value = '';
    if (!f) return;
    this.salvouHome.set(false);
    this.fileiras.update((fs) => [...fs, f]);
    this.avisoDaLista.set(`${this.nomeDaFileira(f)} entrou no fim da lista. Falta salvar a home.`);
  }

  protected desfazerHome(): void {
    if (!this.vitrine.hasValue()) return;
    const v = this.vitrine.value();
    this.destaque.set(v.destaque?.id ?? null);
    this.frase.set(v.frase);
    this.fileiras.set([...v.fileiras]);
    this.personalizadas.set(paraEdicao(v.personalizadas));
    this.erroDaHome.set(null);
    this.avisoDaLista.set('A home voltou a ser a que está salva.');
  }

  protected async salvarHome(): Promise<void> {
    this.salvandoHome.set(true);
    this.erroDaHome.set(null);
    try {
      const mapa = this.personalizadas();
      const personalizadas: FileiraParaSalvar[] = this.fileiras()
        .filter((f) => f.startsWith(FILEIRA))
        .flatMap((f) => {
          const chave = f.slice(FILEIRA.length);
          const p = mapa[chave];
          return p ? [{ chave, nome: p.nome, frase: p.frase, numerada: p.numerada, conteudos: p.conteudos }] : [];
        });
      const v = await this.api.salvarVitrine(this.destaque(), this.frase().trim(), this.fileiras(), personalizadas);
      this.vitrine.set(v);
      this.salvouHome.set(true);
    } catch (e) {
      // Aqui não há campo para destacar: vale a primeira mensagem de campo que o servidor mandar.
      const problema = problemaDe(e);
      this.erroDaHome.set(Object.values(problema.campos ?? {})[0] ?? problema.detail ?? 'Não deu para salvar a home.');
    } finally {
      this.salvandoHome.set(false);
    }
  }

  protected capaDe(c: ConteudoResumo): string | null {
    return c.capa ? urlDaImagem(c.capa, 640) : null;
  }

  private naLista(f: string, acao: string): HTMLButtonElement | null {
    const botoes = this.host.nativeElement.querySelectorAll<HTMLButtonElement>(`[data-fileira][data-acao="${acao}"]`);
    return [...botoes].find((b) => b.dataset['fileira'] === f) ?? null;
  }

  private focarDepois(alvo: () => HTMLElement | null): void {
    afterNextRender({ write: () => alvo()?.focus() }, { injector: this.injector });
  }

  // ---------------------------------------------------------------- coleções
  protected readonly colecao = signal<ColecaoEditada | null>(null);
  protected readonly salvandoColecao = signal(false);
  protected readonly erroDaColecao = signal<string | null>(null);
  /** Acabou de criar: a janela fica aberta para a imagem de fundo (que precisa da coleção salva). */
  protected readonly criada = signal(false);

  protected abrirColecao(c: Colecao | null): void {
    this.colecao.set(
      c
        ? {
            id: c.id,
            nome: c.nome,
            nomeDeCima: c.nomeDeCima,
            nomeDeBaixo: c.nomeDeBaixo,
            descricao: c.descricao,
            publicada: c.publicada,
            conteudos: c.conteudos.map((x) => x.id),
            fundo: c.fundo,
          }
        : { id: null, nome: '', nomeDeCima: '', nomeDeBaixo: '', descricao: '', publicada: false, conteudos: [], fundo: null },
    );
    this.erroDaColecao.set(null);
    this.criada.set(false);
    this.dialogo().nativeElement.showModal();
  }

  protected miniaturaDoFundo(fundo: Imagem): string {
    return urlDaImagem(fundo, 640);
  }

  /** A imagem de fundo foi trocada, focada ou tirada (já está salva): a janela e a lista mostram. */
  protected fundoMudou(nova: Colecao): void {
    this.colecao.update((c) => (c && c.id === nova.id ? { ...c, fundo: nova.fundo } : c));
    if (this.todasAsColecoes.hasValue()) {
      this.todasAsColecoes.set(this.todasAsColecoes.value().map((x) => (x.id === nova.id ? { ...x, fundo: nova.fundo } : x)));
    }
  }

  protected alterarColecao(mudanca: Partial<ColecaoEditada>): void {
    this.colecao.update((c) => (c ? { ...c, ...mudanca } : c));
  }

  protected moverNaColecao(i: number, passo: number): void {
    this.colecao.update((c) => (c ? { ...c, conteudos: trocar(c.conteudos, i, i + passo) } : c));
  }

  protected tirarDaColecao(i: number): void {
    this.colecao.update((c) => (c ? { ...c, conteudos: c.conteudos.filter((_, j) => j !== i) } : c));
  }

  protected adicionarNaColecao(campo: HTMLSelectElement): void {
    const id = Number(campo.value);
    campo.value = '';
    if (!id) return;
    this.colecao.update((c) => (c && !c.conteudos.includes(id) ? { ...c, conteudos: [...c.conteudos, id] } : c));
  }

  protected async salvarColecao(): Promise<void> {
    const c = this.colecao();
    if (!c) return;
    if (!c.nome.trim()) {
      this.erroDaColecao.set('Dê um nome à coleção.');
      return;
    }
    this.salvandoColecao.set(true);
    this.erroDaColecao.set(null);
    try {
      const corpo = { nome: c.nome.trim(), nomeDeCima: c.nomeDeCima.trim(), nomeDeBaixo: c.nomeDeBaixo.trim(), descricao: c.descricao.trim(), publicada: c.publicada, conteudos: c.conteudos };
      if (c.id) {
        await this.api.salvarColecao(c.id, corpo);
        this.todasAsColecoes.reload();
        this.dialogo().nativeElement.close();
      } else {
        const nova = await this.api.criarColecao(corpo);
        this.todasAsColecoes.reload();
        this.colecao.update((x) => (x ? { ...x, id: nova.id, fundo: nova.fundo } : x));
        this.criada.set(true);
      }
    } catch (e) {
      this.erroDaColecao.set(problemaDe(e).detail ?? 'Não deu para salvar a coleção.');
    } finally {
      this.salvandoColecao.set(false);
    }
  }

  protected async apagarColecao(): Promise<void> {
    const c = this.colecao();
    if (!c?.id || !confirm(`Apagar a coleção "${c.nome}"? A fileira dela sai da home.`)) return;
    this.salvandoColecao.set(true);
    try {
      await this.api.apagarColecao(c.id);
      this.todasAsColecoes.reload();
      this.vitrine.reload();
      this.dialogo().nativeElement.close();
    } catch (e) {
      this.erroDaColecao.set(problemaDe(e).detail ?? 'Não deu para apagar a coleção.');
    } finally {
      this.salvandoColecao.set(false);
    }
  }
}

function trocar<T>(lista: T[], de: number, para: number): T[] {
  if (para < 0 || para >= lista.length) return lista;
  const nova = [...lista];
  [nova[de], nova[para]] = [nova[para], nova[de]];
  return nova;
}
