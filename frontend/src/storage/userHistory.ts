import AsyncStorage from '@react-native-async-storage/async-storage';

const TRACKED_KEY = 'kampus_qr_tracked_ids_v1';
const UPVOTED_KEY = 'kampus_qr_upvoted_ids_v1';

async function readIdList(key: string): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

async function addIdToList(key: string, id: string): Promise<string[]> {
  const existing = await readIdList(key);
  const next = [id, ...existing.filter((item) => item !== id)];
  await AsyncStorage.setItem(key, JSON.stringify(next));
  return next;
}

export async function getTrackedTicketIds(): Promise<string[]> {
  return readIdList(TRACKED_KEY);
}

export async function addTrackedTicketId(id: string): Promise<string[]> {
  return addIdToList(TRACKED_KEY, id);
}

export async function getUpvotedTicketIds(): Promise<string[]> {
  return readIdList(UPVOTED_KEY);
}

export async function markTicketUpvoted(id: string): Promise<string[]> {
  return addIdToList(UPVOTED_KEY, id);
}

export async function clearUserHistory(): Promise<void> {
  await AsyncStorage.multiRemove([TRACKED_KEY, UPVOTED_KEY]);
}
