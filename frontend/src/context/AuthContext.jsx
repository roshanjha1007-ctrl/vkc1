import React, { createContext, useContext, useEffect, useState } from 'react';
import api from '../api/client';

const AuthContext = createContext(null);

const getConfirmKey = (user) => `bulksetu_details_confirmed:${user?._id || user?.id || ''}`;

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [detailsConfirmed, setDetailsConfirmed] = useState(false);

  const syncConfirmedFromStorage = (nextUser) => {
    if (!nextUser) {
      setDetailsConfirmed(false);
      return;
    }
    try {
      setDetailsConfirmed(sessionStorage.getItem(getConfirmKey(nextUser)) === '1');
    } catch {
      setDetailsConfirmed(false);
    }
  };

  const fetchMe = async () => {
    try {
      const { data } = await api.get('/auth/me');
      setUser(data.user);
      syncConfirmedFromStorage(data.user);
    } catch {
      setUser(null);
      setDetailsConfirmed(false);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMe();
  }, []);

  const login = async (email, password) => {
    const { data } = await api.post('/auth/login', { email, password });
    setUser(data.user);
    try {
      sessionStorage.removeItem(getConfirmKey(data.user));
    } catch {
      /* storage unavailable */
    }
    setDetailsConfirmed(false);
    return data.user;
  };

  const register = async (payload) => {
    const { data } = await api.post('/auth/register', payload);
    setUser(data.user);
    return data.user;
  };

  const updateProfile = async (payload) => {
    const { data } = await api.patch('/auth/me', payload);
    setUser(data.user);
    return data.user;
  };

  const confirmDetails = (targetUser = user) => {
    if (targetUser) {
      try {
        sessionStorage.setItem(getConfirmKey(targetUser), '1');
      } catch {
        /* storage unavailable */
      }
    }
    setDetailsConfirmed(true);
  };

  const logout = async () => {
    const prevUser = user;
    await api.post('/auth/logout');
    if (prevUser) {
      try {
        sessionStorage.removeItem(getConfirmKey(prevUser));
      } catch {
        /* storage unavailable */
      }
    }
    setUser(null);
    setDetailsConfirmed(false);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        detailsConfirmed,
        confirmDetails,
        updateProfile,
        login,
        register,
        logout,
        refreshUser: fetchMe,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
