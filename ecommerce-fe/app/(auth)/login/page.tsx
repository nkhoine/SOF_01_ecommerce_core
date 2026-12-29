import { Suspense } from 'react';
import { LoginForm } from '@/features/auth/components/LoginForm';
import { LoadingSpinner } from '@/components/Feedback';

export default function LoginPage() {
  return (
    <Suspense fallback={<LoadingSpinner label="Đang tải trang đăng nhập..." />}>
      <LoginForm />
    </Suspense>
  );
}
