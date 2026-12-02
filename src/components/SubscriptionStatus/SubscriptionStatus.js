import React, { useEffect, useState } from 'react';
import {
  CONTACT_PHONE,
  CONTACT_PHONE_TEL,
  getToolAccess,
  whatsappUrl,
} from '../../utils/toolAccess';

const SubscriptionStatus = () => {
  const [access, setAccess] = useState(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      const status = await getToolAccess();
      if (active) setAccess(status);
    };
    load();
    window.addEventListener('subscriptionUpdated', load);
    return () => {
      active = false;
      window.removeEventListener('subscriptionUpdated', load);
    };
  }, []);

  if (!access) return null;

  let title = 'Monthly subscription required';
  let detail = `WhatsApp or call ${CONTACT_PHONE} to subscribe. This covers CV download, ID card printing, and the document scanner.`;

  if (!access.loggedIn) {
    title = 'Log in to start your free trial';
    detail = 'New accounts get 7 days of CV download, ID card printing, and document scanning.';
  } else if (access.isAdmin) {
    title = 'Administrator access';
    detail = 'Your admin account can use CV download, ID card printing, and the document scanner.';
  } else if (access.subscriptionActive) {
    title = 'Monthly subscription active';
    detail = `Valid until ${access.subscriptionEndsAt.toLocaleDateString()} (${access.subscriptionDaysLeft} day${access.subscriptionDaysLeft === 1 ? '' : 's'} left).`;
  } else if (access.trialActive) {
    title = 'Free trial';
    detail = `${access.trialDaysLeft} day${access.trialDaysLeft === 1 ? '' : 's'} left. After the trial, contact ${CONTACT_PHONE} for a monthly subscription.`;
  }

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: '8px',
        padding: '20px 24px',
        margin: '1.5rem auto 0',
        backgroundColor: 'white',
        borderRadius: '16px',
        border: `3px solid ${access.allowed ? '#28a745' : '#dc3545'}`,
        boxShadow: '0 6px 20px rgba(0, 0, 0, 0.12)',
        textAlign: 'center',
        width: '100%',
        maxWidth: '520px',
        alignSelf: 'center',
      }}
    >
      <span style={{ fontSize: '18px', fontWeight: '700', color: '#111827' }}>{title}</span>
      <span style={{ fontSize: '14px', color: '#333', lineHeight: 1.5 }}>{detail}</span>
      {access.loggedIn && !access.allowed && (
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', justifyContent: 'center', marginTop: '8px' }}>
          <a
            href={whatsappUrl()}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              padding: '10px 16px',
              borderRadius: '8px',
              backgroundColor: '#25D366',
              color: 'white',
              fontWeight: '700',
              textDecoration: 'none',
            }}
          >
            WhatsApp {CONTACT_PHONE}
          </a>
          <a
            href={`tel:${CONTACT_PHONE_TEL}`}
            style={{
              padding: '10px 16px',
              borderRadius: '8px',
              backgroundColor: '#667eea',
              color: 'white',
              fontWeight: '700',
              textDecoration: 'none',
            }}
          >
            Call {CONTACT_PHONE}
          </a>
        </div>
      )}
    </div>
  );
};

export default SubscriptionStatus;
