import { authService, supabase } from '../components/Supabase/supabase';

export const CONTACT_PHONE = '0315-3338612';
export const CONTACT_PHONE_TEL = '+923153338612';
export const WHATSAPP_NUMBER = '923153338612';
export const TRIAL_DAYS = 7;

const DAY_MS = 24 * 60 * 60 * 1000;

export function whatsappUrl() {
  const text = 'Hello, I want a monthly subscription for CV download, ID card printing, and the document scanner.';
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`;
}

function daysUntil(date) {
  if (!date) return 0;
  const remaining = date.getTime() - Date.now();
  if (remaining <= 0) return 0;
  return Math.ceil(remaining / DAY_MS);
}

export async function getToolAccess(user) {
  const account = user || await authService.getCurrentUser();
  if (!account) {
    return {
      loggedIn: false,
      allowed: false,
      isAdmin: false,
      trialActive: false,
      subscriptionActive: false,
      trialEndsAt: null,
      subscriptionEndsAt: null,
      trialDaysLeft: 0,
      subscriptionDaysLeft: 0,
    };
  }

  let createdAt = new Date(account.created_at);
  let subscriptionEndsAt = null;
  let isAdmin = false;

  try {
    const { data, error } = await supabase
      .from('users')
      .select('created_at, subscription_ends_at, is_admin')
      .eq('id', account.id)
      .maybeSingle();

    if (!error && data) {
      if (data.created_at) createdAt = new Date(data.created_at);
      if (data.subscription_ends_at) subscriptionEndsAt = new Date(data.subscription_ends_at);
      isAdmin = !!data.is_admin;
    } else if (error) {
      const fallback = await supabase
        .from('users')
        .select('created_at, is_admin')
        .eq('id', account.id)
        .maybeSingle();
      if (!fallback.error && fallback.data) {
        if (fallback.data.created_at) createdAt = new Date(fallback.data.created_at);
        isAdmin = !!fallback.data.is_admin;
      }
    }
  } catch (err) {
    console.error('Subscription lookup failed:', err);
  }

  const trialEndsAt = new Date(createdAt.getTime() + TRIAL_DAYS * DAY_MS);
  const trialActive = Date.now() < trialEndsAt.getTime();
  const subscriptionActive = !!(subscriptionEndsAt && Date.now() < subscriptionEndsAt.getTime());

  return {
    loggedIn: true,
    isAdmin,
    allowed: isAdmin || trialActive || subscriptionActive,
    trialActive,
    subscriptionActive,
    trialEndsAt,
    subscriptionEndsAt,
    trialDaysLeft: daysUntil(trialEndsAt),
    subscriptionDaysLeft: daysUntil(subscriptionEndsAt),
  };
}

export function promptSubscriptionContact() {
  const openWhatsApp = window.confirm(
    `Your free trial has ended.\n\nTo keep downloading CVs, printing ID cards, and using the document scanner, contact us for a monthly subscription.\n\nWhatsApp / Call: ${CONTACT_PHONE}\n\nOpen WhatsApp now?`
  );
  if (openWhatsApp) {
    window.open(whatsappUrl(), '_blank', 'noopener,noreferrer');
  }
}

export async function ensureToolAccess() {
  const user = await authService.getCurrentUser();
  if (!user) {
    alert('Please log in. New accounts include a 7-day free trial.');
    return false;
  }

  const access = await getToolAccess(user);
  if (!access.allowed) {
    promptSubscriptionContact();
    return false;
  }
  return true;
}

export async function activateMonthlySubscription(userId) {
  const { data, error } = await supabase.rpc('activate_monthly_subscription', {
    target_user_id: userId,
  });
  if (error) throw error;
  window.dispatchEvent(new CustomEvent('subscriptionUpdated'));
  return data;
}
