import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { bloquear } from '@/api/comunidade';
import { mudarAjustes, useAjustesDasMensagens } from '@/api/mensagens';
import { falhaDe } from '@/api/perguntas';
import type { Impedimento } from '@/dominio/mensagens';
import { Botao, tocar, Toque } from '@/ui/base';
import { Icone } from '@/ui/icones';
import { FolhaDasRegras } from '@/ui/regras-da-comunidade';
import { cor, esp, fonte } from '@/ui/tema';

import { abrirDecisao } from './avisos-do-estado';
import { AceiteDasRegras } from './regras';

/** Por que não dá para escrever, com o botão do que resolve, quando há um. */
export function MotivoParado({
  codigo,
  impedimento,
  frase,
}: {
  codigo: string;
  impedimento: Impedimento | null;
  frase: string | null;
}) {
  const consultas = useQueryClient();
  const liga = impedimento === 'desligadas' || impedimento === 'ativar';
  const { data: ajustes } = useAjustesDasMensagens(liga || impedimento === 'suspensa');
  const decisao = ajustes?.decisao;
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [regras, setRegras] = useState(false);

  async function fazer(tarefa: () => Promise<unknown>) {
    setOcupado(true);
    setErro(null);
    try {
      await tarefa();
      tocar(true);
    } catch (e) {
      setErro(falhaDe(e, 'Não deu agora. Confira a internet e tente de novo.'));
    } finally {
      setOcupado(false);
    }
  }

  const ligar = () => void fazer(() => mudarAjustes(consultas, { ligadas: true, aceitoAsRegras: true }));
  const acao =
    impedimento === 'desligadas'
      ? { rotulo: 'Ligar', fazer: ligar }
      : impedimento === 'ativar'
        ? { rotulo: 'Ativar mensagens', fazer: ligar }
        : impedimento === 'regras'
          ? { rotulo: 'Aceitar e conversar', fazer: ligar }
          : impedimento === 'bloqueada'
            ? { rotulo: 'Desbloquear', fazer: () => void fazer(() => bloquear(consultas, codigo, false)) }
            : impedimento === 'suspensa' && decisao
              ? { rotulo: 'Ver o motivo', fazer: () => abrirDecisao(decisao) }
              : null;
  // Um botão de nome comprido vai para baixo da frase: ao lado, no celular, ela ficaria espremida.
  const embaixo = impedimento === 'ativar' || impedimento === 'regras';
  const botao = acao ? (
    <Botao
      rotulo={acao.rotulo}
      tipo={embaixo ? 'destaque' : 'secundario'}
      carregando={ocupado}
      aoTocar={acao.fazer}
      style={{ paddingHorizontal: esp.md }}
    />
  ) : null;

  return (
    <View style={estilos.motivo}>
      <View style={estilos.linha}>
        <Icone nome={impedimento === 'esperando' ? 'relogio' : 'info'} tamanho={20} cor={cor.texto3} />
        <Text style={estilos.frase} accessibilityLiveRegion="polite">
          {frase ?? 'Agora não dá para escrever nesta conversa.'}
        </Text>
        {embaixo ? null : botao}
      </View>
      {embaixo ? botao : null}
      {liga && ajustes && !ajustes.aceitouRegras ? (
        <AceiteDasRegras ao={impedimento === 'ativar' ? 'ativar' : 'ligar'} />
      ) : null}
      {impedimento === 'regras' ? (
        <Toque accessibilityRole="button" onPress={() => setRegras(true)} style={estilos.verRegras}>
          <Text style={estilos.textoDeVer}>Ver as regras da comunidade</Text>
        </Toque>
      ) : null}
      <FolhaDasRegras aberta={regras} aoFechar={() => setRegras(false)} />
      {erro ? (
        <Text style={estilos.erro} role="alert">
          {erro}
        </Text>
      ) : null}
    </View>
  );
}

/** O mesmo motivo no lugar do campo de escrever, embaixo da conversa. */
export function RodapeParado({ pe, ...props }: Parameters<typeof MotivoParado>[0] & { pe: number }) {
  return (
    <View style={[estilos.rodape, { paddingBottom: pe + 4 }]}>
      <MotivoParado {...props} />
    </View>
  );
}

const estilos = StyleSheet.create({
  rodape: {
    paddingTop: 12,
    paddingHorizontal: esp.md,
    borderTopWidth: 1,
    borderTopColor: 'rgba(237, 242, 239, 0.14)',
    backgroundColor: cor.camada,
  },
  motivo: { gap: 6 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48 },
  frase: { flex: 1, fontFamily: fonte.textoMedio, fontSize: 14, lineHeight: 20, color: cor.texto2 },
  verRegras: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  textoDeVer: { fontFamily: fonte.textoForte, fontSize: 14, lineHeight: 20, color: cor.texto2 },
  erro: { fontFamily: fonte.textoMedio, fontSize: 13, lineHeight: 18, color: cor.erro },
});
