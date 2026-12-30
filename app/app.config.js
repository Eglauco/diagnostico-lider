const { existsSync } = require('node:fs');
const { withAndroidManifest } = require('expo/config-plugins');

/**
 * O app.json com o que depende do build:
 * - o google-services.json do Firebase (sem ele, o Android não recebe push, mas o app abre e funciona). Fica em
 *   app/google-services.json ou, no EAS, na variável de ambiente do tipo arquivo GOOGLE_SERVICES_JSON;
 * - o endereço sem https, que o Android só aceita com permissão: vale só nos perfis "cabo" e "prova" do eas.json, que falam
 *   com o servidor deste computador. Nos builds das lojas, a API é https e nada muda;
 * - as compras (EXPO_PUBLIC_PLANOS=sim, o app que vende o plano pago): o histórico de compras no manifesto de privacidade da Apple. Nos
 *   outros, a biblioteca delas fica de fora (o plugin aqui, o código nativo em plugins/sem-as-compras.js) e a permissão de cobrar
 *   do Android, que ela traz sozinha, também;
 * - a câmera e o wi-fi como opcionais no Android (semExigir);
 * - o app de prova (perfil "prova"): outro nome e outro identificador, para ficar no aparelho ao lado do que veio da loja. Sem
 *   push: o Firebase só conhece o identificador de verdade.
 */
module.exports = ({ config: original }) => {
  const deProva = process.env.APP_DE_PROVA === 'sim';
  const comCompras = process.env.EXPO_PUBLIC_PLANOS === 'sim' ? comHistoricoDeCompras(original) : semCobrar(original);
  const config = deProva ? comoProva(comCompras) : comCompras;
  const doFirebase = deProva
    ? null
    : (process.env.GOOGLE_SERVICES_JSON ?? (existsSync('./google-services.json') ? './google-services.json' : null));
  const completa = semExigir(
    doFirebase ? { ...config, android: { ...config.android, googleServicesFile: doFirebase } } : config,
  );
  if (!process.env.EXPO_PUBLIC_API_URL?.startsWith('http://')) return completa;
  return withAndroidManifest(completa, (comManifesto) => {
    comManifesto.modResults.manifest.application[0].$['android:usesCleartextTraffic'] = 'true';
    return comManifesto;
  });
};

/** O que as permissões da câmera (a foto do perfil) e do wi-fi pediriam por conta própria. */
const OPCIONAIS = ['android.hardware.camera', 'android.hardware.camera.autofocus', 'android.hardware.wifi'];

/** Sem isto, a Play Store esconderia o app dos aparelhos sem câmera traseira, como alguns tablets e Chromebooks. */
const semExigir = (config) =>
  withAndroidManifest(config, (comManifesto) => {
    const { manifest } = comManifesto.modResults;
    const declarados = manifest['uses-feature'] ?? [];
    const nomes = new Set(declarados.map((f) => f.$['android:name']));
    manifest['uses-feature'] = [
      ...declarados,
      ...OPCIONAIS.filter((nome) => !nomes.has(nome)).map((nome) => ({
        $: { 'android:name': nome, 'android:required': 'false' },
      })),
    ];
    return comManifesto;
  });

const comHistoricoDeCompras = (config) => ({
  ...config,
  ios: {
    ...config.ios,
    privacyManifests: {
      ...config.ios.privacyManifests,
      NSPrivacyCollectedDataTypes: [
        ...config.ios.privacyManifests.NSPrivacyCollectedDataTypes,
        {
          NSPrivacyCollectedDataType: 'NSPrivacyCollectedDataTypePurchaseHistory',
          NSPrivacyCollectedDataTypeLinked: true,
          NSPrivacyCollectedDataTypeTracking: false,
          NSPrivacyCollectedDataTypePurposes: ['NSPrivacyCollectedDataTypePurposeAppFunctionality'],
        },
      ],
    },
  },
});

const semCobrar = (config) => ({
  ...config,
  plugins: config.plugins.filter((plugin) => plugin !== 'expo-iap'),
  android: {
    ...config.android,
    blockedPermissions: [...config.android.blockedPermissions, 'com.android.vending.BILLING'],
  },
});

const comoProva = (config) => ({
  ...config,
  name: 'LA prova',
  scheme: 'liderancaadulta-prova',
  ios: { ...config.ios, bundleIdentifier: `${config.ios.bundleIdentifier}.prova` },
  android: { ...config.android, package: `${config.android.package}.prova` },
});
