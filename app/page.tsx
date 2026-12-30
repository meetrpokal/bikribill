import Link from 'next/link';
import {
  ArrowRight,
  BarChart3,
  Boxes,
  CreditCard,
  FileText,
  RotateCcw,
  ShoppingBag,
} from 'lucide-react';
import { BrandLogo } from '@/components/brand-logo';
import { HomeHeader } from '@/components/home-header';
import { InvoiceDocument } from '@/components/invoice-document';
import { SampleDataBadge } from '@/components/sample-data-badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { COPY } from '@/lib/copy';
import { FEATURED_SAMPLE_INVOICE, SAMPLE_BUSINESS } from '@/lib/sample-data';

const FEATURE_ICONS = {
  'gst-invoices': FileText,
  'stock-variants': Boxes,
  'multi-platform': ShoppingBag,
  returns: RotateCcw,
  payments: CreditCard,
  reports: BarChart3,
} as const;

export default function HomePage() {
  return (
    <div className="bg-page text-foreground flex min-h-screen flex-col">
      <HomeHeader />

      <main className="flex-1">
        {/* Hero */}
        <section className="border-border bg-card border-b">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:px-6 md:py-16 lg:grid-cols-12 lg:items-center lg:gap-12">
            <div className="space-y-6 lg:col-span-5">
              <div className="space-y-3">
                <h1 className="text-foreground text-3xl leading-tight font-bold tracking-tight sm:text-4xl">
                  {COPY.home.hero.heading}
                </h1>
                <p className="text-muted-foreground text-base leading-relaxed sm:text-lg">
                  {COPY.home.hero.subheading}
                </p>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <Button asChild size="lg">
                  <Link href="/signup">
                    <span>{COPY.home.hero.primaryCta}</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </Button>
                <Button asChild variant="outline" size="lg">
                  <a href="#how-it-works">{COPY.home.hero.secondaryCta}</a>
                </Button>
              </div>

              <p className="text-muted-foreground text-xs">{COPY.home.hero.previewNote}</p>
            </div>

            <div className="min-w-0 lg:col-span-7">
              <div className="border-border bg-page rounded-md border p-3 sm:p-4">
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 px-1">
                  <p className="text-foreground text-xs font-semibold">
                    {COPY.home.hero.previewLabel}
                  </p>
                  <SampleDataBadge />
                </div>
                <InvoiceDocument
                  invoice={FEATURED_SAMPLE_INVOICE}
                  bank={SAMPLE_BUSINESS.bank}
                  signatoryLabel={SAMPLE_BUSINESS.signatoryLabel}
                  previewMode
                />
              </div>
            </div>
          </div>
        </section>

        {/* Features */}
        <section id="features" className="border-border border-b py-14 sm:py-16">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="max-w-2xl space-y-2">
              <h2 className="text-foreground text-2xl font-bold tracking-tight sm:text-3xl">
                {COPY.home.features.heading}
              </h2>
              <p className="text-muted-foreground text-sm leading-relaxed sm:text-base">
                {COPY.home.features.subheading}
              </p>
            </div>

            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {COPY.home.features.items.map((feature) => {
                const Icon = FEATURE_ICONS[feature.id];
                return (
                  <Card key={feature.id}>
                    <CardContent className="p-5">
                      <div className="border-brand/20 bg-brand-soft text-brand mb-3 inline-flex h-9 w-9 items-center justify-center rounded-md border">
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </div>
                      <h3 className="text-foreground text-base font-semibold">{feature.title}</h3>
                      <p className="text-muted-foreground mt-1.5 text-sm leading-relaxed">
                        {feature.description}
                      </p>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </div>
        </section>

        {/* How it works */}
        <section id="how-it-works" className="border-border bg-card border-b py-14 sm:py-16">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="max-w-xl space-y-2">
              <h2 className="text-foreground text-2xl font-bold tracking-tight sm:text-3xl">
                {COPY.home.howItWorks.heading}
              </h2>
              <p className="text-muted-foreground text-sm sm:text-base">
                {COPY.home.howItWorks.subheading}
              </p>
            </div>

            <ol className="mt-8 grid gap-5 md:grid-cols-3">
              {COPY.home.howItWorks.steps.map((step) => (
                <li key={step.number} className="border-border bg-page rounded-md border p-5">
                  <p className="text-brand text-xs font-bold tracking-wider tabular-nums">
                    {step.number}
                  </p>
                  <h3 className="text-foreground mt-2 text-base font-semibold">{step.title}</h3>
                  <p className="text-muted-foreground mt-1.5 text-sm leading-relaxed">
                    {step.description}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Simple CTA */}
        <section className="py-12 sm:py-14">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="border-border bg-card flex flex-col items-start justify-between gap-5 rounded-md border p-6 sm:flex-row sm:items-center sm:p-8">
              <div className="max-w-xl space-y-1.5">
                <h2 className="text-foreground text-xl font-bold">{COPY.home.cta.heading}</h2>
                <p className="text-muted-foreground text-sm">{COPY.home.cta.description}</p>
              </div>
              <Button asChild size="lg" className="w-full shrink-0 sm:w-auto">
                <Link href="/signup">
                  <span>{COPY.home.cta.button}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </Button>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-border bg-card border-t">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="space-y-1">
            <BrandLogo />
            <p className="text-muted-foreground text-xs">{COPY.home.footer.disclaimer}</p>
            <div className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 pt-1 text-xs">
              <Link href="/privacy" className="hover:text-foreground">Privacy Policy</Link>
              <Link href="/terms" className="hover:text-foreground">Terms</Link>
              <Link href="/contact" className="hover:text-foreground">Contact</Link>
              <Link href="/data-export" className="hover:text-foreground">Data Export</Link>
              <Link href="/account-deletion" className="hover:text-foreground">Account Deletion</Link>
            </div>
          </div>
          <p className="text-muted-foreground text-xs">{COPY.home.footer.copyright}</p>
        </div>
      </footer>
    </div>
  );
}
