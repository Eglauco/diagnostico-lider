import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ActivityIndicator, Linking, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { api } from '@/api/cliente';
import { desligarPush, ligarPush, SUPORTE, testarPush, usePush } from '@/api/push';
import type { PreferenciasDeAvisos } from '@/api/tipos';
import { ASSUNTOS, type Assunto } from '@/dominio/push';
import { Botao, Falha, Texto, tocar, Toque } from '@/ui/base';
import { Cabecalho } from '@/ui/cabecalho';
import { Icone, type NomeDoIcone } from '@/ui/icones';
import { useEspacoDaBarra } from '@/ui/medidas';
import { cor, esp, fonte, MARGEM, raio } from '@/ui/tema';

const CHAVE = ['avisos', 'preferencias'];

/**
 * Avisos no celular: liga e desliga neste aparelho, escolhe os assuntos (valem em todos os celulares da conta), diz
 * como é o silêncio da noite e manda um aviso de teste. O resto do sino não toca o celular.
 */
export default function AvisosNoCelular() {
  const espacoDaBarra = useEspacoDaBarra();
  return (
    <View style={estilos.tela}>
      <Cabecalho titulo="Avisos no celular" />
      <ScrollView contentContainerStyle={[estilos.conteudo, { paddingBottom: espacoDaBarra + esp.lg }]}>
        <EsteCelular />
        <Assuntos />
        <View style={estilos.notas}>
          <Nota icone="relogio" titulo="Das 21h às 8h, silêncio">
            O que chegar à noite aparece de manhã, no horário de onde você estiver.
          </Nota>
          <Nota icone="sino" titulo="O resto fica no app">
            As novidades, as revisões e o resumo da semana aparecem só em Avisos, sem tocar o celular.
          </Nota>
        </View>
      </ScrollView>
    </View>
  );
}

/** O primeiro cartão: ligado ou desligado aqui, e o que fazer quando o celular não deixa. */
function EsteCelular() {
  const { permissao, ligado, ocupado, erro } = usePush();

  if (SUPORTE !== 'sim')
    return (
      <View style={estilos.cartao}>
        <Recado icone="info" titulo="Aqui os avisos não chegam">
          {SUPORTE === 'expo-go'
            ? 'Você está vendo o app pelo Expo Go, que não recebe avisos. Eles funcionam no app instalado.'
            : 'Os avisos no celular funcionam no app instalado, no Android e no iPhone.'}
        </Recado>
      </View>
    );

  if (permissao === 'lendo')
    return (
      <View style={estilos.cartao}>
        <ActivityIndicator color={cor.texto} />
      </View>
    );

  if (permissao === 'bloqueada')
    return (
      <View style={estilos.cartao}>
        <Recado icone="alerta" titulo="Os avisos estão bloqueados neste celular">
          Para receber, abra os ajustes do Liderança Adulta e permita as notificações.
        </Recado>
        <Botao
          rotulo="Abrir os ajustes"
          icone="ajustes"
          tipo="secundario"
          aoTocar={() => void Linking.openSettings().catch(() => undefined)}
          cheio
        />
      </View>
    );

  return (
    <View style={estilos.cartao}>
      <Chave
        nome="Receber neste celular"
        descricao={ligado ? 'Ativado. Os avisos dos assuntos abaixo chegam aqui.' : 'Desativado neste celular.'}
        icone="sino"
        ligada={ligado}
        ocupada={ocupado}
        aoTrocar={(ligar) => {
          tocar();
          void (ligar ? ligarPush() : desligarPush());
        }}
      />
      {erro ? (
        <Text style={estilos.erro} role="alert">
          {erro}
        </Text>
      ) : null}
      {ligado ? <Teste /> : null}
    </View>
  );
}

/** "Enviar um aviso de teste": a prova de que chega. */
function Teste() {
  const [enviando, setEnviando] = useState(false);
  const [recado, setRecado] = useState<{ texto: string; erro: boolean } | null>(null);

  async function enviar() {
    setEnviando(true);
    setRecado(null);
    try {
      const { deVerdade } = await testarPush();
      setRecado({
        texto: deVerdade
          ? 'Enviado. Ele chega em alguns segundos.'
          : 'O servidor de desenvolvimento só registra o teste: nada chega ao celular.',
        erro: false,
      });
    } catch (e) {
      setRecado({ texto: (e as Error).message, erro: true });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <>
      <Botao
        rotulo="Enviar um aviso de teste"
        tipo="secundario"
        carregando={enviando}
        aoTocar={() => void enviar()}
        cheio
      />
      {recado ? (
        <Text
          style={[estilos.recado, { color: recado.erro ? cor.erro : cor.sucesso }]}
          accessibilityLiveRegion="polite"
          role={recado.erro ? 'alert' : 'status'}
        >
          {recado.texto}
        </Text>
      ) : null}
    </>
  );
}

/** Os três assuntos. São da conta: valem em todos os celulares em que a pessoa entrou. */
function Assuntos() {
  const consultas = useQueryClient();
  const preferencias = useQuery({
    queryKey: CHAVE,
    queryFn: () => api<PreferenciasDeAvisos>('/api/portal/avisos/preferencias'),
  });
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const p = preferencias.data;

  if (preferencias.isError && !p)
    return (
      <Falha
        mensagem="Não deu para carregar os assuntos agora. Confira a conexão e tente de novo."
        aoTentar={() => void preferencias.refetch()}
      />
    );
  if (!p) return <ActivityIndicator color={cor.texto} style={{ margin: esp.lg }} />;

  // A comunidade desligada no sino, pelo site, também não toca o celular.
  const semNoSino = (a: Assunto) => a.id === 'COMUNIDADE' && p.sinoSem.includes('COMUNIDADE');
  const toca = (a: Assunto) => !p.pushSem.includes(a.id) && !semNoSino(a);

  async function trocar(a: Assunto, ligar: boolean) {
    if (!p) return;
    const nova: PreferenciasDeAvisos = {
      ...p,
      pushSem: ligar ? p.pushSem.filter((x) => x !== a.id) : [...p.pushSem, a.id],
      sinoSem: ligar && semNoSino(a) ? p.sinoSem.filter((x) => x !== a.id) : p.sinoSem,
    };
    tocar();
    setErro(null);
    setSalvando(true);
    consultas.setQueryData(CHAVE, nova);
    try {
      const { resumoSemanal, sinoSem, pushSem } = nova;
      const salvas = await api<PreferenciasDeAvisos>('/api/portal/avisos/preferencias', {
        metodo: 'PUT',
        corpo: { resumoSemanal, sinoSem, pushSem },
      });
      consultas.setQueryData(CHAVE, salvas);
    } catch {
      consultas.setQueryData(CHAVE, p);
      setErro('Não deu para guardar agora. Confira a conexão e tente de novo.');
    } finally {
      setSalvando(false);
    }
  }

  return (
    <View style={{ gap: esp.xs }}>
      <Texto variante="fileira" accessibilityRole="header">
        O que avisar
      </Texto>
      <View style={[estilos.cartao, { paddingVertical: esp.xs, gap: 0 }]}>
        {ASSUNTOS.map((a, i) => (
          <View key={a.id} style={i ? estilos.divisa : null}>
            <Chave
              nome={a.nome}
              descricao={semNoSino(a) ? 'Desligado no site. Ligar aqui liga lá também.' : a.descricao}
              icone={a.icone}
              ligada={toca(a)}
              ocupada={salvando}
              aoTrocar={(ligar) => void trocar(a, ligar)}
            />
          </View>
        ))}
      </View>
      {erro ? (
        <Text style={estilos.erro} role="alert">
          {erro}
        </Text>
      ) : (
        <Texto variante="legenda">Vale em todos os celulares em que você entrou.</Texto>
      )}
    </View>
  );
}

/** Uma linha que liga e desliga: a linha inteira é o alvo do toque; a chave só mostra. */
function Chave({
  nome,
  descricao,
  icone,
  ligada,
  ocupada,
  aoTrocar,
}: {
  nome: string;
  descricao: string;
  icone: NomeDoIcone;
  ligada: boolean;
  ocupada?: boolean;
  aoTrocar: (ligar: boolean) => void;
}) {
  return (
    <Toque
      accessibilityRole="switch"
      accessibilityLabel={nome}
      accessibilityHint={descricao}
      accessibilityState={{ checked: ligada, busy: !!ocupada, disabled: !!ocupada }}
      aria-checked={ligada}
      disabled={ocupada}
      onPress={() => aoTrocar(!ligada)}
      style={estilos.chave}
    >
      <Icone nome={icone} tamanho={24} cor={ligada ? cor.destaque : cor.texto3} />
      <View style={{ flex: 1, gap: 2 }}>
        <Texto variante="corpoForte">{nome}</Texto>
        <Texto variante="legenda">{descricao}</Texto>
      </View>
      <View pointerEvents="none" aria-hidden importantForAccessibility="no-hide-descendants">
        <Switch
          value={ligada}
          focusable={false}
          trackColor={{ false: cor.camada3, true: cor.destaque }}
          thumbColor="#fff"
        />
      </View>
    </Toque>
  );
}

function Recado({ icone, titulo, children }: { icone: NomeDoIcone; titulo: string; children: string }) {
  return (
    <View style={estilos.nota}>
      <Icone nome={icone} tamanho={24} cor={cor.texto} />
      <View style={{ flex: 1, gap: 2 }}>
        <Texto variante="corpoForte">{titulo}</Texto>
        <Texto>{children}</Texto>
      </View>
    </View>
  );
}

function Nota({ icone, titulo, children }: { icone: NomeDoIcone; titulo: string; children: string }) {
  return (
    <View style={estilos.nota}>
      <Icone nome={icone} tamanho={20} cor={cor.texto3} />
      <View style={{ flex: 1, gap: 2 }}>
        <Texto variante="corpoForte">{titulo}</Texto>
        <Texto variante="legenda">{children}</Texto>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.fundo },
  conteudo: {
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    gap: esp.lg,
    paddingHorizontal: MARGEM,
    paddingTop: esp.xs,
  },
  cartao: { gap: esp.sm, padding: esp.md, borderRadius: raio.folha, backgroundColor: cor.camada },
  chave: { flexDirection: 'row', alignItems: 'center', gap: esp.sm, minHeight: 64, paddingVertical: esp.xs },
  divisa: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: cor.linha },
  notas: { gap: esp.md, paddingHorizontal: esp.xxs },
  nota: { flexDirection: 'row', alignItems: 'flex-start', gap: esp.sm },
  recado: { fontFamily: fonte.textoMedio, fontSize: 14, lineHeight: 20, textAlign: 'center' },
  erro: { fontFamily: fonte.textoMedio, fontSize: 14, lineHeight: 20, color: cor.erro },
});
