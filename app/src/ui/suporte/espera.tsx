import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useSuporte } from '@/api/suporte';
import type { Estado } from '@/dominio/suporte';
import { CartaoDoPush } from '@/ui/push';
import { cor, fonte } from '@/ui/tema';

import { Cartao, TextoDoCartao, TituloDoCartao, useCartaoLargo } from './cartao';
import { FilaNaCurva } from './fila-na-curva';
import { RecadoDaEquipe } from './recado-da-equipe';
import { SuaAula } from './sua-aula';

/**
 * A espera: o lugar na fila desenhado na curva, quanto costuma levar e o que dá para fazer enquanto isso. Sem promessa: as
 * frases vêm do servidor. Quando alguém assume, o ponto encosta na equipe e o cartão dá lugar à conversa.
 */
export function Espera({ estado, chegou }: { estado: Estado; chegou: boolean }) {
  const daEquipe = useSuporte((s) => s.inicio?.equipe[0] ?? null);
  const recado = useSuporte((s) => s.inicio?.aviso ?? null);
  const [largura, setLargura] = useState(0);
  // A curva e o lugar na fila lado a lado: no celular deitado, cabem na tela sem rolar.
  const largo = useCartaoLargo();
  const rosto = estado.atendente ?? daEquipe;
  const posicao = estado.fila?.posicao ?? 0;
  return (
    <Cartao nome="O seu lugar na fila">
      <View style={largo && estilos.ladoALado}>
        <View
          style={[estilos.curva, largo && estilos.curvaAoLado]}
          onLayout={(e) => setLargura(Math.round(e.nativeEvent.layout.width))}
        >
          {largura ? <FilaNaCurva posicao={posicao} chegou={chegou} rosto={rosto} largura={largura} /> : null}
        </View>
        <View style={largo && { flex: 1 }} accessible accessibilityLiveRegion="polite">
          <TituloDoCartao>{chegou ? 'Chegou a sua vez' : (estado.fila?.titulo ?? '')}</TituloDoCartao>
          <TextoDoCartao>
            {chegou ? `${rosto?.nome ?? 'A equipe'} já está lendo o que você escreveu.` : (estado.fila?.espera ?? '')}
          </TextoDoCartao>
        </View>
      </View>
      {chegou ? null : (
        <>
          <Text style={estilos.pode}>
            {posicao
              ? 'Pode fazer outra coisa: o seu lugar fica guardado, e avisamos quando chegar a sua vez.'
              : 'Não precisa ficar aqui: avisamos quando a equipe responder.'}{' '}
            Se lembrar de algo, escreva aqui embaixo.
          </Text>
          <View style={estilos.enquanto}>
            {recado ? <RecadoDaEquipe texto={recado} /> : null}
            <CartaoDoPush motivo="suporte" fundo={cor.camada2} />
            <SuaAula rotulo="Enquanto espera" />
          </View>
        </>
      )}
    </Cartao>
  );
}

const estilos = StyleSheet.create({
  // O lugar da curva existe antes de ela ser medida: o texto de baixo não pula.
  curva: { width: '100%', aspectRatio: 320 / 118, marginBottom: 14 },
  ladoALado: { flexDirection: 'row', alignItems: 'center', gap: 22 },
  curvaAoLado: { width: '46%', marginBottom: 0 },
  pode: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: cor.linha,
    fontFamily: fonte.texto,
    fontSize: 14.5,
    lineHeight: 21,
    color: cor.texto2,
  },
  enquanto: { gap: 12, marginTop: 14 },
});
