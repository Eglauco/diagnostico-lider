import { useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, TextInput, View } from 'react-native';

import { responderOlhares, useConversa } from '@/api/mensagens';
import { falhaDe } from '@/api/perguntas';
import { primeiroNomeDe } from '@/dominio/comunidade';
import { LIMITE_DA_RESPOSTA_DOS_OLHARES, trechoNoAr, type Olhares } from '@/dominio/mensagens';
import { tocar, Vazio } from '@/ui/base';
import { abrirTrecho } from '@/ui/mensagens/cartoes';
import { AreaDeTexto, Formulario, Pergunta, QuemVe } from '@/ui/mensagens/formulario';
import { AulaEscolhida } from '@/ui/mensagens/linha-da-aula';
import { voltarParaAsMensagens } from '@/ui/mensagens/na-frente';
import { usePorTerminar } from '@/ui/mensagens/por-terminar';
import { cor, esp } from '@/ui/tema';

const NADA = { resposta: '' };

/** A minha resposta à pergunta dos dois: a do colega abre assim que eu mandar a minha. */
export default function ResponderOlhares() {
  const { codigo, olhares: id } = useLocalSearchParams<{ codigo: string; olhares: string }>();
  const { data: c, isError } = useConversa(codigo);
  const olhares = c?.mensagens.findLast((m) => m.olhares?.id === id)?.olhares;
  if (!c || !olhares || olhares.minhaResposta)
    return (
      <Formulario>
        {c || isError ? (
          <Vazio
            icone="olhares"
            titulo={olhares ? 'Você já respondeu' : 'Esta pergunta não está aqui'}
            texto="Veja na conversa como ela está."
          />
        ) : (
          <ActivityIndicator color={cor.destaque} style={{ marginTop: esp.xl }} />
        )}
      </Formulario>
    );
  return <Responder key={olhares.id} codigo={codigo} primeiro={primeiroNomeDe(c.nome)} olhares={olhares} />;
}

function Responder({ codigo, primeiro, olhares: o }: { codigo: string; primeiro: string; olhares: Olhares }) {
  const consultas = useQueryClient();
  const { valor, mudar, esquecer } = usePorTerminar(`resposta:${o.id}`, NADA);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [erroNoTexto, setErroNoTexto] = useState<string | null>(null);
  const campo = useRef<ComponentRef<typeof TextInput>>(null);

  async function mandar() {
    const limpo = valor.resposta.trim();
    if (!limpo) {
      setErroNoTexto('Escreva a sua resposta.');
      campo.current?.focus();
      return;
    }
    setEnviando(true);
    setErro(null);
    try {
      await responderOlhares(consultas, codigo, o.id, limpo);
      esquecer();
      tocar(true);
      voltarParaAsMensagens();
    } catch (e) {
      setErro(falhaDe(e, 'Não deu para mandar agora. O texto continua aqui: tente de novo.'));
      setEnviando(false);
    }
  }

  return (
    <Formulario
      titulo="Mesma aula, dois olhares"
      botao={{ rotulo: 'Mandar a minha resposta', carregando: enviando, aoTocar: () => void mandar() }}
      erro={erro}
    >
      <Pergunta>{o.pergunta}</Pergunta>
      <View style={{ marginTop: 16 }}>
        <AulaEscolhida
          trecho={o.trecho}
          rotulo="Abre a aula"
          aoTocar={trechoNoAr(o.trecho) ? () => abrirTrecho(o.trecho) : undefined}
        />
      </View>
      <AreaDeTexto
        ref={campo}
        rotulo="A sua resposta"
        dica="Escreva com as suas palavras"
        valor={valor.resposta}
        aoMudar={(t) => {
          mudar({ resposta: t });
          setErroNoTexto(null);
        }}
        limite={LIMITE_DA_RESPOSTA_DOS_OLHARES}
        erro={erroNoTexto}
        minima={132}
        desligado={enviando}
        style={{ marginTop: 20 }}
      />
      <QuemVe>
        {o.outraResposta
          ? `A resposta de ${primeiro} abre assim que você mandar a sua.`
          : `${primeiro} só vê a sua resposta depois de escrever a própria.`}
      </QuemVe>
    </Formulario>
  );
}
