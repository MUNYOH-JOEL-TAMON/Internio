import { zodResolver } from '@hookform/resolvers/zod';
import { activateAccountSchema, type ActivateAccountInput } from '@internio/shared';
import { UserCheck } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useSearchParams } from 'react-router-dom';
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

export function ActivateAccountPage() {
  const [searchParams] = useSearchParams();
  const tokenFromUrl = searchParams.get('token') ?? '';
  const [activatedMessage, setActivatedMessage] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ActivateAccountInput>({
    resolver: zodResolver(activateAccountSchema),
    defaultValues: { token: tokenFromUrl },
  });

  const onSubmit = async (values: ActivateAccountInput) => {
    setServerError(null);
    try {
      const response = await apiFetch<null>('/auth/activate', {
        method: 'POST',
        body: JSON.stringify(values),
      });
      setActivatedMessage(response.message);
    } catch (error) {
      setServerError(
        error instanceof ApiClientError ? error.message : 'Unable to activate account.',
      );
    }
  };

  return (
    <PublicLayout>
      <div className="mx-auto max-w-md px-4 py-14 sm:px-6">
        <Card>
          <CardHeader>
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-md bg-sage-light text-forest">
              <UserCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <CardTitle>Activate Your Internio Account</CardTitle>
            <CardDescription>
              Set your password to complete your invitation onboarding.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {activatedMessage ? (
              <div className="space-y-4">
                <Alert variant="success">{activatedMessage}</Alert>
                <Link to="/login">
                  <Button variant="primary" className="w-full">
                    Sign In
                  </Button>
                </Link>
              </div>
            ) : (
              <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
                {serverError && <Alert variant="error">{serverError}</Alert>}
                <input type="hidden" {...register('token')} />
                {!tokenFromUrl && (
                  <Alert variant="error">Invitation token is missing from the URL.</Alert>
                )}
                <Input
                  label="Create Password"
                  type="password"
                  required
                  hint="At least 8 characters with uppercase, lowercase, and a number."
                  error={errors.password?.message}
                  {...register('password')}
                />
                <Button
                  type="submit"
                  variant="primary"
                  className="w-full"
                  disabled={!tokenFromUrl}
                  loading={isSubmitting}
                >
                  Activate Account
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </PublicLayout>
  );
}
