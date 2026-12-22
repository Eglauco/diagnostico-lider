/**
 * Os ícones do app: um conjunto só (Phosphor), importados um a um para não levar a biblioteca inteira no app.
 * Contorno ("regular") no que está parado e preenchido ("fill") no que está ativo, como nos apps de vídeo.
 * Por require (só o arquivo de cada ícone entra no app; o índice da biblioteca traz os 1.500).
 */
import type { Icon } from 'phosphor-react-native';
import type { StyleProp, ViewStyle } from 'react-native';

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

export function Icone({ nome, tamanho = 24, cor: corDoIcone = cor.texto, cheio, negrito, style }: PropsDoIcone) {
  const Componente = ICONES[nome];
  return (
    <Componente
      size={tamanho}
      color={corDoIcone}
      weight={cheio ? 'fill' : negrito ? 'bold' : 'regular'}
      style={style}
    />
  );
}
