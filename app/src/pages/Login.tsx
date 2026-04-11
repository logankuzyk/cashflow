import { useEffect } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';

export default function LoginPage() {
  const { isAuthenticated, signIn } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (isAuthenticated) {
      navigate({ to: '/' });
    }
  }, [isAuthenticated, navigate]);

  return (
    <div className="flex items-center justify-center min-h-screen px-4">
      <Card className="w-full max-w-sm p-8 text-center">
        <h1 className="text-3xl font-bold text-accent mb-2">Cashflow</h1>
        <p className="text-sm text-text-secondary mb-8">
          Personal finance, simplified.
        </p>
        <Button onClick={signIn} size="lg" className="w-full">
          Sign in with Google
        </Button>
      </Card>
    </div>
  );
}
