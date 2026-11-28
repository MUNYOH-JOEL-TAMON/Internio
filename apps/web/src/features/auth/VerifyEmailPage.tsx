import type { VerifyEmailResponseData } from '@internio/shared';
import { CheckCircle2, MailCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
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
} from '../../components/ui';
import { ApiClientError, apiFetch } from '../../lib/apiClient';

export function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') ?? '';

  const [status, setStatus] = useState<'verifying' | 'success' | 'error'>(
    token ? 'verifying' : 'error',
  );
  const [verifiedData, setVerifiedData] = useState<VerifyEmailResponseData | null>(null);
  const [errorMessage, setErrorMessage] = useState<string>(
    token ? '' : 'Verification token is missing from the link.',
  );

  useEffect(() => {
    if (!token) return;

    let cancelled = false;
    apiFetch<VerifyEmailResponseData>('/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ token }),
    })
      .then((res) => {
        if (cancelled) return;
        setVerifiedData(res.data);
        setStatus('success');
      })
      .catch((error) => {
        if (cancelled) return;
        setErrorMessage(
          error instanceof ApiClientError
            ? error.message
            : 'Verification link is invalid or expired.',
        );
        setStatus('error');
      });

    return () => {
      cancelled = true;
    };
  }, [token]);

  return (
    <PublicLayout
      headerActions={
        <Link to="/login">
          <Button variant="outline" size="sm">
            Sign In
          </Button>
        </Link>
      }
    >
      <div className="mx-auto max-w-lg px-4 py-14 sm:px-6">
        <Card>
          <CardHeader>
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-md bg-sage-light text-forest">
              {status === 'success' ? (
                <CheckCircle2 className="h-5 w-5 text-success" aria-hidden="true" />
              ) : (
                <MailCheck className="h-5 w-5" aria-hidden="true" />
              )}
            </div>
            <CardTitle>
              {status === 'verifying' && 'Verifying your company email...'}
              {status === 'success' && 'Email verified and workspace ready'}
              {status === 'error' && 'Verification could not be completed'}
            </CardTitle>
            <CardDescription>
              {status === 'success' && verifiedData
                ? `${verifiedData.companyName} is now active with a ${verifiedData.trialDaysConfigured}-day trial.`
                : 'Single-use email verification activates your organization.'}
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            {status === 'verifying' && (
              <Alert variant="info">Confirming your verification token...</Alert>
            )}
            {status === 'success' && (
              <Alert variant="success">
                Your Company Admin account is verified. Sign in to enter your workspace.
              </Alert>
            )}
            {status === 'error' && <Alert variant="error">{errorMessage}</Alert>}

            <div className="flex flex-wrap gap-3">
              <Link to="/login">
                <Button variant="primary">Sign In</Button>
              </Link>
              <Link to="/">
                <Button variant="outline">Back to Homepage</Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </PublicLayout>
  );
}
