import { Suspense } from 'react';
import { RegisterForm } from '@/features/auth/components/RegisterForm';
import { LoadingSpinner } from '@/components/Feedback';

export default function RegisterPage() {
  return (
    <Suspense fallback={<LoadingSpinner label="Đang tải trang đăng ký..." />}>
      <RegisterForm />
    </Suspense>
  );
}
