import { useState } from 'react';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import type { Membro } from '@/api/tipos';
import { type MotivoDaDenuncia, primeiroNomeDe } from '@/dominio/comunidade';

import { BotaoDeIcone } from './base';
import { DialogoDeBloqueio, type AlvoParaBloquear } from './bloquear';
import { FolhaDeDenuncia, type AlvoParaDenunciar } from './denunciar';
import { Folha } from './folha';
import { esp } from './tema';

/** A pergunta de outra pessoa em que o ⋯ foi tocado. autor: quem perguntou, só quando a pessoa mostra o nome a todos. */
export interface PerguntaTocada {
  id: string;
  autor?: Membro | null;
}

/** O ⋯ da pergunta de outra pessoa (na aula, na página do mentor e na fila dele). O menu é um por tela: MenuDaPergunta. */
export function MaisDaPergunta({ aoTocar, style }: { aoTocar: () => void; style?: StyleProp<ViewStyle> }) {
  return (
    <BotaoDeIcone icone="reticencias" rotulo="Mais ações da pergunta" aoTocar={aoTocar} style={[estilos.mais, style]} />
  );
}

/** O menu do ⋯: "Denunciar" e, quando o nome de quem perguntou aparece, "Bloquear", como nas outras publicações. */
export function MenuDaPergunta({
  pergunta,
  aoFechar,
  aoDenunciar,
}: {
  pergunta: PerguntaTocada | null;
  aoFechar: () => void;
  /** O servidor recebeu a denúncia (a fila do mentor tira a pergunta dela). */
  aoDenunciar?: (id: string, motivo: MotivoDaDenuncia) => void;
}) {
  const [denunciar, setDenunciar] = useState<AlvoParaDenunciar | null>(null);
  const [bloqueio, setBloqueio] = useState<AlvoParaBloquear | null>(null);
  const autor = pergunta?.autor;
  return (
    <>
      <Folha
        aberta={!!pergunta}
        itens={
          pergunta
            ? [
                {
                  chave: 'denunciar',
                  rotulo: 'Denunciar a pergunta',
                  icone: 'denunciar',
                  perigo: true,
                  aoTocar: () => setDenunciar({ tipo: 'pergunta', id: pergunta.id }),
                },
                ...(autor
                  ? [
                      {
                        chave: 'bloquear',
                        rotulo: `Bloquear ${primeiroNomeDe(autor.nome)}`,
                        icone: 'bloquear' as const,
                        perigo: true,
                        aoTocar: () => setBloqueio({ codigo: autor.codigo, nome: autor.nome }),
                      },
                    ]
                  : []),
              ]
            : []
        }
        aoFechar={aoFechar}
      />
      <FolhaDeDenuncia
        alvo={denunciar}
        aoFechar={() => setDenunciar(null)}
        aoDenunciar={(alvo, motivo) => aoDenunciar?.(alvo.id, motivo)}
      />
      <DialogoDeBloqueio alvo={bloqueio} aoFechar={() => setBloqueio(null)} />
    </>
  );
}

const estilos = StyleSheet.create({
  /** Os 48 do toque não empurram o texto: o desenho fica na altura da primeira linha de botões, rente à borda do cartão. */
  mais: { alignSelf: 'flex-start', marginRight: -esp.sm, marginVertical: -esp.xxs },
});
