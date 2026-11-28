import {
  Briefcase,
  Building,
  Clock,
  FileBarChart,
  GraduationCap,
  Shield,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui';

const CAPABILITIES = [
  {
    title: 'Intern Management',
    description:
      'Structured onboarding with globally unique Intern IDs, supervisor assignments, daily activity reviews, revision tracking, and configurable evaluations.',
    icon: GraduationCap,
  },
  {
    title: 'Employee Management',
    description:
      'Complete employment records, promotion and transfer history, configurable leave ledgers, approval workflows, and performance review cycles.',
    icon: Briefcase,
  },
  {
    title: 'Optional Branch Management',
    description:
      'Operate cleanly as a single office or scale across regional branches with scoped Branch Admins, local schedules, and multiple physical sites.',
    icon: Building,
  },
  {
    title: 'Attendance & Geofencing',
    description:
      'Manual check-in and check-out verified server-side with Haversine distance checks, GPS accuracy thresholds, UTC timestamps, and audited corrections.',
    icon: Clock,
  },
  {
    title: 'Multi-Tenant & Role Security',
    description:
      'Strict company isolation, database-backed branch scope, granular RBAC permissions, and server-side subscription entitlement enforcement.',
    icon: Shield,
  },
  {
    title: 'Timezone-Aware Reporting',
    description:
      'Company-wide, branch-scoped, and personal operational reports using IANA timezones with server-side PDF and Excel exports.',
    icon: FileBarChart,
  },
];

export function FeaturesSection() {
  return (
    <section id="features" className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
      <div className="max-w-2xl">
        <p className="text-xs font-semibold uppercase tracking-wider text-terracotta">
          Core Capabilities
        </p>
        <h2 className="mt-2 text-2xl font-bold text-forest sm:text-3xl">
          Separate lifecycles, shared enterprise infrastructure
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-muted sm:text-base">
          Interns and regular employees follow distinct domain rules while sharing unified
          authentication, attendance verification, notifications, and reporting.
        </p>
      </div>

      <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {CAPABILITIES.map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.title}>
              <CardHeader>
                <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-md bg-sage-light text-forest">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </div>
                <CardTitle>{item.title}</CardTitle>
                <CardDescription>{item.description}</CardDescription>
              </CardHeader>
              <CardContent className="pt-0" />
            </Card>
          );
        })}
      </div>
    </section>
  );
}
