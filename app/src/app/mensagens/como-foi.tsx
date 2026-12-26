import { useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { ErroDaApi } from '@/api/cliente';
import { buscarMudancas, contarComoFoi, useConversa, type RespostaDoCombinado } from '@/api/mensagens';
import { falhaDe } from '@/api/perguntas';
import {
  comoChamar,
  daParaContar,
  diasProntos,
  fusoDoAparelho,
  LIMITE_DO_COMO_FOI,
  semPontoFinal,
  trechoNoAr,
  type Combinado,
  type ComoFoiO,
  type Conversa,
} from '@/dominio/mensagens';
import { tocar, Toque, Vazio } from '@/ui/base';
import { Chave } from '@/ui/chave';
import { Dialogo } from '@/ui/dialogo';
import { Icone } from '@/ui/icones';
import { useAgora } from '@/ui/mensagens/agora';
import { useChaveDoEnvio } from '@/ui/mensagens/chave-do-envio';
import { CurvaNaTela } from '@/ui/mensagens/curva-na-tela';
import { EscolherDia } from '@/ui/mensagens/escolher-dia';
import { AreaDeTexto, Formulario, type BotaoDoFormulario } from '@/ui/mensagens/formulario';
import { voltarParaAsMensagens } from '@/ui/mensagens/na-frente';
import { textoParaOMural } from '@/ui/mensagens/passar';
import { usePorTerminar } from '@/ui/mensagens/por-terminar';
import { cor, esp, fonte, raio } from '@/ui/tema';

type Escolha = Exclude<ComoFoiO, 'desfeito'>;
const OPCOES: { id: Escolha; nome: string }[] = [
  { id: 'feito', nome: 'Fiz' },
  { id: 'ainda-nao', nome: 'Ainda não' },
  { id: 'remarcado', nome: 'Remarcar' },
];

const NADA = { aconteceu: '', diferente: '' };

/** O combinado, na conversa que já está no app. */
const acharCombinado = (c: Conversa, id: string): Combinado | null =>
  c.combinados.find((x) => x.id === id) ?? c.mensagens.findLast((m) => m.combinado?.id === id)?.combinado ?? null;

/** "Como foi?": as três respostas têm o mesmo peso, e contar os detalhes é opcional. */
export default function ComoFoi() {
  const { codigo, combinado: id } = useLocalSearchParams<{ codigo: string; combinado: string }>();
  const { data: c, isError } = useConversa(codigo);
  const combinado = c && acharCombinado(c, id);
  if (!c || !combinado || !daParaContar(combinado))
    return (
      <Formulario>
        {c || isError ? (
          <Vazio
            icone="combinado"
            titulo={combinado ? 'Este combinado já tem resposta' : 'Este combinado não está aqui'}
            texto="Veja na conversa como ele está."
          />
        ) : (
          <ActivityIndicator color={cor.destaque} style={{ marginTop: esp.xl }} />
        )}
      </Formulario>
    );
  return <Contar key={combinado.id} codigo={codigo} nome={c.nome} combinado={combinado} soParaMim={!!c.impedimento} />;
}

function Contar({
  codigo,
  nome,
  combinado,
  soParaMim,
}: {
  codigo: string;
  nome: string;
  combinado: Combinado;
  /** A conversa está parada: a resposta fica guardada, mas só quem conta a vê. */
  soParaMim: boolean;
}) {
  const consultas = useQueryClient();
  const agora = useAgora();
  const primeiro = comoChamar(nome);
  const [como, setComo] = useState<Escolha>('feito');
  const { valor, mudar, esquecer } = usePorTerminar(`como-foi:${combinado.id}`, NADA);
  const { aconteceu, diferente } = valor;
  // Remarcar sugere o primeiro dia pronto depois do que tinha sido combinado.
  const [dia, setDia] = useState(() => {
    const prontos = diasProntos(agora).slice(1);
    return (prontos.find((p) => p.dia > combinado.dia) ?? prontos.find((p) => p.dia !== combinado.dia) ?? prontos[0])
      .dia;
  });
  const [noMural, setNoMural] = useState(false);
  const [desfazendo, setDesfazendo] = useState(false);
  const [enviando, setEnviando] = useState<ComoFoiO | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const envio = useChaveDoEnvio();
  const feito = como === 'feito';
  // Quem já disse "Ainda não" volta para contar que fez, ou para marcar outro dia.
  const aberto = combinado.situacao === 'aberto';

  async function contar(o: ComoFoiO) {
    const [a, d] = [aconteceu.trim(), diferente.trim()];
    const resposta: Omit<RespostaDoCombinado, 'chave'> = {
      como: o,
      ...(a && (o === 'feito' || o === 'ainda-nao') ? { aconteceu: a } : {}),
      ...(d && o === 'feito' ? { diferente: d } : {}),
      ...(o === 'remarcado' ? { dia, fuso: fusoDoAparelho() } : {}),
    };
    setEnviando(o);
    setErro(null);
    try {
      await contarComoFoi(consultas, codigo, combinado.id, { chave: envio.chave(resposta), ...resposta });
      esquecer();
      tocar(true);
      setDesfazendo(false);
      voltarParaAsMensagens();
      if (o === 'feito' && noMural) {
        // Pela memória, nunca pelo endereço, e sem o nome de quem combinou junto.
        textoParaOMural.deixar(
          [`Combinei e fiz: “${semPontoFinal(combinado.texto)}”.`, a, d ? `O que eu faria diferente:\n${d}` : '']
            .filter(Boolean)
            .join('\n\n'),
        );
        // A aula do combinado já entra como o conteúdo da conversa: na revisão, dá para tirar.
        const t = combinado.trecho;
        router.push({ pathname: '/escrever', params: t && trechoNoAr(t) ? { conteudo: t.conteudo } : {} });
      }
    } catch (e) {
      setErro(falhaDe(e, 'Não deu para contar agora. O que você escreveu continua aqui: tente de novo.'));
      setEnviando(null);
      // Já tinha resposta (a de antes chegou, ou veio de outro aparelho): a tela conta como ficou.
      if (e instanceof ErroDaApi && e.status === 409) buscarMudancas(consultas, codigo).catch(() => undefined);
    }
  }

  const botao: BotaoDoFormulario = {
    rotulo: como === 'remarcado' ? 'Remarcar' : soParaMim ? 'Contar' : `Contar para ${primeiro}`,
    carregando: enviando === como,
    desligado: !!enviando,
    aoTocar: () => void contar(como),
  };
  return (
    <Formulario botao={botao} erro={desfazendo ? null : erro}>
      <CurvaNaTela altura={84} onde={feito ? 1 : 0.82} desenhar />
      <Text style={estilos.pergunta} accessibilityRole="header">
        Como foi?
      </Text>
      <Text style={estilos.combinado}>{combinado.texto}</Text>
      <View style={estilos.opcoes} accessibilityRole="radiogroup" accessibilityLabel="Como foi?">
        {OPCOES.filter((o) => aberto || o.id !== 'ainda-nao').map((o) => {
          const escolhida = o.id === como;
          return (
            <Toque
              key={o.id}
              accessibilityRole="radio"
              accessibilityState={{ checked: escolhida }}
              aria-checked={escolhida}
              disabled={!!enviando}
              onPress={() => {
                tocar();
                setComo(o.id);
                setErro(null);
              }}
              style={[estilos.opcao, escolhida && { backgroundColor: cor.texto }]}
            >
              {escolhida && o.id === 'feito' ? <Icone nome="check" tamanho={18} cor={cor.fundo} negrito /> : null}
              <Text style={[estilos.nomeDaOpcao, escolhida && { color: cor.fundo }]} numberOfLines={1}>
                {o.nome}
              </Text>
            </Toque>
          );
        })}
      </View>

      <View style={{ gap: 18, marginTop: 22 }}>
        {como === 'remarcado' ? (
          <EscolherDia pergunta="Para quando?" dia={dia} menos={combinado.dia} agora={agora} aoEscolher={setDia} />
        ) : (
          <AreaDeTexto
            rotulo={feito ? 'O que aconteceu?' : 'O que atrapalhou?'}
            dica="Se quiser"
            valor={aconteceu}
            aoMudar={(t) => mudar({ aconteceu: t })}
            limite={LIMITE_DO_COMO_FOI}
            desligado={!!enviando}
          />
        )}
        {feito ? (
          <>
            <AreaDeTexto
              rotulo="O que você faria diferente?"
              dica="Se quiser"
              valor={diferente}
              aoMudar={(t) => mudar({ diferente: t })}
              limite={LIMITE_DO_COMO_FOI}
              minima={64}
              desligado={!!enviando}
            />
            <Chave
              nome="Contar também no mural"
              descricao="Vira uma conversa da comunidade, com o seu nome. Você revisa o texto antes de publicar."
              ligada={noMural}
              ocupada={!!enviando}
              aoTrocar={(sim) => {
                tocar();
                setNoMural(sim);
              }}
            />
          </>
        ) : null}
      </View>
      {aberto ? (
        <Toque
          accessibilityRole="button"
          disabled={!!enviando}
          onPress={() => setDesfazendo(true)}
          style={estilos.desfazer}
        >
          <Text style={estilos.textoDeDesfazer}>Desfazer este combinado</Text>
        </Toque>
      ) : null}
      <Dialogo
        aberto={desfazendo}
        titulo="Desfazer este combinado?"
        texto={`Ele sai dos seus combinados${soParaMim ? '' : `, e ${primeiro} vê que foi desfeito`}.`}
        sim="Desfazer"
        nao="Manter"
        carregando={enviando === 'desfeito'}
        erro={erro}
        aoConfirmar={() => void contar('desfeito')}
        aoFechar={() => {
          setDesfazendo(false);
          setErro(null);
        }}
      />
    </Formulario>
  );
}

const estilos = StyleSheet.create({
  pergunta: {
    marginTop: 14,
    fontFamily: fonte.display,
    fontSize: 32,
    lineHeight: 36,
    letterSpacing: -0.8,
    color: cor.texto,
  },
  combinado: { marginTop: 6, fontFamily: fonte.texto, fontSize: 15, lineHeight: 22, color: cor.texto2 },
  opcoes: { flexDirection: 'row', gap: 8, marginTop: 18 },
  opcao: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 48,
    paddingHorizontal: 6,
    borderRadius: raio.botao,
    backgroundColor: cor.camada3,
  },
  nomeDaOpcao: { fontFamily: fonte.textoNegrito, fontSize: 15, lineHeight: 20, color: cor.texto },
  desfazer: { alignSelf: 'flex-start', minHeight: 48, justifyContent: 'center', marginTop: 10 },
  textoDeDesfazer: { fontFamily: fonte.textoForte, fontSize: 15, lineHeight: 20, color: cor.texto2 },
});
