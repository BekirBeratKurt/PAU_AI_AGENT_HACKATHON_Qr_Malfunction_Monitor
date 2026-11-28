import { getCachedConnectionSettings, normalizeBaseUrl } from '../config';
import type {
  CreateTicketInput,
  CreateTicketResponse,
  Ticket,
  UpdateStatusInput,
  VerifyTicketInput,
} from '../types/ticket';
import { mockStore } from './mockStore';

function getApiBase(): string {
  const { apiBaseUrl } = getCachedConnectionSettings();
  const clean = normalizeBaseUrl(apiBaseUrl);
  if (!clean) {
    throw new Error('Canlı backend adresi tanımlı değil. Üstteki bağlantı ayarından URL girin.');
  }
  return clean;
}

function isMockMode(): boolean {
  return getCachedConnectionSettings().useMock;
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const base = getApiBase();
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'ngrok-skip-browser-warning': 'true',
    ...(init?.headers as Record<string, string> | undefined),
  };

  if (init?.body && !(init.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }

  const response = await fetch(`${base}${path}`, {
    ...init,
    headers,
  });

  const text = await response.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
  }

  if (!response.ok) {
    const detail =
      parsed && typeof parsed === 'object' && 'detail' in parsed
        ? String((parsed as { detail: unknown }).detail)
        : `Sunucu hatası (${response.status})`;
    throw new Error(detail);
  }

  return parsed as T;
}

export const apiClient = {
  async checkHealth(customUrl?: string): Promise<boolean> {
    const target = normalizeBaseUrl(customUrl ?? getApiBase());
    if (!target) {
      throw new Error('Geçerli bir sunucu adresi girin.');
    }
    const response = await fetch(`${target}/api/health`, {
      headers: {
        Accept: 'application/json',
        'ngrok-skip-browser-warning': 'true',
      },
    });
    if (!response.ok) {
      throw new Error(`Sunucu yanıt vermedi (${response.status})`);
    }
    const data = (await response.json()) as { status?: string };
    return data.status === 'ok';
  },

  async getActiveTicket(assetId: string): Promise<Ticket | null> {
    if (isMockMode()) {
      return mockStore.getActiveTicket(assetId);
    }
    const data = await requestJson<{ ticket: Ticket | null }>(
      `/api/tickets/active?assetId=${encodeURIComponent(assetId)}`
    );
    return data.ticket;
  },

  async getTickets(): Promise<Ticket[]> {
    if (isMockMode()) {
      return mockStore.getTickets();
    }
    const data = await requestJson<{ tickets: Ticket[] }>('/api/tickets');
    return data.tickets;
  },

  async getTicketById(id: string): Promise<Ticket> {
    if (isMockMode()) {
      return mockStore.getTicketById(id);
    }
    const data = await requestJson<{ ticket: Ticket }>(
      `/api/tickets/${encodeURIComponent(id)}`
    );
    return data.ticket;
  },

  async createTicket(input: CreateTicketInput): Promise<CreateTicketResponse> {
    if (isMockMode()) {
      return mockStore.createTicket(input);
    }
    return requestJson<CreateTicketResponse>('/api/tickets', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  async upvoteTicket(id: string): Promise<Ticket> {
    if (isMockMode()) {
      return mockStore.upvoteTicket(id);
    }
    const data = await requestJson<{ ticket: Ticket }>(
      `/api/tickets/${encodeURIComponent(id)}/upvote`,
      { method: 'POST' }
    );
    return data.ticket;
  },

  async updateStatus(id: string, input: UpdateStatusInput): Promise<Ticket> {
    if (isMockMode()) {
      return mockStore.updateStatus(id, input);
    }
    const data = await requestJson<{ ticket: Ticket }>(
      `/api/tickets/${encodeURIComponent(id)}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      }
    );
    return data.ticket;
  },

  async verifyTicket(id: string, input: VerifyTicketInput): Promise<Ticket> {
    if (isMockMode()) {
      return mockStore.verifyTicket(id, input);
    }
    const data = await requestJson<{ ticket: Ticket }>(
      `/api/tickets/${encodeURIComponent(id)}/verify`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    );
    return data.ticket;
  },

  async uploadImage(localUri: string): Promise<string> {
    if (isMockMode()) {
      return localUri;
    }
    const formData = new FormData();
    formData.append('file', {
      uri: localUri,
      name: `photo_${Date.now()}.jpg`,
      type: 'image/jpeg',
    } as unknown as Blob);

    const data = await requestJson<{ url: string }>('/api/upload', {
      method: 'POST',
      body: formData,
    });
    return data.url;
  },

  async resetDemo(): Promise<{ message: string; count: number }> {
    if (isMockMode()) {
      return mockStore.resetDemo();
    }
    return requestJson<{ message: string; count: number }>('/api/demo/reset', {
      method: 'POST',
    });
  },
};
