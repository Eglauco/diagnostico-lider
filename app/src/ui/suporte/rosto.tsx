import { Image } from 'expo-image';
import { memo, useState } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { fonteDaImagem } from '@/dominio/imagens';
import type { DaEquipe } from '@/dominio/suporte';
import { Icone } from '@/ui/icones';
import { cor, fonte } from '@/ui/tema';

/** O verde das iniciais e do fone: o mesmo do site. */
const FUNDO = '#1D5C49';

/** Só o endereço manda na foto: a conversa se redesenha o tempo todo, e ela não pode ser buscada outra vez. */
const Foto = memo(function Foto(p: { url: string; tamanho: number; aoFalhar: (url: string) => void }) {
  return (
    <Image
      source={fonteDaImagem(p.url, p.tamanho)}
      style={StyleSheet.absoluteFill}
      contentFit="cover"
      transition={120}
      accessible={false}
      onError={() => p.aoFalhar(p.url)}
    />
  );
});

/**
 * Quem é da equipe: a foto, a inicial ou, sem ninguém ainda, o fone do Suporte. O selo diz que é mesmo da equipe: um nome e uma
 * foto, qualquer perfil pode copiar.
 */
export function Rosto({
  quem,
  tamanho,
  selo,
  emVolta = cor.fundo,
  style,
}: {
  quem: DaEquipe | null;
  tamanho: number;
  selo?: boolean;
  /** A cor de trás, no anel que separa o selo da foto. */
  emVolta?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const [naoAbriu, setNaoAbriu] = useState<string | null>(null);
  const foto = quem?.foto !== naoAbriu ? quem?.foto : null;
  const inicial = quem?.nome.trim().charAt(0).toLocaleUpperCase('pt-BR');
  const doSelo = Math.round(tamanho * 0.42);
  return (
    <View style={[{ width: tamanho, height: tamanho }, style]} aria-hidden>
      <View style={[estilos.rosto, { borderRadius: tamanho / 2 }]}>
        {foto ? (
          <Foto url={foto} tamanho={tamanho} aoFalhar={setNaoAbriu} />
        ) : inicial ? (
          <Text style={[estilos.inicial, { fontSize: tamanho * 0.42 }]} allowFontScaling={false}>
            {inicial}
          </Text>
        ) : (
          <Icone nome="suporte" tamanho={Math.round(tamanho * 0.54)} />
        )}
      </View>
      {selo ? (
        <View
          style={[
            estilos.selo,
            {
              width: doSelo + 4,
              height: doSelo + 4,
              borderRadius: doSelo / 2 + 2,
              right: -tamanho * 0.08 - 2,
              bottom: -tamanho * 0.06 - 2,
              borderColor: emVolta,
            },
          ]}
        >
          <Icone nome="suporte" tamanho={Math.round(tamanho * 0.28)} cor={cor.sobreDestaque} negrito />
        </View>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  rosto: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    backgroundColor: FUNDO,
  },
  inicial: { fontFamily: fonte.textoNegrito, color: cor.texto },
  selo: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    backgroundColor: cor.destaque,
  },
});
