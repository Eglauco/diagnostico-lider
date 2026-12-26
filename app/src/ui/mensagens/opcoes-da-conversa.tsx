import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';

import { desistirDaConversa } from '@/api/caixa-de-saida';
import { bloquear } from '@/api/comunidade';
import { limparConversa, mudarOpcoes, type OpcoesDaConversa as Opcoes } from '@/api/mensagens';
import { falhaDe } from '@/api/perguntas';
import { useSessao } from '@/api/sessao';
import { comoChamar, type SituacaoDaConversa } from '@/dominio/mensagens';
import { DialogoDeBloqueio, type AlvoParaBloquear } from '@/ui/bloquear';
import { tocar } from '@/ui/base';
import { Dialogo } from '@/ui/dialogo';
import { Folha, type ItemDaFolha } from '@/ui/folha';

import type { Aviso } from './aviso-rapido';
import { esquecerRascunhoDaqui } from './rascunho';

/** A conversa de que são as opções: a linha da lista ou a conversa aberta. */
export interface AlvoDasOpcoes {
  codigo: string;
  nome: string;
  /** A conta ainda existe: dá para bloquear. */
  existe: boolean;
  /** Ela existe, ou o que ela escreveu ainda está guardado para uma denúncia. */
  denunciavel: boolean;
  situacao: SituacaoDaConversa;
  silenciada: boolean;
  fixada: boolean;
  arquivada: boolean;
  naoLida: boolean;
  bloqueada: boolean;
}

/** As opções de uma conversa: as mesmas ao segurar uma linha da lista e nos três pontos da conversa. */
export function OpcoesDaConversa({
  alvo,
  antes = [],
  naConversa,
  aoFechar,
  aoSair,
  avisar,
}: {
  /** Nulo: fechada. */
  alvo: AlvoDasOpcoes | null;
  /** O que só a conversa aberta tem (buscar nela, os combinados e as aulas). */
  antes?: ItemDaFolha[];
  naConversa?: boolean;
  aoFechar: () => void;
  /** Limpou ou marcou como não lida: a conversa aberta fecha. */
  aoSair?: () => void;
  avisar: (aviso: Aviso) => void;
}) {
  const consultas = useQueryClient();
  const dono = useSessao().pessoa?.email ?? '';
  // O nome e as opções continuam na folha enquanto ela desce (o alvo já saiu).
  const [ultimo, setUltimo] = useState(alvo);
  if (alvo && alvo !== ultimo) setUltimo(alvo);
  const a = alvo ?? ultimo;
  const [limpando, setLimpando] = useState<AlvoDasOpcoes | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [bloqueando, setBloqueando] = useState<AlvoParaBloquear | null>(null);

  const falhou = (e: unknown) =>
    avisar({ texto: falhaDe(e, 'Não deu agora. Confira a internet e tente de novo.'), erro: true });

  function mudar(de: AlvoDasOpcoes, opcoes: Opcoes, recado?: string, desfazer?: Opcoes) {
    mudarOpcoes(consultas, de.codigo, opcoes).catch(falhou);
    if (recado)
      avisar({
        texto: recado,
        acao: desfazer
          ? { rotulo: 'Desfazer', aoTocar: () => void mudarOpcoes(consultas, de.codigo, desfazer).catch(falhou) }
          : undefined,
      });
  }

  async function limpar() {
    if (!limpando) return;
    setOcupado(true);
    setErro(null);
    try {
      await limparConversa(consultas, limpando.codigo);
      // O que ainda ia sair e o que estava começado eram desta conversa: saem com ela.
      desistirDaConversa(limpando.codigo);
      esquecerRascunhoDaqui(dono, limpando.codigo);
      tocar(true);
      setLimpando(null);
      avisar({ texto: 'Conversa limpa' });
      aoSair?.();
    } catch (e) {
      setErro(falhaDe(e, 'Não deu para limpar agora. Confira a internet e tente de novo.'));
    } finally {
      setOcupado(false);
    }
  }

  const primeiro = comoChamar(a?.nome ?? '');
  /** O que some ao limpar, e o que fica com a outra pessoa. */
  const textoDeLimpar = !a?.existe
    ? a?.situacao === 'nova'
      ? 'O pedido de quem excluiu a conta sai da sua lista.'
      : 'As mensagens somem para você.'
    : a.situacao === 'nova'
      ? `O pedido que ${primeiro} apagou sai da sua lista.`
      : `As mensagens somem só para você. ${primeiro} continua com a conversa.`;
  const itens: ItemDaFolha[] = !a
    ? []
    : [
        ...antes,
        ...(a.situacao === 'aceita' && a.existe
          ? [
              {
                chave: 'silenciar',
                rotulo: a.silenciada ? 'Voltar a avisar' : 'Silenciar',
                icone: a.silenciada ? ('sino' as const) : ('semAviso' as const),
                aoTocar: () =>
                  mudar(
                    a,
                    { silenciada: !a.silenciada },
                    a.silenciada ? 'Os avisos voltaram' : `As mensagens de ${primeiro} chegam sem avisar`,
                  ),
              },
            ]
          : []),
        // O pedido que a outra pessoa apagou sai da lista sozinho, em alguns dias: não há o que fixar nem o que ler depois.
        ...(a.situacao === 'nova'
          ? []
          : [
              {
                chave: 'fixar',
                rotulo: a.fixada ? 'Soltar do alto da lista' : 'Fixar no alto da lista',
                icone: a.fixada ? ('desafixar' as const) : ('fixado' as const),
                aoTocar: () =>
                  mudar(
                    a,
                    { fixada: !a.fixada },
                    naConversa
                      ? a.fixada
                        ? 'Conversa solta da lista'
                        : 'Conversa fixada no alto da lista'
                      : undefined,
                  ),
              },
              naConversa || !a.naoLida
                ? {
                    chave: 'nao-lida',
                    rotulo: 'Marcar como não lida',
                    icone: 'naoLida' as const,
                    aoTocar: () => {
                      aoSair?.();
                      mudar(a, { naoLida: true });
                    },
                  }
                : {
                    chave: 'lida',
                    rotulo: 'Marcar como lida',
                    icone: 'lida' as const,
                    aoTocar: () => mudar(a, { naoLida: false }),
                  },
            ]),
        {
          chave: 'arquivar',
          rotulo: a.arquivada ? 'Tirar das arquivadas' : 'Arquivar',
          icone: 'arquivar',
          aoTocar: () =>
            mudar(a, { arquivada: !a.arquivada }, a.arquivada ? 'De volta à lista' : 'Conversa arquivada', {
              arquivada: a.arquivada,
            }),
        },
        { chave: 'limpar', rotulo: 'Limpar a conversa', icone: 'limpar', aoTocar: () => setLimpando(a) },
        ...(a.existe
          ? [
              a.bloqueada
                ? {
                    chave: 'desbloquear',
                    rotulo: `Desbloquear ${primeiro}`,
                    icone: 'bloquear' as const,
                    aoTocar: () => void bloquear(consultas, a.codigo, false).catch(falhou),
                  }
                : {
                    chave: 'bloquear',
                    rotulo: `Bloquear ${primeiro}`,
                    icone: 'bloquear' as const,
                    aoTocar: () => setBloqueando({ codigo: a.codigo, nome: a.nome }),
                  },
            ]
          : []),
        ...(a.denunciavel
          ? [
              {
                chave: 'denunciar',
                rotulo: 'Denunciar',
                icone: 'denunciar' as const,
                perigo: true,
                aoTocar: () => router.push({ pathname: '/mensagens/denunciar', params: { codigo: a.codigo } }),
              },
            ]
          : []),
      ];

  return (
    <>
      <Folha aberta={!!alvo} titulo={a?.nome} itens={itens} aoFechar={aoFechar} />
      <Dialogo
        aberto={!!limpando}
        titulo="Limpar a conversa?"
        texto={textoDeLimpar}
        sim="Limpar"
        nao="Cancelar"
        perigo
        carregando={ocupado}
        erro={erro}
        aoConfirmar={() => void limpar()}
        aoFechar={() => {
          setErro(null);
          setLimpando(null);
        }}
      />
      <DialogoDeBloqueio alvo={bloqueando} aoFechar={() => setBloqueando(null)} />
    </>
  );
}
