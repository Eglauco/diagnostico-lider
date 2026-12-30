/**
 * Roda no EAS antes de instalar os pacotes (o script "eas-build-pre-install" do package.json). O app que não vende o plano pago
 * (EXPO_PUBLIC_PLANOS diferente de "sim") sai sem a biblioteca das compras no código nativo: quem revisa não acha nele nada que cobre.
 * O JavaScript dela continua, porque só procura a parte nativa na hora de comprar. Aqui no computador, nada muda.
 */
const { readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');

const BIBLIOTECA = 'expo-iap';

if (process.env.EXPO_PUBLIC_PLANOS !== 'sim') {
  const arquivo = join(__dirname, '..', 'package.json');
  const pacote = JSON.parse(readFileSync(arquivo, 'utf8'));
  const ligacao = pacote.expo.autolinking;
  ligacao.exclude = [...new Set([...(ligacao.exclude ?? []), BIBLIOTECA])];
  writeFileSync(arquivo, `${JSON.stringify(pacote, null, 2)}\n`);
  console.log(`${BIBLIOTECA} fica fora do código nativo: este app não vende.`);
}
