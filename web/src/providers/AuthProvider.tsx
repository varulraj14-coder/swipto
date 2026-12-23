'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Socket } from 'socket.io-client';
import toast, { Toaster } from 'react-hot-toast';
import { createSwiftooSocket } from '@/shared/api-client';
import { USER_ROLES, type UserRoleType } from '@/shared/constants';
import { SOCKET_EVENTS, type OrderStatusChangedPayload, type UserDto } from '@/shared/types';
import { SOCKET_URL, webApi, webTokenStorage } from '@/lib/api';
import { clearAuthFlow } from '@/lib/auth-flow';

interface AuthContextValue {
  user: UserDto | null;
  authLoading: boolean;
  isAuthenticated: boolean;
  setUser: React.Dispatch<React.SetStateAction<UserDto | null>>;
  setSession: (user: UserDto, accessToken: string, refreshToken: string) => void;
  refreshUser: () => Promise<UserDto | null>;
  logout: () => Promise<void>;
  socket: Socket | null;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function getDefaultRouteForRole(role: UserRoleType): string {
  switch (role) {
    case USER_ROLES.ADMIN:
      return '/admin';
    case USER_ROLES.DELIVERY_PARTNER:
      return '/delivery';
    case USER_ROLES.CUSTOMER:
    default:
      return '/';
  }
}

export function isAuthorizedRedirectForRole(path: string | null | undefined, role: UserRoleType): boolean {
  if (!path || !path.startsWith('/') || path.startsWith('//')) return false;
  if (path.startsWith('/admin')) return role === USER_ROLES.ADMIN;
  if (path.startsWith('/delivery')) return role === USER_ROLES.DELIVERY_PARTNER;
  if (path === '/login' || path === '/register') return false;
  return role === USER_ROLES.CUSTOMER;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserDto | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [socket, setSocket] = useState<Socket | null>(null);

  const refreshUser = useCallback(async (): Promise<UserDto | null> => {
    try {
      const res = await webApi.me();
      setUser(res.user);
      return res.user;
    } catch {
      setUser(null);
      return null;
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  // Single authenticated Socket.IO connection for the signed-in user
  useEffect(() => {
    if (!user) {
      if (socket) {
        socket.disconnect();
        setSocket(null);
      }
      return;
    }

    const token = webTokenStorage.getAccessToken();
    const s = createSwiftooSocket(SOCKET_URL, token);
    setSocket(s);

    const onOrderStatusChanged = (payload: OrderStatusChangedPayload) => {
      if (user.role === USER_ROLES.CUSTOMER) {
        toast.success(`Order #${payload.orderNumber}: ${payload.message}`, { duration: 4500 });
      }
    };

    s.on(SOCKET_EVENTS.ORDER_STATUS_CHANGED, onOrderStatusChanged);

    return () => {
      s.off(SOCKET_EVENTS.ORDER_STATUS_CHANGED, onOrderStatusChanged);
      s.disconnect();
      setSocket(null);
    };
  }, [user?.id, user?.role]);

  const setSession = useCallback((nextUser: UserDto, accessToken: string, refreshToken: string) => {
    webTokenStorage.setTokens(accessToken, refreshToken);
    setUser(nextUser);
    setAuthLoading(false);
  }, []);

  const logout = useCallback(async () => {
    try {
      await webApi.logout();
    } catch {
      // Ignore logout network errors
    }
    webTokenStorage.clearTokens();
    clearAuthFlow();
    setUser(null);
    toast.success('Signed out');
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        authLoading,
        isAuthenticated: Boolean(user),
        setUser,
        setSession,
        refreshUser,
        logout,
        socket,
      }}
    >
      <Toaster position="bottom-right" />
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
