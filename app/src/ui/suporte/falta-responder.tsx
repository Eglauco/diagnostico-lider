import { useEffect, useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { agoraNoServidor } from '@/api/cliente';
import { enviar, responderResolveu, useSuporte } from '@/api/suporte';
import { asHoras, contagem, type Atendimento } from '@/dominio/suporte';
import { tocar } from '@/ui/base';
import { cor, fonte } from '@/ui/tema';

import { BotaoDoCartao, BotoesDoCartao, Cartao, FalhaDoCartao, TextoDoCartao, TituloDoCartao } from './cartao';

/** A frase que sai quando a pessoa toca em "Ainda estou aqui": escrever é o que segura a conversa aberta. */
const AINDA_AQUI = 'Ainda estou aqui.';

/** O que a pessoa escreveu ainda está saindo (ou espera a internet): uma vez basta. */
const saindo = (a: Atendimento | undefined, como: 'enviando' | 'esperando') =>
  !!a?.saindo.some((m) => m.estado === como);

/** A vez é da pessoa: "Resolveu?" e, quando a equipe avisou, quanto falta para a conversa encerrar sozinha. */
export function FaltaResponder({ a }: { a: Atendimento }) {
  const [falha, setFalha] = useState<string | null>(null);
  const perguntou = !!a.estado?.perguntou;
  const ate = a.estado?.encerraEm ?? null;

  async function responder(sim: boolean) {
    tocar(true);
    setFalha(null);
    setFalha(await responderResolveu(a.ref, sim));
  }

  return (
    <Cartao nome="A equipe espera a sua resposta">
      <TituloDoCartao>{perguntou ? 'Seu problema foi resolvido?' : 'Você ainda está aí?'}</TituloDoCartao>
      {ate ? <Encerra ate={ate} /> : <TextoDoCartao>Se ainda falta alguma coisa, a conversa continua.</TextoDoCartao>}
      <FalhaDoCartao>{falha}</FalhaDoCartao>
      <BotoesDoCartao>
        {perguntou ? (
          <>
            <BotaoDoCartao
              rotulo="Sim, resolveu"
              tipo="destaque"
              carregando={a.fazendo === 'resolveu'}
              desligado={!!a.fazendo && a.fazendo !== 'resolveu'}
              aoTocar={() => void responder(true)}
            />
            <BotaoDoCartao
              rotulo="Ainda preciso de ajuda"
              tipo="secundario"
              carregando={a.fazendo === 'ainda-nao'}
              desligado={!!a.fazendo && a.fazendo !== 'ainda-nao'}
              aoTocar={() => void responder(false)}
            />
          </>
        ) : (
          <BotaoDoCartao
            rotulo="Ainda estou aqui"
            carregando={saindo(a, 'enviando')}
            desligado={saindo(a, 'esperando')}
            aoTocar={() => {
              // Dois toques seguidos chegam antes de o botão desligar.
              const agora = useSuporte.getState().atendimentos[a.ref];
              if (saindo(agora, 'enviando') || saindo(agora, 'esperando')) return;
              tocar(true);
              enviar(a.ref, { texto: AINDA_AQUI, imagem: null });
            }}
          />
        )}
      </BotoesDoCartao>
    </Cartao>
  );
}

/** Quanto falta, a cada segundo. O leitor de tela lê a hora, e não cada segundo. */
function Encerra({ ate }: { ate: string }) {
  const [agora, setAgora] = useState(agoraNoServidor);
  useEffect(() => {
    const relogio = setInterval(() => setAgora(agoraNoServidor()), 1_000);
    return () => clearInterval(relogio);
  }, []);
  const falta = contagem(ate, agora);
  return (
    <TextoDoCartao>
      <Text accessibilityLabel={`Sem a sua resposta, a conversa encerra ${asHoras(ate)}.`}>
        {falta ? (
          <>
            Sem a sua resposta, a conversa encerra em <Text style={estilos.falta}>{falta}</Text>.
          </>
        ) : (
          'Encerrando…'
        )}
      </Text>
    </TextoDoCartao>
  );
}

const estilos = StyleSheet.create({
  falta: { fontFamily: fonte.textoNegrito, fontVariant: ['tabular-nums'], color: cor.texto },
});
