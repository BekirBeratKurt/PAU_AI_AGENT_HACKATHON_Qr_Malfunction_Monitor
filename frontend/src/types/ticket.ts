export type TicketStatus =
  | 'reported'
  | 'assigned'
  | 'waiting_part'
  | 'resolved_pending_approval'
  | 'closed';

export interface Ticket {
  id: string;
  assetId: string;
  building: string;
  room: string;
  device: string;
  category: string;
  description: string;
  reportPhotoUrl: string | null;
  resolutionPhotoUrl: string | null;
  resolutionNote: string | null;
  status: TicketStatus;
  affectedCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface QrAssetParams {
  assetId: string;
  building: string;
  room: string;
  device: string;
}

export interface CreateTicketInput {
  assetId: string;
  building: string;
  room: string;
  device: string;
  category: string;
  description: string;
  reportPhotoUrl: string | null;
}

export interface CreateTicketResponse {
  ticket: Ticket;
  duplicatePrevented: boolean;
}

export interface UpdateStatusInput {
  status: 'assigned' | 'waiting_part' | 'resolved_pending_approval';
  resolutionPhotoUrl?: string | null;
  resolutionNote?: string | null;
}

export interface VerifyTicketInput {
  approved: boolean;
  feedback?: string | null;
}

export const FAULT_CATEGORIES = [
  'Görüntü / Ses',
  'Elektrik / Priz',
  'Isıtma / Soğutma',
  'Mekanik / Asansör',
  'Temizlik / Hijyen',
  'Diğer',
] as const;

export const STATUS_META: Record<
  TicketStatus,
  {
    label: string;
    shortLabel: string;
    bgColor: string;
    textColor: string;
    borderColor: string;
    stepIndex: number;
  }
> = {
  reported: {
    label: 'Bildirildi',
    shortLabel: 'Bildirildi',
    bgColor: '#FEE2E2',
    textColor: '#B91C1C',
    borderColor: '#FCA5A5',
    stepIndex: 0,
  },
  assigned: {
    label: 'Teknisyen Atandı',
    shortLabel: 'Atandı',
    bgColor: '#DBEAFE',
    textColor: '#1D4ED8',
    borderColor: '#93C5FD',
    stepIndex: 1,
  },
  waiting_part: {
    label: 'Parça Bekleniyor',
    shortLabel: 'Parça Bekl.',
    bgColor: '#FEF3C7',
    textColor: '#B45309',
    borderColor: '#FCD34D',
    stepIndex: 2,
  },
  resolved_pending_approval: {
    label: 'Çözüldü - Onay Bekliyor',
    shortLabel: 'Onay Bekliyor',
    bgColor: '#CCFBF1',
    textColor: '#0F766E',
    borderColor: '#5EEAD4',
    stepIndex: 3,
  },
  closed: {
    label: 'Tamamlandı',
    shortLabel: 'Tamamlandı',
    bgColor: '#DCFCE7',
    textColor: '#15803D',
    borderColor: '#86EFAC',
    stepIndex: 4,
  },
};

export const STATUS_STEPS: { key: TicketStatus; label: string }[] = [
  { key: 'reported', label: 'Bildirildi' },
  { key: 'assigned', label: 'Atandı' },
  { key: 'waiting_part', label: 'Parça' },
  { key: 'resolved_pending_approval', label: 'Çözüldü' },
  { key: 'closed', label: 'Onaylandı' },
];

export const DEMO_QR_PRESETS: QrAssetParams[] = [
  {
    assetId: 'M204-PROJ',
    building: 'Mühendislik',
    room: 'M-204',
    device: 'Projeksiyon',
  },
  {
    assetId: 'KUT-PRIZ-201',
    building: 'Kütüphane',
    room: '2. Kat Sessiz Alan',
    device: 'Çalışma Masası Prizi',
  },
  {
    assetId: 'AMFI-101-SES',
    building: 'Merkez Amfi',
    room: 'A-101',
    device: 'Kürsü Ses Sistemi',
  },
];
