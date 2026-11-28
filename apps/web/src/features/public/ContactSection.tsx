import { HelpCircle, Mail } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button, Card, CardContent } from '../../components/ui';

export function ContactSection() {
  return (
    <section id="support" className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
      <Card className="bg-forest text-white">
        <CardContent className="flex flex-col justify-between gap-6 p-8 md:flex-row md:items-center">
          <div className="max-w-2xl space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-sage">
              <HelpCircle className="h-4 w-4" aria-hidden="true" />
              <span>Support &amp; Enterprise Onboarding</span>
            </div>
            <h2 className="text-2xl font-bold text-white">
              Need help setting up multiple branches or regional policies?
            </h2>
            <p className="text-sm leading-relaxed text-sage">
              Reach our onboarding team for guidance on multi-branch configurations, timezone
              policies, or custom module rollouts across Cameroon and international teams.
            </p>
            <p className="flex items-center gap-2 pt-1 text-sm font-medium text-white">
              <Mail className="h-4 w-4 text-terracotta" aria-hidden="true" />
              <span>support@internio.app</span>
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <Link to="/register-company">
              <Button variant="accent">Create Company Account</Button>
            </Link>
            <Link to="/status">
              <Button variant="outline">Platform Status</Button>
            </Link>
          </div>
        </CardContent>
      </Card>
    </section>
  );
}
