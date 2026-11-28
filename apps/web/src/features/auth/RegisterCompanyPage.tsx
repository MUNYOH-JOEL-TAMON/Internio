import { zodResolver } from '@hookform/resolvers/zod';
import {
  registerCompanySchema,
  type RegisterCompanyInput,
  type RegisterCompanyResponseData,
} from '@internio/shared';
import { Building2, CheckCircle2 } from 'lucide-react';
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
  Select,
} from '../../components/ui';
import { ApiClientError, apiFetch } from '../../lib/apiClient';

const TIMEZONE_OPTIONS = [
  { value: 'Africa/Douala', label: 'Africa/Douala (WAT, UTC+1)' },
  { value: 'Africa/Lagos', label: 'Africa/Lagos (WAT, UTC+1)' },
  { value: 'Europe/London', label: 'Europe/London (GMT/BST)' },
  { value: 'Europe/Paris', label: 'Europe/Paris (CET/CEST)' },
  { value: 'America/New_York', label: 'America/New_York (ET)' },
  { value: 'UTC', label: 'UTC' },
];

export function RegisterCompanyPage() {
  const [serverError, setServerError] = useState<string | null>(null);
  const [registered, setRegistered] = useState<RegisterCompanyResponseData | null>(null);
  const [resendMessage, setResendMessage] = useState<string | null>(null);
  const [resending, setResending] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterCompanyInput>({
    resolver: zodResolver(registerCompanySchema),
    defaultValues: {
      defaultTimezone: 'Africa/Douala',
    },
  });

  const onSubmit = async (values: RegisterCompanyInput) => {
    setServerError(null);
    try {
      const response = await apiFetch<RegisterCompanyResponseData>('/auth/register-company', {
        method: 'POST',
        body: JSON.stringify(values),
      });
      setRegistered(response.data);
    } catch (error) {
      setServerError(
        error instanceof ApiClientError
          ? error.message
          : 'Unable to create company account right now.',
      );
    }
  };

  const handleResend = async () => {
    if (!registered) return;
    setResending(true);
    setResendMessage(null);
    try {
      const response = await apiFetch<null>('/auth/resend-verification', {
        method: 'POST',
        body: JSON.stringify({ email: registered.email }),
      });
      setResendMessage(response.message);
    } catch (error) {
      setResendMessage(
        error instanceof ApiClientError ? error.message : 'Unable to resend verification email.',
      );
    } finally {
      setResending(false);
    }
  };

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
      <div className="mx-auto max-w-xl px-4 py-12 sm:px-6">
        {registered ? (
          <Card>
            <CardHeader>
              <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-md bg-success-bg text-success">
                <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
              </div>
              <CardTitle>Verify your email to activate your workspace</CardTitle>
              <CardDescription>
                We sent a single-use verification link to <strong>{registered.email}</strong>.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <Alert variant="info" title="Next step">
                Open the verification email to confirm your address and start your configured free
                trial automatically.
              </Alert>

              {resendMessage && <Alert variant="success">{resendMessage}</Alert>}

              <div className="flex flex-wrap gap-3">
                <Button variant="outline" onClick={handleResend} loading={resending}>
                  Resend Verification Email
                </Button>
                <Link to="/login">
                  <Button variant="primary">Go to Sign In</Button>
                </Link>
              </div>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardHeader>
              <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-md bg-sage-light text-forest">
                <Building2 className="h-5 w-5" aria-hidden="true" />
              </div>
              <CardTitle>Create Company Account</CardTitle>
              <CardDescription>
                Register your organization and initial Company Admin account.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
                {serverError && <Alert variant="error">{serverError}</Alert>}

                <Input
                  label="Company Name"
                  placeholder="Acme Cameroon Ltd"
                  required
                  error={errors.companyName?.message}
                  {...register('companyName')}
                />

                <Select
                  label="Company Default Timezone"
                  required
                  options={TIMEZONE_OPTIONS}
                  error={errors.defaultTimezone?.message}
                  hint="Used for company-wide dates and reporting boundaries."
                  {...register('defaultTimezone')}
                />

                <div className="grid gap-4 sm:grid-cols-2">
                  <Input
                    label="First Name"
                    placeholder="Joel"
                    required
                    error={errors.firstName?.message}
                    {...register('firstName')}
                  />
                  <Input
                    label="Last Name"
                    placeholder="Ndong"
                    required
                    error={errors.lastName?.message}
                    {...register('lastName')}
                  />
                </div>

                <Input
                  label="Admin Email"
                  type="email"
                  placeholder="admin@company.com"
                  required
                  error={errors.email?.message}
                  {...register('email')}
                />

                <Input
                  label="Password"
                  type="password"
                  placeholder="At least 8 characters"
                  required
                  hint="Include uppercase, lowercase, and at least one number."
                  error={errors.password?.message}
                  {...register('password')}
                />

                <Button type="submit" variant="primary" className="w-full" loading={isSubmitting}>
                  Create Company Account
                </Button>

                <p className="text-center text-xs text-muted">
                  Already have an account?{' '}
                  <Link to="/login" className="font-medium text-forest underline">
                    Sign in
                  </Link>
                </p>
              </form>
            </CardContent>
          </Card>
        )}
      </div>
    </PublicLayout>
  );
}
