import { Link } from 'react-router-dom';
import { PublicLayout } from '../../components/layout';
import { Button } from '../../components/ui';
import { ContactSection } from './ContactSection';
import { FeaturesSection } from './FeaturesSection';
import { HeroSection } from './HeroSection';
import { PricingSection } from './PricingSection';

export function HomePage() {
  return (
    <PublicLayout
      headerActions={
        <nav aria-label="Public navigation" className="flex items-center gap-2 sm:gap-3">
          <a
            href="#features"
            className="hidden text-sm font-medium text-charcoal hover:text-forest sm:inline-block"
          >
            Capabilities
          </a>
          <a
            href="#pricing"
            className="hidden text-sm font-medium text-charcoal hover:text-forest sm:inline-block"
          >
            Modules
          </a>
          <a
            href="#support"
            className="hidden text-sm font-medium text-charcoal hover:text-forest md:inline-block"
          >
            Support
          </a>
          <Link to="/login">
            <Button variant="outline" size="sm">
              Sign In
            </Button>
          </Link>
          <Link to="/register-company">
            <Button variant="primary" size="sm">
              Create Company Account
            </Button>
          </Link>
        </nav>
      }
    >
      <HeroSection />
      <FeaturesSection />
      <PricingSection />
      <ContactSection />
    </PublicLayout>
  );
}
