import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { api, enderecoDaPagina, ErroDaApi } from '@/api/cliente';
import { useCertificados } from '@/api/consultas';
import type { CertificadoDaPessoa, CertificadoPendente } from '@/api/tipos';
import { nomeEmPartes } from '@/dominio/catalogo';
import { dataDe, dataPorExtenso, tempo, textoDaNota } from '@/dominio/contas-da-jornada';
import { useEstado } from '@/dominio/estado';
import { Botao, Falha, Texto, Toque, Vazio } from '@/ui/base';
import { Cabecalho } from '@/ui/cabecalho';
import { Campo } from '@/ui/campo';
import { Folha } from '@/ui/folha';
import { Icone } from '@/ui/icones';
import { useEspacoDaBarra } from '@/ui/medidas';
import { cor, esp, fonte, MARGEM, raio } from '@/ui/tema';

/**
 * O que falta, numa frase (a mesma do site): "Falta a avaliação do módulo 2.", "Falta a nota 7,0 no módulo 3 (a sua
 * melhor é 6,5)." ou "Falta a nota 7,0 nas avaliações dos módulos 2 e 3.".
 */
function oQueFalta(p: CertificadoPendente): string {
  const [f, ...resto] = p.faltam;
  if (!f) return 'Falta concluir as aulas.';
  if (resto.length) {
    const numeros = p.faltam.map((x) => x.modulo);
    return `Falta a nota 7,0 nas avaliações dos módulos ${numeros.slice(0, -1).join(', ')} e ${numeros[numeros.length - 1]}.`;
  }
  if (f.melhorEmDecimos === null) return `Falta a avaliação do módulo ${f.modulo}.`;
  return `Falta a nota 7,0 no módulo ${f.modulo} (a sua melhor é ${textoDaNota(f.melhorEmDecimos / 10)}).`;
}

/**
 * Os certificados: os ganhos (abrir mostra a página pública do certificado, a que qualquer um confere pelo link), os
 * que faltam pouco e o nome que sai neles (dá para corrigir). Na primeira vez que abre, o certificado nasce: o
 * servidor confere tudo e dá o código.
 */
export default function PaginaDosCertificados() {
  const espacoDaBarra = useEspacoDaBarra();
  const cliente = useQueryClient();
  const consulta = useCertificados();
  const dados = consulta.data;
  const [abrindo, setAbrindo] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [editandoNome, setEditandoNome] = useState(false);
  const [agora] = useState(Date.now);
  const hoje = dataDe(agora);

  async function abrir(c: CertificadoDaPessoa) {
    if (abrindo) return;
    setErro(null);
    let codigo = c.codigo;
    if (!codigo) {
      setAbrindo(c.conteudo);
      try {
        await useEstado.getState().salvarAgora();
        codigo = (
          await api<{ codigo: string }>(`/api/portal/certificados/${encodeURIComponent(c.conteudo)}`, {
            metodo: 'POST',
          })
        ).codigo;
        void cliente.invalidateQueries({ queryKey: ['certificados'] });
      } catch (e) {
        setErro(
          e instanceof ErroDaApi
            ? e.message
            : 'Não deu para abrir o certificado agora. Confira a conexão e tente de novo.',
        );
        return;
      } finally {
        setAbrindo(null);
      }
    }
    await WebBrowser.openBrowserAsync(enderecoDaPagina(`/certificado/${encodeURIComponent(codigo)}`));
  }

  return (
    <View style={estilos.tela}>
      <Cabecalho titulo="Certificados" />
      {consulta.isError && !dados ? (
        <Falha
          mensagem="Não deu para carregar os certificados agora. Confira a conexão e tente de novo."
          aoTentar={() => void consulta.refetch()}
        />
      ) : !dados ? (
        <ActivityIndicator color={cor.texto} style={{ marginTop: esp.xl }} />
      ) : (
        <ScrollView
          contentContainerStyle={[estilos.conteudo, { paddingBottom: espacoDaBarra }]}
          refreshControl={
            <RefreshControl
              refreshing={consulta.isRefetching}
              onRefresh={() => void consulta.refetch()}
              tintColor={cor.texto}
              colors={[cor.destaque]}
              progressBackgroundColor={cor.camada2}
            />
          }
        >
          <Toque
            accessibilityRole="button"
            accessibilityLabel={`O nome nos certificados: ${dados.nome}. Corrigir`}
            onPress={() => setEditandoNome(true)}
            style={estilos.nome}
          >
            <View style={{ flex: 1, gap: 2 }}>
              <Texto variante="legenda">O nome nos certificados</Texto>
              <Text style={estilos.textoDoNome}>{dados.nome}</Text>
            </View>
            <Icone nome="editar" tamanho={20} cor={cor.texto2} />
          </Toque>

          {erro ? (
            <Text style={estilos.erro} role="alert">
              {erro}
            </Text>
          ) : null}

          {dados.certificados.length ? (
            <View style={{ gap: esp.sm }}>
              <Texto variante="fileira" accessibilityRole="header">
                Seus certificados
              </Texto>
              {dados.certificados.map((c) => (
                <View key={c.conteudo} style={estilos.certificado}>
                  <View style={estilos.selo} aria-hidden>
                    <Icone nome="certificado" tamanho={28} cor={cor.destaque} />
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={estilos.titulo} numberOfLines={2}>
                      {nomeEmPartes(c.nome)[0]}
                    </Text>
                    <Texto variante="legenda">
                      {[
                        c.categoria,
                        `concluído em ${dataPorExtenso(dataDe(c.concluidoEm), hoje)}`,
                        c.minutos ? tempo(c.minutos) : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </Texto>
                  </View>
                  <Botao
                    rotulo="Abrir"
                    tipo="secundario"
                    carregando={abrindo === c.conteudo}
                    aoTocar={() => void abrir(c)}
                    dica={`Abre o certificado de ${c.nome}`}
                  />
                </View>
              ))}
              <Texto variante="legenda">
                Quem vê: você e quem tiver o link de cada certificado. O link não mostra o seu e-mail.
              </Texto>
            </View>
          ) : (
            <Vazio
              icone="certificado"
              titulo="Seu primeiro certificado está perto"
              texto="Conclua um conteúdo e passe nas avaliações dos módulos (nota 7,0 ou mais): o certificado sai na hora."
            />
          )}

          {dados.pendentes.length ? (
            <View style={{ gap: esp.sm }}>
              <Texto variante="fileira" accessibilityRole="header">
                Falta pouco
              </Texto>
              {dados.pendentes.map((p) => {
                const f = p.faltam[0];
                return (
                  <Toque
                    key={p.conteudo}
                    accessibilityRole="button"
                    accessibilityHint={f ? 'Abre a avaliação que falta' : 'Abre o conteúdo'}
                    onPress={() =>
                      router.push(
                        f
                          ? {
                              pathname: '/avaliacao/[id]/[modulo]',
                              params: { id: p.conteudo, modulo: String(f.modulo) },
                            }
                          : { pathname: '/conteudo/[id]', params: { id: p.conteudo } },
                      )
                    }
                    style={estilos.pendente}
                  >
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={estilos.titulo} numberOfLines={2}>
                        {nomeEmPartes(p.nome)[0]}
                      </Text>
                      <Texto variante="legenda">{oQueFalta(p)}</Texto>
                    </View>
                    <Icone nome="direita" tamanho={18} cor={cor.texto3} />
                  </Toque>
                );
              })}
            </View>
          ) : null}
        </ScrollView>
      )}

      {dados ? (
        <CorrigirNome
          aberta={editandoNome}
          nomeAtual={dados.nome}
          aoFechar={() => setEditandoNome(false)}
          aoSalvar={(nome) => cliente.setQueryData(['certificados'], { ...dados, nome })}
        />
      ) : null}
    </View>
  );
}

/** Corrige o nome em todos os certificados (um acento, um sobrenome). */
function CorrigirNome({
  aberta,
  nomeAtual,
  aoFechar,
  aoSalvar,
}: {
  aberta: boolean;
  nomeAtual: string;
  aoFechar: () => void;
  aoSalvar: (nome: string) => void;
}) {
  const [nome, setNome] = useState(nomeAtual);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  async function salvar() {
    const limpo = nome.trim().replace(/\s+/g, ' ');
    if (limpo.length < 2) {
      setErro('Escreva o seu nome como deve sair no certificado.');
      return;
    }
    setSalvando(true);
    setErro(null);
    try {
      await api('/api/portal/certificados/nome', { metodo: 'PUT', corpo: { nome: limpo } });
      aoSalvar(limpo);
      aoFechar();
    } catch (e) {
      setErro(e instanceof ErroDaApi ? e.message : 'Não deu para salvar o nome agora. Tente de novo.');
    } finally {
      setSalvando(false);
    }
  }
  return (
    <Folha aberta={aberta} titulo="O nome nos certificados" aoFechar={aoFechar}>
      <View style={{ paddingHorizontal: esp.md, gap: esp.md, paddingBottom: esp.sm }}>
        <Campo
          rotulo="Nome completo"
          value={nome}
          onChangeText={setNome}
          erro={erro ?? undefined}
          ajuda="Vale para todos os seus certificados, os de antes também."
          autoCapitalize="words"
          autoComplete="name"
          textContentType="name"
          returnKeyType="done"
          onSubmitEditing={() => void salvar()}
          maxLength={120}
        />
        <Botao rotulo="Salvar o nome" aoTocar={() => void salvar()} carregando={salvando} cheio />
      </View>
    </Folha>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.fundo },
  conteudo: { paddingHorizontal: MARGEM, gap: esp.lg },
  nome: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: esp.sm,
    minHeight: 64,
    paddingHorizontal: esp.md,
    borderRadius: raio.campo,
    backgroundColor: cor.camada,
  },
  textoDoNome: { fontFamily: fonte.textoForte, fontSize: 16, color: cor.texto },
  erro: { fontFamily: fonte.textoMedio, fontSize: 14, color: cor.erro },
  certificado: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: esp.sm,
    padding: esp.md,
    borderRadius: raio.folha,
    backgroundColor: cor.camada,
  },
  selo: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: cor.camada3,
  },
  titulo: { fontFamily: fonte.textoForte, fontSize: 15, lineHeight: 19, color: cor.texto },
  pendente: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: esp.sm,
    minHeight: 64,
    padding: esp.md,
    borderRadius: raio.campo,
    backgroundColor: cor.camada,
  },
});
