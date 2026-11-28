/**
 * Gemini API — Arıza Açıklaması Doğrulama Servisi
 *
 * Kullanıcı arıza açıklaması yazarken, cihaz türüyle mantıksal çelişki
 * varsa uyarı mesajı döner. Kullanıcıya müdahale etmez, sadece uyarı gösterir.
 *
 * API Key: https://aistudio.google.com/app/apikey (ücretsiz)
 * Dosyaya yazılmaz — kullanıcı app içinden girer (ConnectionModal genişletilebilir)
 * veya aşağıdaki GEMINI_API_KEY sabitine geçici olarak yapıştırılır.
 */

// API key .env dosyasından okunur: frontend/.env
// EXPO_PUBLIC_ prefix'li değişkenler Expo tarafından bundle'a dahil edilir
export const GEMINI_API_KEY: string =
  process.env['EXPO_PUBLIC_GEMINI_API_KEY'] ?? '';

const GEMINI_URL =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent';

export type ValidationResult =
  | { valid: true }
  | { valid: false; warning: string };

/**
 * Kullanıcının yazdığı açıklamayı ve cihaz adını Gemini'ye gönderir.
 * Mantıksal çelişki varsa Türkçe uyarı mesajı döner.
 * API key yoksa veya istek başarısız olursa { valid: true } döner (sessiz fail).
 */
export async function validateFaultDescription(
  deviceName: string,
  description: string
): Promise<ValidationResult> {
  const key = GEMINI_API_KEY.trim();
  if (!key || description.trim().length < 8) {
    return { valid: true };
  }

  const prompt = `
Sen bir kampüs arıza yönetim sisteminin doğrulama asistanısın.

Kullanıcı aşağıdaki cihaz için arıza bildirimi girdi:
Cihaz: "${deviceName}"
Açıklama: "${description}"

Görevi:
1. Açıklama bu cihaz türüyle fiziksel/mantıksal olarak uyumsuz mu? (örn: "klimanın camı kırık" — klimaların camı olmaz)
2. Eğer uyumsuzsa, kullanıcıya nazik ve yardımcı bir Türkçe uyarı yaz. Maksimum 1 cümle. Alternatif ne demek istemiş olabileceğini öner.
3. Eğer açıklama makul veya anlaşılabilir ise sadece şunu döndür: VALID

Sadece şu iki formattan birini döndür:
- VALID
- UYARI: <uyarı metni>
`.trim();

  try {
    const response = await fetch(`${GEMINI_URL}?key=${key}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: 120,
        },
      }),
    });

    if (!response.ok) return { valid: true }; // sessiz fail

    const data = (await response.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };

    const text =
      data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ?? '';

    if (text.startsWith('UYARI:')) {
      return { valid: false, warning: text.replace('UYARI:', '').trim() };
    }
    return { valid: true };
  } catch {
    return { valid: true }; // ağ hatası → sessiz fail, kullanıcıyı engelleme
  }
}
