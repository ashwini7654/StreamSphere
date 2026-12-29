'use client';

import { useRouter } from 'next/navigation';
import { AuthForm } from '@/components/auth/AuthForm';
import { useAuth } from '@/lib/auth-context';

export default function LoginPage() {
  const { login } = useAuth();
  const router = useRouter();

  return (
    <div className="px-4 py-8">
      <AuthForm
        mode="login"
        onSubmitValues={async ({ email, password }) => {
          await login(email, password);
          router.push('/');
        }}
      />
    </div>
  );
}
