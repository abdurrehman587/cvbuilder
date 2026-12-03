import React, { useState, useEffect, useCallback } from 'react'
import { supabase, useAuth } from './index'
import { activateMonthlySubscription } from '../../utils/toolAccess'
import {
  CV_PARSER_CORRECTIONS_LIMIT,
  formatCvParserSettingsError,
  loadCvParserCorrections,
  saveCvParserCorrections,
} from '../../utils/cvParserCorrections'
import './AdminPanel.css'

const AdminPanel = ({ initialView = 'marketplace' }) => {
  const { user, signOut } = useAuth()
  const [isAdmin, setIsAdmin] = useState(false)
  const [allUsers, setAllUsers] = useState([])
  const [loading, setLoading] = useState(false)
  // eslint-disable-next-line no-unused-vars
  const [currentView, setCurrentView] = useState(initialView)
  const [stats, setStats] = useState({
    totalUsers: 0
  })
  const [searchTerm, setSearchTerm] = useState('')
  const [corrections, setCorrections] = useState('')
  const [correctionsUpdatedAt, setCorrectionsUpdatedAt] = useState(null)
  const [correctionsLoading, setCorrectionsLoading] = useState(false)
  const [correctionsSaving, setCorrectionsSaving] = useState(false)
  const [correctionsNotice, setCorrectionsNotice] = useState('')
  const [correctionsError, setCorrectionsError] = useState('')

  const getLocationSummary = (u) => {
    const lat = typeof u?.latitude === 'number' ? u.latitude : null
    const lng = typeof u?.longitude === 'number' ? u.longitude : null
    const city = (u?.city || '').trim()
    const address = (u?.address || '').trim()

    const hasCoords = lat !== null && lng !== null
    const hasText = Boolean(city || address)

    return {
      hasLocation: hasCoords || hasText,
      coords: hasCoords ? { lat, lng } : null,
      city: city || null,
      address: address || null,
      updatedAt: u?.location_updated_at || null
    }
  }

  const openMapForUser = (u) => {
    const info = getLocationSummary(u)
    if (!info.coords) return
    window.open(`https://www.google.com/maps?q=${info.coords.lat},${info.coords.lng}`, '_blank', 'noopener,noreferrer')
  }

  // Check if current user is admin
  useEffect(() => {
    const checkAdminStatus = async () => {
      if (!user) return

      try {
        const { data, error } = await supabase
          .from('users')
          .select('is_admin')
          .eq('email', user.email)
          .single()

        if (error) throw error
        setIsAdmin(data?.is_admin || false)
      } catch (err) {
        console.error('Error checking admin status:', err)
        setIsAdmin(false)
      }
    }

    checkAdminStatus()
  }, [user])

  // Load admin data
  const loadAdminData = useCallback(async () => {
    if (!isAdmin) return

    try {
      setLoading(true)

      // Load users from public.users (authoritative for profile + location fields)
      let { data: users, error: usersError } = await supabase
        .from('users')
        .select('id, email, full_name, avatar_url, is_admin, created_at, updated_at, subscription_ends_at, latitude, longitude, address, city, location_updated_at')

      if (usersError && /subscription_ends_at/.test(usersError.message || '')) {
        const fallback = await supabase
          .from('users')
          .select('id, email, full_name, avatar_url, is_admin, created_at, updated_at, latitude, longitude, address, city, location_updated_at')
        users = fallback.data
        usersError = fallback.error
      }

      if (usersError) throw usersError

      // Try to get user_type from auth.users metadata using RPC function.
      // IMPORTANT: RPC does not include location fields, so we MERGE user_type onto public.users rows.
      let usersWithType = (users || []).map((u) => ({ ...u, user_type: null }))
      
      try {
        const { data: rpcData, error: rpcError } = await supabase
          .rpc('get_users_with_type')
        
        if (rpcError) {
          console.error('RPC function error:', rpcError)
        } else if (rpcData && rpcData.length > 0) {
          const typeById = new Map(rpcData.map((r) => [r.id, r.user_type]))
          usersWithType = (users || []).map((u) => ({
            ...u,
            user_type: typeById.get(u.id) || u.user_type || null
          }))
        } else {
          console.warn('RPC function returned empty data')
        }
      } catch (rpcErr) {
        console.error('RPC function exception:', rpcErr)
      }
      
      console.log('Users with type:', usersWithType)

      // Sort users: Admin first, then shopkeepers, then regular users
      const sortedUsers = usersWithType.sort((a, b) => {
        // First priority: Admin users (is_admin = true)
        if (a.is_admin && !b.is_admin) return -1
        if (!a.is_admin && b.is_admin) return 1
        
        // If both are admin, ensure admin@cvbuilder.com is first
        if (a.is_admin && b.is_admin) {
          if (a.email === 'admin@cvbuilder.com') return -1
          if (b.email === 'admin@cvbuilder.com') return 1
          return a.email.localeCompare(b.email)
        }
        
        // For non-admin users: shopkeepers before regular users
        if (!a.is_admin && !b.is_admin) {
          const aType = a.user_type || 'regular'
          const bType = b.user_type || 'regular'
          
          if (aType === 'shopkeeper' && bType === 'regular') return -1
          if (aType === 'regular' && bType === 'shopkeeper') return 1
          
          // If same type, sort by email
          return a.email.localeCompare(b.email)
        }
        
        return 0
      })

      // Calculate stats
      const totalUsers = sortedUsers.length

      setAllUsers(sortedUsers)
      setStats({ totalUsers })
    } catch (err) {
      console.error('Error loading admin data:', err)
    } finally {
      setLoading(false)
    }
  }, [isAdmin])

  useEffect(() => {
    if (isAdmin) {
      loadAdminData()
    }
  }, [isAdmin, loadAdminData])

  useEffect(() => {
    if (!isAdmin) return undefined

    let cancelled = false
    const loadCorrections = async () => {
      setCorrectionsLoading(true)
      setCorrectionsError('')
      const result = await loadCvParserCorrections()
      if (cancelled) return
      if (result.error) {
        setCorrectionsError(formatCvParserSettingsError(result.error))
      } else {
        setCorrections(result.corrections)
        setCorrectionsUpdatedAt(result.updatedAt)
      }
      setCorrectionsLoading(false)
    }

    loadCorrections()
    return () => {
      cancelled = true
    }
  }, [isAdmin])

  const saveCorrections = async () => {
    setCorrectionsSaving(true)
    setCorrectionsNotice('')
    setCorrectionsError('')
    try {
      const saved = await saveCvParserCorrections(corrections, user?.id)
      setCorrections(saved)
      setCorrectionsUpdatedAt(new Date().toISOString())
      setCorrectionsNotice('Saved. The next CV import will follow these corrections.')
    } catch (err) {
      setCorrectionsError(formatCvParserSettingsError(err))
    } finally {
      setCorrectionsSaving(false)
    }
  }

  // Delete user
  const deleteUser = async (userId) => {
    if (!window.confirm('Are you sure you want to delete this user? This will also delete their auth account.')) return

    try {
      // Delete from public.users first (to avoid foreign key constraint)
      const { error: publicDeleteError } = await supabase
        .from('users')
        .delete()
        .eq('id', userId)

      if (publicDeleteError) {
        console.error('Error deleting from public.users:', publicDeleteError)
        throw publicDeleteError
      }

      // Then try to delete from auth.users using RPC function
      try {
        const { error: authDeleteError } = await supabase
          .rpc('delete_auth_user', { user_id: userId })
        
        if (authDeleteError) {
          console.warn('Could not delete from auth.users:', authDeleteError)
          // User is already deleted from public.users, so continue
        }
      } catch (rpcErr) {
        console.warn('RPC function for deleting auth user not available:', rpcErr)
        // User is already deleted from public.users, so continue
      }

      // Refresh data
      loadAdminData()
      alert('User deleted successfully')
    } catch (err) {
      console.error('Error deleting user:', err)
      alert('Error deleting user: ' + (err.message || 'Unknown error'))
    }
  }
  
  // Update user type
  const updateUserType = async (userEmail, newUserType) => {
    try {
      const { error } = await supabase
        .rpc('update_user_type', { 
          user_email: userEmail,
          new_user_type: newUserType 
        })

      if (error) throw error
      
      // Refresh data
      loadAdminData()
      alert(`User type updated to ${newUserType === 'shopkeeper' ? 'Shopkeeper' : 'Regular User'}`)
    } catch (err) {
      console.error('Error updating user type:', err)
      alert('Error updating user type: ' + (err.message || 'Unknown error'))
    }
  }

  const activateSubscription = async (userId) => {
    if (!window.confirm('Activate 1 month of CV download, ID card printing, and document scanning for this user?')) {
      return
    }

    try {
      const endsAt = await activateMonthlySubscription(userId)
      await loadAdminData()
      alert(`Monthly subscription active until ${new Date(endsAt).toLocaleString()}`)
    } catch (err) {
      console.error('Error activating subscription:', err)
      alert('Could not activate the subscription. Run src/components/Supabase/subscription_system.sql in the Supabase SQL editor, then try again.\n\n' + (err.message || 'Unknown error'))
    }
  }

  const subscriptionLabel = (account) => {
    const now = Date.now()
    if (account.is_admin) return { text: 'Admin', active: true }
    const subscriptionEnd = account.subscription_ends_at ? new Date(account.subscription_ends_at) : null
    if (subscriptionEnd && subscriptionEnd.getTime() > now) {
      return { text: `Active until ${subscriptionEnd.toLocaleDateString()}`, active: true }
    }
    const createdAt = account.created_at ? new Date(account.created_at) : null
    const trialEnd = createdAt ? new Date(createdAt.getTime() + 7 * 24 * 60 * 60 * 1000) : null
    if (trialEnd && trialEnd.getTime() > now) {
      const days = Math.ceil((trialEnd.getTime() - now) / (24 * 60 * 60 * 1000))
      return { text: `Trial, ${days} day${days === 1 ? '' : 's'} left`, active: true }
    }
    return { text: 'Expired', active: false }
  }

  if (!user) {
    return (
      <div className="admin-panel">
        <div className="admin-login-required">
          <h2>Admin Panel</h2>
          <p>Please log in to access the admin panel.</p>
        </div>
      </div>
    )
  }

  if (!isAdmin) {
    return (
      <div className="admin-panel">
        <div className="admin-access-denied">
          <h2>Access Denied</h2>
          <p>You don't have admin privileges.</p>
          <button onClick={signOut} className="logout-button">
            Logout
          </button>
        </div>
      </div>
    )
  }

  const handleBackToAdmin = () => {
    window.location.hash = '#admin';
  };

  return (
    <div className="admin-panel">
      <div className="admin-header">
        <button 
          onClick={handleBackToAdmin}
          style={{
            marginBottom: '15px',
            padding: '8px 16px',
            backgroundColor: '#f0f0f0',
            border: '1px solid #ddd',
            borderRadius: '6px',
            cursor: 'pointer',
            fontSize: '14px',
            fontWeight: '500',
            color: '#666',
            transition: 'all 0.3s ease'
          }}
          onMouseEnter={(e) => {
            e.target.style.backgroundColor = '#e0e0e0';
            e.target.style.color = '#333';
          }}
          onMouseLeave={(e) => {
            e.target.style.backgroundColor = '#f0f0f0';
            e.target.style.color = '#666';
          }}
        >
          ← Back to Admin Dashboard
        </button>
        <h1>Admin Panel</h1>
        <div className="admin-actions">
          <button 
            onClick={() => setCurrentView('dashboard')} 
            className="admin-nav-button"
          >
            Dashboard
          </button>
          <button onClick={loadAdminData} className="refresh-button" disabled={loading}>
            {loading ? 'Loading...' : 'Refresh'}
          </button>
          <button onClick={signOut} className="logout-button">
            Logout
          </button>
        </div>
      </div>

      <div className="admin-section cv-corrections">
        <h2>CV import corrections</h2>
        <p className="cv-corrections-help">
          Write the mistakes the CV reader should stop making. These notes are sent with every PDF and Word import. Only an administrator can edit them.
        </p>
        <textarea
          className="cv-corrections-input"
          value={corrections}
          onChange={(e) => {
            setCorrections(e.target.value.slice(0, CV_PARSER_CORRECTIONS_LIMIT))
            setCorrectionsNotice('')
          }}
          maxLength={CV_PARSER_CORRECTIONS_LIMIT}
          disabled={correctionsLoading || correctionsSaving}
          placeholder={'Example:\nMatric and B.Sc are degrees. The school or board name goes in the board field.\nA date range such as 03/2019 - Present is the job duration, not the job title.'}
          aria-label="CV import corrections"
        />
        <div className="cv-corrections-actions">
          <button
            type="button"
            className="cv-corrections-save"
            onClick={saveCorrections}
            disabled={correctionsLoading || correctionsSaving}
          >
            {correctionsSaving ? 'Saving...' : 'Save corrections'}
          </button>
          <span className="cv-corrections-meta">
            {correctionsLoading
              ? 'Loading saved corrections...'
              : `${corrections.length}/${CV_PARSER_CORRECTIONS_LIMIT}`}
            {correctionsUpdatedAt ? ` · Last saved ${new Date(correctionsUpdatedAt).toLocaleString()}` : ''}
          </span>
        </div>
        {correctionsNotice ? <p className="cv-corrections-status">{correctionsNotice}</p> : null}
        {correctionsError ? <p className="cv-corrections-status error">{correctionsError}</p> : null}
      </div>

      {/* Statistics */}
      <div className="admin-stats">
        <div className="stat-card">
          <h3>Total Users</h3>
          <p className="stat-number">{stats.totalUsers}</p>
        </div>
      </div>

      {/* Users Management */}
      <div className="admin-section">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
          <h2 style={{ margin: 0 }}>Users Management</h2>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <input
              type="text"
              placeholder="Search by name or email..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              style={{
                padding: '10px 16px',
                fontSize: '14px',
                border: '2px solid #ddd',
                borderRadius: '8px',
                minWidth: '300px',
                outline: 'none',
                transition: 'border-color 0.3s ease'
              }}
              onFocus={(e) => e.target.style.borderColor = '#667eea'}
              onBlur={(e) => e.target.style.borderColor = '#ddd'}
            />
            {searchTerm && (
              <button
                onClick={() => setSearchTerm('')}
                style={{
                  padding: '10px 16px',
                  fontSize: '14px',
                  backgroundColor: '#dc3545',
                  color: 'white',
                  border: 'none',
                  borderRadius: '8px',
                  cursor: 'pointer',
                  fontWeight: '500',
                  transition: 'background-color 0.3s ease'
                }}
                onMouseEnter={(e) => e.target.style.backgroundColor = '#c82333'}
                onMouseLeave={(e) => e.target.style.backgroundColor = '#dc3545'}
              >
                Clear
              </button>
            )}
          </div>
        </div>
        <div className="admin-table">
          <table>
            <thead>
              <tr>
                <th>Email</th>
                <th>Full Name</th>
                <th>User Type</th>
                <th>Location</th>
                <th>Subscription</th>
                <th>Created</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {allUsers
                .filter((user) => {
                  if (!searchTerm) return true;
                  const search = searchTerm.toLowerCase();
                  const email = (user.email || '').toLowerCase();
                  const fullName = (user.full_name || '').toLowerCase();
                  return email.includes(search) || fullName.includes(search);
                })
                .map((user) => {
                // Determine user type display
                let userTypeDisplay = 'Regular User'
                let badgeClass = 'user'
                
                // Debug logging
                if (user.email === 'glorycomposing@gmail.com') {
                  console.log('Debug user data:', {
                    email: user.email,
                    is_admin: user.is_admin,
                    user_type: user.user_type,
                    fullUser: user
                  })
                }
                
                if (user.is_admin) {
                  userTypeDisplay = 'Admin'
                  badgeClass = 'admin'
                } else if (user.user_type === 'shopkeeper' || user.user_type === 'Shopkeeper') {
                  userTypeDisplay = 'Shopkeeper'
                  badgeClass = 'shopkeeper'
                } else {
                  userTypeDisplay = 'Regular User'
                  badgeClass = 'user'
                }

                const loc = getLocationSummary(user)
                
                return (
                  <tr key={user.id}>
                    <td>{user.email}</td>
                    <td>{user.full_name || 'N/A'}</td>
                    <td>
                      <span className={`admin-badge ${badgeClass}`}>
                        {userTypeDisplay}
                      </span>
                    </td>
                    <td>
                      {!loc.hasLocation ? (
                        <span style={{ color: '#6b7280' }}>Not set</span>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                          <div style={{ fontSize: '12px', color: '#111827' }}>
                            {loc.city ? <strong>{loc.city}</strong> : null}
                            {loc.city && loc.address ? <span> — </span> : null}
                            {loc.address ? <span>{loc.address}</span> : null}
                          </div>
                          {loc.coords ? (
                            <div style={{ fontSize: '11px', color: '#6b7280' }}>
                              {loc.coords.lat.toFixed(6)}, {loc.coords.lng.toFixed(6)}
                            </div>
                          ) : null}
                          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                            <button
                              type="button"
                              className="toggle-admin-button"
                              style={{ padding: '4px 8px', fontSize: '11px' }}
                              disabled={!loc.coords}
                              onClick={() => openMapForUser(user)}
                              title={!loc.coords ? 'Coordinates not available' : 'Open location in Google Maps'}
                            >
                              View on Map
                            </button>
                            {loc.updatedAt ? (
                              <span style={{ fontSize: '11px', color: '#6b7280' }}>
                                Updated: {new Date(loc.updatedAt).toLocaleString()}
                              </span>
                            ) : null}
                          </div>
                        </div>
                      )}
                    </td>
                    <td>
                      {(() => {
                        const status = subscriptionLabel(user)
                        return (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', alignItems: 'flex-start' }}>
                            <span style={{ fontWeight: '600', color: status.active ? '#28a745' : '#dc3545' }}>
                              {status.text}
                            </span>
                            <button
                              type="button"
                              className="toggle-admin-button"
                              style={{ padding: '4px 8px', fontSize: '11px' }}
                              onClick={() => activateSubscription(user.id)}
                              title="Add 30 days of CV download, ID card printing, and document scanning"
                            >
                              Activate 1 month
                            </button>
                          </div>
                        )
                      })()}
                    </td>
                    <td>{new Date(user.created_at).toLocaleDateString()}</td>
                    <td>
                      {!user.is_admin && user.user_type !== 'shopkeeper' && (
                        <button
                          onClick={() => updateUserType(user.email, 'shopkeeper')}
                          className="toggle-admin-button"
                          style={{ marginRight: '0.5rem' }}
                          title="Update to Shopkeeper"
                        >
                          Set Shopkeeper
                        </button>
                      )}
                      {!user.is_admin && user.user_type === 'shopkeeper' && (
                        <button
                          onClick={() => updateUserType(user.email, 'regular')}
                          className="toggle-admin-button"
                          style={{ marginRight: '0.5rem', backgroundColor: '#6c757d' }}
                          title="Update to Regular User"
                        >
                          Set Regular
                        </button>
                      )}
                      <button
                        onClick={() => deleteUser(user.id)}
                        className="delete-button"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                )
              })}
              {allUsers.filter((user) => {
                if (!searchTerm) return false;
                const search = searchTerm.toLowerCase();
                const email = (user.email || '').toLowerCase();
                const fullName = (user.full_name || '').toLowerCase();
                return email.includes(search) || fullName.includes(search);
              }).length === 0 && searchTerm && (
                <tr>
                  <td colSpan="6" style={{ textAlign: 'center', padding: '2rem', color: '#666' }}>
                    No users found matching "{searchTerm}"
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

export default AdminPanel

