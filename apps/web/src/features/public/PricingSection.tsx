import { useQuery } from '@tanstack/react-query';
import { Check } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { PublicPlansCatalog } from '@internio/shared';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  Skeleton,
} from '../../components/ui';
import { apiFetch } from '../../lib/apiClient';

export function PricingSection() {
  const plansQuery = useQuery({
    queryKey: ['public-plans'],
    queryFn: async () => {
      const response = await apiFetch<PublicPlansCatalog>('/public/plans');
      return response.data;
    },
  });

  return (
    <section id="pricing" className="border-y border-sage bg-white py-14">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-wider text-terracotta">
              Modular Subscriptions
            </p>
            <h2 className="mt-2 text-2xl font-bold text-forest sm:text-3xl">
              Activate only the modules your organization needs
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-muted sm:text-base">
              Intern Management and Employee Management are licensed independently. Trials, feature
              allowances, and limits are centrally configurable without deleting historical data on
              expiry.
            </p>
          </div>
          <Link to="/register-company">
            <Button variant="accent">Start Company Onboarding</Button>
          </Link>
        </div>

        {plansQuery.isLoading && (
          <div className="mt-10 grid gap-6 lg:grid-cols-3">
            {[1, 2, 3].map((idx) => (
              <Card key={idx}>
                <CardContent className="space-y-3">
                  <Skeleton className="h-5 w-1/2" />
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-24 w-full" />
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {plansQuery.isError && (
          <Alert variant="warning" title="Plan catalog temporarily unavailable" className="mt-8">
            Unable to load live module plan details right now. You can still create a company
            account or try refreshing shortly.
          </Alert>
        )}

        {plansQuery.data && (
          <div className="mt-10 grid gap-6 lg:grid-cols-3">
            {plansQuery.data.modules.map((mod) => (
              <Card key={mod.moduleCode} className="flex flex-col">
                <CardHeader>
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle>{mod.name}</CardTitle>
                    <Badge variant={mod.isOptionalCapability ? 'neutral' : 'sage'}>
                      {mod.isOptionalCapability ? 'Optional' : 'Core Module'}
                    </Badge>
                  </div>
                  <CardDescription>{mod.tagline}</CardDescription>
                </CardHeader>

                <CardContent className="flex-1 space-y-4">
                  <div className="rounded-md border border-sage bg-ivory p-3">
                    <p className="text-xs font-semibold text-forest">{mod.priceSummary}</p>
                    <p className="mt-1 text-xs text-muted">{mod.trialSummary}</p>
                  </div>

                  <ul className="space-y-2.5 text-sm text-charcoal">
                    {mod.highlights.map((highlight) => (
                      <li key={highlight} className="flex items-start gap-2">
                        <Check
                          className="mt-0.5 h-4 w-4 shrink-0 text-forest"
                          aria-hidden="true"
                        />
                        <span>{highlight}</span>
                      </li>
                    ))}
                  </ul>
                </CardContent>

                <CardFooter className="justify-between">
                  <span className="text-xs text-muted">
                    {mod.purchasableIndependently
                      ? 'Independently purchasable'
                      : 'Shared company entitlement'}
                  </span>
                  <Link to="/register-company">
                    <Button variant="outline" size="sm">
                      Get Started
                    </Button>
                  </Link>
                </CardFooter>
              </Card>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
