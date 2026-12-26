import {
  coberta,
  daParaContar,
  esperaResposta,
  podeEditar,
  textoDe,
  type Combinado,
  type MensagemNaTela,
  type Olhares,
} from '@/dominio/mensagens';
import type { NomeDoIcone } from '@/ui/icones';

import { linkDe } from './texto';

/** O lugar de uma mensagem na tela (para o menu abrir em cima dela). */
export interface Lugar {
  x: number;
  y: number;
  largura: number;
  altura: number;
}

/** O que dá para fazer com uma mensagem. A conversa cria uma vez e todas as linhas usam. */
export interface AcoesDaConversa {
  abrirMenu: (m: MensagemNaTela, lugar: Lugar) => void;
  mostrar: (m: MensagemNaTela) => void;
  responder: (m: MensagemNaTela) => void;
  irPara: (seq: number) => void;
  copiar: (m: MensagemNaTela) => void;
  abrirLink: (link: string) => void;
  editar: (m: MensagemNaTela) => void;
  apagar: (m: MensagemNaTela) => void;
  virarCombinado: (m: MensagemNaTela) => void;
  denunciar: (m: MensagemNaTela) => void;
  ficarJunto: (c: Combinado) => void;
  contar: (c: Combinado) => void;
  desfazer: (c: Combinado) => void;
  responderOlhares: (o: Olhares) => void;
  tentarDeNovo: (m: MensagemNaTela) => void;
  desistir: (m: MensagemNaTela) => void;
}

export interface ItemDoMenu {
  chave: string;
  rotulo: string;
  icone: NomeDoIcone;
  tom?: 'claro' | 'perigo';
  aoTocar: () => void;
}

/** O que a conversa deixa fazer agora. */
export interface Permissoes {
  /** Dá para escrever (a conversa foi aceita e nada impede). */
  escrever: boolean;
  /** Dá para corrigir o que mandei: onde dá para escrever e no pedido que ainda espera. */
  editar: boolean;
  /** A outra pessoa ainda existe, ou o que ela escreveu ainda está guardado para uma denúncia. */
  denunciar: boolean;
}

/** As ações de uma mensagem, na ordem do menu. São as mesmas do leitor de tela. */
export function itensDaMensagem(m: MensagemNaTela, a: AcoesDaConversa, pode: Permissoes, agora: number): ItemDoMenu[] {
  const lida = !coberta(m);
  const copiar: ItemDoMenu[] =
    lida && textoDe(m) ? [{ chave: 'copiar', rotulo: 'Copiar', icone: 'copiar', aoTocar: () => a.copiar(m) }] : [];
  if (m.saida)
    return [
      ...(m.saida.situacao === 'falhou'
        ? [
            {
              chave: 'tentar',
              rotulo: 'Tentar de novo',
              icone: 'tentarDeNovo' as const,
              tom: 'claro' as const,
              aoTocar: () => a.tentarDeNovo(m),
            },
          ]
        : []),
      ...copiar,
      { chave: 'desistir', rotulo: 'Apagar', icone: 'lixeira', tom: 'perigo', aoTocar: () => a.desistir(m) },
    ];

  const denunciar: ItemDoMenu[] =
    !m.minha && pode.denunciar
      ? [{ chave: 'denunciar', rotulo: 'Denunciar', icone: 'denunciar', tom: 'perigo', aoTocar: () => a.denunciar(m) }]
      : [];
  if (m.apagada) return m.guardada ? denunciar : [];

  const itens: ItemDoMenu[] = [];
  const c = m.combinado;
  const o = m.olhares;
  if (m.tipo === 'combinado' && c && daParaContar(c))
    itens.push({
      chave: 'contar',
      rotulo: 'Contar como foi',
      icone: 'feito',
      tom: esperaResposta(c, agora) ? 'claro' : undefined,
      aoTocar: () => a.contar(c),
    });
  if (m.tipo === 'combinado' && c && !c.meu && c.situacao === 'aberto' && pode.escrever)
    itens.push({
      chave: 'junto',
      rotulo: c.junto ? 'Não estou mais junto' : 'Estou junto',
      icone: 'check',
      tom: 'claro',
      aoTocar: () => a.ficarJunto(c),
    });
  if (o && !o.minhaResposta && pode.escrever)
    itens.push({
      chave: 'olhares',
      rotulo: 'Escrever a minha resposta',
      icone: 'editar',
      tom: 'claro',
      aoTocar: () => a.responderOlhares(o),
    });
  if (pode.escrever) {
    if (lida && (m.tipo === 'texto' || m.tipo === 'trecho'))
      itens.push({
        chave: 'combinado',
        rotulo: 'Virar combinado',
        icone: 'combinado',
        tom: 'claro',
        aoTocar: () => a.virarCombinado(m),
      });
    itens.push({ chave: 'responder', rotulo: 'Responder', icone: 'responder', aoTocar: () => a.responder(m) });
  }
  itens.push(...copiar);
  const link = lida && m.tipo === 'texto' ? linkDe(m.texto) : null;
  if (link)
    itens.push({ chave: 'abrir', rotulo: 'Abrir o link', icone: 'abrirFora', aoTocar: () => a.abrirLink(link) });
  if (pode.editar && podeEditar(m, agora))
    itens.push({ chave: 'editar', rotulo: 'Editar', icone: 'editar', aoTocar: () => a.editar(m) });
  if (m.minha && m.tipo === 'combinado' && c?.situacao === 'aberto')
    itens.push({
      chave: 'desfazer',
      rotulo: 'Desfazer o combinado',
      icone: 'fechar',
      tom: 'perigo',
      aoTocar: () => a.desfazer(c),
    });
  else if (m.minha)
    itens.push({ chave: 'apagar', rotulo: 'Apagar', icone: 'lixeira', tom: 'perigo', aoTocar: () => a.apagar(m) });
  itens.push(...denunciar);
  return itens;
}
