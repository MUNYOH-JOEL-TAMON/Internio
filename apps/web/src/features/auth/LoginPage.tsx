import { zodResolver } from '@hookform/resolvers/zod';
import { loginSchema, type AuthSessionData, type LoginInput } from '@internio/shared';
import { LockKeyhole } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../app/AuthProvider';
import { PublicLayout } from '../../components/layout';
import {
  Alert,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
} from '../../components/ui';
import { ApiClientError, apiFetch } from '../../lib/apiClient';

export function LoginPage() {
  const navigate = useNavigate();
  const { applySession } = useAuth();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (values: LoginInput) => {
    setServerError(null);
    try {
      const response = await apiFetch<AuthSessionData>('/auth/login', {
        method: 'POST',
        body: JSON.stringify(values),
      });

      const session = response.data;
      applySession(session);

      if (session.user.isPlatformAdmin && session.memberships.length === 0) {
        navigate('/platform');
      } else if (session.memberships.length > 1) {
        navigate('/workspaces');
      } else {
        navigate('/workspace');
      }
    } catch (error) {
      setServerError(
        error instanceof ApiClientError ? error.message : 'Unable to sign in right now.',
      );
    }
  };

  return (
    <PublicLayout
      headerActions={
        <Link to="/register-company">
          <Button variant="primary" size="sm">
            Create Company Account
          </Button>
        </Link>
      }
    >
      <div className="mx-auto max-w-md px-4 py-14 sm:px-6">
        <Card>
          <CardHeader>
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-md bg-sage-light text-forest">
              <LockKeyhole className="h-5 w-5" aria-hidden="true" />
            </div>
            <CardTitle>Sign In to Internio</CardTitle>
            <CardDescription>
              Use your registered email address or globally unique Intern ID.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
              {serverError && <Alert variant="error">{serverError}</Alert>}

              <Input
                label="Email or Intern ID"
                placeholder="you@company.com or INT-0001"
                required
                error={errors.identifier?.message}
                {...register('identifier')}
              />

              <Input
                label="Password"
                type="password"
                placeholder="Enter your password"
                required
                error={errors.password?.message}
                {...register('password')}
              />

              <div className="flex justify-end">
                <Link to="/forgot-password" className="text-xs font-medium text-forest underline">
                  Forgot password?
                </Link>
              </div>

              <Button type="submit" variant="primary" className="w-full" loading={isSubmitting}>
                Sign In
              </Button>

              <p className="text-center text-xs text-muted">
                New organization?{' '}
                <Link to="/register-company" className="font-medium text-forest underline">
                  Create Company Account
                </Link>
              </p>
            </form>
          </CardContent>
        </Card>
      </div>
    </PublicLayout>
  );
}
