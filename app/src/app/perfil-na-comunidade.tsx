import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { api, ErroDaApi } from '@/api/cliente';
import { relerPerfis } from '@/api/comunidade';
import { useInicioDaComunidade } from '@/api/consultas';
import type { Cargo, InicioDaComunidade, MeuPerfilNaComunidade, Momento } from '@/api/tipos';
import { MOMENTOS, normalizarTema } from '@/dominio/comunidade';
import { DIAGNOSTICO_NO_APP } from '@/dominio/diagnostico';
import { BotaoDeIcone, Botao, Chip, Texto, tocar } from '@/ui/base';
import { Cabecalho, voltar } from '@/ui/cabecalho';
import { Campo } from '@/ui/campo';
import { useColuna } from '@/ui/medidas';
import { RolagemDeCampos } from '@/ui/rolagem';
import { cor, esp, fonte, MARGEM, raio } from '@/ui/tema';

const LIMITES = { linha: 120, sobre: 1000, temas: 5, tema: 40, cargos: 10, cargo: 80, detalhe: 120 };

/**
 * Editar o perfil da comunidade: a linha, o sobre, o momento, os temas, a trajetória e os certificados. O mentor muda só
 * os temas do "Pergunte-me sobre": a página dele mostra a foto, a bio e os links do cadastro no painel.
 */
export default function EditarPerfilNaComunidade() {
  const inicio = useInicioDaComunidade();
  const perfil = inicio.data?.meuPerfil;
  const mentor = !!inicio.data?.voce?.mentor;
  if (!perfil) {
    return (
      <View style={estilos.tela}>
        <Cabecalho titulo="Editar perfil" />
        {inicio.isLoading ? <ActivityIndicator color={cor.texto} style={{ marginTop: esp.xl }} /> : null}
        {inicio.data && !perfil ? <Texto style={{ padding: MARGEM }}>Contas da equipe não têm perfil.</Texto> : null}
      </View>
    );
  }
  return <Editor perfil={perfil} soOsTemas={mentor} />;
}

function Editor({ perfil, soOsTemas }: { perfil: MeuPerfilNaComunidade; soOsTemas: boolean }) {
  const consultas = useQueryClient();
  const margens = useSafeAreaInsets();
  const coluna = useColuna();
  const [linha, setLinha] = useState(perfil.linha ?? '');
  const [sobre, setSobre] = useState(perfil.sobre ?? '');
  const [momento, setMomento] = useState<Momento | null>(perfil.momento);
  const [temas, setTemas] = useState<string[]>(perfil.temas);
  const [tema, setTema] = useState('');
  const [trajetoria, setTrajetoria] = useState<Cargo[]>(perfil.trajetoria);
  const [mostrar, setMostrar] = useState(perfil.mostrarCertificados);
  const [salvando, setSalvando] = useState(false);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [erro, setErro] = useState<string | null>(null);
  const [novoCargo, setNovoCargo] = useState({ cargo: '', inicio: '', fim: '', detalhe: '' });
  const [erroDoCargo, setErroDoCargo] = useState<string | null>(null);
  const ano = new Date().getFullYear();

  function adicionarTema() {
    const limpo = tema.trim().replace(/\s+/g, ' ');
    if (!limpo) return;
    if (temas.length >= LIMITES.temas) return;
    if (temas.some((t) => normalizarTema(t) === normalizarTema(limpo))) {
      setTema('');
      return;
    }
    setTemas([...temas, limpo.slice(0, LIMITES.tema)]);
    setTema('');
  }

  function adicionarCargo() {
    const cargo = novoCargo.cargo.trim();
    const inicio = Number(novoCargo.inicio);
    const fim = novoCargo.fim.trim() ? Number(novoCargo.fim) : null;
    if (!cargo) return setErroDoCargo('Escreva o nome do cargo.');
    if (!Number.isInteger(inicio) || inicio < 1950 || inicio > ano)
      return setErroDoCargo(`Escreva o ano em que você começou, de 1950 até ${ano}.`);
    if (fim !== null && (!Number.isInteger(fim) || fim < inicio || fim > ano))
      return setErroDoCargo('O ano de saída vem depois do ano de início e vai até hoje.');
    setErroDoCargo(null);
    setTrajetoria([...trajetoria, { cargo, inicio, fim, detalhe: novoCargo.detalhe.trim() || null }]);
    setNovoCargo({ cargo: '', inicio: '', fim: '', detalhe: '' });
    tocar();
  }

  async function salvar() {
    setSalvando(true);
    setErro(null);
    setErros({});
    try {
      const novo = await api<InicioDaComunidade>('/api/portal/comunidade/perfil', {
        metodo: 'PUT',
        corpo: {
          linha: linha.trim() || null,
          sobre: sobre.trim() || null,
          temas,
          trajetoria,
          momento,
          mostrarCertificados: mostrar,
        },
      });
      consultas.setQueryData(['comunidade', 'inicio'], novo);
      relerPerfis(consultas);
      tocar(true);
      voltar();
    } catch (e) {
      if (e instanceof ErroDaApi && Object.keys(e.campos).length) setErros(e.campos);
      else setErro((e as Error).message || 'Não deu para salvar agora. Confira a internet e tente de novo.');
      setSalvando(false);
    }
  }

  return (
    <View style={estilos.tela}>
      <Cabecalho
        titulo={soOsTemas ? 'Os seus temas' : 'Editar perfil'}
        acao={
          <Botao
            rotulo={salvando ? 'Salvando…' : 'Salvar'}
            tipo="destaque"
            carregando={salvando}
            aoTocar={() => void salvar()}
            style={{ paddingHorizontal: esp.md, marginRight: esp.xs }}
          />
        }
      />
      <RolagemDeCampos contentContainerStyle={[estilos.conteudo, coluna, { paddingBottom: margens.bottom + esp.xl }]}>
        {soOsTemas ? null : (
          <>
            <Campo
              rotulo="Linha do perfil"
              ajuda={
                'Seu cargo e sua equipe, como "Coordenadora de operações · equipe de 12". Aparece embaixo do seu nome. Opcional.'
              }
              value={linha}
              onChangeText={(t) => setLinha(t.replace(/\n/g, ' ').slice(0, LIMITES.linha))}
              maxLength={LIMITES.linha}
              autoComplete="organization-title"
              textContentType="jobTitle"
              erro={erros.linha}
            />
            <Campo
              rotulo="Sobre"
              ajuda={`Em poucas linhas: como você lidera e o que está aprendendo. Opcional. ${sobre.length} de 1.000`}
              value={sobre}
              onChangeText={(t) => setSobre(t.slice(0, LIMITES.sobre))}
              maxLength={LIMITES.sobre}
              alto
              erro={erros.sobre}
            />

            <View style={estilos.grupo}>
              <Text style={estilos.rotulo}>Seu momento de liderança</Text>
              <View style={estilos.chips}>
                {(Object.keys(MOMENTOS) as Momento[]).map((m) => (
                  <Chip
                    key={m}
                    rotulo={MOMENTOS[m]}
                    ativo={momento === m}
                    aoTocar={() => setMomento(momento === m ? null : m)}
                  />
                ))}
              </View>
              <Texto variante="legenda">
                Opcional. É você quem diz{DIAGNOSTICO_NO_APP ? ', nunca o resultado do diagnóstico' : ''}.
              </Texto>
              {erros.momento ? <Text style={estilos.erro}>{erros.momento}</Text> : null}
            </View>
          </>
        )}

        <View style={estilos.grupo}>
          <Text style={estilos.rotulo}>Pergunte-me sobre</Text>
          <Texto variante="legenda">
            {soOsTemas
              ? 'Até 5 temas em que você quer receber dúvidas. Eles aparecem na sua página, para os líderes.'
              : 'Até 5 temas em que você topa ajudar colegas, como "Escala de turnos" ou "Primeira liderança".'}
          </Texto>
          {temas.length ? (
            <View style={estilos.chips}>
              {temas.map((t) => (
                <View key={t} style={estilos.tema}>
                  <Text style={estilos.textoDoTema}>{t}</Text>
                  <BotaoDeIcone
                    icone="fechar"
                    rotulo={`Tirar o tema ${t}`}
                    tamanho={16}
                    aoTocar={() => setTemas(temas.filter((x) => x !== t))}
                  />
                </View>
              ))}
            </View>
          ) : null}
          {temas.length < LIMITES.temas ? (
            <View style={estilos.linhaDoCampo}>
              <View style={{ flex: 1 }}>
                <Campo
                  rotulo="Novo tema"
                  placeholder="Escreva um tema"
                  value={tema}
                  onChangeText={(t) => setTema(t.slice(0, LIMITES.tema))}
                  maxLength={LIMITES.tema}
                  returnKeyType="done"
                  onSubmitEditing={adicionarTema}
                />
              </View>
              <Botao rotulo="Adicionar" tipo="secundario" desligado={!tema.trim()} aoTocar={adicionarTema} />
            </View>
          ) : (
            <Texto variante="legenda">Você já tem 5 temas. Para pôr um, tire outro antes.</Texto>
          )}
          {erros.temas ? <Text style={estilos.erro}>{erros.temas}</Text> : null}
        </View>

        {soOsTemas ? (
          <Texto variante="legenda">
            A foto, a bio, a especialidade e os links da sua página quem muda é a equipe da plataforma.
          </Texto>
        ) : (
          <>
            <View style={estilos.grupo}>
              <Text style={estilos.rotulo}>Trajetória</Text>
              <Texto variante="legenda">
                Os cargos em que você liderou ou se preparou para liderar. Sem o nome das empresas.
              </Texto>
              {trajetoria.map((c, i) => (
                <View key={`${c.cargo}-${c.inicio}-${i}`} style={estilos.cargo}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Texto variante="corpoForte">{c.cargo}</Texto>
                    <Texto variante="legenda">
                      {c.inicio} – {c.fim ?? 'hoje'}
                      {c.detalhe ? ` · ${c.detalhe}` : ''}
                    </Texto>
                  </View>
                  <BotaoDeIcone
                    icone="lixeira"
                    rotulo={`Tirar o cargo ${c.cargo}`}
                    aoTocar={() => setTrajetoria(trajetoria.filter((_, j) => j !== i))}
                  />
                </View>
              ))}
              {trajetoria.length < LIMITES.cargos ? (
                <View style={estilos.novoCargo}>
                  <Campo
                    rotulo="Cargo"
                    value={novoCargo.cargo}
                    onChangeText={(t) => setNovoCargo({ ...novoCargo, cargo: t.slice(0, LIMITES.cargo) })}
                    maxLength={LIMITES.cargo}
                  />
                  <View style={estilos.anos}>
                    <View style={{ flex: 1 }}>
                      <Campo
                        rotulo="Começou em"
                        placeholder={String(ano - 2)}
                        value={novoCargo.inicio}
                        onChangeText={(t) => setNovoCargo({ ...novoCargo, inicio: t.replace(/\D/g, '').slice(0, 4) })}
                        keyboardType="number-pad"
                        maxLength={4}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Campo
                        rotulo="Saiu em"
                        ajuda="Vazio: até hoje"
                        value={novoCargo.fim}
                        onChangeText={(t) => setNovoCargo({ ...novoCargo, fim: t.replace(/\D/g, '').slice(0, 4) })}
                        keyboardType="number-pad"
                        maxLength={4}
                      />
                    </View>
                  </View>
                  <Campo
                    rotulo="Equipe (opcional)"
                    placeholder="Equipe de 12 pessoas"
                    value={novoCargo.detalhe}
                    onChangeText={(t) => setNovoCargo({ ...novoCargo, detalhe: t.slice(0, LIMITES.detalhe) })}
                    maxLength={LIMITES.detalhe}
                    erro={erroDoCargo}
                  />
                  <Botao
                    rotulo="Adicionar o cargo"
                    icone="mais"
                    tipo="secundario"
                    desligado={!novoCargo.cargo.trim() || !novoCargo.inicio}
                    aoTocar={adicionarCargo}
                    cheio
                  />
                </View>
              ) : null}
              {erros.trajetoria ? <Text style={estilos.erro}>{erros.trajetoria}</Text> : null}
            </View>

            <View style={[estilos.grupo, estilos.chave]}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={estilos.rotulo}>Mostrar meus certificados aos colegas</Text>
                <Texto variante="legenda">Desligado, só você vê a lista no seu perfil.</Texto>
              </View>
              <Switch
                value={mostrar}
                onValueChange={setMostrar}
                accessibilityLabel="Mostrar meus certificados aos colegas"
                trackColor={{ false: cor.camada3, true: cor.destaque }}
                thumbColor="#fff"
              />
            </View>
          </>
        )}

        {erro ? (
          <Text style={estilos.erro} role="alert">
            {erro}
          </Text>
        ) : null}
        <Botao
          rotulo={salvando ? 'Salvando…' : soOsTemas ? 'Salvar os temas' : 'Salvar o perfil'}
          carregando={salvando}
          aoTocar={() => void salvar()}
          cheio
        />
      </RolagemDeCampos>
    </View>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.fundo },
  conteudo: { gap: esp.lg, padding: MARGEM, paddingBottom: esp.xxl },
  grupo: { gap: esp.xs },
  rotulo: { fontFamily: fonte.textoForte, fontSize: 15, color: cor.texto },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: esp.xs },
  tema: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: esp.sm,
    borderRadius: raio.pilula,
    backgroundColor: cor.camada2,
  },
  textoDoTema: { fontFamily: fonte.textoMedio, fontSize: 14, color: cor.texto },
  linhaDoCampo: { flexDirection: 'row', alignItems: 'flex-end', gap: esp.xs },
  anos: { flexDirection: 'row', alignItems: 'flex-start', gap: esp.sm },
  cargo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: esp.xs,
    paddingLeft: esp.md,
    borderRadius: raio.campo,
    backgroundColor: cor.camada,
  },
  novoCargo: { gap: esp.sm, padding: esp.md, borderRadius: raio.campo, borderWidth: 1, borderColor: cor.linha },
  chave: { flexDirection: 'row', alignItems: 'center', gap: esp.md },
  erro: { fontFamily: fonte.textoMedio, fontSize: 14, color: cor.erro },
});
