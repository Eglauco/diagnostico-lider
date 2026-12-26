import { useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { buscarMudancas, denunciarMensagens, puxarAntigas, useConversa } from '@/api/mensagens';
import { falhaDe } from '@/api/perguntas';
import { MOTIVOS, prazoDaRevisao, primeiroNomeDe, type Motivo } from '@/dominio/comunidade';
import {
  coberta,
  diaDaConversa,
  horaDe,
  LIMITE_DA_NOTA,
  MENSAGENS_NA_DENUNCIA,
  resumoDe,
  type Conversa,
  type Mensagem,
} from '@/dominio/mensagens';
import { Botao, Falha, tocar, Toque } from '@/ui/base';
import { Chave } from '@/ui/chave';
import { Icone } from '@/ui/icones';
import { useAgora } from '@/ui/mensagens/agora';
import { AreaDeTexto, Formulario, Pergunta } from '@/ui/mensagens/formulario';
import { voltarParaAsMensagens } from '@/ui/mensagens/na-frente';
import { tom } from '@/ui/mensagens/tons';
import { PrecisaDeAjuda } from '@/ui/precisa-de-ajuda';
import { cor, esp, fonte, raio } from '@/ui/tema';
import { useVoltarDoAndroid } from '@/ui/voltar-do-android';

const DE_CADA_VEZ = 12;
const DE_ANTES = 5;

/** Marcar as mensagens que a equipe deve ver, dizer o motivo e enviar. Só o que for marcado é lido. */
export default function DenunciarMensagens() {
  const { codigo, mensagem } = useLocalSearchParams<{ codigo: string; mensagem?: string }>();
  const { data: c, isError, error, refetch } = useConversa(codigo);
  if (!c)
    return (
      <Formulario titulo="Denunciar" naPilha seta>
        {isError ? (
          <Falha mensagem={falhaDe(error, 'Não deu para abrir a conversa agora.')} aoTentar={() => void refetch()} />
        ) : (
          <ActivityIndicator color={cor.destaque} style={{ marginTop: esp.xl }} />
        )}
      </Formulario>
    );
  return <Denunciar key={codigo} conversa={c} comecaEm={Number(mensagem) || null} />;
}

/** Entra na denúncia o que ainda existe: o que está na tela e o que foi apagado há pouco. */
const daParaMarcar = (m: Mensagem) => !m.apagada || m.guardada;

/** O que a mensagem diz, para quem marca: sem o cartão à vista, o começo conta o que ela é. */
function paraMarcar(m: Mensagem): string {
  const resumo = resumoDe(m);
  if (m.apagada || coberta(m)) return resumo;
  if (m.tipo === 'combinado') return `Combinado: ${resumo}`;
  if (m.tipo === 'olhares') return `Dois olhares: ${resumo}`;
  if (m.tipo !== 'trecho') return resumo;
  const aula = m.trecho?.nome ?? m.trecho?.conteudoNome ?? 'uma aula';
  return m.texto ? `${m.texto} (${aula})` : `Aula: ${aula}`;
}

function Denunciar({ conversa: c, comecaEm }: { conversa: Conversa; comecaEm: number | null }) {
  const consultas = useQueryClient();
  const primeiro = primeiroNomeDe(c.nome);
  /** A conta foi excluída: não há mais quem bloquear. */
  const semConta = !c.pessoa;
  /** Só o pedido, de pé ou já apagado por quem escreveu: é ele que a pessoa veio denunciar. */
  const eraPedido = c.situacao === 'pedido-recebido' || c.situacao === 'nova';
  const [passo, setPasso] = useState<'mensagens' | 'motivo' | 'enviada'>('mensagens');
  const [marcadas, setMarcadas] = useState<ReadonlySet<number>>(
    () => new Set(comecaEm ? [comecaEm] : eraPedido ? c.mensagens.filter((m) => !m.minha).map((m) => m.seq) : []),
  );
  const [bloquear, setBloquear] = useState(!c.bloqueada && !semConta);
  const [motivo, setMotivo] = useState<Motivo | null>(null);
  const [nota, setNota] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  // Aberta pela lista, a conversa guardada no aparelho pode estar atrasada: a diferença chega agora.
  useEffect(() => {
    void buscarMudancas(consultas, c.codigo).catch(() => undefined);
  }, [consultas, c.codigo]);

  function fechar() {
    if (passo === 'motivo') {
      setErro(null);
      setPasso('mensagens');
    } else if (passo === 'enviada' && bloquear && eraPedido) router.dismissTo('/mensagens');
    else voltarParaAsMensagens();
  }
  useVoltarDoAndroid(passo !== 'mensagens', fechar);

  function continuar() {
    if (!c.mensagens.some((m) => !m.minha && marcadas.has(m.seq))) {
      setErro('Marque pelo menos uma mensagem que você recebeu.');
      return;
    }
    setErro(null);
    setPasso('motivo');
  }

  async function enviar() {
    if (!motivo) {
      setErro('Escolha o que está errado.');
      return;
    }
    setEnviando(true);
    setErro(null);
    try {
      await denunciarMensagens(consultas, c.codigo, {
        motivo: motivo.id,
        nota: nota.trim() || null,
        mensagens: [...marcadas].sort((a, b) => a - b),
        bloquear: bloquear && !c.bloqueada,
      });
      tocar(true);
      setPasso('enviada');
    } catch (e) {
      setErro(falhaDe(e, 'Não deu para enviar agora. Confira a internet e tente de novo.'));
    } finally {
      setEnviando(false);
    }
  }

  if (passo === 'enviada')
    return (
      <Formulario naPilha aoFechar={fechar} botao={{ rotulo: 'Fechar', tipo: 'primario', aoTocar: fechar }}>
        <View style={estilos.enviada}>
          <Icone nome="feito" tamanho={52} cor={cor.destaque} cheio />
          <Pergunta>Recebemos a sua denúncia.</Pergunta>
          <Text style={estilos.explica}>
            O resultado chega no sino. A equipe revê {motivo ? prazoDaRevisao(motivo.id) : ''}.
            {!semConta && (bloquear || c.bloqueada) ? ` ${primeiro} não fala mais com você.` : ''}
          </Text>
          {motivo?.ajuda ? <Text style={[estilos.explica, estilos.ajuda]}>{motivo.ajuda}</Text> : null}
        </View>
      </Formulario>
    );

  if (passo === 'motivo')
    return (
      <Formulario
        key="motivo"
        titulo="Denunciar"
        naPilha
        seta
        aoFechar={fechar}
        acimaDoBotao={<PrecisaDeAjuda />}
        botao={{ rotulo: 'Enviar a denúncia', tipo: 'primario', carregando: enviando, aoTocar: () => void enviar() }}
        erro={erro}
      >
        <Pergunta>O que está errado?</Pergunta>
        <View accessibilityRole="radiogroup" accessibilityLabel="O que está errado?" style={{ marginTop: 14, gap: 2 }}>
          {MOTIVOS.filter((m) => !m.soPerfil).map((m) => {
            const escolhido = motivo?.id === m.id;
            return (
              <View key={m.id} style={[estilos.motivo, escolhido && { backgroundColor: cor.camada2 }]}>
                <Toque
                  accessibilityRole="radio"
                  accessibilityState={{ checked: escolhido }}
                  aria-checked={escolhido}
                  disabled={enviando}
                  onPress={() => {
                    tocar();
                    setMotivo(m);
                    setErro(null);
                  }}
                  style={estilos.linhaDoMotivo}
                >
                  <Marca ligada={escolhido} />
                  <Text style={estilos.nomeDoMotivo}>{m.rotulo}</Text>
                </Toque>
                {/* Logo abaixo do que foi escolhido: no fim da lista, um telefone de ajuda ficaria fora da tela. */}
                {escolhido ? (
                  <View style={estilos.prazo} accessibilityLiveRegion="polite">
                    <Text style={estilos.textoDoPrazo}>Alguém da plataforma revê {prazoDaRevisao(m.id)}.</Text>
                    {m.ajuda ? (
                      <Text style={[estilos.textoDoPrazo, { fontFamily: fonte.textoForte }]}>{m.ajuda}</Text>
                    ) : null}
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
        <AreaDeTexto
          rotulo="Quer contar mais?"
          dica="Se quiser"
          valor={nota}
          aoMudar={setNota}
          limite={LIMITE_DA_NOTA}
          desligado={enviando}
          style={{ marginTop: 18 }}
        />
      </Formulario>
    );

  return (
    <Formulario
      key="mensagens"
      titulo="Denunciar"
      naPilha
      seta
      aoFechar={fechar}
      acimaDoBotao={<PrecisaDeAjuda />}
      botao={{ rotulo: 'Continuar', tipo: 'primario', aoTocar: continuar }}
      erro={erro}
    >
      <QuaisMensagens
        conversa={c}
        comecaEm={comecaEm}
        marcadas={marcadas}
        aoMarcar={(muda) => {
          setMarcadas(muda);
          setErro(null);
        }}
        aoFalhar={setErro}
      />
      {c.bloqueada || semConta ? null : (
        <View style={estilos.bloquear}>
          <Chave
            nome="Bloquear também"
            descricao="Vocês deixam de se falar e de se ver na comunidade. A equipe da comunidade fica sabendo do bloqueio; a pessoa, não."
            ligada={bloquear}
            aoTrocar={(sim) => {
              tocar();
              setBloquear(sim);
            }}
          />
        </View>
      )}
      {semConta ? null : (
        <Text style={estilos.nota}>
          Não contamos quem denunciou. Mas são só vocês dois na conversa, então a outra pessoa pode deduzir.
        </Text>
      )}
    </Formulario>
  );
}

/** O número da última mensagem à vista quando aparecem estas tantas do começo. Nulo: todas. */
const ateOnde = (todas: Mensagem[], quantas: number): number | null =>
  quantas < todas.length ? todas[quantas - 1].seq : null;

/** As mensagens, da mais antiga para a mais nova, cada uma com a sua marca. */
function QuaisMensagens({
  conversa: c,
  comecaEm,
  marcadas,
  aoMarcar,
  aoFalhar,
}: {
  conversa: Conversa;
  comecaEm: number | null;
  marcadas: ReadonlySet<number>;
  /** Recebe as que já estavam marcadas: dois toques seguidos valem os dois. */
  aoMarcar: (muda: (antes: ReadonlySet<number>) => ReadonlySet<number>) => void;
  /** A frase do que não deu certo (nula: já pode sair). */
  aoFalhar: (frase: string | null) => void;
}) {
  const consultas = useQueryClient();
  const agora = useAgora();
  const todas = c.mensagens.filter(daParaMarcar);
  // A primeira à vista fica presa pelo número: chegar mensagem nova não empurra as de cima. De uma mensagem antiga,
  // aparecem as que vêm logo em volta dela, e não a conversa inteira.
  const [inicio] = useState(() => {
    const marcada = comecaEm ? todas.findIndex((m) => m.seq === comecaEm) : -1;
    const fim = Math.max(0, todas.length - DE_CADA_VEZ);
    return marcada >= 0 ? Math.max(0, Math.min(marcada - 2, fim)) : fim;
  });
  const [desde, setDesde] = useState(() => todas[inicio]?.seq ?? 0);
  /** A última à vista. Nulo: até o fim, com o que chegar. */
  const [ate, setAte] = useState(() => ateOnde(todas, inicio + DE_CADA_VEZ));
  const [puxando, setPuxando] = useState(false);
  const visiveis = todas.filter((m) => m.seq >= desde && (ate === null || m.seq <= ate));
  const escondidas = todas.filter((m) => m.seq < desde).length;
  const depois = todas.length - visiveis.length - escondidas;
  const cheia = marcadas.size >= MENSAGENS_NA_DENUNCIA;

  async function verMais() {
    if (escondidas) {
      setDesde(todas[Math.max(0, escondidas - DE_CADA_VEZ)].seq);
      return;
    }
    setPuxando(true);
    aoFalhar(null);
    try {
      await puxarAntigas(consultas, c.codigo);
      setDesde((antes) => Math.max(0, antes - DE_CADA_VEZ));
    } catch (e) {
      aoFalhar(falhaDe(e, 'Não deu para buscar as mensagens de antes. Confira a internet e tente de novo.'));
    } finally {
      setPuxando(false);
    }
  }

  function marcar(seq: number) {
    tocar();
    aoMarcar((ja) => {
      const novas = new Set(ja);
      if (!novas.delete(seq) && novas.size < MENSAGENS_NA_DENUNCIA) novas.add(seq);
      return novas;
    });
  }

  // O que veio logo antes da primeira marcada ajuda quem revê a entender.
  const primeira = todas.findIndex((m) => marcadas.has(m.seq));
  const antes = primeira > 0 ? todas.slice(Math.max(0, primeira - DE_ANTES), primeira) : [];
  const cabeOContexto = antes.length > 0 && marcadas.size + antes.length <= MENSAGENS_NA_DENUNCIA;

  return (
    <View>
      <Pergunta
        explica={`Ela só vai ler as que você marcar${todas.some((m) => m.apagada) ? ', mesmo as que foram apagadas' : ''}.`}
      >
        Quais mensagens a equipe deve ver?
      </Pergunta>
      {escondidas || c.temAntes ? (
        <Botao
          rotulo="Ver mais antigas"
          tipo="secundario"
          carregando={puxando}
          aoTocar={() => void verMais()}
          style={{ alignSelf: 'center', marginTop: 16 }}
        />
      ) : null}
      <View style={{ marginTop: 14, gap: 2 }}>
        {visiveis.map((m, i) => {
          const marcada = marcadas.has(m.seq);
          const dia = diaDaConversa(m.em, agora);
          const novoDia = i === 0 || dia !== diaDaConversa(visiveis[i - 1].em, agora);
          const texto = paraMarcar(m);
          return (
            <View key={m.chave}>
              {novoDia ? <Text style={estilos.dia}>{dia}</Text> : null}
              <Toque
                accessibilityRole="checkbox"
                accessibilityLabel={`${m.minha ? 'Você' : c.nome}, ${horaDe(m.em)}: ${texto}`}
                accessibilityState={{ checked: marcada, disabled: cheia && !marcada }}
                aria-checked={marcada}
                disabled={cheia && !marcada}
                onPress={() => marcar(m.seq)}
                style={estilos.linha}
              >
                <Marca ligada={marcada} apagada={cheia && !marcada} />
                <View style={{ flex: 1, alignItems: m.minha ? 'flex-end' : 'flex-start' }}>
                  <View style={[estilos.bolha, m.minha && { backgroundColor: tom.minha }]}>
                    <Text style={[estilos.texto, (m.apagada || coberta(m)) && estilos.semOTexto]} numberOfLines={6}>
                      {texto}
                    </Text>
                    <Text style={[estilos.hora, m.minha && { color: tom.sobreMinha }]}>{horaDe(m.em)}</Text>
                  </View>
                </View>
              </Toque>
            </View>
          );
        })}
      </View>
      {depois ? (
        <Botao
          rotulo="Ver mais novas"
          tipo="secundario"
          aoTocar={() => setAte(ateOnde(todas, escondidas + visiveis.length + DE_CADA_VEZ))}
          style={{ alignSelf: 'center', marginTop: 12 }}
        />
      ) : null}
      {cabeOContexto ? (
        <Toque
          accessibilityRole="button"
          onPress={() => {
            tocar();
            aoMarcar((ja) => new Set([...ja, ...antes.map((m) => m.seq)]));
            setDesde((d) => Math.min(d, antes[0].seq));
          }}
          style={estilos.contexto}
        >
          <Icone nome="mais" tamanho={18} cor={cor.texto} />
          <Text style={estilos.textoDoContexto}>
            {antes.length === 1
              ? 'Incluir também a mensagem de antes'
              : `Incluir também as ${antes.length} mensagens de antes`}
          </Text>
        </Toque>
      ) : null}
      {cheia ? <Text style={estilos.nota}>Dá para marcar até {MENSAGENS_NA_DENUNCIA} mensagens.</Text> : null}
    </View>
  );
}

function Marca({ ligada, apagada }: { ligada: boolean; apagada?: boolean }) {
  return (
    <View style={[estilos.marca, ligada && estilos.marcaLigada, apagada && { opacity: 0.4 }]} aria-hidden>
      {ligada ? <Icone nome="check" tamanho={16} cor={cor.sobreDestaque} negrito /> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  explica: { fontFamily: fonte.texto, fontSize: 16, lineHeight: 23, color: cor.texto2 },
  ajuda: { fontFamily: fonte.textoForte, color: cor.texto },
  dia: {
    paddingTop: 10,
    paddingBottom: 4,
    textAlign: 'center',
    fontFamily: fonte.textoMedio,
    fontSize: 13,
    lineHeight: 18,
    color: cor.texto3,
  },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, paddingVertical: 4 },
  bolha: { maxWidth: 270, paddingHorizontal: 13, paddingVertical: 9, borderRadius: 16, backgroundColor: cor.camada2 },
  texto: { fontFamily: fonte.texto, fontSize: 15, lineHeight: 20, color: cor.texto },
  semOTexto: { fontStyle: 'italic', color: cor.texto2 },
  hora: { marginTop: 3, fontFamily: fonte.textoMedio, fontSize: 12, lineHeight: 15, color: cor.texto3 },
  marca: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    borderColor: cor.texto3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  marcaLigada: { borderColor: cor.destaque, backgroundColor: cor.destaque },
  contexto: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, marginTop: 4 },
  textoDoContexto: { flex: 1, fontFamily: fonte.textoForte, fontSize: 15, lineHeight: 20, color: cor.texto },
  bloquear: { marginTop: 16, paddingHorizontal: 14, borderRadius: 14, backgroundColor: cor.camada },
  nota: { marginTop: 12, fontFamily: fonte.textoMedio, fontSize: 13, lineHeight: 19, color: cor.texto3 },
  motivo: { marginHorizontal: -10, paddingHorizontal: 10, borderRadius: raio.campo },
  linhaDoMotivo: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52 },
  nomeDoMotivo: { flex: 1, fontFamily: fonte.textoMedio, fontSize: 16, lineHeight: 22, color: cor.texto },
  /** Na mesma coluna do nome do motivo: a marca (26) e o vão (12). */
  prazo: { gap: 4, paddingLeft: 38, paddingBottom: 14 },
  textoDoPrazo: { fontFamily: fonte.texto, fontSize: 14, lineHeight: 20, color: cor.texto },
  enviada: { gap: 14, paddingTop: 48 },
});
