import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { encerrar, useSuporte } from '@/api/suporte';
import { estaAberto, type Atendimento } from '@/dominio/suporte';
import { Botao, Texto, tocar } from '@/ui/base';
import { Folha } from '@/ui/folha';
import { cor, esp, fonte } from '@/ui/tema';

/** Encerrar é da pessoa também: na fila, ela sai; na conversa, diz se resolveu. Continuar é sempre o caminho mais fácil. */
export function FolhaDeEncerrar({ a, aberta, aoFechar }: { a: Atendimento; aberta: boolean; aoFechar: () => void }) {
  const e = a.estado;
  const [falha, setFalha] = useState<string | null>(null);
  const [qual, setQual] = useState<'sim' | 'nao' | 'sair' | null>(null);
  // Encerrou enquanto a folha descia: o texto continua o da hora em que ela subiu.
  const agora = e?.situacao === 'fila' && !e.atendente;
  const [naFila, setNaFila] = useState(agora);
  if (estaAberto(e) && !qual && naFila !== agora) setNaFila(agora);

  async function sair(como: 'sim' | 'nao' | 'sair') {
    tocar(true);
    setFalha(null);
    setQual(como);
    const falhou = await encerrar(a.ref, como === 'sair' ? null : como === 'sim');
    setQual(null);
    if (falhou) setFalha(falhou);
    else aoFechar();
  }
  const continuar = () => {
    setFalha(null);
    aoFechar();
  };

  return (
    <Folha
      aberta={aberta}
      titulo={naFila ? 'Sair da fila?' : 'Seu problema foi resolvido?'}
      aoFechar={qual ? () => undefined : continuar}
    >
      <View style={estilos.corpo}>
        <Texto>
          {naFila
            ? 'Você perde o seu lugar. O que escreveu fica guardado em Meus atendimentos.'
            : 'O atendimento encerra aqui. Se precisar, dá para continuar a mesma conversa por 7 dias.'}
        </Texto>
        {falha ? (
          <Text style={estilos.falha} role="alert">
            {falha}
          </Text>
        ) : null}
        <View style={{ gap: 10, marginTop: esp.xxs }}>
          {naFila ? (
            <>
              <Botao rotulo="Continuar na fila" desligado={!!qual} aoTocar={continuar} cheio />
              <Botao
                rotulo="Sair da fila"
                tipo="perigo"
                carregando={qual === 'sair'}
                aoTocar={() => void sair('sair')}
                cheio
              />
            </>
          ) : (
            <>
              <Botao
                rotulo="Sim, resolveu"
                tipo="destaque"
                carregando={qual === 'sim'}
                desligado={qual === 'nao'}
                aoTocar={() => void sair('sim')}
                cheio
              />
              <Botao
                rotulo="Não, mas quero encerrar"
                tipo="secundario"
                carregando={qual === 'nao'}
                desligado={qual === 'sim'}
                aoTocar={() => void sair('nao')}
                cheio
              />
              <Botao rotulo="Continuar conversando" tipo="fantasma" desligado={!!qual} aoTocar={continuar} cheio />
            </>
          )}
        </View>
      </View>
    </Folha>
  );
}

const comMaiuscula = (t: string) => t.charAt(0).toLocaleUpperCase('pt-BR') + t.slice(1);

/** Como o Suporte funciona: quando, quem responde e o que fica guardado. Tudo o que a pessoa pode querer saber antes de escrever. */
export function SobreOSuporte({ aberta, aoFechar }: { aberta: boolean; aoFechar: () => void }) {
  const inicio = useSuporte((s) => s.inicio);
  const f = inicio?.funcionamento;
  return (
    <Folha aberta={aberta} titulo="Como funciona o Suporte" aoFechar={aoFechar}>
      <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={estilos.sobre}>
        {f ? (
          <View style={{ gap: esp.xs }}>
            <Texto variante="corpoForte" accessibilityRole="header">
              Quando atendemos
            </Texto>
            <View>
              {f.semana.map((d) => (
                <View key={d.dias} style={estilos.dia} accessible accessibilityLabel={`${d.dias}: ${d.horas}`}>
                  <Text style={estilos.dias}>{d.dias}</Text>
                  <Text style={estilos.horas}>{comMaiuscula(d.horas)}</Text>
                </View>
              ))}
            </View>
            {f.semana.length ? <Text style={estilos.fuso}>Horário de Brasília</Text> : null}
            <Texto>
              <Text style={{ color: cor.texto, fontFamily: fonte.textoForte }}>{f.titulo}.</Text> {f.frase} Fora do
              horário, escreva do mesmo jeito: o seu recado entra na fila, e avisamos quando respondermos.
            </Texto>
          </View>
        ) : null}
        <View style={{ gap: esp.xxs }}>
          <Texto variante="corpoForte" accessibilityRole="header">
            Quem responde
          </Texto>
          <Texto>
            Uma pessoa da nossa equipe, com o nome e o selo do Suporte. Ela nunca pede a sua senha nem os dados do seu
            cartão.
          </Texto>
        </View>
        <View style={{ gap: esp.xxs }}>
          <Texto variante="corpoForte" accessibilityRole="header">
            O que fica guardado
          </Texto>
          <Texto>{inicio?.registro ?? ''} Não envie senhas, dados de cartão nem de saúde.</Texto>
        </View>
      </ScrollView>
    </Folha>
  );
}

const estilos = StyleSheet.create({
  corpo: { gap: esp.sm, paddingHorizontal: esp.md, paddingTop: esp.xxs },
  falha: { fontFamily: fonte.textoMedio, fontSize: 14, lineHeight: 20, color: cor.erro },
  sobre: { gap: esp.lg, paddingHorizontal: esp.md, paddingTop: esp.xxs, paddingBottom: esp.xs },
  dia: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: esp.md,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: cor.linha,
  },
  dias: { flexShrink: 1, fontFamily: fonte.textoMedio, fontSize: 15, lineHeight: 21, color: cor.texto },
  horas: {
    flexShrink: 1,
    textAlign: 'right',
    fontFamily: fonte.texto,
    fontSize: 15,
    lineHeight: 21,
    color: cor.texto2,
  },
  fuso: { fontFamily: fonte.texto, fontSize: 13.5, lineHeight: 19, color: cor.texto3 },
});
