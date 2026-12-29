export const AUTH_COOKIE_NAME = 'ec_access_token';

export function getAuthCookieOptions(maxAgeSeconds: number) {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    path: '/',
    // Lưu ý: nếu chạy bản production local bằng `http://localhost:3000` (`npm run start`),
    // cờ secure: true sẽ làm trình duyệt không gửi cookie. Production thật bắt buộc dùng HTTPS.
    secure: process.env.COOKIE_SECURE === 'true',
    maxAge: maxAgeSeconds,
  };
}
