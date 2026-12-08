import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { User, MapPin, Lock, Plus, Trash2, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api, endpoints } from '../api/api';

const Profile = () => {
  const { user, isAuthenticated } = useAuth();
  const { showToast } = useToast();

  const [profileForm, setProfileForm] = useState({
    first_name: user?.first_name || '',
    last_name: user?.last_name || '',
  });
  const [savingProfile, setSavingProfile] = useState(false);

  const [passwordForm, setPasswordForm] = useState({
    current_password: '',
    new_password: '',
    confirm_password: '',
  });
  const [savingPassword, setSavingPassword] = useState(false);

  const [addresses, setAddresses] = useState([]);
  const [showAddressForm, setShowAddressForm] = useState(false);
  const [addressForm, setAddressForm] = useState({
    label: 'Home',
    first_name: '',
    last_name: '',
    phone: '',
    address: '',
    city: '',
    state: '',
    zip_code: '',
    country: 'India',
    is_default: false,
  });

  useEffect(() => {
    if (user) {
      setProfileForm({
        first_name: user.first_name || '',
        last_name: user.last_name || '',
      });
    }
  }, [user]);

  const loadAddresses = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const res = await api.get(endpoints.auth.addresses);
      setAddresses(res.data || []);
    } catch {
      setAddresses([]);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    loadAddresses();
  }, [loadAddresses]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await api.put(endpoints.auth.me, profileForm);
      showToast('Profile updated successfully', 'success');
    } catch (err) {
      showToast(err.response?.data?.detail || 'Failed to update profile', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (passwordForm.new_password !== passwordForm.confirm_password) {
      showToast('New passwords do not match', 'error');
      return;
    }
    setSavingPassword(true);
    try {
      await api.post(endpoints.auth.changePassword, {
        current_password: passwordForm.current_password,
        new_password: passwordForm.new_password,
      });
      setPasswordForm({ current_password: '', new_password: '', confirm_password: '' });
      showToast('Password updated successfully', 'success');
    } catch (err) {
      showToast(err.response?.data?.detail || 'Failed to change password', 'error');
    } finally {
      setSavingPassword(false);
    }
  };

  const handleAddAddress = async (e) => {
    e.preventDefault();
    try {
      await api.post(endpoints.auth.addresses, addressForm);
      setAddressForm({
        label: 'Home',
        first_name: '',
        last_name: '',
        phone: '',
        address: '',
        city: '',
        state: '',
        zip_code: '',
        country: 'India',
        is_default: false,
      });
      setShowAddressForm(false);
      await loadAddresses();
      showToast('Address saved', 'success');
    } catch (err) {
      showToast(err.response?.data?.detail || 'Failed to save address', 'error');
    }
  };

  const handleDeleteAddress = async (id) => {
    try {
      await api.delete(endpoints.auth.addressDetail(id));
      await loadAddresses();
      showToast('Address removed', 'info');
    } catch {
      showToast('Could not remove address', 'error');
    }
  };

  const handleSetDefault = async (addr) => {
    try {
      await api.put(endpoints.auth.addressDetail(addr.id), { ...addr, is_default: true });
      await loadAddresses();
      showToast('Default address updated', 'success');
    } catch {
      showToast('Could not update default address', 'error');
    }
  };

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4">
        <div className="bg-white rounded-2xl shadow-soft p-10 text-center max-w-md w-full">
          <h2 className="text-2xl font-bold text-gray-900 mb-2">Sign in to view your profile</h2>
          <p className="text-gray-600 mb-6">Manage your personal details and saved delivery addresses.</p>
          <Link to="/login" className="btn-primary">Sign In</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">My Account</h1>
          <p className="text-sm text-gray-600 mt-1">{user?.email}</p>
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          {/* Profile Details */}
          <div className="bg-white rounded-2xl shadow-soft border border-gray-100 p-6">
            <div className="flex items-center space-x-2 mb-4">
              <User size={20} className="text-primary-600" />
              <h2 className="text-lg font-semibold text-gray-900">Personal Information</h2>
            </div>
            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">First Name</label>
                <input
                  type="text"
                  required
                  value={profileForm.first_name}
                  onChange={(e) => setProfileForm((p) => ({ ...p, first_name: e.target.value }))}
                  className="input-field"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Last Name</label>
                <input
                  type="text"
                  value={profileForm.last_name}
                  onChange={(e) => setProfileForm((p) => ({ ...p, last_name: e.target.value }))}
                  className="input-field"
                />
              </div>
              <button type="submit" disabled={savingProfile} className="btn-primary w-full">
                {savingProfile ? 'Saving...' : 'Save Changes'}
              </button>
            </form>
          </div>

          {/* Change Password */}
          <div className="bg-white rounded-2xl shadow-soft border border-gray-100 p-6">
            <div className="flex items-center space-x-2 mb-4">
              <Lock size={20} className="text-primary-600" />
              <h2 className="text-lg font-semibold text-gray-900">Change Password</h2>
            </div>
            <form onSubmit={handleChangePassword} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Current Password</label>
                <input
                  type="password"
                  required
                  value={passwordForm.current_password}
                  onChange={(e) => setPasswordForm((p) => ({ ...p, current_password: e.target.value }))}
                  className="input-field"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">New Password</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={passwordForm.new_password}
                  onChange={(e) => setPasswordForm((p) => ({ ...p, new_password: e.target.value }))}
                  className="input-field"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Confirm New Password</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={passwordForm.confirm_password}
                  onChange={(e) => setPasswordForm((p) => ({ ...p, confirm_password: e.target.value }))}
                  className="input-field"
                />
              </div>
              <button type="submit" disabled={savingPassword} className="btn-secondary w-full">
                {savingPassword ? 'Updating...' : 'Update Password'}
              </button>
            </form>
          </div>
        </div>

        {/* Saved Addresses */}
        <div className="bg-white rounded-2xl shadow-soft border border-gray-100 p-6">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center space-x-2">
              <MapPin size={20} className="text-primary-600" />
              <h2 className="text-lg font-semibold text-gray-900">Saved Addresses</h2>
            </div>
            <button
              type="button"
              onClick={() => setShowAddressForm(!showAddressForm)}
              className="btn-primary text-sm inline-flex items-center space-x-1.5"
            >
              <Plus size={16} />
              <span>Add Address</span>
            </button>
          </div>

          {showAddressForm && (
            <form onSubmit={handleAddAddress} className="mb-6 p-5 bg-gray-50 rounded-xl border border-gray-200 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <select
                  value={addressForm.label}
                  onChange={(e) => setAddressForm((a) => ({ ...a, label: e.target.value }))}
                  className="input-field"
                >
                  <option value="Home">Home</option>
                  <option value="Work">Work</option>
                  <option value="Other">Other</option>
                </select>
                <input
                  type="text"
                  placeholder="First Name *"
                  required
                  value={addressForm.first_name}
                  onChange={(e) => setAddressForm((a) => ({ ...a, first_name: e.target.value }))}
                  className="input-field"
                />
                <input
                  type="text"
                  placeholder="Last Name *"
                  required
                  value={addressForm.last_name}
                  onChange={(e) => setAddressForm((a) => ({ ...a, last_name: e.target.value }))}
                  className="input-field"
                />
                <input
                  type="tel"
                  placeholder="Phone *"
                  required
                  value={addressForm.phone}
                  onChange={(e) => setAddressForm((a) => ({ ...a, phone: e.target.value }))}
                  className="input-field"
                />
                <input
                  type="text"
                  placeholder="Street Address *"
                  required
                  value={addressForm.address}
                  onChange={(e) => setAddressForm((a) => ({ ...a, address: e.target.value }))}
                  className="input-field md:col-span-2"
                />
                <input
                  type="text"
                  placeholder="City *"
                  required
                  value={addressForm.city}
                  onChange={(e) => setAddressForm((a) => ({ ...a, city: e.target.value }))}
                  className="input-field"
                />
                <input
                  type="text"
                  placeholder="State *"
                  required
                  value={addressForm.state}
                  onChange={(e) => setAddressForm((a) => ({ ...a, state: e.target.value }))}
                  className="input-field"
                />
                <input
                  type="text"
                  placeholder="PIN Code *"
                  required
                  value={addressForm.zip_code}
                  onChange={(e) => setAddressForm((a) => ({ ...a, zip_code: e.target.value }))}
                  className="input-field"
                />
              </div>
              <div className="flex items-center justify-between">
                <label className="inline-flex items-center space-x-2 text-sm text-gray-700">
                  <input
                    type="checkbox"
                    checked={addressForm.is_default}
                    onChange={(e) => setAddressForm((a) => ({ ...a, is_default: e.target.checked }))}
                    className="rounded border-gray-300 text-primary-600"
                  />
                  <span>Set as default address</span>
                </label>
                <div className="space-x-2">
                  <button type="button" onClick={() => setShowAddressForm(false)} className="btn-secondary text-sm">
                    Cancel
                  </button>
                  <button type="submit" className="btn-primary text-sm">Save Address</button>
                </div>
              </div>
            </form>
          )}

          {addresses.length === 0 ? (
            <p className="text-sm text-gray-500 py-4">No saved addresses yet. Add one for faster checkout.</p>
          ) : (
            <div className="grid sm:grid-cols-2 gap-4">
              {addresses.map((addr) => (
                <div
                  key={addr.id}
                  className={`p-4 rounded-xl border ${
                    addr.is_default ? 'border-primary-500 bg-primary-50/40' : 'border-gray-200'
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center space-x-2">
                      <span className="text-xs font-bold uppercase px-2 py-0.5 rounded bg-gray-100 text-gray-700">
                        {addr.label}
                      </span>
                      {addr.is_default && (
                        <span className="inline-flex items-center space-x-1 text-xs text-primary-700 font-semibold">
                          <CheckCircle2 size={13} />
                          <span>Default</span>
                        </span>
                      )}
                    </div>
                    <div className="flex items-center space-x-2">
                      {!addr.is_default && (
                        <button
                          type="button"
                          onClick={() => handleSetDefault(addr)}
                          className="text-xs text-primary-600 hover:underline"
                        >
                          Make Default
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeleteAddress(addr.id)}
                        className="text-gray-400 hover:text-red-600"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                  <p className="font-medium text-gray-900 text-sm">
                    {addr.first_name} {addr.last_name}
                  </p>
                  <p className="text-sm text-gray-600">{addr.address}</p>
                  <p className="text-sm text-gray-600">
                    {addr.city}, {addr.state} - {addr.zip_code}
                  </p>
                  <p className="text-xs text-gray-500 mt-1">Phone: {addr.phone}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Profile;
