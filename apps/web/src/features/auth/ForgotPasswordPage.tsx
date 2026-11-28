import { zodResolver } from '@hookform/resolvers/zod';
import { forgotPasswordSchema, type ForgotPasswordInput } from '@internio/shared';
import { KeyRound } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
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

export function ForgotPasswordPage() {
  const [submittedMessage, setSubmittedMessage] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordSchema),
  });

  const onSubmit = async (values: ForgotPasswordInput) => {
    setServerError(null);
    try {
      const response = await apiFetch<null>('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify(values),
      });
      setSubmittedMessage(response.message);
    } catch (error) {
      setServerError(
        error instanceof ApiClientError ? error.message : 'Unable to submit request.',
      );
    }
  };

  return (
    <PublicLayout
      headerActions={
        <Link to="/login">
          <Button variant="outline" size="sm">
            Back to Sign In
          </Button>
        </Link>
      }
    >
      <div className="mx-auto max-w-md px-4 py-14 sm:px-6">
        <Card>
          <CardHeader>
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-md bg-sage-light text-forest">
              <KeyRound className="h-5 w-5" aria-hidden="true" />
            </div>
            <CardTitle>Forgot Password</CardTitle>
            <CardDescription>
              Enter your email address to receive a single-use password reset link.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {submittedMessage ? (
              <div className="space-y-4">
                <Alert variant="success">{submittedMessage}</Alert>
                <Link to="/login">
                  <Button variant="primary" className="w-full">
                    Return to Sign In
                  </Button>
                </Link>
              </div>
            ) : (
              <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
                {serverError && <Alert variant="error">{serverError}</Alert>}
                <Input
                  label="Email Address"
                  type="email"
                  placeholder="you@company.com"
                  required
                  error={errors.email?.message}
                  {...register('email')}
                />
                <Button type="submit" variant="primary" className="w-full" loading={isSubmitting}>
                  Send Reset Link
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </PublicLayout>
  );
}
