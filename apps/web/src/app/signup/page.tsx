'use client';

import { useRouter } from 'next/navigation';
import { AuthForm } from '@/components/auth/AuthForm';
import { useAuth } from '@/lib/auth-context';

export default function SignupPage() {
  const { register } = useAuth();
  const router = useRouter();

  return (
    <div className="px-4 py-8">
      <AuthForm
        mode="signup"
        onSubmitValues={async ({ email, password }) => {
          await register(email, password);
          router.push('/');
        }}
      />
    </div>
  );
}
