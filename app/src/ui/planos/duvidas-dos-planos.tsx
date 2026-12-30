import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { lojaDoAparelho } from '@/api/loja-do-aparelho';
import type { PaginaDosPlanos } from '@/api/tipos';
import { VENDE_NO_APP } from '@/dominio/planos';

import { Toque } from '../base';
import { Icone } from '../icones';
import { ENDERECO_DO_SITE } from '../paginas-da-marca';
import { cor, esp, fonte } from '../tema';

interface Duvida {
  pergunta: string;
  resposta: string;
}

/** As perguntas de quem está decidindo, com respostas que dizem o que o app e a loja fazem de verdade. */
function duvidasDe({ situacao, gratuito, pago }: PaginaDosPlanos): Duvida[] {
  const apple = lojaDoAparelho?.codigo === 'apple';
  // No app que não vende, o site aparece só em texto, e o preço fica lá (dominio/planos.ts).
  const noSite = !VENDE_NO_APP && situacao === 'VENDENDO';
  const duvidas: (Duvida | false)[] = [
    {
      pergunta: 'Preciso assinar para usar o app?',
      resposta: `Não. No ${gratuito.nome}, você assiste aos conteúdos abertos e usa todo o resto: a comunidade, as mensagens, as perguntas aos mentores, o ranking e os certificados. O ${pago.nome} abre os outros conteúdos.`,
    },
    noSite && {
      pergunta: 'Como faço para assinar?',
      resposta: `No nosso site, ${ENDERECO_DO_SITE}, com a mesma conta do app: o mesmo e-mail e a mesma senha. O valor e as formas de pagamento aparecem lá, antes de você confirmar.`,
    },
    {
      pergunta: 'Como faço para cancelar?',
      resposta: `Em Meu plano, no menu da Minha jornada${apple ? ', que abre as assinaturas da App Store' : ''}. É na hora e sem multa. Você continua assistindo a tudo até o fim do período que já pagou.`,
    },
    {
      pergunta: 'E se eu me arrepender?',
      resposta: apple
        ? 'Você pode pedir o dinheiro de volta à Apple. O caminho está em Meu plano, e é ela que analisa e devolve.'
        : 'Nos primeiros 7 dias, toque em "Desistir" em Meu plano: o valor volta inteiro, mesmo que você já tenha assistido.',
    },
    {
      pergunta: 'O que continua comigo se eu cancelar?',
      resposta:
        'O seu progresso, a sua lista, as suas notas e os seus certificados. Se você assinar de novo, recomeça de onde parou.',
    },
    VENDE_NO_APP && {
      pergunta: 'Como é o pagamento?',
      resposta: `${apple ? 'Pela App Store' : 'Pelo Google Play'}, com a forma de pagamento que você já usa ali. Aqui não passa nem fica guardado o número do seu cartão.`,
    },
    (VENDE_NO_APP || noSite) && {
      pergunta: 'Já assino. Por que não abriu?',
      resposta: `Confira se você entrou com o e-mail da conta que assina. ${noSite ? 'Se for o mesmo, toque em Já assinei, aqui embaixo: o app confere de novo na hora.' : `Se assinou ${apple ? 'na App Store' : 'no Google Play'} em outro aparelho, toque em Restaurar compras.`}`,
    },
  ];
  return duvidas.filter((d): d is Duvida => !!d);
}

export function DuvidasDosPlanos({ pagina }: { pagina: PaginaDosPlanos }) {
  const [aberta, setAberta] = useState<number | null>(null);
  return (
    <View>
      {duvidasDe(pagina).map((d, i) => (
        <View key={d.pergunta} style={estilos.duvida}>
          <Toque
            accessibilityRole="button"
            accessibilityState={{ expanded: aberta === i }}
            onPress={() => setAberta(aberta === i ? null : i)}
            style={estilos.pergunta}
          >
            <Text style={estilos.textoDaPergunta}>{d.pergunta}</Text>
            <Icone nome={aberta === i ? 'menos' : 'mais'} tamanho={18} cor={cor.texto2} />
          </Toque>
          {aberta === i ? <Text style={estilos.resposta}>{d.resposta}</Text> : null}
        </View>
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  duvida: { borderBottomWidth: 1, borderBottomColor: cor.linha },
  pergunta: { flexDirection: 'row', alignItems: 'center', gap: esp.md, minHeight: 60, paddingVertical: 6 },
  textoDaPergunta: { flex: 1, fontFamily: fonte.textoForte, fontSize: 16, lineHeight: 22, color: cor.texto },
  resposta: {
    paddingRight: esp.xl,
    paddingBottom: 20,
    fontFamily: fonte.texto,
    fontSize: 16,
    lineHeight: 24,
    color: cor.texto2,
  },
});
