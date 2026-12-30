import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { falhaDe } from '@/api/perguntas';
import { useAcoesDoPlano, usePlano } from '@/api/planos';
import type { MinhaAssinatura } from '@/api/tipos';
import { diaDoPlano } from '@/dominio/planos';

import { Botao, Chip, Texto, tocar } from '../base';
import { Folha } from '../folha';
import { cor, esp } from '../tema';

export type ComoEncerrar = 'cancelar' | 'desistir';

const MOTIVOS = ['O preço', 'Falta de tempo', 'Não achei o que eu queria', 'Um problema técnico', 'Outro motivo'];

/**
 * Cancelar (para de renovar e vale até o fim do que foi pago) ou desistir (nos 7 dias: o dinheiro volta e o acesso acaba na hora).
 * Uma confirmação só, com os dois botões do mesmo tamanho; o motivo é opcional e não atrasa ninguém. O mesmo do site
 * (portal/planos/encerrar-dialogo.ts).
 */
export function EncerrarAssinatura({
  aberta,
  como,
  assinatura: a,
  aoFechar,
  aoRegistrar,
}: {
  aberta: boolean;
  como: ComoEncerrar;
  /** A de quando a folha abriu: depois de desistir, a tela já não tem uma. */
  assinatura: MinhaAssinatura;
  aoFechar: () => void;
  aoRegistrar: (protocolo: string) => void;
}) {
  const { cancelar, desistir } = useAcoesDoPlano();
  const pago = usePlano()?.pago;
  const [motivo, setMotivo] = useState<string | null>(null);
  const [indo, setIndo] = useState(false);
  const [falha, setFalha] = useState<string | null>(null);
  const cancela = como === 'cancelar';

  async function confirmar() {
    if (indo) return;
    setIndo(true);
    setFalha(null);
    try {
      const protocolo = await (cancela ? cancelar(motivo) : desistir());
      tocar(true);
      aoRegistrar(protocolo);
    } catch (e) {
      setFalha(falhaDe(e, 'Não deu para registrar agora. Confira a conexão e tente de novo.'));
    } finally {
      setIndo(false);
    }
  }

  return (
    <Folha
      aberta={aberta}
      titulo={cancela ? 'Cancelar a assinatura?' : 'Desistir da assinatura?'}
      daParaFechar={!indo}
      aoFechar={aoFechar}
    >
      <ScrollView style={estilos.rolagem} contentContainerStyle={estilos.conteudo} bounces={false}>
        <Texto style={estilos.texto}>
          {cancela
            ? `Você assiste a tudo até ${diaDoPlano(a.valeAte)}. Depois, sua conta continua no plano gratuito, com a sua lista, o seu progresso e os seus certificados. Nenhuma cobrança nova é feita.`
            : `O valor de ${a.devolucao ?? a.preco.replace(/ por (mês|ano)$/, '')} volta inteiro, pela mesma forma de pagamento. Os conteúdos do ${pago} se fecham agora, e o que você já assistiu continua marcado.`}
        </Texto>
        {cancela ? (
          <View style={{ gap: esp.sm }}>
            <Texto>Quer contar o motivo? É opcional</Texto>
            <View style={estilos.motivos}>
              {MOTIVOS.map((m) => (
                <Chip
                  key={m}
                  rotulo={m}
                  ativo={motivo === m}
                  aoTocar={indo ? undefined : () => setMotivo(motivo === m ? null : m)}
                />
              ))}
            </View>
          </View>
        ) : null}
      </ScrollView>
      <View style={estilos.pe}>
        {falha ? (
          <Texto style={{ color: cor.erro }} accessibilityRole="alert">
            {falha}
          </Texto>
        ) : null}
        <Botao
          rotulo={cancela ? 'Confirmar cancelamento' : 'Desistir e receber de volta'}
          carregando={indo}
          aoTocar={() => void confirmar()}
        />
        <Botao rotulo="Manter a assinatura" tipo="secundario" desligado={indo} aoTocar={aoFechar} />
      </View>
    </Folha>
  );
}

const estilos = StyleSheet.create({
  rolagem: { flexGrow: 0, flexShrink: 1 },
  conteudo: { gap: esp.lg, paddingHorizontal: esp.md, paddingTop: esp.xs, paddingBottom: esp.md },
  texto: { fontSize: 16, lineHeight: 24, color: cor.texto },
  motivos: { flexDirection: 'row', flexWrap: 'wrap', columnGap: esp.xs, rowGap: esp.sm },
  pe: { gap: esp.xs, paddingHorizontal: esp.md, paddingTop: esp.sm },
});
