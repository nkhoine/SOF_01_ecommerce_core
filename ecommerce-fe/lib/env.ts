export function getBeApiBaseUrl(): string {
  const raw = process.env.BE_API_BASE_URL?.trim();
  if (!raw) {
    throw new Error('Thiếu biến BE_API_BASE_URL trong .env.local');
  }
  return raw.replace(/\/+$/, '');
}
