import { Suspense } from 'react';
import { ProfileView } from '@/features/auth/components/ProfileView';
import { LoadingSpinner } from '@/components/Feedback';

export default function ProfilePage() {
  return (
    <Suspense fallback={<LoadingSpinner label="Đang tải hồ sơ..." />}>
      <ProfileView />
    </Suspense>
  );
}
