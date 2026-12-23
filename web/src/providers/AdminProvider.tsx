'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { Socket } from 'socket.io-client';
import toast from 'react-hot-toast';
import { USER_ROLES } from '@/shared/constants';
import { SOCKET_EVENTS, type OrderDto, type UserDto } from '@/shared/types';
import { useAuth } from '@/providers/AuthProvider';

interface AdminContextValue {
  user: UserDto | null;
  loading: boolean;
  setSession: (user: UserDto, accessToken: string, refreshToken: string) => void;
  logout: () => Promise<void>;
  socket: Socket | null;
  recentLiveOrders: OrderDto[];
}

const AdminContext = createContext<AdminContextValue | null>(null);

export function AdminProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { user, authLoading, setSession, logout: authLogout, socket } = useAuth();
  const [recentLiveOrders, setRecentLiveOrders] = useState<OrderDto[]>([]);

  useEffect(() => {
    if (!socket || !user || user.role !== USER_ROLES.ADMIN) return;

    const onOrderNew = (order: OrderDto) => {
      toast.success(`New order #${order.orderNumber} received!`);
      setRecentLiveOrders((prev) => [order, ...prev].slice(0, 10));
    };

    const onOrderCancelled = (data: { orderNumber: string }) => {
      toast.error(`Order #${data.orderNumber} was cancelled`);
    };

    socket.on(SOCKET_EVENTS.ORDER_NEW, onOrderNew);
    socket.on(SOCKET_EVENTS.ORDER_CANCELLED, onOrderCancelled);

    return () => {
      socket.off(SOCKET_EVENTS.ORDER_NEW, onOrderNew);
      socket.off(SOCKET_EVENTS.ORDER_CANCELLED, onOrderCancelled);
    };
  }, [socket, user]);

  const logout = useCallback(async () => {
    await authLogout();
    router.replace('/login');
  }, [authLogout, router]);

  return (
    <AdminContext.Provider
      value={{
        user: user?.role === USER_ROLES.ADMIN ? user : null,
        loading: authLoading,
        setSession,
        logout,
        socket,
        recentLiveOrders,
      }}
    >
      {children}
    </AdminContext.Provider>
  );
}

export function useAdmin(): AdminContextValue {
  const ctx = useContext(AdminContext);
  if (!ctx) throw new Error('useAdmin must be used inside AdminProvider');
  return ctx;
}
