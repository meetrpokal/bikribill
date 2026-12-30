'use client';

import { useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { setupBusinessAction } from '@/app/actions/onboarding';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { COPY } from '@/lib/copy';
import {
  formatInvoiceNumberPreview,
  getFinancialYearCode,
  MAX_INVOICE_NUMBER_LENGTH,
  validateGstin,
  validateInvoicePrefix,
  validatePincode,
} from '@/lib/validation';
import { cn } from '@/lib/utils';

interface StateOption {
  code: string;
  name: string;
}

interface OnboardingWizardProps {
  states: StateOption[];
  isAddingAnother: boolean;
}

const CHANNELS = [
  { code: 'amazon', label: 'Amazon', defaultName: 'Amazon Seller Account' },
  { code: 'flipkart', label: 'Flipkart', defaultName: 'Flipkart Seller Account' },
  { code: 'meesho', label: 'Meesho', defaultName: 'Meesho Seller Account' },
  { code: 'direct', label: 'Direct', defaultName: 'Direct Sales' },
] as const;

export function OnboardingWizard({ states, isAddingAnother }: OnboardingWizardProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const idempotencyKeyRef = useRef<string>('');

  // Step 1: Business details
  const [businessName, setBusinessName] = useState('');
  const [legalName, setLegalName] = useState('');
  const [phone, setPhone] = useState('');
  const [addressLine1, setAddressLine1] = useState('');
  const [addressLine2, setAddressLine2] = useState('');
  const [city, setCity] = useState('');
  const [stateCode, setStateCode] = useState('24');
  const [pincode, setPincode] = useState('');

  // Step 2: GST details
  const [hasGstin, setHasGstin] = useState(true);
  const [gstin, setGstin] = useState('');
  const [enrolmentNo, setEnrolmentNo] = useState('');

  // Step 3: Selling channels & invoice prefix
  const [selectedChannels, setSelectedChannels] = useState<Record<string, boolean>>({
    amazon: true,
    flipkart: false,
    meesho: false,
    direct: true,
  });
  const [accountNames, setAccountNames] = useState<Record<string, string>>({
    amazon: 'Amazon Seller Account',
    flipkart: 'Flipkart Seller Account',
    meesho: 'Meesho Seller Account',
    direct: 'Direct Sales',
  });
  const [invoicePrefix, setInvoicePrefix] = useState('BB');

  const fyCode = useMemo(() => getFinancialYearCode(), []);
  const cleanPrefix = invoicePrefix.trim().toUpperCase() || 'BB';
  const liveExample = useMemo(
    () => formatInvoiceNumberPreview(cleanPrefix, fyCode, 1, 4, '/'),
    [cleanPrefix, fyCode]
  );

  const gstCheck = useMemo(() => {
    if (!hasGstin || !gstin.trim()) return null;
    return validateGstin(gstin, stateCode);
  }, [hasGstin, gstin, stateCode]);

  const prefixCheck = useMemo(
    () => validateInvoicePrefix(invoicePrefix, fyCode),
    [invoicePrefix, fyCode]
  );

  function goToStep2() {
    setError(null);
    if (!businessName.trim()) {
      setError(COPY.onboarding.validation.businessNameRequired);
      return;
    }
    if (!stateCode) {
      setError(COPY.onboarding.validation.stateRequired);
      return;
    }
    if (!validatePincode(pincode)) {
      setError(COPY.onboarding.validation.pincodeInvalid);
      return;
    }
    setStep(2);
  }

  function goToStep3() {
    setError(null);
    if (hasGstin) {
      const check = validateGstin(gstin, stateCode);
      if (!check.valid) {
        setError(check.error ?? 'Please enter a valid GSTIN.');
        return;
      }
    }
    setStep(3);
  }

  async function handleFinish() {
    if (submitting) return;
    setError(null);

    const accounts = CHANNELS.filter((ch) => selectedChannels[ch.code]).map((ch) => ({
      platformCode: ch.code,
      accountName: (accountNames[ch.code] ?? '').trim(),
    }));

    if (accounts.length === 0) {
      setError(COPY.onboarding.validation.channelRequired);
      return;
    }
    if (accounts.some((a) => !a.accountName)) {
      setError(COPY.onboarding.validation.accountNameRequired);
      return;
    }
    if (!prefixCheck.valid) {
      setError(prefixCheck.error ?? 'Invalid invoice prefix.');
      return;
    }

    setSubmitting(true);
    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    }
    try {
      const result = await setupBusinessAction({
        businessName,
        legalName,
        phone,
        addressLine1,
        addressLine2,
        city,
        stateCode,
        pincode,
        hasGstin,
        gstin,
        enrolmentNo,
        sellingAccounts: accounts,
        invoicePrefix,
        idempotencyKey: idempotencyKeyRef.current,
      });
      if (result?.error) {
        setError(result.error);
        setSubmitting(false);
      }
    } catch (err) {
      // Next.js redirect() throws internally; let framework handle it.
      if (
        err &&
        typeof err === 'object' &&
        'digest' in err &&
        String((err as { digest?: unknown }).digest ?? '').includes('NEXT_REDIRECT')
      ) {
        throw err;
      }
      setError('Could not complete setup. Please try again.');
      setSubmitting(false);
    }
  }

  const steps = [
    { num: 1 as const, label: COPY.onboarding.steps.business },
    { num: 2 as const, label: COPY.onboarding.steps.gst },
    { num: 3 as const, label: COPY.onboarding.steps.selling },
  ];

  return (
    <div className="mx-auto w-full max-w-2xl space-y-6">
      <div className="space-y-1">
        <h1 className="text-foreground text-2xl font-bold tracking-tight">
          {isAddingAnother ? COPY.onboarding.addAnotherTitle : COPY.onboarding.title}
        </h1>
        <p className="text-muted-foreground text-sm">
          {isAddingAnother ? COPY.onboarding.addAnotherSubtitle : COPY.onboarding.subtitle}
        </p>
      </div>

      {/* Stepper */}
      <ol aria-label="Setup steps" className="grid grid-cols-3 gap-2">
        {steps.map((s) => {
          const isCurrent = step === s.num;
          const isDone = step > s.num;
          return (
            <li
              key={s.num}
              className={cn(
                'flex items-center gap-2 rounded-md border px-3 py-2 text-xs font-medium sm:text-sm',
                isCurrent
                  ? 'border-brand bg-brand-soft text-brand'
                  : isDone
                    ? 'border-status-paid-border bg-status-paid-bg text-status-paid'
                    : 'border-border bg-card text-muted-foreground'
              )}
            >
              <span
                className={cn(
                  'inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold',
                  isCurrent
                    ? 'bg-brand text-white'
                    : isDone
                      ? 'bg-status-paid text-white'
                      : 'bg-muted text-muted-foreground'
                )}
              >
                {isDone ? <Check className="h-3 w-3" aria-hidden="true" /> : s.num}
              </span>
              <span className="truncate">{s.label}</span>
            </li>
          );
        })}
      </ol>

      <Card>
        <CardContent className="space-y-5 p-6">
          {error ? (
            <div
              role="alert"
              className="border-status-unpaid-border bg-status-unpaid-bg text-status-unpaid rounded-md border px-3 py-2.5 text-sm"
            >
              {error}
            </div>
          ) : null}

          {step === 1 ? (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="ob-business-name">{COPY.onboarding.fields.businessName}</Label>
                  <Input
                    id="ob-business-name"
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    placeholder={COPY.onboarding.fields.businessNamePlaceholder}
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="ob-legal-name">{COPY.onboarding.fields.legalName}</Label>
                  <Input
                    id="ob-legal-name"
                    value={legalName}
                    onChange={(e) => setLegalName(e.target.value)}
                    placeholder={COPY.onboarding.fields.legalNamePlaceholder}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="ob-phone">{COPY.onboarding.fields.phone}</Label>
                  <Input
                    id="ob-phone"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder={COPY.onboarding.fields.phonePlaceholder}
                  />
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="ob-addr1">{COPY.onboarding.fields.addressLine1}</Label>
                  <Input
                    id="ob-addr1"
                    value={addressLine1}
                    onChange={(e) => setAddressLine1(e.target.value)}
                    placeholder={COPY.onboarding.fields.addressLine1Placeholder}
                  />
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="ob-addr2">{COPY.onboarding.fields.addressLine2}</Label>
                  <Input
                    id="ob-addr2"
                    value={addressLine2}
                    onChange={(e) => setAddressLine2(e.target.value)}
                    placeholder={COPY.onboarding.fields.addressLine2Placeholder}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="ob-city">{COPY.onboarding.fields.city}</Label>
                  <Input
                    id="ob-city"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder={COPY.onboarding.fields.cityPlaceholder}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="ob-pincode">{COPY.onboarding.fields.pincode}</Label>
                  <Input
                    id="ob-pincode"
                    inputMode="numeric"
                    maxLength={6}
                    value={pincode}
                    onChange={(e) => setPincode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder={COPY.onboarding.fields.pincodePlaceholder}
                  />
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="ob-state">{COPY.onboarding.fields.state}</Label>
                  <Select value={stateCode} onValueChange={setStateCode}>
                    <SelectTrigger id="ob-state">
                      <SelectValue placeholder={COPY.onboarding.fields.statePlaceholder} />
                    </SelectTrigger>
                    <SelectContent>
                      {states.map((s) => (
                        <SelectItem key={s.code} value={s.code}>
                          {s.code} — {s.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-between">
                {isAddingAnother ? (
                  <Button asChild variant="outline">
                    <Link href="/app">{COPY.onboarding.actions.cancelToApp}</Link>
                  </Button>
                ) : (
                  <span />
                )}
                <Button type="button" onClick={goToStep2}>
                  <span>{COPY.onboarding.actions.next}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
            </div>
          ) : null}

          {step === 2 ? (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => {
                    setHasGstin(true);
                    setError(null);
                  }}
                  aria-pressed={hasGstin}
                  className={cn(
                    'rounded-md border p-4 text-left text-sm font-semibold transition-colors',
                    hasGstin
                      ? 'border-brand bg-brand-soft text-brand'
                      : 'border-border bg-card text-foreground hover:bg-muted'
                  )}
                >
                  {COPY.onboarding.fields.hasGstinYes}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setHasGstin(false);
                    setError(null);
                  }}
                  aria-pressed={!hasGstin}
                  className={cn(
                    'rounded-md border p-4 text-left text-sm font-semibold transition-colors',
                    !hasGstin
                      ? 'border-brand bg-brand-soft text-brand'
                      : 'border-border bg-card text-foreground hover:bg-muted'
                  )}
                >
                  {COPY.onboarding.fields.hasGstinNo}
                </button>
              </div>

              {hasGstin ? (
                <div className="space-y-1.5">
                  <Label htmlFor="ob-gstin">{COPY.onboarding.fields.gstin}</Label>
                  <Input
                    id="ob-gstin"
                    maxLength={15}
                    value={gstin}
                    onChange={(e) => setGstin(e.target.value.toUpperCase())}
                    placeholder={COPY.onboarding.fields.gstinPlaceholder}
                    className="font-mono tracking-wide uppercase"
                  />
                  {gstCheck ? (
                    <p
                      className={cn(
                        'text-xs',
                        gstCheck.valid ? 'text-status-paid' : 'text-status-unpaid'
                      )}
                    >
                      {gstCheck.valid ? 'Format and check digit look valid.' : gstCheck.error}
                    </p>
                  ) : null}
                  <p className="text-muted-foreground text-xs leading-relaxed">
                    {COPY.onboarding.fields.gstinFormatNote}
                  </p>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <Label htmlFor="ob-enrolment">{COPY.onboarding.fields.enrolmentNo}</Label>
                  <Input
                    id="ob-enrolment"
                    value={enrolmentNo}
                    onChange={(e) => setEnrolmentNo(e.target.value)}
                    placeholder={COPY.onboarding.fields.enrolmentNoPlaceholder}
                  />
                </div>
              )}

              <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-between">
                <Button type="button" variant="outline" onClick={() => setStep(1)}>
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  <span>{COPY.onboarding.actions.back}</span>
                </Button>
                <Button type="button" onClick={goToStep3}>
                  <span>{COPY.onboarding.actions.next}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
            </div>
          ) : null}

          {step === 3 ? (
            <div className="space-y-5">
              <div className="space-y-3">
                <p className="text-muted-foreground text-sm">{COPY.onboarding.fields.sellingHint}</p>
                <div className="space-y-2.5">
                  {CHANNELS.map((ch) => {
                    const checked = Boolean(selectedChannels[ch.code]);
                    return (
                      <div
                        key={ch.code}
                        className="border-border bg-page flex flex-col gap-2 rounded-md border p-3 sm:flex-row sm:items-center"
                      >
                        <label className="flex shrink-0 cursor-pointer items-center gap-2 text-sm font-medium sm:w-32">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setSelectedChannels((prev) => ({
                                ...prev,
                                [ch.code]: e.target.checked,
                              }))
                            }
                            className="accent-brand h-4 w-4 rounded"
                          />
                          <span>{ch.label}</span>
                        </label>
                        <Input
                          value={accountNames[ch.code] ?? ch.defaultName}
                          onChange={(e) =>
                            setAccountNames((prev) => ({
                              ...prev,
                              [ch.code]: e.target.value,
                            }))
                          }
                          disabled={!checked}
                          placeholder={COPY.onboarding.fields.accountNamePlaceholder}
                          aria-label={`${ch.label} account name`}
                          className="bg-card"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="border-border space-y-2 border-t pt-4">
                <Label htmlFor="ob-prefix">{COPY.onboarding.fields.invoicePrefix}</Label>
                <Input
                  id="ob-prefix"
                  maxLength={6}
                  value={invoicePrefix}
                  onChange={(e) =>
                    setInvoicePrefix(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))
                  }
                  placeholder={COPY.onboarding.fields.invoicePrefixPlaceholder}
                  className="max-w-44 font-mono uppercase"
                />
                <p className="text-muted-foreground text-xs">
                  {COPY.onboarding.fields.invoicePrefixHint}
                </p>
                <div className="border-border bg-page rounded-md border px-3 py-2 text-sm">
                  <span className="text-muted-foreground">{COPY.onboarding.fields.liveExample}: </span>
                  <span className="text-foreground font-mono font-semibold tabular-nums">
                    {liveExample}
                  </span>{' '}
                  <span className="text-muted-foreground text-xs tabular-nums">
                    ({liveExample.length}/{MAX_INVOICE_NUMBER_LENGTH})
                  </span>
                </div>
                {!prefixCheck.valid ? (
                  <p className="text-status-unpaid text-xs">{prefixCheck.error}</p>
                ) : null}
              </div>

              <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-between">
                <Button type="button" variant="outline" onClick={() => setStep(2)} disabled={submitting}>
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  <span>{COPY.onboarding.actions.back}</span>
                </Button>
                <Button type="button" onClick={handleFinish} disabled={submitting}>
                  <span>
                    {submitting ? COPY.onboarding.actions.saving : COPY.onboarding.actions.finish}
                  </span>
                  <Check className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
