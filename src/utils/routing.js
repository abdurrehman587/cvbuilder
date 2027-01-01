/**
 * Fresh, simplified routing system
 * Single source of truth: localStorage.getItem('selectedApp')
 * No state updates during render - only reads from localStorage
 */

/**
 * Get the current app section from localStorage
 * Returns: 'marketplace', 'cv-builder', 'id-card-print', 'document-scanner', or null (for homepage)
 * CRITICAL: Return null (not 'cv-builder') when empty to allow homepage to show
 */
const VALID_APPS = ['marketplace', 'cv-builder', 'id-card-print', 'document-scanner'];

export const getCurrentApp = () => {
  const app = localStorage.getItem('selectedApp');
  if (!app || !VALID_APPS.includes(app)) {
    return null; // Return null instead of defaulting to 'cv-builder'
  }
  return app;
};

/**
 * Set the current app section in localStorage
 * This is the ONLY place where selectedApp should be written
 */
export const setCurrentApp = (app) => {
  if (app && VALID_APPS.includes(app)) {
    const previousApp = localStorage.getItem('selectedApp');
    // If navigating away from ID Card Print, clear saved card designs
    if (previousApp === 'id-card-print' && app !== 'id-card-print') {
      localStorage.removeItem('idCardDesigns');
      sessionStorage.removeItem('idCardPrintSessionActive');
    }
    localStorage.setItem('selectedApp', app);
  }
};

/**
 * Get the current view for CV Builder
 * Returns: 'dashboard', 'cv-builder' (form view), or 'preview' (preview page)
 */
export const getCVView = () => {
  return localStorage.getItem('cvView') || 'dashboard';
};

/**
 * Set the current view for CV Builder
 */
export const setCVView = (view) => {
  if (view && ['dashboard', 'cv-builder', 'preview'].includes(view)) {
    localStorage.setItem('cvView', view);
  }
};

/**
 * Get the current view for ID Card
 * Returns: 'dashboard' or 'print'
 */
export const getIDCardView = () => {
  return localStorage.getItem('idCardView') || 'dashboard';
};

/**
 * Set the current view for ID Card
 */
export const setIDCardView = (view) => {
  if (view && ['dashboard', 'print'].includes(view)) {
    const previousView = localStorage.getItem('idCardView');
    // If switching from print to dashboard, clear saved card designs
    if (previousView === 'print' && view === 'dashboard') {
      localStorage.removeItem('idCardDesigns');
      sessionStorage.removeItem('idCardPrintSessionActive');
    }
    localStorage.setItem('idCardView', view);
  }
};

/**
 * Determine what page to show based on current state
 * This is a pure function - no side effects, only reads from localStorage
 */
export const getRoute = () => {
  const app = getCurrentApp();
  const cvView = getCVView();
  const idCardView = getIDCardView();
  
  return {
    app, // 'marketplace', 'cv-builder', or 'id-card-print'
    cvView, // 'dashboard' or 'cv-builder'
    idCardView, // 'dashboard' or 'print'
  };
};

