import { StyleSheet, Text } from 'react-native';

import { marcar, pertoDaPalavra } from '@/dominio/texto-achado';
import { ACHADAS } from '@/dominio/mensagens';
import { cor, esp, fonte } from '@/ui/tema';

/** O pedaço da mensagem que a busca achou, começando perto da palavra, que aparece em destaque. */
export function TrechoAchado({ texto, busca, linhas }: { texto: string; busca: string; linhas: number }) {
  return (
    <Text style={estilos.texto} numberOfLines={linhas}>
      {pertoDaPalavra(marcar(texto, busca)).map((p, i) =>
        p.marcado ? (
          <Text key={i} style={estilos.achado}>
            {p.texto}
          </Text>
        ) : (
          p.texto
        ),
      )}
    </Text>
  );
}

/** A busca devolve só as mais novas: com a lista cheia, pode haver outras. */
export function SoAsMaisNovas() {
  return (
    <Text style={estilos.fim}>Estas são as {ACHADAS} mais novas. Escreva mais uma palavra para achar as antigas.</Text>
  );
}

const estilos = StyleSheet.create({
  fim: {
    paddingHorizontal: esp.md,
    paddingVertical: esp.sm,
    textAlign: 'center',
    fontFamily: fonte.textoMedio,
    fontSize: 13,
    lineHeight: 19,
    color: cor.texto3,
  },
  texto: { fontFamily: fonte.texto, fontSize: 15, lineHeight: 20, color: cor.texto2 },
  achado: { fontFamily: fonte.textoForte, color: cor.destaque },
});
