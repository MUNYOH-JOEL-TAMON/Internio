import { ArrowRight, Building2, CheckCircle2, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge, Button } from '../../components/ui';

export function HeroSection() {
  return (
    <section className="border-b border-sage bg-white">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:items-center lg:py-20">
        <div className="space-y-6 lg:col-span-7">
          <Badge variant="sage">Unified Workforce &amp; Internship Platform</Badge>
          <h1 className="text-3xl font-bold tracking-tight text-forest sm:text-4xl lg:text-5xl">
            Manage interns, employees, and branches in one structured workspace.
          </h1>
          <p className="max-w-2xl text-base leading-relaxed text-muted sm:text-lg">
            Internio brings internship programmes and ongoing employee operations together under one
            multi-tenant platform—with independent module subscriptions, optional branch
            administration, geofenced attendance, and strict role-based isolation.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Link to="/register-company">
              <Button variant="primary" size="lg">
                Create Company Account
                <ArrowRight className="ml-1 inline h-4 w-4" aria-hidden="true" />
              </Button>
            </Link>
            <Link to="/login">
              <Button variant="outline" size="lg">
                Sign In
              </Button>
            </Link>
          </div>

          <p className="text-xs text-muted">
            Self-register your company and activate a configurable free trial after email
            verification. Interns and employees activate via company-issued invitations.
          </p>
        </div>

        <div className="lg:col-span-5">
          <div className="rounded-md border border-sage bg-ivory p-6">
            <div className="flex items-center gap-3 border-b border-sage pb-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-md bg-forest text-white">
                <Building2 className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <p className="text-sm font-semibold text-forest">Built for Operational Clarity</p>
                <p className="text-xs text-muted">Single-office or multi-branch enterprises</p>
              </div>
            </div>

            <ul className="mt-5 space-y-3.5 text-sm text-charcoal">
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-forest" aria-hidden="true" />
                <span>
                  One unified login for Company Admins, Supervisors, Employees, and Interns.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-forest" aria-hidden="true" />
                <span>
                  Subscribe only to Intern Management, only to Employee Management, or combine both.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-forest" aria-hidden="true" />
                <span>
                  Server-verified geofencing, IANA timezone accuracy, and immutable audit trails.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <ShieldCheck
                  className="mt-0.5 h-4 w-4 shrink-0 text-terracotta"
                  aria-hidden="true"
                />
                <span>Historical records remain intact across transfers and plan changes.</span>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
