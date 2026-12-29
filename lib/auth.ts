import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { isValidUuid, safeReturnPath } from '@/lib/validation';

export const ACTIVE_BUSINESS_COOKIE = 'bikribill_business_id';

export type MemberRole = 'owner' | 'admin' | 'staff' | 'accountant';

export interface VerifiedUser {
  id: string;
  email: string;
  fullName: string;
  initials: string;
}

export interface BusinessSummary {
  id: string;
  name: string;
  legalName: string | null;
  defaultStateCode: string | null;
  enrolmentNo: string | null;
  phone: string | null;
  email: string | null;
  role: MemberRole;
  city: string;
  stateName: string;
}

export interface ActiveWorkspace {
  user: VerifiedUser;
  businesses: BusinessSummary[];
  activeBusiness: BusinessSummary;
}

function buildInitials(name: string, email: string): string {
  const source = name.trim() || email.split('@')[0] || 'U';
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]![0] ?? ''}${parts[1]![0] ?? ''}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

/**
 * Verifies the user on the server using supabase.auth.getClaims().
 * Never uses getSession() for authentication or access control.
 */
export async function getVerifiedUser(): Promise<VerifiedUser | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (error || !claims?.sub) {
    return null;
  }

  const userId = String(claims.sub);
  const claimEmail = typeof claims.email === 'string' ? claims.email : '';
  const claimMeta =
    claims.user_metadata && typeof claims.user_metadata === 'object'
      ? (claims.user_metadata as Record<string, unknown>)
      : {};
  const metaName = typeof claimMeta.full_name === 'string' ? claimMeta.full_name.trim() : '';

  const { data: profile } = await supabase
    .from('profiles')
    .select('full_name, email')
    .eq('id', userId)
    .maybeSingle();

  const email = profile?.email || claimEmail;
  const fullName = profile?.full_name?.trim() || metaName || email.split('@')[0] || 'User';

  return {
    id: userId,
    email,
    fullName,
    initials: buildInitials(fullName, email),
  };
}

export async function requireVerifiedUser(nextPath = '/app'): Promise<VerifiedUser> {
  const user = await getVerifiedUser();
  if (!user) {
    const safeNext = safeReturnPath(nextPath, '/app');
    redirect(`/login?next=${encodeURIComponent(safeNext)}`);
  }
  return user;
}

/**
 * Loads all active businesses where the user is an active member.
 * Queries go through RLS under the verified user's JWT.
 */
export async function getUserBusinesses(userId: string): Promise<BusinessSummary[]> {
  const supabase = await createClient();

  const { data: memberships } = await supabase
    .from('business_members')
    .select('business_id, role, status')
    .eq('user_id', userId)
    .eq('status', 'active');

  if (!memberships || memberships.length === 0) {
    return [];
  }

  const roleMap = new Map<string, MemberRole>();
  const businessIds: string[] = [];
  for (const m of memberships) {
    if (!roleMap.has(m.business_id)) {
      roleMap.set(m.business_id, m.role as MemberRole);
      businessIds.push(m.business_id);
    }
  }

  const [{ data: businesses }, { data: gstRegs }, { data: states }] = await Promise.all([
    supabase
      .from('businesses')
      .select('id, name, legal_name, default_state_code, enrolment_no, phone, email, is_active')
      .in('id', businessIds)
      .eq('is_active', true)
      .order('created_at', { ascending: true }),
    supabase
      .from('gst_registrations')
      .select('business_id, city, state_code, is_default')
      .in('business_id', businessIds)
      .eq('is_active', true),
    supabase.from('states').select('code, name'),
  ]);

  const stateNameMap = new Map<string, string>();
  for (const s of states ?? []) {
    stateNameMap.set(s.code, s.name);
  }

  const defaultGstMap = new Map<string, { city: string; stateCode: string }>();
  for (const reg of gstRegs ?? []) {
    if (!defaultGstMap.has(reg.business_id) || reg.is_default) {
      defaultGstMap.set(reg.business_id, {
        city: reg.city || '',
        stateCode: reg.state_code,
      });
    }
  }

  return (businesses ?? []).map((b) => {
    const gstInfo = defaultGstMap.get(b.id);
    const stateCode = gstInfo?.stateCode || b.default_state_code || '';
    return {
      id: b.id,
      name: b.name,
      legalName: b.legal_name,
      defaultStateCode: b.default_state_code,
      enrolmentNo: b.enrolment_no,
      phone: b.phone,
      email: b.email,
      role: roleMap.get(b.id) ?? 'staff',
      city: gstInfo?.city || '',
      stateName: stateNameMap.get(stateCode) || '',
    };
  });
}

/**
 * Always verifies membership in the database for the active business cookie.
 * A forged or stale business_id cookie is safely ignored and never grants access.
 */
export async function requireActiveWorkspace(nextPath = '/app'): Promise<ActiveWorkspace> {
  const user = await requireVerifiedUser(nextPath);
  const businesses = await getUserBusinesses(user.id);

  if (businesses.length === 0) {
    redirect('/onboarding');
  }

  const cookieStore = await cookies();
  const cookieBizId = cookieStore.get(ACTIVE_BUSINESS_COOKIE)?.value;
  const activeBusiness =
    (isValidUuid(cookieBizId) ? businesses.find((b) => b.id === cookieBizId) : undefined) ??
    businesses[0]!;

  return { user, businesses, activeBusiness };
}
