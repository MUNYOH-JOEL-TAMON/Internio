import { zodResolver } from '@hookform/resolvers/zod';
import { resetPasswordSchema, type ResetPasswordInput } from '@internio/shared';
import { KeyRound } from 'lucide-react';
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

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const tokenFromUrl = searchParams.get('token') ?? '';
  const [doneMessage, setDoneMessage] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordInput>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { token: tokenFromUrl },
  });

  const onSubmit = async (values: ResetPasswordInput) => {
    setServerError(null);
    try {
      const response = await apiFetch<null>('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify(values),
      });
      setDoneMessage(response.message);
    } catch (error) {
      setServerError(
        error instanceof ApiClientError ? error.message : 'Unable to reset password.',
      );
    }
  };

  return (
    <PublicLayout>
      <div className="mx-auto max-w-md px-4 py-14 sm:px-6">
        <Card>
          <CardHeader>
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-md bg-sage-light text-forest">
              <KeyRound className="h-5 w-5" aria-hidden="true" />
            </div>
            <CardTitle>Set New Password</CardTitle>
            <CardDescription>
              Resetting your password revokes all existing active sessions.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {doneMessage ? (
              <div className="space-y-4">
                <Alert variant="success">{doneMessage}</Alert>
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
                  <Alert variant="error">Reset token is missing from the URL.</Alert>
                )}
                <Input
                  label="New Password"
                  type="password"
                  required
                  hint="At least 8 characters with uppercase, lowercase, and a number."
                  error={errors.newPassword?.message}
                  {...register('newPassword')}
                />
                <Button
                  type="submit"
                  variant="primary"
                  className="w-full"
                  disabled={!tokenFromUrl}
                  loading={isSubmitting}
                >
                  Reset Password
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </PublicLayout>
  );
}
