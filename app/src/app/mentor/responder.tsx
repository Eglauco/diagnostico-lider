import { useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { denunciaDe, useDenunciados } from '@/api/comunidade';
import {
  corrigirResposta,
  deixarRecado,
  falhaDe,
  responderNaAula,
  tirarDenunciada,
  useFilaDoMentor,
} from '@/api/perguntas';
import { apagarRascunho, gravarRascunhos, guardarRascunho, lerRascunho } from '@/api/rascunhos';
import { useSessao } from '@/api/sessao';
import type { ItemDaFila, SituacaoDaFila } from '@/api/tipos';
import { type MotivoDaDenuncia, recadoDaDenuncia } from '@/dominio/comunidade';
import { contagem, numero } from '@/dominio/formatos';
import { chaveDoItem, conteudoEAula, LIMITE_DA_RESPOSTA_DA_AULA } from '@/dominio/perguntas';
import { Botao, BotaoDeIcone, Falha, Texto, tocar, Toque, Vazio } from '@/ui/base';
import { voltar } from '@/ui/cabecalho';
import { depoisDeFechar } from '@/ui/folha';
import { Icone } from '@/ui/icones';
import { useColuna } from '@/ui/medidas';
import { MaisDaPergunta, MenuDaPergunta, type PerguntaTocada } from '@/ui/menu-da-pergunta';
import { PerguntaDoLider } from '@/ui/perguntas';
import { RecadoDeDenuncia } from '@/ui/post';
import { RolagemDeCampos, type RefDaRolagem } from '@/ui/rolagem';
import { cor, esp, fonte, MARGEM, raio } from '@/ui/tema';

/**
 * O mentor escreve a resposta de uma aula, numa tela só para isso: as perguntas em cima (com a marca de quais a mesma
 * resposta cobre, quando há mais de uma) e o campo embaixo. Com a pergunta já respondida, corrige a resposta. O texto
 * fica guardado no aparelho até ser publicado: fechar não apaga.
 */
export default function Responder() {
  const {
    item: chave,
    conteudo,
    situacao,
    pergunta,
  } = useLocalSearchParams<{ item: string; conteudo?: string; situacao: SituacaoDaFila; pergunta?: string }>();
  // A lista de onde a pessoa veio já está lida; aberta de novo, busca a do conteúdo.
  const todas = useFilaDoMentor(situacao, null);
  const doConteudo = useFilaDoMentor(situacao, conteudo || null, !!conteudo);
  const achar = (itens: ItemDaFila[] | undefined) => itens?.find((i) => chaveDoItem(i) === chave);
  // O item fica o mesmo enquanto a pessoa escreve, mesmo que a lista atualize por trás.
  const [guardado, setGuardado] = useState<ItemDaFila | null>(null);
  const achado = achar(todas.data?.itens) ?? achar(doConteudo.data?.itens);
  if (!guardado && achado) setGuardado(achado);
  const item = guardado ?? achado;

  if (item) return <Formulario item={item} pergunta={pergunta} />;
  const abrindo = todas.isPending || (!!conteudo && doConteudo.isPending);
  return (
    <Moldura titulo="Responder">
      {abrindo ? (
        <ActivityIndicator color={cor.texto} style={{ marginTop: esp.xl }} />
      ) : todas.isError ? (
        <Falha
          mensagem="Não deu para abrir a pergunta. Confira a internet e tente de novo."
          aoTentar={() => void todas.refetch()}
        />
      ) : (
        <Vazio icone="check" titulo="Esta pergunta já foi respondida" texto="A resposta está nas respondidas." />
      )}
    </Moldura>
  );
}

function Moldura({ titulo, acao, children }: { titulo: string; acao?: ReactNode; children: ReactNode }) {
  const margens = useSafeAreaInsets();
  return (
    <View style={[estilos.tela, { paddingTop: Platform.OS === 'ios' ? esp.xs : margens.top }]}>
      <View style={estilos.barra}>
        <BotaoDeIcone icone="fechar" rotulo="Fechar" aoTocar={voltar} />
        <Text style={estilos.titulo} accessibilityRole="header" numberOfLines={1}>
          {titulo}
        </Text>
        {acao}
      </View>
      {children}
    </View>
  );
}

function Formulario({ item, pergunta }: { item: ItemDaFila; pergunta?: string }) {
  const margens = useSafeAreaInsets();
  const coluna = useColuna();
  const consultas = useQueryClient();
  const { pessoa } = useSessao();
  const [agora] = useState(Date.now);
  const dono = pessoa?.email ?? '';
  const chave = chaveDoItem(item);
  const r = item.resposta;
  // A que ele denunciou aqui vira um recado: não entra na conta nem na resposta.
  const denunciados = useDenunciados((s) => s.itens);
  const perguntas = item.perguntas.filter((p) => !denunciaDe(denunciados, 'pergunta', p.id));
  const varias = !r && perguntas.length > 1;

  const [texto, setTexto] = useState(() => lerRascunho(dono, chave) || (r?.texto ?? ''));
  const [marcadas, setMarcadas] = useState<ReadonlySet<string>>(
    () =>
      new Set([(item.perguntas.find((p) => p.id === pergunta) ?? item.perguntas[0])?.id].filter(Boolean) as string[]),
  );
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [semMarca, setSemMarca] = useState(false);
  const [menu, setMenu] = useState<PerguntaTocada | null>(null);
  const rolagem = useRef<RefDaRolagem>(null);
  const campo = useRef<ComponentRef<typeof TextInput>>(null);
  useEffect(() => gravarRascunhos, []);

  const cobertas = varias ? perguntas.filter((p) => marcadas.has(p.id)) : perguntas;
  const quantas = cobertas.length;

  function escreveu(novo: string) {
    setTexto(novo);
    setErro(null);
    guardarRascunho(dono, chave, novo);
  }

  function alternar(id: string) {
    tocar();
    setSemMarca(false);
    setMarcadas((antes) => {
      const novas = new Set(antes);
      if (!novas.delete(id)) novas.add(id);
      return novas;
    });
  }

  /** Sem pergunta nenhuma, não há o que responder: volta para a lista, com o recado no alto. */
  function denunciou(id: string, motivo: MotivoDaDenuncia) {
    tirarDenunciada(consultas, r ? 'respondidas' : 'abertas', item.aula?.conteudo ?? null, id);
    if (perguntas.some((p) => p.id !== id)) return;
    deixarRecado(recadoDaDenuncia('pergunta', motivo));
    depoisDeFechar(voltar);
  }

  async function publicar() {
    if (salvando) return;
    const limpo = texto.trim();
    if (!limpo) {
      setErro('Escreva a resposta antes.');
      campo.current?.focus();
      return;
    }
    if (!r && !quantas) {
      // As perguntas ficam em cima do campo: leva a pessoa até elas.
      setSemMarca(true);
      rolagem.current?.scrollTo({ y: 0, animated: true });
      return;
    }
    setSalvando(true);
    setErro(null);
    try {
      if (r) {
        await corrigirResposta(consultas, r.id, limpo);
        deixarRecado('Correção salva na aula.');
      } else {
        await responderNaAula(
          consultas,
          cobertas.map((p) => p.id),
          limpo,
        );
        const outros = cobertas.length > 1 || cobertas.some((p) => p.euTambem);
        deixarRecado(
          `Resposta publicada em ${conteudoEAula(item.aula)}. ${outros ? 'Quem perguntou e quem tem a mesma dúvida recebem o aviso.' : 'Quem perguntou recebe o aviso.'}`,
        );
      }
      apagarRascunho(dono, chave);
      tocar(true);
      voltar();
    } catch (e) {
      setErro(falhaDe(e, 'Não deu para salvar agora. O texto continua no campo: tente de novo.'));
      setSalvando(false);
      // Outro mentor (ou a equipe) pode ter respondido antes: a lista de trás atualiza.
      void consultas.invalidateQueries({ queryKey: ['mentor'] });
    }
  }

  return (
    <Moldura
      titulo={r ? 'Corrigir a resposta' : 'Responder'}
      acao={
        <Botao
          rotulo={r ? 'Salvar' : 'Publicar'}
          tipo="destaque"
          carregando={salvando}
          aoTocar={() => void publicar()}
          style={{ paddingHorizontal: esp.md }}
        />
      }
    >
      <RolagemDeCampos
        ref={rolagem}
        contentContainerStyle={[estilos.conteudo, coluna, { paddingBottom: margens.bottom + esp.xl }]}
      >
        <Texto variante="legenda">{conteudoEAula(item.aula)}</Texto>
        {varias ? (
          <Texto variante="corpoForte">
            {numero(perguntas.length)} perguntas. Marque as que a mesma resposta cobre.
          </Texto>
        ) : null}
        {semMarca ? (
          <Text style={[estilos.erro, { flex: 0 }]} role="alert">
            Marque ao menos uma pergunta para esta resposta.
          </Text>
        ) : null}
        {item.perguntas.map((p) =>
          !perguntas.includes(p) ? (
            <RecadoDeDenuncia key={p.id} alvo="pergunta" id={p.id} style={{ borderRadius: raio.campo }} />
          ) : (
            <View
              key={p.id}
              style={[estilos.pergunta, varias && estilos.comMarca, varias && marcadas.has(p.id) && estilos.marcada]}
            >
              {varias ? (
                <Toque
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: marcadas.has(p.id) }}
                  accessibilityLabel={p.texto}
                  onPress={() => alternar(p.id)}
                  style={estilos.escolha}
                >
                  <View style={[estilos.caixa, marcadas.has(p.id) && estilos.caixaCheia]}>
                    {marcadas.has(p.id) ? <Icone nome="check" tamanho={16} cor={cor.sobreDestaque} negrito /> : null}
                  </View>
                  <View style={{ flex: 1 }}>
                    <PerguntaDoLider pergunta={p} agora={agora} respondida={false} />
                  </View>
                </Toque>
              ) : (
                <View style={{ flex: 1 }}>
                  <PerguntaDoLider pergunta={p} agora={agora} respondida={!!r} />
                </View>
              )}
              <MaisDaPergunta aoTocar={() => setMenu({ id: p.id })} style={estilos.mais} />
            </View>
          ),
        )}

        <View style={{ gap: esp.xs }}>
          <Text style={estilos.rotulo}>
            {varias && quantas > 1 ? `Sua resposta para ${contagem(quantas, 'pergunta', 'perguntas')}` : 'Sua resposta'}
          </Text>
          <TextInput
            ref={campo}
            value={texto}
            onChangeText={escreveu}
            accessibilityLabel="Sua resposta"
            selectionColor={cor.destaque}
            multiline
            autoFocus={!varias}
            autoCapitalize="sentences"
            maxLength={LIMITE_DA_RESPOSTA_DA_AULA}
            textAlignVertical="top"
            style={[estilos.campo, !!erro && { borderColor: cor.erro }]}
          />
          <View style={estilos.sobOCampo}>
            {erro ? (
              <Text style={estilos.erro} role="alert">
                {erro}
              </Text>
            ) : (
              <View style={{ flex: 1 }} />
            )}
            <Text style={estilos.contador}>
              {numero(texto.length)} de {numero(LIMITE_DA_RESPOSTA_DA_AULA)}
            </Text>
          </View>
        </View>
        <Texto variante="legenda">
          {r
            ? `A correção fica no lugar da resposta${item.particular ? '' : ', na aula'}.`
            : item.particular
              ? 'Só quem perguntou vê a sua resposta, com o seu nome e a sua foto.'
              : 'A resposta fica na aula para todos, com o seu nome e a sua foto. Quem perguntou recebe o aviso.'}
        </Texto>
      </RolagemDeCampos>
      <MenuDaPergunta pergunta={menu} aoFechar={() => setMenu(null)} aoDenunciar={denunciou} />
    </Moldura>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.fundo },
  barra: { flexDirection: 'row', alignItems: 'center', gap: esp.xs, paddingHorizontal: esp.xs, minHeight: 56 },
  titulo: { flex: 1, fontFamily: fonte.titulo, fontSize: 18, color: cor.texto },
  conteudo: { gap: esp.md, padding: MARGEM },
  pergunta: {
    flexDirection: 'row',
    gap: esp.xs,
    padding: esp.md,
    borderRadius: raio.campo,
    borderWidth: 1.5,
    borderColor: 'transparent',
    backgroundColor: cor.camada,
  },
  comMarca: { borderColor: cor.linha },
  escolha: { flex: 1, flexDirection: 'row', gap: esp.sm },
  /** Na altura da primeira linha do texto. */
  mais: { marginTop: -esp.sm },
  marcada: { borderColor: cor.destaque },
  caixa: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: cor.linhaForte,
    alignItems: 'center',
    justifyContent: 'center',
  },
  caixaCheia: { backgroundColor: cor.destaque, borderColor: cor.destaque },
  rotulo: { fontFamily: fonte.textoForte, fontSize: 15, lineHeight: 20, color: cor.texto },
  campo: {
    minHeight: 180,
    padding: esp.sm,
    borderRadius: raio.campo,
    borderWidth: 1.5,
    borderColor: cor.linhaForte,
    backgroundColor: cor.camada2,
    color: cor.texto,
    fontFamily: fonte.texto,
    fontSize: 17,
    lineHeight: 25,
  },
  sobOCampo: { flexDirection: 'row', alignItems: 'flex-start', gap: esp.sm },
  erro: { flex: 1, fontFamily: fonte.textoMedio, fontSize: 14, lineHeight: 20, color: cor.erro },
  contador: { fontFamily: fonte.textoMedio, fontSize: 13, lineHeight: 20, color: cor.texto3 },
});
