import AsyncStorage from '@react-native-async-storage/async-storage';
import type {
  CreateTicketInput,
  CreateTicketResponse,
  Ticket,
  UpdateStatusInput,
  VerifyTicketInput,
} from '../types/ticket';

const MOCK_DB_KEY = 'kampus_qr_mock_tickets_v1';

function getInitialSeedTickets(): Ticket[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'ARZ-102',
      assetId: 'BBLOK-ASNS-1',
      building: 'B Blok',
      room: 'Zemin Kat',
      device: 'Asansör #1',
      category: 'Mekanik / Asansör',
      description: '2. kat düğmesine basıldığında kapı kapanmıyor, asansör hareket etmiyor.',
      reportPhotoUrl: null,
      resolutionPhotoUrl: null,
      resolutionNote: null,
      status: 'assigned',
      affectedCount: 14,
      createdAt: '2026-11-28T08:40:00Z',
      updatedAt: now,
    },
    {
      id: 'ARZ-101',
      assetId: 'KUT-PRIZ-201',
      building: 'Kütüphane',
      room: '2. Kat Sessiz Alan',
      device: 'Çalışma Masası Prizi',
      category: 'Elektrik / Priz',
      description: 'Pencere kenarındaki 4’lü masa prizinde elektrik yok.',
      reportPhotoUrl: null,
      resolutionPhotoUrl: null,
      resolutionNote: null,
      status: 'reported',
      affectedCount: 9,
      createdAt: '2026-11-28T09:15:00Z',
      updatedAt: '2026-11-28T09:15:00Z',
    },
    {
      id: 'ARZ-103',
      assetId: 'F105-KLIMA',
      building: 'Fen Edebiyat',
      room: 'F-105',
      device: 'Klima Ünitesi',
      category: 'Isıtma / Soğutma',
      description: 'Klima E4 hatası veriyor ve sıcak üflemiyor.',
      reportPhotoUrl: null,
      resolutionPhotoUrl: null,
      resolutionNote: null,
      status: 'waiting_part',
      affectedCount: 4,
      createdAt: '2026-11-28T07:50:00Z',
      updatedAt: '2026-11-28T10:20:00Z',
    },
    {
      id: 'ARZ-104',
      assetId: 'YMK-TURNIKE',
      building: 'Yemekhane',
      room: 'Ana Giriş',
      device: 'Turnike Okuyucu',
      category: 'Diğer',
      description: 'Öğrenci kartı temassız okuyucusu kartları geç algılıyor.',
      reportPhotoUrl: null,
      resolutionPhotoUrl: 'mock://resolved-sample',
      resolutionNote: 'Okuyucu sensör temizlendi, bağlantı kablosu yenilenip test edildi.',
      status: 'resolved_pending_approval',
      affectedCount: 2,
      createdAt: '2026-11-28T07:10:00Z',
      updatedAt: now,
    },
  ];
}

function sortTickets(tickets: Ticket[]): Ticket[] {
  return [...tickets].sort((a, b) => {
    const aClosed = a.status === 'closed' ? 1 : 0;
    const bClosed = b.status === 'closed' ? 1 : 0;
    if (aClosed !== bClosed) {
      return aClosed - bClosed;
    }
    if (!aClosed && b.affectedCount !== a.affectedCount) {
      return b.affectedCount - a.affectedCount;
    }
    return b.updatedAt.localeCompare(a.updatedAt);
  });
}

async function readMockDb(): Promise<Ticket[]> {
  const raw = await AsyncStorage.getItem(MOCK_DB_KEY);
  if (!raw) {
    const seeded = getInitialSeedTickets();
    await AsyncStorage.setItem(MOCK_DB_KEY, JSON.stringify(seeded));
    return sortTickets(seeded);
  }
  try {
    const parsed = JSON.parse(raw) as Ticket[];
    return sortTickets(parsed);
  } catch {
    const seeded = getInitialSeedTickets();
    await AsyncStorage.setItem(MOCK_DB_KEY, JSON.stringify(seeded));
    return sortTickets(seeded);
  }
}

async function writeMockDb(tickets: Ticket[]): Promise<void> {
  await AsyncStorage.setItem(MOCK_DB_KEY, JSON.stringify(tickets));
}

function generateNextId(tickets: Ticket[]): string {
  let maxNum = 104;
  for (const t of tickets) {
    const match = /^ARZ-(\d+)$/.exec(t.id);
    if (match) {
      const n = Number(match[1]);
      if (n > maxNum) maxNum = n;
    }
  }
  return `ARZ-${maxNum + 1}`;
}

export const mockStore = {
  async getActiveTicket(assetId: string): Promise<Ticket | null> {
    const tickets = await readMockDb();
    const active = tickets.find(
      (t) => t.assetId === assetId && t.status !== 'closed'
    );
    return active ?? null;
  },

  async getTickets(): Promise<Ticket[]> {
    return readMockDb();
  },

  async getTicketById(id: string): Promise<Ticket> {
    const tickets = await readMockDb();
    const found = tickets.find((t) => t.id === id);
    if (!found) {
      throw new Error('Arıza kaydı bulunamadı.');
    }
    return found;
  },

  async createTicket(input: CreateTicketInput): Promise<CreateTicketResponse> {
    const tickets = await readMockDb();
    const existing = tickets.find(
      (t) => t.assetId === input.assetId && t.status !== 'closed'
    );
    const now = new Date().toISOString();

    if (existing) {
      const updated: Ticket = {
        ...existing,
        affectedCount: existing.affectedCount + 1,
        updatedAt: now,
      };
      await writeMockDb(tickets.map((t) => (t.id === existing.id ? updated : t)));
      return { ticket: updated, duplicatePrevented: true };
    }

    const created: Ticket = {
      id: generateNextId(tickets),
      assetId: input.assetId.trim(),
      building: input.building.trim(),
      room: input.room.trim(),
      device: input.device.trim(),
      category: input.category.trim(),
      description: input.description.trim(),
      reportPhotoUrl: input.reportPhotoUrl,
      resolutionPhotoUrl: null,
      resolutionNote: null,
      status: 'reported',
      affectedCount: 1,
      createdAt: now,
      updatedAt: now,
    };

    await writeMockDb([created, ...tickets]);
    return { ticket: created, duplicatePrevented: false };
  },

  async upvoteTicket(id: string): Promise<Ticket> {
    const tickets = await readMockDb();
    const existing = tickets.find((t) => t.id === id);
    if (!existing) {
      throw new Error('Arıza kaydı bulunamadı.');
    }
    if (existing.status === 'closed') {
      throw new Error('Kapanmış arıza desteklenemez.');
    }
    const updated: Ticket = {
      ...existing,
      affectedCount: existing.affectedCount + 1,
      updatedAt: new Date().toISOString(),
    };
    await writeMockDb(tickets.map((t) => (t.id === id ? updated : t)));
    return updated;
  },

  async updateStatus(id: string, input: UpdateStatusInput): Promise<Ticket> {
    const tickets = await readMockDb();
    const existing = tickets.find((t) => t.id === id);
    if (!existing) {
      throw new Error('Arıza kaydı bulunamadı.');
    }
    if (
      input.status === 'resolved_pending_approval' &&
      !input.resolutionPhotoUrl?.trim()
    ) {
      throw new Error('Çözüm fotoğrafı zorunludur.');
    }

    const updated: Ticket = {
      ...existing,
      status: input.status,
      resolutionPhotoUrl:
        input.status === 'resolved_pending_approval'
          ? input.resolutionPhotoUrl ?? null
          : existing.resolutionPhotoUrl,
      resolutionNote:
        input.resolutionNote !== undefined
          ? input.resolutionNote
          : existing.resolutionNote,
      updatedAt: new Date().toISOString(),
    };
    await writeMockDb(tickets.map((t) => (t.id === id ? updated : t)));
    return updated;
  },

  async verifyTicket(id: string, input: VerifyTicketInput): Promise<Ticket> {
    const tickets = await readMockDb();
    const existing = tickets.find((t) => t.id === id);
    if (!existing) {
      throw new Error('Arıza kaydı bulunamadı.');
    }

    const now = new Date().toISOString();
    const updated: Ticket = input.approved
      ? {
          ...existing,
          status: 'closed',
          updatedAt: now,
        }
      : {
          ...existing,
          status: 'reported',
          resolutionPhotoUrl: null,
          resolutionNote: null,
          description: input.feedback?.trim()
            ? `${existing.description}\n[Tekrar Açıldı]: ${input.feedback.trim()}`
            : `${existing.description}\n[Tekrar Açıldı]: Sorun devam ediyor.`,
          updatedAt: now,
        };

    await writeMockDb(tickets.map((t) => (t.id === id ? updated : t)));
    return updated;
  },

  async resetDemo(): Promise<{ message: string; count: number }> {
    const seeded = getInitialSeedTickets();
    await writeMockDb(seeded);
    return { message: 'Demo verileri sıfırlandı', count: seeded.length };
  },
};
