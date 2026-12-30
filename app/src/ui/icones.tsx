/**
 * Os ícones do app: um conjunto só (Phosphor), importados um a um para não levar a biblioteca inteira no app.
 * Contorno ("regular") no que está parado e preenchido ("fill") no que está ativo, como nos apps de vídeo.
 * Por require (só o arquivo de cada ícone entra no app; o índice da biblioteca traz os 1.500).
 */
import type { Icon } from 'phosphor-react-native';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { cor } from './tema';

/* eslint-disable @typescript-eslint/no-require-imports */
const ArrowClockwiseIcon: Icon = require('phosphor-react-native/src/icons/ArrowClockwise').ArrowClockwiseIcon;
const ArrowCounterClockwiseIcon: Icon =
  require('phosphor-react-native/src/icons/ArrowCounterClockwise').ArrowCounterClockwiseIcon;
const ArrowLeftIcon: Icon = require('phosphor-react-native/src/icons/ArrowLeft').ArrowLeftIcon;
const CardsThreeIcon: Icon = require('phosphor-react-native/src/icons/CardsThree').CardsThreeIcon;
const BellIcon: Icon = require('phosphor-react-native/src/icons/Bell').BellIcon;
const CaretDownIcon: Icon = require('phosphor-react-native/src/icons/CaretDown').CaretDownIcon;
const CaretLeftIcon: Icon = require('phosphor-react-native/src/icons/CaretLeft').CaretLeftIcon;
const CaretRightIcon: Icon = require('phosphor-react-native/src/icons/CaretRight').CaretRightIcon;
const CertificateIcon: Icon = require('phosphor-react-native/src/icons/Certificate').CertificateIcon;
const ChartLineUpIcon: Icon = require('phosphor-react-native/src/icons/ChartLineUp').ChartLineUpIcon;
const ChatCircleIcon: Icon = require('phosphor-react-native/src/icons/ChatCircle').ChatCircleIcon;
const CheckIcon: Icon = require('phosphor-react-native/src/icons/Check').CheckIcon;
const ClockIcon: Icon = require('phosphor-react-native/src/icons/Clock').ClockIcon;
const CreditCardIcon: Icon = require('phosphor-react-native/src/icons/CreditCard').CreditCardIcon;
const EyeIcon: Icon = require('phosphor-react-native/src/icons/Eye').EyeIcon;
const EyeSlashIcon: Icon = require('phosphor-react-native/src/icons/EyeSlash').EyeSlashIcon;
const FileTextIcon: Icon = require('phosphor-react-native/src/icons/FileText').FileTextIcon;
const GearIcon: Icon = require('phosphor-react-native/src/icons/Gear').GearIcon;
const HandHeartIcon: Icon = require('phosphor-react-native/src/icons/HandHeart').HandHeartIcon;
const HeartIcon: Icon = require('phosphor-react-native/src/icons/Heart').HeartIcon;
const HouseIcon: Icon = require('phosphor-react-native/src/icons/House').HouseIcon;
const InfoIcon: Icon = require('phosphor-react-native/src/icons/Info').InfoIcon;
const LightbulbIcon: Icon = require('phosphor-react-native/src/icons/Lightbulb').LightbulbIcon;
const ListChecksIcon: Icon = require('phosphor-react-native/src/icons/ListChecks').ListChecksIcon;
const LockIcon: Icon = require('phosphor-react-native/src/icons/Lock').LockIcon;
const MagnifyingGlassIcon: Icon = require('phosphor-react-native/src/icons/MagnifyingGlass').MagnifyingGlassIcon;
const PaperPlaneRightIcon: Icon = require('phosphor-react-native/src/icons/PaperPlaneRight').PaperPlaneRightIcon;
const PauseIcon: Icon = require('phosphor-react-native/src/icons/Pause').PauseIcon;
const PencilSimpleIcon: Icon = require('phosphor-react-native/src/icons/PencilSimple').PencilSimpleIcon;
const PlayIcon: Icon = require('phosphor-react-native/src/icons/Play').PlayIcon;
const MinusIcon: Icon = require('phosphor-react-native/src/icons/Minus').MinusIcon;
const PlusIcon: Icon = require('phosphor-react-native/src/icons/Plus').PlusIcon;
const ShareNetworkIcon: Icon = require('phosphor-react-native/src/icons/ShareNetwork').ShareNetworkIcon;
const SignOutIcon: Icon = require('phosphor-react-native/src/icons/SignOut').SignOutIcon;
const SkipForwardIcon: Icon = require('phosphor-react-native/src/icons/SkipForward').SkipForwardIcon;
const SparkleIcon: Icon = require('phosphor-react-native/src/icons/Sparkle').SparkleIcon;
const StorefrontIcon: Icon = require('phosphor-react-native/src/icons/Storefront').StorefrontIcon;
const ThumbsUpIcon: Icon = require('phosphor-react-native/src/icons/ThumbsUp').ThumbsUpIcon;
const TrashIcon: Icon = require('phosphor-react-native/src/icons/Trash').TrashIcon;
const TrophyIcon: Icon = require('phosphor-react-native/src/icons/Trophy').TrophyIcon;
const UsersThreeIcon: Icon = require('phosphor-react-native/src/icons/UsersThree').UsersThreeIcon;
const WarningCircleIcon: Icon = require('phosphor-react-native/src/icons/WarningCircle').WarningCircleIcon;
const XIcon: Icon = require('phosphor-react-native/src/icons/X').XIcon;
const ListIcon: Icon = require('phosphor-react-native/src/icons/List').ListIcon;
const UserCircleIcon: Icon = require('phosphor-react-native/src/icons/UserCircle').UserCircleIcon;
const ShieldCheckIcon: Icon = require('phosphor-react-native/src/icons/ShieldCheck').ShieldCheckIcon;
const CoinsIcon: Icon = require('phosphor-react-native/src/icons/Coins').CoinsIcon;
const FlagIcon: Icon = require('phosphor-react-native/src/icons/Flag').FlagIcon;
const MedalIcon: Icon = require('phosphor-react-native/src/icons/Medal').MedalIcon;
const TargetIcon: Icon = require('phosphor-react-native/src/icons/Target').TargetIcon;
const CameraIcon: Icon = require('phosphor-react-native/src/icons/Camera').CameraIcon;
const ImageIcon: Icon = require('phosphor-react-native/src/icons/Image').ImageIcon;
const DotsThreeIcon: Icon = require('phosphor-react-native/src/icons/DotsThree').DotsThreeIcon;
const PushPinIcon: Icon = require('phosphor-react-native/src/icons/PushPin').PushPinIcon;
const FireIcon: Icon = require('phosphor-react-native/src/icons/Fire').FireIcon;
const CalendarBlankIcon: Icon = require('phosphor-react-native/src/icons/CalendarBlank').CalendarBlankIcon;
const PackageIcon: Icon = require('phosphor-react-native/src/icons/Package').PackageIcon;
const ReceiptIcon: Icon = require('phosphor-react-native/src/icons/Receipt').ReceiptIcon;
const BookOpenIcon: Icon = require('phosphor-react-native/src/icons/BookOpen').BookOpenIcon;
const MicrophoneIcon: Icon = require('phosphor-react-native/src/icons/Microphone').MicrophoneIcon;
const EnvelopeIcon: Icon = require('phosphor-react-native/src/icons/Envelope').EnvelopeIcon;
const NotebookIcon: Icon = require('phosphor-react-native/src/icons/Notebook').NotebookIcon;
const UserIcon: Icon = require('phosphor-react-native/src/icons/User').UserIcon;
const ArrowUUpLeftIcon: Icon = require('phosphor-react-native/src/icons/ArrowUUpLeft').ArrowUUpLeftIcon;
const TruckIcon: Icon = require('phosphor-react-native/src/icons/Truck').TruckIcon;
const GiftIcon: Icon = require('phosphor-react-native/src/icons/Gift').GiftIcon;
const CopyIcon: Icon = require('phosphor-react-native/src/icons/Copy').CopyIcon;
const ProhibitIcon: Icon = require('phosphor-react-native/src/icons/Prohibit').ProhibitIcon;
const DotsThreeVerticalIcon: Icon = require('phosphor-react-native/src/icons/DotsThreeVertical').DotsThreeVerticalIcon;
const ThumbsDownIcon: Icon = require('phosphor-react-native/src/icons/ThumbsDown').ThumbsDownIcon;
const GaugeIcon: Icon = require('phosphor-react-native/src/icons/Gauge').GaugeIcon;
const SpeakerSlashIcon: Icon = require('phosphor-react-native/src/icons/SpeakerSlash').SpeakerSlashIcon;
const SpeakerHighIcon: Icon = require('phosphor-react-native/src/icons/SpeakerHigh').SpeakerHighIcon;
const SlideshowIcon: Icon = require('phosphor-react-native/src/icons/Slideshow').SlideshowIcon;
const GlobeIcon: Icon = require('phosphor-react-native/src/icons/Globe').GlobeIcon;
const InstagramLogoIcon: Icon = require('phosphor-react-native/src/icons/InstagramLogo').InstagramLogoIcon;
const LinkedinLogoIcon: Icon = require('phosphor-react-native/src/icons/LinkedinLogo').LinkedinLogoIcon;
const HandshakeIcon: Icon = require('phosphor-react-native/src/icons/Handshake').HandshakeIcon;
const EyesIcon: Icon = require('phosphor-react-native/src/icons/Eyes').EyesIcon;
const HandWavingIcon: Icon = require('phosphor-react-native/src/icons/HandWaving').HandWavingIcon;
const ToggleRightIcon: Icon = require('phosphor-react-native/src/icons/ToggleRight').ToggleRightIcon;
const BellSlashIcon: Icon = require('phosphor-react-native/src/icons/BellSlash').BellSlashIcon;
const NotePencilIcon: Icon = require('phosphor-react-native/src/icons/NotePencil').NotePencilIcon;
const ArrowBendUpLeftIcon: Icon = require('phosphor-react-native/src/icons/ArrowBendUpLeft').ArrowBendUpLeftIcon;
const ChecksIcon: Icon = require('phosphor-react-native/src/icons/Checks').ChecksIcon;
const CheckCircleIcon: Icon = require('phosphor-react-native/src/icons/CheckCircle').CheckCircleIcon;
const ArchiveIcon: Icon = require('phosphor-react-native/src/icons/Archive').ArchiveIcon;
const ArrowDownIcon: Icon = require('phosphor-react-native/src/icons/ArrowDown').ArrowDownIcon;
const SmileyIcon: Icon = require('phosphor-react-native/src/icons/Smiley').SmileyIcon;
const BroomIcon: Icon = require('phosphor-react-native/src/icons/Broom').BroomIcon;
const PushPinSlashIcon: Icon = require('phosphor-react-native/src/icons/PushPinSlash').PushPinSlashIcon;
const EnvelopeSimpleIcon: Icon = require('phosphor-react-native/src/icons/EnvelopeSimple').EnvelopeSimpleIcon;
const WifiSlashIcon: Icon = require('phosphor-react-native/src/icons/WifiSlash').WifiSlashIcon;
const ArrowSquareOutIcon: Icon = require('phosphor-react-native/src/icons/ArrowSquareOut').ArrowSquareOutIcon;
const HeadsetIcon: Icon = require('phosphor-react-native/src/icons/Headset').HeadsetIcon;
const VideoCameraIcon: Icon = require('phosphor-react-native/src/icons/VideoCamera').VideoCameraIcon;
/* eslint-enable @typescript-eslint/no-require-imports */

const ICONES = {
  aulas: CardsThreeIcon,
  avaliacoes: ListChecksIcon,
  avancar: SkipForwardIcon,
  baixo: CaretDownIcon,
  buscar: MagnifyingGlassIcon,
  casa: HouseIcon,
  certificado: CertificateIcon,
  check: CheckIcon,
  comunidade: UsersThreeIcon,
  conversa: ChatCircleIcon,
  clipes: SlideshowIcon,
  coracao: HeartIcon,
  curtir: ThumbsUpIcon,
  direita: CaretRightIcon,
  editar: PencilSimpleIcon,
  enviar: PaperPlaneRightIcon,
  ajustes: GearIcon,
  esquerda: CaretLeftIcon,
  fechar: XIcon,
  info: InfoIcon,
  ideia: LightbulbIcon,
  jornada: ChartLineUpIcon,
  lixeira: TrashIcon,
  loja: StorefrontIcon,
  material: FileTextIcon,
  mais: PlusIcon,
  menos: MinusIcon,
  mostrar: EyeIcon,
  esconder: EyeSlashIcon,
  novidade: SparkleIcon,
  pausar: PauseIcon,
  play: PlayIcon,
  apoio: HandHeartIcon,
  ranking: TrophyIcon,
  relogio: ClockIcon,
  repetir: ArrowCounterClockwiseIcon,
  sair: SignOutIcon,
  sino: BellIcon,
  tentarDeNovo: ArrowClockwiseIcon,
  trancado: LockIcon,
  cartao: CreditCardIcon,
  voltar: ArrowLeftIcon,
  alerta: WarningCircleIcon,
  compartilhar: ShareNetworkIcon,
  menu: ListIcon,
  reticencias: DotsThreeIcon,
  perfil: UserCircleIcon,
  privacidade: ShieldCheckIcon,
  creditos: CoinsIcon,
  denunciar: FlagIcon,
  medalha: MedalIcon,
  alvo: TargetIcon,
  camera: CameraIcon,
  imagem: ImageIcon,
  fixado: PushPinIcon,
  emAlta: FireIcon,
  calendario: CalendarBlankIcon,
  pedido: PackageIcon,
  extrato: ReceiptIcon,
  livro: BookOpenIcon,
  microfone: MicrophoneIcon,
  envelope: EnvelopeIcon,
  caderno: NotebookIcon,
  pessoa: UserIcon,
  devolver: ArrowUUpLeftIcon,
  caminhao: TruckIcon,
  presente: GiftIcon,
  copiar: CopyIcon,
  bloquear: ProhibitIcon,
  maisOpcoes: DotsThreeVerticalIcon,
  naoCurtir: ThumbsDownIcon,
  velocidade: GaugeIcon,
  semSom: SpeakerSlashIcon,
  comSom: SpeakerHighIcon,
  globo: GlobeIcon,
  instagram: InstagramLogoIcon,
  linkedin: LinkedinLogoIcon,
  combinado: HandshakeIcon,
  olhares: EyesIcon,
  acenar: HandWavingIcon,
  interruptor: ToggleRightIcon,
  semAviso: BellSlashIcon,
  novaMensagem: NotePencilIcon,
  responder: ArrowBendUpLeftIcon,
  lida: ChecksIcon,
  feito: CheckCircleIcon,
  arquivar: ArchiveIcon,
  descer: ArrowDownIcon,
  sorriso: SmileyIcon,
  limpar: BroomIcon,
  desafixar: PushPinSlashIcon,
  naoLida: EnvelopeSimpleIcon,
  semRede: WifiSlashIcon,
  abrirFora: ArrowSquareOutIcon,
  suporte: HeadsetIcon,
  videochamada: VideoCameraIcon,
} as const;

export type NomeDoIcone = keyof typeof ICONES;

export interface PropsDoIcone {
  nome: NomeDoIcone;
  tamanho?: number;
  cor?: string;
  cheio?: boolean;
  negrito?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** No navegador, um ícone ao lado de um texto comprido encolheria. No celular, ele já não encolhe. */
const SEM_ENCOLHER: ViewStyle = { flexShrink: 0 };

export function Icone({ nome, tamanho = 24, cor: corDoIcone = cor.texto, cheio, negrito, style }: PropsDoIcone) {
  const Componente = ICONES[nome];
  return (
    <Componente
      size={tamanho}
      color={corDoIcone}
      weight={cheio ? 'fill' : negrito ? 'bold' : 'regular'}
      style={style ? StyleSheet.flatten([SEM_ENCOLHER, style]) : SEM_ENCOLHER}
    />
  );
}
