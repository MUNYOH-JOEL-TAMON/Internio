import { ArrowLeft, LockKeyhole } from 'lucide-react';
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
} from '../../components/ui';

export interface AuthEntryPlaceholderPageProps {
  mode: 'login' | 'register-company';
}

export function AuthEntryPlaceholderPage({ mode }: AuthEntryPlaceholderPageProps) {
  const isRegister = mode === 'register-company';

  return (
    <PublicLayout
      headerActions={
        <Link to="/">
          <Button variant="outline" size="sm">
            <ArrowLeft className="mr-1 inline h-4 w-4" aria-hidden="true" />
            Back to Home
          </Button>
        </Link>
      }
    >
      <div className="mx-auto max-w-lg px-4 py-14 sm:px-6">
        <Card>
          <CardHeader>
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-md bg-sage-light text-forest">
              <LockKeyhole className="h-5 w-5" aria-hidden="true" />
            </div>
            <CardTitle>{isRegister ? 'Create Company Account' : 'Sign In to Internio'}</CardTitle>
            <CardDescription>
              {isRegister
                ? 'Company self-registration and single-use email verification are scheduled for Milestone 1.4.'
                : 'Unified authentication (Email or Intern ID) and workspace selection are scheduled for Milestone 1.4.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Alert variant="info" title="Milestone 1.4 — Next Implementation Step">
              {isRegister
                ? 'Submitting this workflow will create your company, assign the initial Company Admin membership, send a verification email, and start your configured trial.'
                : 'Central Admin, Company Admins, Branch Admins, Employees, and Interns will sign in through this unified authentication portal.'}
            </Alert>
            <div className="flex flex-wrap gap-3">
              <Link to="/">
                <Button variant="primary">Return to Homepage</Button>
              </Link>
              <Link to={isRegister ? '/login' : '/register-company'}>
                <Button variant="outline">
                  {isRegister ? 'Go to Sign In' : 'Create Company Account'}
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </PublicLayout>
  );
}
