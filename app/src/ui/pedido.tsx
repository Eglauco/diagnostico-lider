import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, Modal, Platform, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { api, ErroDaApi } from '@/api/cliente';
import type { EnderecoDeEntrega, ItemDaLoja, Loja, NovoPedido, PedidoFeito } from '@/api/tipos';
import { problemaEmail } from '@/dominio/email';
import { numero } from '@/dominio/formatos';
import {
  creditos,
  LIMITE_DA_DEDICATORIA,
  LIMITE_DA_PERGUNTA,
  passosDoPedido,
  textoDoFeito,
  TITULO_DA_FALHA,
  UFS,
} from '@/dominio/loja';

import { BotaoDeIcone, Botao, Texto, tocar, Toque } from './base';
import { Campo } from './campo';
import { Escolha } from './escolha';
import { POSICOES } from './folha';
import { Icone } from './icones';
import { COR_DO_CREDITO, MiniaturaDoItem } from './loja';
import { useColuna } from './medidas';
import { CartaoDoPush } from './push';
import { RolagemDeCampos } from './rolagem';
import { cor, esp, fonte, MARGEM, raio } from './tema';

type Fase = 'confirmar' | 'feito' | 'falha';
type Busca = 'parada' | 'buscando' | 'achou' | 'nao-achou' | 'falhou';

const VAZIO: EnderecoDeEntrega = {
  nome: '',
  cep: '',
  rua: '',
  numero: '',
  complemento: '',
  bairro: '',
  cidade: '',
  uf: '',
};

/**
 * A confirmação do pedido, sem carrinho: o preço, o saldo antes e depois, a escolha do item (a turma, a pergunta, para
 * quem vai a carta, a dedicatória), o endereço do item físico e o que acontece depois. Abre por cima da página do item.
 */
export function ConfirmarPedido({
  item,
  loja,
  aberto,
  aoFechar,
}: {
  item: ItemDaLoja;
  loja: Loja;
  aberto: boolean;
  aoFechar: () => void;
}) {
  return (
    <Modal
      visible={aberto}
      animationType="slide"
      presentationStyle={Platform.OS === 'ios' ? 'pageSheet' : undefined}
      onRequestClose={aoFechar}
      supportedOrientations={POSICOES}
    >
      {aberto ? <Formulario key={item.id} item={item} loja={loja} aoFechar={aoFechar} /> : null}
    </Modal>
  );
}

function Formulario({ item: it, loja: l, aoFechar }: { item: ItemDaLoja; loja: Loja; aoFechar: () => void }) {
  const consultas = useQueryClient();
  const margens = useSafeAreaInsets();
  const coluna = useColuna();
  const [fase, setFase] = useState<Fase>('confirmar');
  const [opcao, setOpcao] = useState(it.opcoes.length === 1 ? it.opcoes[0].id : '');
  const [pergunta, setPergunta] = useState('');
  const [semNome, setSemNome] = useState(false);
  const [comDedicatoria, setComDedicatoria] = useState(true);
  const [dedicatoria, setDedicatoria] = useState('');
  const [maisUm, setMaisUm] = useState(false);
  const [email, setEmail] = useState('');
  const pedeEndereco = it.entrega === 'fisico';
  const [endereco, setEndereco] = useState<EnderecoDeEntrega>(l.endereco ?? VAZIO);
  const [editando, setEditando] = useState(!l.endereco);
  const [guardar, setGuardar] = useState(!!l.endereco);
  const [busca, setBusca] = useState<Busca>('parada');
  const [escolhendoUf, setEscolhendoUf] = useState(false);
  const [tentou, setTentou] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [falha, setFalha] = useState<{ codigo: string; texto: string } | null>(null);
  const [feito, setFeito] = useState<PedidoFeito | null>(null);
  const saldoDepois = l.saldo - it.preco;

  const mudar = (campo: keyof EnderecoDeEntrega, valor: string) => setEndereco((e) => ({ ...e, [campo]: valor }));

  async function buscarCep(cep: string) {
    setBusca('buscando');
    try {
      const r = await fetch(`https://viacep.com.br/ws/${cep}/json/`, { credentials: 'omit' });
      const d = (await r.json()) as {
        erro?: boolean;
        logradouro?: string;
        bairro?: string;
        localidade?: string;
        uf?: string;
      };
      if (!r.ok || d.erro) return setBusca('nao-achou');
      setEndereco((e) => ({
        ...e,
        rua: d.logradouro || e.rua,
        bairro: d.bairro || e.bairro,
        cidade: d.localidade || e.cidade,
        uf: d.uf && UFS.includes(d.uf) ? d.uf : e.uf,
      }));
      setBusca('achou');
    } catch {
      setBusca('falhou');
    }
  }

  function mudarCep(valor: string) {
    const digitos = valor.replace(/\D/g, '').slice(0, 8);
    const formatado = digitos.length > 5 ? `${digitos.slice(0, 5)}-${digitos.slice(5)}` : digitos;
    const antes = endereco.cep.replace(/\D/g, '');
    mudar('cep', formatado);
    if (digitos.length === 8 && digitos !== antes) void buscarCep(digitos);
  }

  /** Os erros do formulário antes de enviar (o servidor confere de novo). */
  function errosLocais(): Record<string, string> {
    const e: Record<string, string> = {};
    if (it.escolha === 'turma' && it.opcoes.length && !opcao) e.opcao = 'Escolha uma das datas.';
    if (it.escolha === 'pergunta') {
      const t = pergunta.trim();
      if (!t) e.texto = 'Escreva a sua pergunta para o mentor.';
      else if (t.length > LIMITE_DA_PERGUNTA)
        e.texto = `A pergunta passou de ${LIMITE_DA_PERGUNTA} letras. Encurte um pouco.`;
    }
    if (it.escolha === 'dedicatoria' && comDedicatoria && !dedicatoria.trim())
      e.texto = 'Escreva o nome que vai na dedicatória.';
    if (it.escolha === 'destinatario' && maisUm) {
      const p = problemaEmail(email.trim());
      if (p) e.texto = p;
    }
    if (pedeEndereco) {
      if (!endereco.nome.trim()) e.nome = 'Escreva o nome de quem recebe.';
      if (endereco.cep.replace(/\D/g, '').length !== 8) e.cep = 'Escreva o CEP com os 8 números.';
      if (!endereco.rua.trim()) e.rua = 'Escreva a rua.';
      if (!endereco.numero.trim()) e.numero = 'Escreva o número (ou "s/n").';
      if (!endereco.bairro.trim()) e.bairro = 'Escreva o bairro.';
      if (!endereco.cidade.trim()) e.cidade = 'Escreva a cidade.';
      if (!endereco.uf) e.uf = 'Escolha o estado.';
    }
    return e;
  }

  async function confirmar() {
    setTentou(true);
    const locais = errosLocais();
    setErros(locais);
    if (Object.keys(locais).length) {
      if (pedeEndereco && Object.keys(locais).some((k) => k in VAZIO)) setEditando(true);
      return;
    }
    const corpo: NovoPedido = {
      item: it.id,
      opcao: it.escolha === 'turma' && opcao ? Number(opcao) : null,
      texto:
        it.escolha === 'pergunta'
          ? pergunta.trim()
          : it.escolha === 'dedicatoria' && comDedicatoria
            ? dedicatoria.trim()
            : it.escolha === 'destinatario' && maisUm
              ? email.trim()
              : null,
      comDedicatoria: it.escolha === 'dedicatoria' ? comDedicatoria : null,
      semNome: it.escolha === 'pergunta' ? semNome : null,
      endereco: pedeEndereco
        ? { ...endereco, nome: endereco.nome.trim(), complemento: endereco.complemento?.trim() || null }
        : null,
      guardarEndereco: pedeEndereco && guardar,
    };
    setEnviando(true);
    try {
      const r = await api<PedidoFeito>('/api/portal/loja/trocas', { metodo: 'POST', corpo });
      tocar(true);
      setFeito(r);
      setFase('feito');
      consultas.setQueryData<Loja>(['loja'], (atual) => (atual ? { ...atual, saldo: r.saldo } : atual));
      void consultas.invalidateQueries({ queryKey: ['loja'] });
    } catch (e) {
      if (e instanceof ErroDaApi && e.status === 422 && Object.keys(e.campos).length) {
        setErros(e.campos);
        if (Object.keys(e.campos).some((k) => k in VAZIO)) setEditando(true);
      } else {
        setFalha({
          codigo: e instanceof ErroDaApi ? (e.codigo ?? '') : '',
          texto: (e as Error).message || 'Confira a internet e tente de novo.',
        });
        setFase('falha');
        void consultas.invalidateQueries({ queryKey: ['loja'] });
      }
    } finally {
      setEnviando(false);
    }
  }

  const topo = (
    <View style={[estilos.barra, { paddingTop: Platform.OS === 'ios' ? esp.xs : margens.top }]}>
      <BotaoDeIcone icone="fechar" rotulo="Fechar" aoTocar={aoFechar} />
    </View>
  );

  if (fase === 'feito' && feito) {
    return (
      <View style={estilos.tela}>
        {topo}
        <ScrollView contentContainerStyle={[estilos.conteudo, coluna]}>
          <View style={estilos.selo} aria-hidden>
            <Icone nome="check" tamanho={36} cor={cor.sobreDestaque} />
          </View>
          <Texto variante="display" accessibilityRole="header">
            Pedido feito
          </Texto>
          <Texto>{textoDoFeito(it, feito.pedido)}</Texto>
          <Texto variante="corpoForte">Seu saldo agora: {creditos(feito.saldo)}</Texto>
          <CartaoDoPush motivo="loja" />
          {feito.pedido.link ? (
            <Botao rotulo="Abrir agora" icone="play" aoTocar={() => void Linking.openURL(feito.pedido.link!)} cheio />
          ) : null}
          <Botao
            rotulo="Ver meus pedidos"
            tipo={feito.pedido.link ? 'secundario' : 'primario'}
            aoTocar={() => {
              aoFechar();
              router.push({ pathname: '/loja/pedidos', params: { aba: 'pedidos' } });
            }}
            cheio
          />
          <Botao
            rotulo="Voltar à Loja"
            tipo="fantasma"
            aoTocar={() => {
              aoFechar();
              router.navigate('/loja');
            }}
            cheio
          />
        </ScrollView>
      </View>
    );
  }

  if (fase === 'falha' && falha) {
    return (
      <View style={estilos.tela}>
        {topo}
        <ScrollView contentContainerStyle={[estilos.conteudo, coluna]}>
          <Icone nome="alerta" tamanho={40} cor={cor.erro} />
          <Texto variante="titulo" accessibilityRole="header">
            {TITULO_DA_FALHA[falha.codigo] ?? 'Não deu para fazer o pedido agora'}
          </Texto>
          <Texto>{falha.texto}</Texto>
          <Texto variante="corpoForte">Nenhum crédito foi usado. Seu saldo: {creditos(l.saldo)}</Texto>
          {falha.codigo === 'consulta' || falha.codigo === 'em-breve' || falha.codigo === 'limite' ? null : (
            <Botao rotulo="Tentar de novo" aoTocar={() => setFase('confirmar')} cheio />
          )}
          <Botao rotulo="Voltar à Loja" tipo="secundario" aoTocar={aoFechar} cheio />
        </ScrollView>
      </View>
    );
  }

  const erro = (campo: string) => (tentou || erros[campo] ? (erros[campo] ?? null) : null);
  return (
    <View style={estilos.tela}>
      {topo}
      <RolagemDeCampos contentContainerStyle={[estilos.conteudo, coluna, { paddingBottom: margens.bottom + esp.xl }]}>
        <Texto variante="titulo" accessibilityRole="header">
          Confirme o seu pedido
        </Texto>
        <View style={estilos.resumo}>
          <View style={{ width: 88 }}>
            <MiniaturaDoItem item={it} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Texto variante="corpoForte" numberOfLines={2}>
              {it.nome}
            </Texto>
            <Texto variante="legenda">Custa {creditos(it.preco)}</Texto>
          </View>
        </View>
        <View
          style={estilos.contas}
          accessible
          accessibilityLabel={`Seu saldo: ${l.saldo}. Depois do pedido: ${creditos(saldoDepois)}.`}
        >
          <Texto variante="legenda">Seu saldo</Texto>
          <View style={estilos.linhaDasContas}>
            <Text style={estilos.antes}>{numero(l.saldo)}</Text>
            <Icone nome="direita" tamanho={16} cor={cor.texto3} />
            <Icone nome="creditos" tamanho={18} cor={COR_DO_CREDITO} cheio />
            <Text style={estilos.depois}>{creditos(saldoDepois)}</Text>
          </View>
        </View>

        {it.escolha === 'turma' && it.opcoes.length ? (
          <View style={estilos.grupo} accessibilityRole="radiogroup">
            <Text style={estilos.rotulo}>
              {it.etapas[0]?.startsWith('Horário') ? 'Escolha o horário' : 'Escolha a turma'}
            </Text>
            {it.opcoes.map((o) => (
              <Radio
                key={o.id}
                rotulo={o.rotulo}
                detalhe={[o.detalhe, o.restam ? `Restam ${o.restam} ${o.restam === 1 ? 'vaga' : 'vagas'}` : null]
                  .filter(Boolean)
                  .join(' · ')}
                ligado={opcao === o.id}
                aoEscolher={() => setOpcao(o.id)}
              />
            ))}
            {erro('opcao') ? <Text style={estilos.erro}>{erro('opcao')}</Text> : null}
          </View>
        ) : null}

        {it.escolha === 'pergunta' ? (
          <View style={estilos.grupo}>
            <Campo
              rotulo="Sua pergunta para o mentor"
              ajuda={`Seja específico: o mentor escolhe as perguntas mais claras. ${pergunta.length} de ${LIMITE_DA_PERGUNTA}`}
              value={pergunta}
              onChangeText={(t) => setPergunta(t.slice(0, LIMITE_DA_PERGUNTA))}
              maxLength={LIMITE_DA_PERGUNTA}
              alto
              erro={erro('texto')}
            />
            <Chave rotulo="Enviar sem o meu nome" ligada={semNome} aoMudar={setSemNome} />
          </View>
        ) : null}

        {it.escolha === 'dedicatoria' ? (
          <View style={estilos.grupo} accessibilityRole="radiogroup">
            <Text style={estilos.rotulo}>Como você quer o autógrafo</Text>
            <Radio
              rotulo="Com dedicatória para você"
              detalhe="O mentor escreve o seu nome à mão"
              ligado={comDedicatoria}
              aoEscolher={() => setComDedicatoria(true)}
            />
            <Radio
              rotulo="Só o autógrafo"
              detalhe="A assinatura do mentor, sem dedicatória"
              ligado={!comDedicatoria}
              aoEscolher={() => setComDedicatoria(false)}
            />
            {comDedicatoria ? (
              <Campo
                rotulo="Nome na dedicatória"
                ajuda={`Do jeito que você quer ver o seu nome escrito no livro. ${dedicatoria.length} de ${LIMITE_DA_DEDICATORIA}`}
                value={dedicatoria}
                onChangeText={(t) => setDedicatoria(t.slice(0, LIMITE_DA_DEDICATORIA))}
                maxLength={LIMITE_DA_DEDICATORIA}
                autoCapitalize="words"
                erro={erro('texto')}
              />
            ) : null}
          </View>
        ) : null}

        {it.escolha === 'destinatario' ? (
          <View style={estilos.grupo} accessibilityRole="radiogroup">
            <Text style={estilos.rotulo}>Para quem enviamos a carta</Text>
            <Radio
              rotulo="Só para você"
              detalhe="No e-mail da sua conta"
              ligado={!maisUm}
              aoEscolher={() => setMaisUm(false)}
            />
            <Radio
              rotulo="Para você e mais uma pessoa"
              detalhe="Como o seu gestor ou o RH"
              ligado={maisUm}
              aoEscolher={() => setMaisUm(true)}
            />
            {maisUm ? (
              <Campo
                rotulo="E-mail da outra pessoa"
                ajuda="Ela recebe a mesma carta, com você em cópia."
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoComplete="off"
                autoCorrect={false}
                erro={erro('texto')}
              />
            ) : null}
          </View>
        ) : null}

        {pedeEndereco ? (
          <View style={estilos.grupo}>
            <Text style={estilos.rotulo}>Para onde enviamos</Text>
            {!editando && l.endereco ? (
              <View style={estilos.endereco}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Texto variante="corpoForte">{endereco.nome}</Texto>
                  <Texto variante="legenda">
                    {endereco.rua}, {endereco.numero}
                    {endereco.complemento ? `, ${endereco.complemento}` : ''}
                  </Texto>
                  <Texto variante="legenda">
                    {endereco.bairro} · {endereco.cidade}/{endereco.uf} · {endereco.cep}
                  </Texto>
                </View>
                <Botao rotulo="Alterar" tipo="fantasma" aoTocar={() => setEditando(true)} />
              </View>
            ) : (
              <>
                <Campo
                  rotulo="Quem recebe"
                  value={endereco.nome}
                  onChangeText={(t) => mudar('nome', t)}
                  autoComplete="name"
                  textContentType="name"
                  autoCapitalize="words"
                  erro={erro('nome')}
                />
                <Campo
                  rotulo="CEP"
                  value={endereco.cep}
                  onChangeText={mudarCep}
                  keyboardType="number-pad"
                  autoComplete="postal-code"
                  textContentType="postalCode"
                  maxLength={9}
                  ajuda={
                    busca === 'buscando'
                      ? 'Buscando o endereço…'
                      : busca === 'achou'
                        ? 'Achamos o endereço. Confira abaixo.'
                        : busca === 'nao-achou'
                          ? 'Não achamos esse CEP. Confira os números ou escreva o endereço abaixo.'
                          : busca === 'falhou'
                            ? 'Não deu para buscar o CEP agora. Escreva o endereço abaixo.'
                            : 'A rua, o bairro e a cidade vêm do CEP.'
                  }
                  erro={erro('cep')}
                />
                <Campo rotulo="Rua" value={endereco.rua} onChangeText={(t) => mudar('rua', t)} erro={erro('rua')} />
                <View style={estilos.lado}>
                  <View style={{ flex: 1 }}>
                    <Campo
                      rotulo="Número"
                      value={endereco.numero}
                      onChangeText={(t) => mudar('numero', t)}
                      erro={erro('numero')}
                    />
                  </View>
                  <View style={{ flex: 1.4 }}>
                    <Campo
                      rotulo="Complemento"
                      value={endereco.complemento ?? ''}
                      onChangeText={(t) => mudar('complemento', t)}
                      ajuda="Opcional"
                      erro={erro('complemento')}
                    />
                  </View>
                </View>
                <Campo
                  rotulo="Bairro"
                  value={endereco.bairro}
                  onChangeText={(t) => mudar('bairro', t)}
                  erro={erro('bairro')}
                />
                <View style={estilos.lado}>
                  <View style={{ flex: 2 }}>
                    <Campo
                      rotulo="Cidade"
                      value={endereco.cidade}
                      onChangeText={(t) => mudar('cidade', t)}
                      erro={erro('cidade')}
                    />
                  </View>
                  <View style={{ flex: 1, gap: 6 }}>
                    <Text style={estilos.rotuloPequeno}>Estado</Text>
                    <Toque
                      accessibilityRole="button"
                      accessibilityLabel={`Estado: ${endereco.uf || 'escolher'}`}
                      onPress={() => setEscolhendoUf(true)}
                      style={[estilos.uf, !!erro('uf') && { borderColor: cor.erro }]}
                    >
                      <Text style={estilos.textoDoUf}>{endereco.uf || 'UF'}</Text>
                      <Icone nome="baixo" tamanho={16} cor={cor.texto3} />
                    </Toque>
                  </View>
                </View>
                {erro('uf') ? <Text style={estilos.erro}>{erro('uf')}</Text> : null}
              </>
            )}
            <Chave
              rotulo="Guardar este endereço para os próximos pedidos"
              ajuda="Desligado, o endereço fica só neste pedido e é apagado 90 dias depois da entrega."
              ligada={guardar}
              aoMudar={setGuardar}
            />
            <Texto variante="legenda">O endereço vai só para quem entrega. Nenhuma empresa vê.</Texto>
          </View>
        ) : null}

        <View style={estilos.grupo}>
          <Text style={estilos.rotulo}>O que acontece agora</Text>
          {passosDoPedido(it, comDedicatoria).map((p) => (
            <View key={p} style={estilos.passo}>
              <Icone nome="check" tamanho={18} cor={cor.sucesso} />
              <Texto style={{ flex: 1 }}>{p}</Texto>
            </View>
          ))}
        </View>

        <Botao
          rotulo={enviando ? 'Confirmando…' : 'Confirmar pedido'}
          carregando={enviando}
          aoTocar={() => void confirmar()}
          cheio
        />
        <Botao rotulo="Agora não" tipo="secundario" desligado={enviando} aoTocar={aoFechar} cheio />
        <Texto variante="legenda">Sair agora não gasta nenhum crédito. {it.cancelamento}</Texto>
      </RolagemDeCampos>
      <Escolha
        aberta={escolhendoUf}
        rotulo="Estado"
        opcoes={UFS.map((uf) => ({
          chave: uf,
          rotulo: uf,
          ativa: endereco.uf === uf,
          aoEscolher: () => mudar('uf', uf),
        }))}
        aoFechar={() => setEscolhendoUf(false)}
      />
    </View>
  );
}

function Radio({
  rotulo,
  detalhe,
  ligado,
  aoEscolher,
}: {
  rotulo: string;
  detalhe?: string | null;
  ligado: boolean;
  aoEscolher: () => void;
}) {
  return (
    <Toque
      accessibilityRole="radio"
      accessibilityState={{ checked: ligado }}
      onPress={() => {
        tocar();
        aoEscolher();
      }}
      style={[estilos.radio, ligado && estilos.radioLigado]}
    >
      <View style={[estilos.bolinha, ligado && { borderColor: cor.destaque }]} aria-hidden>
        {ligado ? <View style={estilos.miolo} /> : null}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={estilos.textoDoRadio}>{rotulo}</Text>
        {detalhe ? <Texto variante="legenda">{detalhe}</Texto> : null}
      </View>
    </Toque>
  );
}

function Chave({
  rotulo,
  ajuda,
  ligada,
  aoMudar,
}: {
  rotulo: string;
  ajuda?: string;
  ligada: boolean;
  aoMudar: (v: boolean) => void;
}) {
  return (
    <View style={estilos.chave}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={estilos.textoDoRadio}>{rotulo}</Text>
        {ajuda ? <Texto variante="legenda">{ajuda}</Texto> : null}
      </View>
      <Switch
        value={ligada}
        onValueChange={aoMudar}
        accessibilityLabel={rotulo}
        trackColor={{ false: cor.camada3, true: cor.destaque }}
        thumbColor="#fff"
      />
    </View>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.fundo },
  barra: { flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: esp.xs, minHeight: 56 },
  conteudo: { gap: esp.md, padding: MARGEM, paddingBottom: esp.xxl },
  selo: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: cor.sucesso,
  },
  resumo: { flexDirection: 'row', alignItems: 'center', gap: esp.sm },
  contas: { gap: esp.xxs, padding: esp.md, borderRadius: raio.campo, backgroundColor: cor.camada },
  linhaDasContas: { flexDirection: 'row', alignItems: 'center', gap: esp.xs },
  antes: { fontFamily: fonte.textoMedio, fontSize: 16, color: cor.texto3, textDecorationLine: 'line-through' },
  depois: { fontFamily: fonte.titulo, fontSize: 20, color: cor.texto },
  grupo: { gap: esp.sm },
  rotulo: { fontFamily: fonte.textoForte, fontSize: 16, color: cor.texto },
  rotuloPequeno: { fontFamily: fonte.textoForte, fontSize: 14, lineHeight: 18, color: cor.texto },
  erro: { fontFamily: fonte.textoMedio, fontSize: 13, color: cor.erro },
  radio: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: esp.sm,
    minHeight: 56,
    padding: esp.sm,
    borderRadius: raio.campo,
    borderWidth: 1,
    borderColor: cor.linha,
  },
  radioLigado: { borderColor: cor.destaque, backgroundColor: cor.camada },
  bolinha: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: cor.linhaForte,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miolo: { width: 10, height: 10, borderRadius: 5, backgroundColor: cor.destaque },
  textoDoRadio: { fontFamily: fonte.textoMedio, fontSize: 15, lineHeight: 20, color: cor.texto },
  chave: { flexDirection: 'row', alignItems: 'center', gap: esp.md, minHeight: 48 },
  endereco: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: esp.sm,
    padding: esp.md,
    borderRadius: raio.campo,
    backgroundColor: cor.camada,
  },
  lado: { flexDirection: 'row', gap: esp.sm, alignItems: 'flex-start' },
  uf: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: esp.sm,
    borderRadius: raio.campo,
    borderWidth: 1.5,
    borderColor: cor.linha,
    backgroundColor: cor.camada2,
  },
  textoDoUf: { fontFamily: fonte.texto, fontSize: 16, color: cor.texto },
  passo: { flexDirection: 'row', gap: esp.sm, alignItems: 'flex-start' },
});
