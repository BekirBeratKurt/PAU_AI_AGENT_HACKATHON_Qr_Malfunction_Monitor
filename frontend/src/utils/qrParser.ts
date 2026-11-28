import type { QrAssetParams } from '../types/ticket';

function decodeParam(value: string): string {
  try {
    return decodeURIComponent(value.replace(/\+/g, ' ')).trim();
  } catch {
    return value.trim();
  }
}

function parseQueryString(query: string): Record<string, string> {
  const result: Record<string, string> = {};
  const cleanQuery = query.replace(/^\?/, '');
  if (!cleanQuery) {
    return result;
  }

  for (const part of cleanQuery.split('&')) {
    if (!part) continue;
    const eqIndex = part.indexOf('=');
    if (eqIndex === -1) continue;
    const key = decodeParam(part.slice(0, eqIndex));
    const val = decodeParam(part.slice(eqIndex + 1));
    if (key) {
      result[key] = val;
    }
  }
  return result;
}

/**
 * Hem `kampusqr://report?assetId=...` hem `https://.../report?assetId=...`
 * hem de JSON formatındaki QR verilerini güvenli biçimde ayrıştırır.
 */
export function parseQrPayload(rawData: string): QrAssetParams | null {
  const trimmed = rawData.trim();
  if (!trimmed) {
    return null;
  }

  if (trimmed.startsWith('{')) {
    try {
      const obj = JSON.parse(trimmed) as Partial<QrAssetParams>;
      if (obj.assetId && obj.building && obj.room && obj.device) {
        return {
          assetId: String(obj.assetId).trim(),
          building: String(obj.building).trim(),
          room: String(obj.room).trim(),
          device: String(obj.device).trim(),
        };
      }
    } catch {
      return null;
    }
  }

  const questionMarkIdx = trimmed.indexOf('?');
  const queryPart = questionMarkIdx >= 0 ? trimmed.slice(questionMarkIdx + 1) : trimmed;
  const params = parseQueryString(queryPart);

  const assetId = params.assetId?.trim();
  if (!assetId) {
    return null;
  }

  return {
    assetId,
    building: params.building?.trim() || 'Belirtilmemiş Bina',
    room: params.room?.trim() || 'Belirtilmemiş Alan',
    device: params.device?.trim() || 'Cihaz / Ekipman',
  };
}

export function buildQrPayload(asset: QrAssetParams): string {
  const entries: [string, string][] = [
    ['assetId', asset.assetId.trim()],
    ['building', asset.building.trim()],
    ['room', asset.room.trim()],
    ['device', asset.device.trim()],
  ];
  const query = entries
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join('&');
  return `kampusqr://report?${query}`;
}
