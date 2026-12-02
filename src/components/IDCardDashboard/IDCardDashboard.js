import React from 'react';
import { useNavigate } from 'react-router-dom';
import './IDCardDashboard.css';
import { setCurrentApp, setIDCardView } from '../../utils/routing';
import SubscriptionStatus from '../SubscriptionStatus/SubscriptionStatus';

/**
 * Fresh ID Card Dashboard - Rebuilt from scratch
 * Simple, direct navigation using routing utilities
 * No complex state management
 */
const IDCardDashboard = ({ onCreateNewIDCard }) => {
  const navigate = useNavigate();

  // Fresh handler for creating new ID card
  const handleCreateNewIDCard = React.useCallback(() => {
    // Clear any previously saved ID card designs to start fresh
    localStorage.removeItem('idCardDesigns');
    sessionStorage.removeItem('idCardPrintSessionActive');
    
    // Set navigation flags FIRST to prevent logout on page reload
    sessionStorage.setItem('isNavigating', 'true');
    sessionStorage.setItem('navigationTimestamp', Date.now().toString());
    sessionStorage.setItem('navigateToIDCardPrint', 'true');
    localStorage.setItem('navigateToIDCardPrint', 'true');
    
    // Use routing utilities to set state - SET THESE FIRST
    localStorage.setItem('selectedApp', 'id-card-print');
    localStorage.setItem('idCardView', 'print');
    
    // Then use routing utilities
    setCurrentApp('id-card-print');
    setIDCardView('print');
    
    // Call parent handler if provided
    if (onCreateNewIDCard) {
      onCreateNewIDCard();
    }
    
    // Small delay to ensure localStorage is written before navigation
    setTimeout(() => {
      navigate('/id-card-print');
    }, 50);
  }, [onCreateNewIDCard, navigate]);

  return (
    <div className="id-card-dashboard-container">
      <div className="dashboard-header">
        <div className="header-content">
          <h1>My ID Card Dashboard</h1>
          <p className="welcome-message">Welcome! Let's create your professional ID cards</p>
          <p className="sub-message">Print multiple ID cards on A4 paper with perfect alignment</p>
          
          <SubscriptionStatus />
        </div>
      </div>
      
      <div className="dashboard-options">
        <button
          className="option-card"
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            handleCreateNewIDCard();
          }}
          style={{ 
            cursor: 'pointer', 
            position: 'relative', 
            zIndex: 10,
            border: 'none',
            background: 'white',
            width: '100%',
            textAlign: 'center'
          }}
        >
          <div className="option-icon">
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="3" y="3" width="18" height="18" rx="2" ry="2"/>
              <line x1="3" y1="9" x2="21" y2="9"/>
              <line x1="9" y1="21" x2="9" y2="9"/>
            </svg>
          </div>
          <h3>Get Your ID Card Ready for Printing</h3>
          <p>Start creating ID cards with front and back printing support</p>
        </button>
      </div>
    </div>
  );
};

export default IDCardDashboard;
