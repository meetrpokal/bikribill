'use client';

import { useState, useTransition } from 'react';
import {
  addBankAccountAction,
  addGstRegistrationAction,
  addSellingAccountAction,
  addStockLocationAction,
  setDefaultBankAccountAction,
  toggleGstActiveAction,
  toggleSellingAccountActiveAction,
  updateBusinessDetailsAction,
  updateInvoicePrefixAction,
  updateProfileAction,
} from '@/app/actions/settings';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import type { MemberRole } from '@/lib/auth';
import { COPY } from '@/lib/copy';
import { formatInvoiceNumberPreview } from '@/lib/validation';
import { cn } from '@/lib/utils';

type TabKey = 'business' | 'gst' | 'accounts' | 'invoiceSeries' | 'locations' | 'bank' | 'team' | 'profile';

export interface SettingsStateOption {
  code: string;
  name: string;
}

export interface SettingsPlatformOption {
  code: string;
  name: string;
}

export interface SettingsBusinessData {
  id: string;
  name: string;
  legal_name: string | null;
  phone: string | null;
  email: string | null;
  default_state_code: string | null;
  enrolment_no: string | null;
}

export interface SettingsGstRow {
  id: string;
  gstin: string | null;
  enrolment_no: string | null;
  legal_name: string;
  trade_name: string | null;
  state_code: string;
  city: string;
  pincode: string | null;
  is_default: boolean;
  is_active: boolean;
}

export interface SettingsAccountRow {
  id: string;
  platform_code: string;
  account_name: string;
  seller_code: string | null;
  gst_registration_id: string | null;
  is_active: boolean;
}

export interface SettingsSeriesRow {
  id: string;
  gst_registration_id: string;
  financial_year: string;
  prefix: string;
  separator: string;
  next_number: number;
  padding: number;
  is_locked: boolean;
}

export interface SettingsLocationRow {
  id: string;
  name: string;
  location_type: string;
  state_code: string | null;
  address: string | null;
  is_active: boolean;
}

export interface SettingsMemberRow {
  id: string;
  user_id: string;
  role: MemberRole;
  status: string;
  full_name: string | null;
  email: string | null;
}

export interface SettingsProfileData {
  id: string;
  full_name: string;
  email: string;
  phone: string;
}

export interface SettingsBankRow {
  id: string;
  account_name: string;
  bank_name: string | null;
  account_number: string | null;
  ifsc_code: string | null;
  branch: string | null;
  upi_id: string | null;
  is_default: boolean;
  is_active: boolean;
}

interface SettingsClientProps {
  role: MemberRole;
  canEdit: boolean;
  canViewBank: boolean;
  business: SettingsBusinessData;
  gstRegs: SettingsGstRow[];
  accounts: SettingsAccountRow[];
  seriesList: SettingsSeriesRow[];
  locations: SettingsLocationRow[];
  bankAccounts: SettingsBankRow[];
  members: SettingsMemberRow[];
  profile: SettingsProfileData;
  states: SettingsStateOption[];
  platforms: SettingsPlatformOption[];
}

export function SettingsClient({
  canEdit,
  canViewBank,
  business,
  gstRegs,
  accounts,
  seriesList,
  locations,
  bankAccounts,
  members,
  profile,
  states,
  platforms,
}: SettingsClientProps) {
  const [activeTab, setActiveTab] = useState<TabKey>('business');
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const [newHasGstin, setNewHasGstin] = useState(true);
  const [prefixEdits, setPrefixEdits] = useState<Record<string, string>>(() =>
    Object.fromEntries(seriesList.map((s) => [s.id, s.prefix]))
  );

  const stateMap = new Map(states.map((s) => [s.code, s.name]));
  const platformMap = new Map(platforms.map((p) => [p.code, p.name]));

  function showResult(res: { ok: boolean; message?: string; error?: string }) {
    if (res.ok) {
      setFeedback({ kind: 'ok', text: res.message ?? COPY.settings.saved });
    } else {
      setFeedback({ kind: 'err', text: res.error ?? 'Could not save changes.' });
    }
  }

  const tabs: Array<{ key: TabKey; label: string }> = [
    { key: 'business', label: COPY.settings.tabs.business },
    { key: 'gst', label: COPY.settings.tabs.gst },
    { key: 'accounts', label: COPY.settings.tabs.accounts },
    { key: 'invoiceSeries', label: COPY.settings.tabs.invoiceSeries },
    { key: 'locations', label: COPY.settings.tabs.locations },
    ...(canViewBank ? [{ key: 'bank' as const, label: 'Bank details' }] : []),
    { key: 'team', label: COPY.settings.tabs.team },
    { key: 'profile', label: COPY.settings.tabs.profile },
  ];

  return (
    <div className="space-y-5">
      {!canEdit && activeTab !== 'profile' ? (
        <div className="border-status-part-paid-border bg-status-part-paid-bg text-status-part-paid rounded-md border px-4 py-2.5 text-sm">
          {COPY.settings.readOnlyBanner}
        </div>
      ) : null}

      {/* Tabs */}
      <div className="overflow-x-auto pb-1">
        <div role="tablist" aria-label="Settings sections" className="inline-flex min-w-max gap-1">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.key}
              onClick={() => {
                setActiveTab(tab.key);
                setFeedback(null);
              }}
              className={cn(
                'rounded-md px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors',
                activeTab === tab.key
                  ? 'bg-brand text-white'
                  : 'border-border bg-card text-muted-foreground hover:text-foreground border'
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {feedback ? (
        <div
          role={feedback.kind === 'err' ? 'alert' : 'status'}
          className={cn(
            'rounded-md border px-4 py-2.5 text-sm',
            feedback.kind === 'ok'
              ? 'border-status-paid-border bg-status-paid-bg text-status-paid'
              : 'border-status-unpaid-border bg-status-unpaid-bg text-status-unpaid'
          )}
        >
          {feedback.text}
        </div>
      ) : null}

      {activeTab === 'business' ? (
        <Card>
          <CardHeader>
            <CardTitle>{COPY.settings.business.heading}</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              action={(fd) => {
                startTransition(async () => showResult(await updateBusinessDetailsAction(fd)));
              }}
              className="grid gap-4 sm:grid-cols-2"
            >
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="st-biz-name">{COPY.onboarding.fields.businessName}</Label>
                <Input
                  id="st-biz-name"
                  name="name"
                  defaultValue={business.name}
                  disabled={!canEdit || pending}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="st-biz-legal">{COPY.onboarding.fields.legalName}</Label>
                <Input
                  id="st-biz-legal"
                  name="legalName"
                  defaultValue={business.legal_name ?? ''}
                  disabled={!canEdit || pending}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="st-biz-phone">{COPY.onboarding.fields.phone}</Label>
                <Input
                  id="st-biz-phone"
                  name="phone"
                  defaultValue={business.phone ?? ''}
                  disabled={!canEdit || pending}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="st-biz-email">{COPY.auth.common.emailLabel}</Label>
                <Input
                  id="st-biz-email"
                  name="email"
                  type="email"
                  defaultValue={business.email ?? ''}
                  disabled={!canEdit || pending}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="st-biz-state">{COPY.onboarding.fields.state}</Label>
                <select
                  id="st-biz-state"
                  name="defaultStateCode"
                  defaultValue={business.default_state_code ?? ''}
                  disabled={!canEdit || pending}
                  className="border-input bg-background flex h-9 w-full rounded-md border px-3 text-sm disabled:opacity-60"
                >
                  <option value="">{COPY.onboarding.fields.statePlaceholder}</option>
                  {states.map((s) => (
                    <option key={s.code} value={s.code}>
                      {s.code} — {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="st-biz-enrol">{COPY.onboarding.fields.enrolmentNo}</Label>
                <Input
                  id="st-biz-enrol"
                  name="enrolmentNo"
                  defaultValue={business.enrolment_no ?? ''}
                  disabled={!canEdit || pending}
                />
              </div>
              {canEdit ? (
                <div className="sm:col-span-2">
                  <Button type="submit" disabled={pending}>
                    {COPY.settings.business.saveButton}
                  </Button>
                </div>
              ) : null}
            </form>
          </CardContent>
        </Card>
      ) : null}

      {activeTab === 'gst' ? (
        <div className="space-y-4">
          <Card className="overflow-hidden">
            <CardHeader>
              <CardTitle>{COPY.settings.gst.heading}</CardTitle>
              <CardDescription>{COPY.settings.gst.subtitle}</CardDescription>
            </CardHeader>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>GSTIN / Enrolment</TableHead>
                  <TableHead>Legal name</TableHead>
                  <TableHead>State</TableHead>
                  <TableHead>Status</TableHead>
                  {canEdit ? <TableHead className="text-right">Action</TableHead> : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {gstRegs.map((reg) => (
                  <TableRow key={reg.id}>
                    <TableCell className="font-mono text-xs whitespace-nowrap">
                      {reg.gstin || reg.enrolment_no || COPY.settings.gst.noGstin}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">{reg.legal_name}</TableCell>
                    <TableCell className="whitespace-nowrap">
                      {reg.state_code} — {stateMap.get(reg.state_code) ?? ''}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <Badge variant={reg.is_active ? 'paid' : 'returned'}>
                        {reg.is_active
                          ? COPY.settings.gst.activeBadge
                          : COPY.settings.gst.inactiveBadge}
                      </Badge>
                    </TableCell>
                    {canEdit ? (
                      <TableCell className="text-right whitespace-nowrap">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={pending}
                          onClick={() =>
                            startTransition(async () =>
                              showResult(await toggleGstActiveAction(reg.id, !reg.is_active))
                            )
                          }
                        >
                          {reg.is_active
                            ? COPY.settings.gst.deactivate
                            : COPY.settings.gst.reactivate}
                        </Button>
                      </TableCell>
                    ) : null}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>

          {canEdit ? (
            <Card>
              <CardHeader>
                <CardTitle>{COPY.settings.gst.addButton}</CardTitle>
              </CardHeader>
              <CardContent>
                <form
                  action={(fd) => {
                    startTransition(async () => showResult(await addGstRegistrationAction(fd)));
                  }}
                  className="grid gap-4 sm:grid-cols-2"
                >
                  <div className="flex gap-4 sm:col-span-2">
                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="radio"
                        name="hasGstin"
                        value="yes"
                        checked={newHasGstin}
                        onChange={() => setNewHasGstin(true)}
                      />
                      <span>{COPY.onboarding.fields.hasGstinYes}</span>
                    </label>
                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="radio"
                        name="hasGstin"
                        value="no"
                        checked={!newHasGstin}
                        onChange={() => setNewHasGstin(false)}
                      />
                      <span>{COPY.onboarding.fields.hasGstinNo}</span>
                    </label>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="st-gst-legal">Legal name</Label>
                    <Input id="st-gst-legal" name="legalName" required />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="st-gst-state">{COPY.onboarding.fields.state}</Label>
                    <select
                      id="st-gst-state"
                      name="stateCode"
                      defaultValue="24"
                      className="border-input bg-background flex h-9 w-full rounded-md border px-3 text-sm"
                    >
                      {states.map((s) => (
                        <option key={s.code} value={s.code}>
                          {s.code} — {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  {newHasGstin ? (
                    <div className="space-y-1.5 sm:col-span-2">
                      <Label htmlFor="st-gstin">{COPY.onboarding.fields.gstin}</Label>
                      <Input id="st-gstin" name="gstin" maxLength={15} className="font-mono uppercase" />
                      <p className="text-muted-foreground text-xs">
                        {COPY.onboarding.fields.gstinFormatNote}
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-1.5 sm:col-span-2">
                      <Label htmlFor="st-gst-enrol">{COPY.onboarding.fields.enrolmentNo}</Label>
                      <Input id="st-gst-enrol" name="enrolmentNo" />
                    </div>
                  )}
                  <div className="space-y-1.5">
                    <Label htmlFor="st-gst-city">{COPY.onboarding.fields.city}</Label>
                    <Input id="st-gst-city" name="city" />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="st-gst-pin">{COPY.onboarding.fields.pincode}</Label>
                    <Input id="st-gst-pin" name="pincode" maxLength={6} />
                  </div>
                  <div className="sm:col-span-2">
                    <Button type="submit" disabled={pending}>
                      {COPY.settings.gst.addButton}
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          ) : null}
        </div>
      ) : null}

      {activeTab === 'accounts' ? (
        <div className="space-y-4">
          <Card className="overflow-hidden">
            <CardHeader>
              <CardTitle>{COPY.settings.accounts.heading}</CardTitle>
              <CardDescription>{COPY.settings.accounts.subtitle}</CardDescription>
            </CardHeader>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{COPY.settings.accounts.platformLabel}</TableHead>
                  <TableHead>{COPY.settings.accounts.accountNameLabel}</TableHead>
                  <TableHead>Status</TableHead>
                  {canEdit ? <TableHead className="text-right">Action</TableHead> : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {accounts.map((acct) => (
                  <TableRow key={acct.id}>
                    <TableCell className="whitespace-nowrap">
                      {platformMap.get(acct.platform_code) ?? acct.platform_code}
                    </TableCell>
                    <TableCell className="font-medium whitespace-nowrap">{acct.account_name}</TableCell>
                    <TableCell className="whitespace-nowrap">
                      <Badge variant={acct.is_active ? 'paid' : 'returned'}>
                        {acct.is_active
                          ? COPY.settings.gst.activeBadge
                          : COPY.settings.gst.inactiveBadge}
                      </Badge>
                    </TableCell>
                    {canEdit ? (
                      <TableCell className="text-right whitespace-nowrap">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={pending}
                          onClick={() =>
                            startTransition(async () =>
                              showResult(
                                await toggleSellingAccountActiveAction(acct.id, !acct.is_active)
                              )
                            )
                          }
                        >
                          {acct.is_active
                            ? COPY.settings.accounts.deactivate
                            : COPY.settings.accounts.reactivate}
                        </Button>
                      </TableCell>
                    ) : null}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>

          {canEdit ? (
            <Card>
              <CardHeader>
                <CardTitle>{COPY.settings.accounts.addButton}</CardTitle>
              </CardHeader>
              <CardContent>
                <form
                  action={(fd) => {
                    startTransition(async () => showResult(await addSellingAccountAction(fd)));
                  }}
                  className="grid gap-4 sm:grid-cols-2"
                >
                  <div className="space-y-1.5">
                    <Label htmlFor="st-acc-platform">{COPY.settings.accounts.platformLabel}</Label>
                    <select
                      id="st-acc-platform"
                      name="platformCode"
                      defaultValue="amazon"
                      className="border-input bg-background flex h-9 w-full rounded-md border px-3 text-sm"
                    >
                      {platforms.map((p) => (
                        <option key={p.code} value={p.code}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="st-acc-name">{COPY.settings.accounts.accountNameLabel}</Label>
                    <Input id="st-acc-name" name="accountName" required />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="st-acc-code">{COPY.settings.accounts.sellerCodeLabel}</Label>
                    <Input id="st-acc-code" name="sellerCode" />
                  </div>
                  <div className="sm:col-span-2">
                    <Button type="submit" disabled={pending}>
                      {COPY.settings.accounts.addButton}
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          ) : null}
        </div>
      ) : null}

      {activeTab === 'invoiceSeries' ? (
        <Card>
          <CardHeader>
            <CardTitle>{COPY.settings.invoiceSeries.heading}</CardTitle>
            <CardDescription>{COPY.settings.invoiceSeries.subtitle}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {seriesList.map((s) => {
              const currentPrefix = prefixEdits[s.id] ?? s.prefix;
              const preview = formatInvoiceNumberPreview(
                currentPrefix || s.prefix,
                s.financial_year,
                s.next_number,
                s.padding,
                s.separator
              );
              return (
                <div key={s.id} className="border-border bg-page space-y-3 rounded-md border p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span className="font-semibold">
                      {COPY.settings.invoiceSeries.financialYearLabel}: {s.financial_year}
                    </span>
                    <span className="text-muted-foreground font-mono text-xs tabular-nums">
                      {preview} ({preview.length}/16)
                    </span>
                  </div>
                  {s.is_locked ? (
                    <p className="text-muted-foreground text-xs">
                      {COPY.settings.invoiceSeries.lockedNote}
                    </p>
                  ) : null}
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <Input
                      value={currentPrefix}
                      maxLength={6}
                      disabled={!canEdit || s.is_locked || pending}
                      onChange={(e) =>
                        setPrefixEdits((prev) => ({
                          ...prev,
                          [s.id]: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''),
                        }))
                      }
                      aria-label={`Prefix for FY ${s.financial_year}`}
                      className="bg-card max-w-44 font-mono uppercase"
                    />
                    {canEdit && !s.is_locked ? (
                      <Button
                        type="button"
                        disabled={pending}
                        onClick={() =>
                          startTransition(async () =>
                            showResult(await updateInvoicePrefixAction(s.id, currentPrefix))
                          )
                        }
                      >
                        {COPY.settings.invoiceSeries.saveButton}
                      </Button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      ) : null}

      {activeTab === 'locations' ? (
        <div className="space-y-4">
          <Card className="overflow-hidden">
            <CardHeader>
              <CardTitle>{COPY.settings.locations.heading}</CardTitle>
              <CardDescription>{COPY.settings.locations.subtitle}</CardDescription>
            </CardHeader>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{COPY.settings.locations.locationNameLabel}</TableHead>
                  <TableHead>{COPY.settings.locations.locationTypeLabel}</TableHead>
                  <TableHead>State</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {locations.map((loc) => (
                  <TableRow key={loc.id}>
                    <TableCell className="font-medium whitespace-nowrap">{loc.name}</TableCell>
                    <TableCell className="whitespace-nowrap">
                      {loc.location_type === 'godown'
                        ? COPY.settings.locations.godown
                        : loc.location_type === 'marketplace_warehouse'
                          ? COPY.settings.locations.marketplaceWarehouse
                          : COPY.settings.locations.other}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {loc.state_code ? `${loc.state_code} — ${stateMap.get(loc.state_code) ?? ''}` : '—'}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>

          {canEdit ? (
            <Card>
              <CardHeader>
                <CardTitle>{COPY.settings.locations.addButton}</CardTitle>
              </CardHeader>
              <CardContent>
                <form
                  action={(fd) => {
                    startTransition(async () => showResult(await addStockLocationAction(fd)));
                  }}
                  className="grid gap-4 sm:grid-cols-2"
                >
                  <div className="space-y-1.5">
                    <Label htmlFor="st-loc-name">{COPY.settings.locations.locationNameLabel}</Label>
                    <Input id="st-loc-name" name="name" required />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="st-loc-type">{COPY.settings.locations.locationTypeLabel}</Label>
                    <select
                      id="st-loc-type"
                      name="locationType"
                      defaultValue="godown"
                      className="border-input bg-background flex h-9 w-full rounded-md border px-3 text-sm"
                    >
                      <option value="godown">{COPY.settings.locations.godown}</option>
                      <option value="marketplace_warehouse">
                        {COPY.settings.locations.marketplaceWarehouse}
                      </option>
                      <option value="other">{COPY.settings.locations.other}</option>
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="st-loc-state">{COPY.onboarding.fields.state}</Label>
                    <select
                      id="st-loc-state"
                      name="stateCode"
                      defaultValue={business.default_state_code ?? '24'}
                      className="border-input bg-background flex h-9 w-full rounded-md border px-3 text-sm"
                    >
                      {states.map((s) => (
                        <option key={s.code} value={s.code}>
                          {s.code} — {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="st-loc-addr">Address (optional)</Label>
                    <Input id="st-loc-addr" name="address" />
                  </div>
                  <div className="sm:col-span-2">
                    <Button type="submit" disabled={pending}>
                      {COPY.settings.locations.addButton}
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          ) : null}
        </div>
      ) : null}

      {activeTab === 'bank' && canViewBank ? (
        <div className="space-y-4">
          <Card className="overflow-hidden">
            <CardHeader>
              <CardTitle>{COPY.settings.bank.heading}</CardTitle>
              <CardDescription>{COPY.settings.bank.subtitle}</CardDescription>
            </CardHeader>
            {bankAccounts.length === 0 ? (
              <p className="text-muted-foreground px-6 pb-6 text-sm">No bank account added yet.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Account</TableHead>
                    <TableHead>Bank / IFSC</TableHead>
                    <TableHead>UPI</TableHead>
                    <TableHead>Status</TableHead>
                    {canEdit ? <TableHead className="text-right">Action</TableHead> : null}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {bankAccounts.map((ba) => (
                    <TableRow key={ba.id}>
                      <TableCell className="whitespace-nowrap">
                        <p className="font-medium">{ba.account_name}</p>
                        <p className="text-muted-foreground font-mono text-xs">{ba.account_number ?? '—'}</p>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs">
                        {ba.bank_name ?? '—'} {ba.ifsc_code ? `(${ba.ifsc_code})` : ''}
                      </TableCell>
                      <TableCell className="text-xs whitespace-nowrap">{ba.upi_id ?? '—'}</TableCell>
                      <TableCell className="whitespace-nowrap">
                        {ba.is_default ? <Badge variant="paid">{COPY.settings.bank.defaultBadge}</Badge> : '—'}
                      </TableCell>
                      {canEdit ? (
                        <TableCell className="text-right whitespace-nowrap">
                          {!ba.is_default ? (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={pending}
                              onClick={() =>
                                startTransition(async () =>
                                  showResult(await setDefaultBankAccountAction(ba.id))
                                )
                              }
                            >
                              {COPY.settings.bank.setDefault}
                            </Button>
                          ) : null}
                        </TableCell>
                      ) : null}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Card>

          {canEdit ? (
            <Card>
              <CardHeader>
                <CardTitle>{COPY.settings.bank.addButton}</CardTitle>
              </CardHeader>
              <CardContent>
                <form
                  action={(fd) => {
                    startTransition(async () => showResult(await addBankAccountAction(fd)));
                  }}
                  className="grid gap-4 sm:grid-cols-2"
                >
                  <div className="space-y-1.5">
                    <Label htmlFor="bk-acc-name">{COPY.settings.bank.accountNameLabel}</Label>
                    <Input id="bk-acc-name" name="accountName" required />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="bk-name">{COPY.settings.bank.bankNameLabel}</Label>
                    <Input id="bk-name" name="bankName" />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="bk-num">{COPY.settings.bank.accountNumberLabel}</Label>
                    <Input id="bk-num" name="accountNumber" />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="bk-ifsc">{COPY.settings.bank.ifscLabel}</Label>
                    <Input id="bk-ifsc" name="ifscCode" className="font-mono uppercase" />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="bk-branch">{COPY.settings.bank.branchLabel}</Label>
                    <Input id="bk-branch" name="branch" />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="bk-upi">{COPY.settings.bank.upiLabel}</Label>
                    <Input id="bk-upi" name="upiId" />
                  </div>
                  <label className="flex items-center gap-2 text-sm sm:col-span-2">
                    <input type="checkbox" name="isDefault" defaultChecked={bankAccounts.length === 0} />
                    <span>Use as default bank account on new invoices</span>
                  </label>
                  <div className="sm:col-span-2">
                    <Button type="submit" disabled={pending}>
                      {COPY.settings.bank.addButton}
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          ) : null}
        </div>
      ) : null}

      {activeTab === 'team' ? (
        <Card className="overflow-hidden">
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>{COPY.settings.team.heading}</CardTitle>
              <CardDescription>{COPY.settings.team.subtitle}</CardDescription>
            </div>
            <Button type="button" disabled size="sm">
              {COPY.settings.team.inviteButton} — {COPY.brand.comingSoon}
            </Button>
          </CardHeader>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{COPY.settings.team.memberColumn}</TableHead>
                <TableHead>{COPY.settings.team.roleColumn}</TableHead>
                <TableHead>{COPY.settings.team.statusColumn}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {members.map((m) => (
                <TableRow key={m.id}>
                  <TableCell className="whitespace-nowrap">
                    <p className="font-medium">{m.full_name || m.email || 'Team member'}</p>
                    {m.email ? <p className="text-muted-foreground text-xs">{m.email}</p> : null}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    {COPY.workspace.roleLabels[m.role]}
                  </TableCell>
                  <TableCell className="whitespace-nowrap capitalize">{m.status}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      ) : null}

      {activeTab === 'profile' ? (
        <Card>
          <CardHeader>
            <CardTitle>{COPY.settings.profile.heading}</CardTitle>
            <CardDescription>{COPY.settings.profile.subtitle}</CardDescription>
          </CardHeader>
          <CardContent>
            <form
              action={(fd) => {
                startTransition(async () => showResult(await updateProfileAction(fd)));
              }}
              className="grid gap-4 sm:grid-cols-2"
            >
              <div className="space-y-1.5">
                <Label htmlFor="st-prof-name">{COPY.auth.common.fullNameLabel}</Label>
                <Input
                  id="st-prof-name"
                  name="fullName"
                  defaultValue={profile.full_name}
                  required
                  minLength={2}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="st-prof-phone">{COPY.onboarding.fields.phone}</Label>
                <Input id="st-prof-phone" name="phone" defaultValue={profile.phone} />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="st-prof-email">{COPY.auth.common.emailLabel}</Label>
                <Input id="st-prof-email" value={profile.email} disabled />
              </div>
              <div className="sm:col-span-2">
                <Button type="submit" disabled={pending}>
                  {COPY.settings.profile.saveButton}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
