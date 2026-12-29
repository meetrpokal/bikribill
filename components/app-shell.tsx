'use client';

import { useState, type FormEvent, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  BarChart3,
  Boxes,
  CreditCard,
  FileText,
  Home,
  LayoutDashboard,
  Menu,
  Package,
  Plus,
  ReceiptIndianRupee,
  RotateCcw,
  Search,
  Settings,
  ShoppingBag,
  ShoppingCart,
  Truck,
  Users,
  Wallet,
} from 'lucide-react';
import { BrandLogo } from '@/components/brand-logo';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { COPY } from '@/lib/copy';
import type { BusinessProfile, MenuKey } from '@/lib/types';
import { cn } from '@/lib/utils';

const NAV_ITEMS: Array<{ key: MenuKey; href: string; icon: typeof LayoutDashboard }> = [
  { key: 'dashboard', href: '/app', icon: LayoutDashboard },
  { key: 'orders', href: '/app/orders', icon: ShoppingBag },
  { key: 'invoices', href: '/app/invoices', icon: FileText },
  { key: 'products', href: '/app/products', icon: Package },
  { key: 'stock', href: '/app/stock', icon: Boxes },
  { key: 'customers', href: '/app/customers', icon: Users },
  { key: 'suppliers', href: '/app/suppliers', icon: Truck },
  { key: 'purchases', href: '/app/purchases', icon: ShoppingCart },
  { key: 'payments', href: '/app/payments', icon: CreditCard },
  { key: 'expenses', href: '/app/expenses', icon: Wallet },
  { key: 'returns', href: '/app/returns', icon: RotateCcw },
  { key: 'reports', href: '/app/reports', icon: BarChart3 },
  { key: 'settings', href: '/app/settings', icon: Settings },
];

interface SidebarContentProps {
  pathname: string;
  onNavigate?: () => void;
}

function SidebarContent({ pathname, onNavigate }: SidebarContentProps) {
  return (
    <div className="flex h-full flex-col">
      <div className="flex h-16 shrink-0 items-center border-b border-white/10 px-5">
        <Link href="/app" onClick={onNavigate} className="rounded-md focus-visible:outline-none">
          <BrandLogo tone="light" />
        </Link>
      </div>

      <nav aria-label="Dashboard navigation" className="flex-1 overflow-y-auto px-3 py-4">
        <ul className="space-y-0.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive =
              item.href === '/app'
                ? pathname === '/app'
                : pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <li key={item.key}>
                <Link
                  href={item.href}
                  onClick={onNavigate}
                  aria-current={isActive ? 'page' : undefined}
                  className={cn(
                    'flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-sidebar-active text-white'
                      : 'text-sidebar-text/90 hover:bg-sidebar-hover hover:text-white'
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{COPY.nav[item.key]}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="text-sidebar-muted shrink-0 border-t border-white/10 px-4 py-3 text-xs leading-relaxed">
        <div className="text-sidebar-text flex items-center gap-1.5 font-medium">
          <ReceiptIndianRupee className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{COPY.brand.sampleDataBadge}</span>
        </div>
        <p className="mt-1">{COPY.shell.sidebarNote}</p>
      </div>
    </div>
  );
}

interface AppShellProps {
  business: BusinessProfile;
  children: ReactNode;
}

export function AppShell({ business, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  function handleSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = searchQuery.trim();
    if (trimmed) {
      router.push(`/app/invoices?q=${encodeURIComponent(trimmed)}`);
    } else {
      router.push('/app/invoices');
    }
  }

  return (
    <div className="bg-page text-foreground min-h-screen">
      {/* Desktop sidebar */}
      <aside className="no-print bg-sidebar fixed inset-y-0 left-0 z-30 hidden w-60 lg:block">
        <SidebarContent pathname={pathname} />
      </aside>

      {/* Main area */}
      <div className="flex min-h-screen flex-col lg:pl-60">
        {/* Top bar */}
        <header className="no-print border-border bg-card sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-3 border-b px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
              <SheetTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="shrink-0 lg:hidden"
                  aria-label={COPY.shell.openMenu}
                >
                  <Menu className="h-4 w-4" />
                </Button>
              </SheetTrigger>
              <SheetContent>
                <SheetTitle>{COPY.brand.name}</SheetTitle>
                <SidebarContent pathname={pathname} onNavigate={() => setMobileMenuOpen(false)} />
              </SheetContent>
            </Sheet>

            <div className="min-w-0">
              <p className="text-foreground truncate text-sm font-semibold sm:text-base">
                {business.name}
              </p>
              <p className="text-muted-foreground hidden truncate text-xs sm:block">
                {business.details.city}, {business.details.stateName}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <form
              onSubmit={handleSearchSubmit}
              role="search"
              className="relative hidden w-56 md:block xl:w-72"
            >
              <Search
                className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2"
                aria-hidden="true"
              />
              <Input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={COPY.shell.searchPlaceholder}
                aria-label={COPY.shell.searchLabel}
                className="pl-8"
              />
            </form>

            <Button type="button" size="sm" disabled className="hidden sm:inline-flex">
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>
                {COPY.shell.newInvoice} — {COPY.brand.comingSoon}
              </span>
            </Button>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-9 gap-2 px-2.5"
                  aria-label={COPY.shell.profileMenuLabel}
                >
                  <span className="bg-brand-soft text-brand inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold">
                    {business.ownerInitials}
                  </span>
                  <span className="hidden text-sm font-medium xl:inline">{business.ownerName}</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>
                  <p className="text-foreground text-sm font-semibold">{business.ownerName}</p>
                  <p className="text-muted-foreground text-xs font-normal">
                    {COPY.shell.profileSampleWorkspace}
                  </p>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link href="/app/settings">
                    <Settings className="text-muted-foreground h-4 w-4" aria-hidden="true" />
                    <span>{COPY.shell.profileAccountSettings}</span>
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/">
                    <Home className="text-muted-foreground h-4 w-4" aria-hidden="true" />
                    <span>{COPY.shell.profileHome}</span>
                  </Link>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <main className="print-main mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
          {children}
        </main>
      </div>
    </div>
  );
}
