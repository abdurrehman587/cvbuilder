import React from 'react';
import './CVDashboard.css';
import SearchCV from './SearchCV';
import { setCurrentApp, setCVView } from '../../utils/routing';
import SubscriptionStatus from '../SubscriptionStatus/SubscriptionStatus';
import { extractCvContent, parseCvText } from '../../utils/importCvFile';
import { mergeParsedCv, parseCvWithAi } from '../../utils/parseCvWithAi';

/**
 * Fresh CV Dashboard - Rebuilt from scratch
 * Simple, direct navigation using routing utilities
 * No complex state management
 */
const CVDashboard = ({ onTemplateSelect, onLogout, onEditCV, onCreateNewCV, onImportCV }) => {
  const [currentView, setCurrentView] = React.useState('dashboard');
  const [importing, setImporting] = React.useState(false);
  const [importStatus, setImportStatus] = React.useState('');
  const [importError, setImportError] = React.useState('');
  const importInputRef = React.useRef(null);

  // Fresh handler for creating new CV
  const handleMakeNewCV = React.useCallback(() => {
    // Use routing utilities to set state
    setCurrentApp('cv-builder');
    setCVView('cv-builder');
    
    // Call parent handler if provided
    if (onCreateNewCV) {
      onCreateNewCV();
    } else if (onTemplateSelect) {
      // Fallback: select template 1
      onTemplateSelect('template1');
    }
  }, [onCreateNewCV, onTemplateSelect]);

  // Fresh handler for searching CVs
  const handleSearchCV = React.useCallback(() => {
    setCurrentView('search-cv');
  }, []);

  const handleImportClick = () => {
    setImportError('');
    importInputRef.current?.click();
  };

  const handleImportFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setImporting(true);
    setImportStatus('Reading the file...');
    setImportError('');
    try {
      const { text, profileImage } = await extractCvContent(file);
      setImportStatus('AI is reading your CV...');
      const rules = parseCvText(text);
      const ai = await parseCvWithAi(text);
      const imported = mergeParsedCv(ai, rules);
      if (profileImage) {
        imported.profileImage = profileImage;
        imported.profileImageOriginal = profileImage;
      }
      const hasContent = imported.name || imported.professionalSummary || imported.education.length || imported.experience.length || imported.skills.length;
      if (!hasContent) {
        setImportError('No CV details were found in that file. Use a text PDF or a .docx file, not a scanned image.');
        return;
      }
      if (onImportCV) onImportCV(imported);
    } catch (err) {
      setImportError(err.message || 'Could not import that CV.');
    } finally {
      setImporting(false);
      setImportStatus('');
    }
  };

  // Fresh handler for going back to dashboard
  const handleBackToDashboard = React.useCallback(() => {
    setCurrentView('dashboard');
  }, []);

  // Fresh handler for editing CV
  const handleEditCV = React.useCallback((cv) => {
    // Ensure we're on CV Builder section
    setCurrentApp('cv-builder');
    setCVView('cv-builder');
    
    // Call parent handler
    if (onEditCV) {
      onEditCV(cv);
    }
  }, [onEditCV]);

  // Show search view if active
  if (currentView === 'search-cv') {
    return (
      <SearchCV 
        onBack={handleBackToDashboard}
        onEditCV={handleEditCV}
      />
    );
  }

  // Main dashboard view
  return (
    <div className="cv-dashboard-container">
      <div className="cv-dashboard-header">
        <div className="header-content">
          <h1>My CV Dashboard</h1>
          <p className="welcome-message">Welcome! Let's create your professional CV</p>
          <p className="sub-message">Your CVs are automatically saved and secure</p>
          
          <SubscriptionStatus />
        </div>
      </div>
      
      <div className="cv-dashboard-options">
        <div 
          className="option-card" 
          onClick={handleMakeNewCV}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              handleMakeNewCV();
            }
          }}
        >
          <div className="option-icon">
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
              <polyline points="14,2 14,8 20,8"/>
              <line x1="16" y1="13" x2="8" y2="13"/>
              <line x1="16" y1="17" x2="8" y2="17"/>
              <polyline points="10,9 9,9 8,9"/>
            </svg>
          </div>
          <h3>Create New CV</h3>
          <p>Start building your professional CV with our easy-to-use templates</p>
        </div>

        <div 
          className="option-card" 
          onClick={handleSearchCV}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              handleSearchCV();
            }
          }}
        >
          <div className="option-icon">
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="11" cy="11" r="8"/>
              <path d="m21 21-4.35-4.35"/>
            </svg>
          </div>
          <h3>My Saved CVs</h3>
          <p>Find and edit your previously created CVs</p>
        </div>

        <div
          className="option-card"
          onClick={importing ? undefined : handleImportClick}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              if (!importing) handleImportClick();
            }
          }}
        >
          <div className="option-icon">
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
              <polyline points="7 10 12 15 17 10"/>
              <line x1="12" y1="15" x2="12" y2="3"/>
            </svg>
          </div>
          <h3>{importing ? importStatus : 'Import CV Data from PDF or Word'}</h3>
          <p>AI reads an already built CV and fills the form</p>
          <input
            ref={importInputRef}
            type="file"
            accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            onChange={handleImportFile}
            style={{ display: 'none' }}
          />
        </div>
      </div>
      {importError && (
        <p className="cv-import-error">{importError}</p>
      )}
    </div>
  );
};

export default CVDashboard;
