import { useRef, useState, type ComponentRef } from 'react';
import { Keyboard, Platform, StyleSheet, Text, TextInput, View, type TextStyle } from 'react-native';

import { avaliar, comentarioGuardado, guardarComentario } from '@/api/suporte';
import { faltou, LIMITE_DO_COMENTARIO, perguntaDaNota, type Atendimento, type Resolveu } from '@/dominio/suporte';
import { Botao, tocar, Toque } from '@/ui/base';
import { useSoltarOCampo } from '@/ui/campo-aberto';
import { Icone } from '@/ui/icones';
import { useLarguraDaConversa } from '@/ui/mensagens/larga';
import { cor, fonte } from '@/ui/tema';

import {
  ACIMA_DO_CARTAO,
  BotaoDoCartao,
  BotoesDoCartao,
  Cartao,
  FalhaDoCartao,
  TextoDoCartao,
  TituloDoCartao,
} from './cartao';
import { SuaAula } from './sua-aula';

const NOTAS = Array.from({ length: 11 }, (_, n) => n);
/** Duas linhas de seis no celular; numa tela larga, as onze cabem numa. */
const DUAS_LINHAS = [NOTAS.slice(0, 6), NOTAS.slice(6)];
const UMA_LINHA = [NOTAS];
const CABEM_AS_ONZE = 660;
/** Num celular estreito, as notas usam um pouco da margem do cartão: cada uma continua com 48 de largura. */
const ESTREITO = 380;
const RESPOSTAS: { id: Resolveu; nome: string }[] = [
  { id: 'sim', nome: 'Sim' },
  { id: 'em-parte', nome: 'Em parte' },
  { id: 'nao', nome: 'Não' },
];

interface Escolhas {
  nota?: number;
  resolveu?: Resolveu;
}
/** O que não foi, dito perto de onde a pessoa tocou. */
type Falhas = Partial<Record<'nota' | 'resolveu' | 'comentario', string | null>>;

/**
 * Como foi o atendimento, no fim da conversa e sem uma janela por cima. A nota vale assim que é escolhida, e o resto é opcional.
 * Quem não ficou bem atendido continua a conversa dali mesmo, pelo botão do pé da tela.
 */
export function AvaliacaoDoAtendimento({
  a,
  podeContinuar,
  aoCrescer,
  aoEscrever,
}: {
  a: Atendimento;
  /** Ainda dá para voltar a esta mesma conversa. */
  podeContinuar: boolean;
  /** A primeira nota abre o resto do cartão: a conversa vai até ele. */
  aoCrescer: () => void;
  /** O campo do comentário está em uso: quantos pontos abaixo do alto do cartão ele começa. Nulo: não está mais. */
  aoEscrever: (ponto: (() => number) | null) => void;
}) {
  const dada = a.estado?.avaliacao ?? null;
  const largura = useLarguraDaConversa();
  const [abriu, setAbriu] = useState(false);
  /** Quem encerrou dizendo se resolveu não precisa dizer de novo. */
  const [perguntarSeResolveu] = useState((dada?.resolveu ?? null) === null);
  /** O que está indo: aparece na hora e, se não for, volta ao que estava. */
  const [mandando, setMandando] = useState<Escolhas>({});
  const [comentario, setComentario] = useState(() => comentarioGuardado(a) || (dada?.comentario ?? ''));
  const [enviando, setEnviando] = useState(false);
  const [falhas, setFalhas] = useState<Falhas>({});
  const campo = useRef<ComponentRef<typeof TextInput>>(null);
  useSoltarOCampo(campo);
  /** Duas escolhas seguidas vão na ordem: a última é a que fica. */
  const vez = useRef<Promise<unknown>>(Promise.resolve());
  /** Onde o pedaço do comentário começa no cartão, e a pergunta dentro dele. */
  const lugar = useRef({ pedaco: 0, pergunta: 0 });

  const nota = mandando.nota ?? dada?.nota ?? null;
  const resolveu = mandando.resolveu ?? dada?.resolveu ?? null;
  const ficouFaltando = faltou(nota, resolveu);
  const comentarioFoi = comentario.trim() === (dada?.comentario ?? '');

  function dar(o: Escolhas) {
    if (o.nota === nota || (o.resolveu && o.resolveu === resolveu)) return;
    const onde = o.resolveu ? 'resolveu' : 'nota';
    tocar();
    setFalhas((f) => ({ ...f, [onde]: null }));
    setMandando((m) => ({ ...m, ...o }));
    if (nota === null) aoCrescer();
    vez.current = vez.current.then(async () => {
      const falhou = await avaliar(a.ref, o);
      // Só sai o que foi agora: uma escolha mais nova ainda está a caminho.
      setMandando((m) => ({
        nota: m.nota === o.nota ? undefined : m.nota,
        resolveu: m.resolveu === o.resolveu ? undefined : m.resolveu,
      }));
      setFalhas((f) => ({ ...f, [onde]: falhou }));
    });
  }

  async function comentar() {
    tocar();
    setFalhas((f) => ({ ...f, comentario: null }));
    setEnviando(true);
    await vez.current;
    const falhou = await avaliar(a.ref, { comentario: comentario.trim() });
    setFalhas((f) => ({ ...f, comentario: falhou }));
    setEnviando(false);
    if (falhou) return;
    guardarComentario(a, '');
    Keyboard.dismiss();
  }

  if (a.estado?.fim === 'inatividade' && dada?.nota === null && !abriu && nota === null)
    return (
      <Cartao nome="O atendimento encerrou">
        <TituloDoCartao>Ainda precisa de ajuda?</TituloDoCartao>
        <TextoDoCartao>
          {podeContinuar
            ? 'Está tudo guardado: continue a conversa de onde parou, sem contar de novo.'
            : 'Está tudo guardado, e a equipe vê o que já conversamos.'}
        </TextoDoCartao>
        <BotoesDoCartao>
          <BotaoDoCartao
            rotulo="Avaliar o atendimento"
            tipo="secundario"
            aoTocar={() => {
              tocar();
              setAbriu(true);
              aoCrescer();
            }}
          />
        </BotoesDoCartao>
      </Cartao>
    );

  return (
    <Cartao nome="Avaliar o atendimento">
      <TituloDoCartao>Como foi para você?</TituloDoCartao>
      <TextoDoCartao>
        Pensando neste atendimento, de 0 a 10, quanto você recomendaria a plataforma a um amigo ou colega?
      </TextoDoCartao>
      <View style={[estilos.notas, largura <= ESTREITO && { marginHorizontal: -8 }]}>
        {(largura >= CABEM_AS_ONZE ? UMA_LINHA : DUAS_LINHAS).map((linha, i) => (
          <View key={linha[0]} style={estilos.linha}>
            {linha.map((n) => (
              <Toque
                key={n}
                accessibilityRole="button"
                accessibilityLabel={`Nota ${n}`}
                accessibilityState={{ selected: nota === n }}
                onPress={() => dar({ nota: n })}
                style={[estilos.opcao, nota === n && estilos.escolhida]}
              >
                <Text style={[estilos.nomeDaOpcao, nota === n && { color: cor.fundo }]}>{n}</Text>
              </Toque>
            ))}
            {i ? <View style={{ flex: 1 }} /> : null}
          </View>
        ))}
      </View>
      <View style={estilos.pontas}>
        <Text style={estilos.ponta}>0: não recomendaria</Text>
        <Text style={[estilos.ponta, { textAlign: 'right' }]}>10: recomendaria com certeza</Text>
      </View>
      {nota !== null && !falhas.nota ? (
        <Text style={estilos.foi} accessibilityLiveRegion="polite">
          {mandando.nota === undefined ? `Nota ${nota} enviada. Dá para mudar.` : 'Enviando…'}
        </Text>
      ) : null}
      <FalhaDoCartao>{falhas.nota ?? null}</FalhaDoCartao>

      {nota !== null ? (
        <View
          style={estilos.mais}
          onLayout={(e) => {
            lugar.current.pedaco = e.nativeEvent.layout.y;
          }}
        >
          {perguntarSeResolveu ? (
            <View style={{ marginBottom: 18 }}>
              <Text style={estilos.pergunta}>Seu problema foi resolvido?</Text>
              <View style={[estilos.linha, { marginTop: 10 }]}>
                {RESPOSTAS.map((r) => (
                  <Toque
                    key={r.id}
                    accessibilityRole="button"
                    accessibilityLabel={`${r.nome}, sobre o problema ter sido resolvido`}
                    accessibilityState={{ selected: resolveu === r.id }}
                    onPress={() => dar({ resolveu: r.id })}
                    style={[estilos.opcao, resolveu === r.id && estilos.escolhida]}
                  >
                    <Text style={[estilos.nomeDaOpcao, resolveu === r.id && { color: cor.fundo }]} numberOfLines={1}>
                      {r.nome}
                    </Text>
                  </Toque>
                ))}
              </View>
              <FalhaDoCartao>{falhas.resolveu ?? null}</FalhaDoCartao>
            </View>
          ) : null}
          <Text
            style={estilos.pergunta}
            onLayout={(e) => {
              lugar.current.pergunta = e.nativeEvent.layout.y;
            }}
          >
            {perguntaDaNota(nota)} <Text style={estilos.seQuiser}>Se quiser, conte.</Text>
          </Text>
          <TextInput
            ref={campo}
            value={comentario}
            onChangeText={(texto) => {
              setComentario(texto);
              guardarComentario(a, texto);
            }}
            onFocus={() => aoEscrever(() => ACIMA_DO_CARTAO + lugar.current.pedaco + lugar.current.pergunta)}
            onBlur={() => aoEscrever(null)}
            multiline
            maxLength={LIMITE_DO_COMENTARIO}
            autoCapitalize="sentences"
            textAlignVertical="top"
            selectionColor={cor.destaque}
            accessibilityLabel={perguntaDaNota(nota)}
            style={[estilos.campo, Platform.OS === 'web' && estilos.campoNaWeb]}
          />
          {comentario.trim() ? (
            <Botao
              rotulo={comentarioFoi ? 'Comentário enviado' : 'Enviar comentário'}
              tipo="secundario"
              icone={comentarioFoi ? 'check' : undefined}
              carregando={enviando}
              desligado={comentarioFoi}
              aoTocar={() => void comentar()}
              style={{ marginTop: 10 }}
              cheio
            />
          ) : null}
          <FalhaDoCartao>{falhas.comentario ?? null}</FalhaDoCartao>
          <View style={estilos.fim} accessible accessibilityLiveRegion="polite">
            {ficouFaltando ? null : (
              <View style={estilos.feito}>
                <Icone nome="check" tamanho={16} cor={cor.fundo} negrito />
              </View>
            )}
            <Text style={[estilos.pergunta, { flex: 1 }]}>
              {ficouFaltando
                ? `Obrigado por contar. ${podeContinuar ? 'Se ainda precisar, continue a conversa aqui embaixo.' : 'A equipe vai ler.'}`
                : 'Obrigado! Sua avaliação ajuda a melhorar o suporte.'}
            </Text>
          </View>
          <SuaAula rotulo="De volta à sua aula" style={{ marginTop: 14 }} />
        </View>
      ) : null}
    </Cartao>
  );
}

const estilos = StyleSheet.create({
  notas: { gap: 6, marginTop: 16 },
  linha: { flexDirection: 'row', gap: 6 },
  opcao: {
    flex: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    borderRadius: 14,
    backgroundColor: cor.camada3,
  },
  escolhida: { backgroundColor: cor.texto },
  nomeDaOpcao: { fontFamily: fonte.textoForte, fontSize: 17, lineHeight: 22, color: cor.texto },
  pontas: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, marginTop: 8 },
  ponta: { flexShrink: 1, fontFamily: fonte.textoMedio, fontSize: 13, lineHeight: 18, color: cor.texto2 },
  foi: { marginTop: 12, fontFamily: fonte.textoMedio, fontSize: 14, lineHeight: 20, color: cor.texto2 },
  mais: { marginTop: 18, paddingTop: 18, borderTopWidth: 1, borderTopColor: cor.linha },
  pergunta: { fontFamily: fonte.textoForte, fontSize: 16, lineHeight: 22, color: cor.texto },
  seQuiser: { fontFamily: fonte.texto, fontSize: 14, color: cor.texto2 },
  campo: {
    minHeight: 76,
    maxHeight: 200,
    marginTop: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: cor.camada2,
    fontFamily: fonte.texto,
    fontSize: 16,
    lineHeight: 22,
    color: cor.texto,
  },
  campoNaWeb: { fieldSizing: 'content', outlineStyle: 'none' } as unknown as TextStyle,
  fim: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 18 },
  feito: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: cor.sucesso,
  },
});
