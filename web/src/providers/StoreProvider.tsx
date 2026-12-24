'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { Socket } from 'socket.io-client';
import type {
  AppliedCouponState,
  CartItemState,
  ProductDto,
  UserDto,
} from '@/shared/types';
import { calculateOrderTotalsPaise } from '@/shared/constants';
import { useAuth } from '@/providers/AuthProvider';

interface LocationState {
  label: string;
  houseNo?: string;
  floor?: string;
  landmark?: string;
  area?: string;
  city?: string;
  state?: string;
  pincode?: string;
  lat?: number;
  lng?: number;
  locationAccuracy?: number | null;
  locationSource?: 'GPS' | 'MAP_PIN' | 'SEARCH' | 'SAVED' | 'MANUAL';
  confirmedAt?: string | null;
  serviceable?: boolean;
  estimatedMinutes?: number | null;
  deliveryFeePaise?: number | null;
  distanceKm?: number | null;
  zoneName?: string | null;
}

export function getCartLineKey(productId: string, variantId?: string | null): string {
  return `${productId}::${variantId || 'default'}`;
}

interface StoreContextValue {
  user: UserDto | null;
  authLoading: boolean;
  isAuthenticated: boolean;
  setSession: (user: UserDto, accessToken: string, refreshToken: string) => void;
  refreshUser: () => Promise<void>;
  logout: () => Promise<void>;
  toggleWishlistLocal: (productId: string) => void;

  cartItems: CartItemState[];
  cartCount: number;
  cartSubtotal: number;
  appliedCoupon: AppliedCouponState | null;
  setAppliedCoupon: (coupon: AppliedCouponState | null) => void;
  addToCart: (product: ProductDto | CartItemState) => void;
  decrementFromCart: (productId: string, variantId?: string | null) => void;
  removeFromCart: (productId: string, variantId?: string | null) => void;
  clearCart: () => void;
  totals: {
    subtotal: number;
    discount: number;
    deliveryCharge: number;
    taxAmount: number;
    total: number;
  };

  selectedLocation: LocationState | null;
  setSelectedLocation: (loc: LocationState | null) => void;

  socket: Socket | null;
}

const StoreContext = createContext<StoreContextValue | null>(null);

const CART_STORAGE_KEY = 'swiftoo_cart_v2';
const COUPON_STORAGE_KEY = 'swiftoo_coupon_v2';
const LOCATION_STORAGE_KEY = 'swiftoo_location_v2';

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const {
    user,
    authLoading,
    isAuthenticated,
    setUser,
    setSession,
    refreshUser: authRefreshUser,
    logout: authLogout,
    socket,
  } = useAuth();

  const [cartItems, setCartItems] = useState<CartItemState[]>([]);
  const [appliedCoupon, setAppliedCouponState] = useState<AppliedCouponState | null>(null);
  const [selectedLocation, setSelectedLocationState] = useState<LocationState | null>(null);

  useEffect(() => {
    try {
      const savedCart = window.localStorage.getItem(CART_STORAGE_KEY);
      if (savedCart) setCartItems(JSON.parse(savedCart) as CartItemState[]);
      const savedCoupon = window.localStorage.getItem(COUPON_STORAGE_KEY);
      if (savedCoupon) setAppliedCouponState(JSON.parse(savedCoupon) as AppliedCouponState);
      const savedLoc = window.localStorage.getItem(LOCATION_STORAGE_KEY);
      if (savedLoc) setSelectedLocationState(JSON.parse(savedLoc) as LocationState);
    } catch {
      // Ignore corrupt localStorage
    }
  }, []);

  const refreshUser = useCallback(async () => {
    await authRefreshUser();
  }, [authRefreshUser]);

  const toggleWishlistLocal = useCallback(
    (productId: string) => {
      setUser((prev) => {
        if (!prev) return prev;
        const current = prev.wishlistProductIds ?? [];
        const exists = current.includes(productId);
        return {
          ...prev,
          wishlistProductIds: exists
            ? current.filter((id) => id !== productId)
            : [...current, productId],
        };
      });
    },
    [setUser],
  );

  const persistCart = useCallback((items: CartItemState[]) => {
    setCartItems(items);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
    }
  }, []);

  const setAppliedCoupon = useCallback((coupon: AppliedCouponState | null) => {
    setAppliedCouponState(coupon);
    if (typeof window !== 'undefined') {
      if (coupon) window.localStorage.setItem(COUPON_STORAGE_KEY, JSON.stringify(coupon));
      else window.localStorage.removeItem(COUPON_STORAGE_KEY);
    }
  }, []);

  const setSelectedLocation = useCallback((loc: LocationState | null) => {
    setSelectedLocationState(loc);
    if (typeof window !== 'undefined') {
      if (loc) window.localStorage.setItem(LOCATION_STORAGE_KEY, JSON.stringify(loc));
      else window.localStorage.removeItem(LOCATION_STORAGE_KEY);
    }
  }, []);

  const logout = useCallback(async () => {
    // Clear account-specific saved address selection so it never leaks to another customer on the same device
    if (selectedLocation?.locationSource === 'SAVED') {
      setSelectedLocation(null);
    }
    await authLogout();
  }, [authLogout, selectedLocation?.locationSource, setSelectedLocation]);

  const addToCart = useCallback(
    (product: ProductDto | CartItemState) => {
      const isCartItem = 'productId' in product;
      const productId = isCartItem ? product.productId : product.id;
      const defaultVar =
        !isCartItem && product.variants && product.variants.length > 0
          ? (product.variants.find((v) => v.isDefault && v.isAvailable) ??
            product.variants.find((v) => v.isAvailable) ??
            product.variants[0])
          : null;
      const variantId = isCartItem ? (product.variantId ?? null) : (defaultVar?.id ?? null);
      const lineKey = getCartLineKey(productId, variantId);

      const existing = cartItems.find((i) => getCartLineKey(i.productId, i.variantId) === lineKey);
      if (existing) {
        const next = cartItems.map((i) =>
          getCartLineKey(i.productId, i.variantId) === lineKey
            ? { ...i, quantity: Math.min(i.stock > 0 ? i.stock : 99, i.quantity + 1) }
            : i,
        );
        persistCart(next);
        return;
      }
      const nextItem: CartItemState = isCartItem
        ? { ...product, variantId, quantity: 1 }
        : {
            productId: product.id,
            variantId,
            variantLabel: defaultVar
              ? `${defaultVar.packSize}${defaultVar.unit ? ` ${defaultVar.unit}` : ''}`.trim()
              : (product.packSize ?? ([product.weight, product.unit].filter(Boolean).join(' ').trim() || null)),
            name: product.name,
            price: defaultVar ? defaultVar.price : product.price,
            mrp: defaultVar ? defaultVar.mrp : product.mrp,
            pricePaise: defaultVar ? defaultVar.pricePaise : product.pricePaise,
            image: defaultVar?.image ?? product.images[0] ?? null,
            weight: defaultVar ? defaultVar.packSize : (product.weight ?? null),
            unit: defaultVar ? (defaultVar.unit ?? null) : (product.unit ?? null),
            stock: defaultVar ? defaultVar.stock : product.stock,
            quantity: 1,
          };
      persistCart([...cartItems, nextItem]);
    },
    [cartItems, persistCart],
  );

  const decrementFromCart = useCallback(
    (productId: string, variantId?: string | null) => {
      const targetKey = getCartLineKey(productId, variantId);
      const existing =
        cartItems.find((i) => getCartLineKey(i.productId, i.variantId) === targetKey) ??
        (variantId === undefined ? cartItems.find((i) => i.productId === productId) : undefined);
      if (!existing) return;
      const matchKey = getCartLineKey(existing.productId, existing.variantId);
      if (existing.quantity <= 1) {
        persistCart(cartItems.filter((i) => getCartLineKey(i.productId, i.variantId) !== matchKey));
      } else {
        persistCart(
          cartItems.map((i) =>
            getCartLineKey(i.productId, i.variantId) === matchKey
              ? { ...i, quantity: i.quantity - 1 }
              : i,
          ),
        );
      }
    },
    [cartItems, persistCart],
  );

  const removeFromCart = useCallback(
    (productId: string, variantId?: string | null) => {
      const targetKey = getCartLineKey(productId, variantId);
      const hasExact = cartItems.some((i) => getCartLineKey(i.productId, i.variantId) === targetKey);
      if (hasExact) {
        persistCart(cartItems.filter((i) => getCartLineKey(i.productId, i.variantId) !== targetKey));
      } else if (variantId === undefined) {
        persistCart(cartItems.filter((i) => i.productId !== productId));
      }
    },
    [cartItems, persistCart],
  );

  const clearCart = useCallback(() => {
    persistCart([]);
    setAppliedCoupon(null);
  }, [persistCart, setAppliedCoupon]);

  const cartCount = useMemo(
    () => cartItems.reduce((sum, i) => sum + i.quantity, 0),
    [cartItems],
  );

  const cartSubtotalPaise = useMemo(
    () => cartItems.reduce((sum, i) => sum + i.pricePaise * i.quantity, 0),
    [cartItems],
  );

  const totals = useMemo(() => {
    const t = calculateOrderTotalsPaise(cartSubtotalPaise, appliedCoupon?.discountPaise ?? 0);
    return {
      subtotal: t.subtotalPaise / 100,
      discount: t.discountPaise / 100,
      deliveryCharge: t.deliveryChargePaise / 100,
      taxAmount: t.taxPaise / 100,
      total: t.totalPaise / 100,
    };
  }, [cartSubtotalPaise, appliedCoupon]);

  return (
    <StoreContext.Provider
      value={{
        user,
        authLoading,
        isAuthenticated,
        setSession,
        refreshUser,
        logout,
        toggleWishlistLocal,
        cartItems,
        cartCount,
        cartSubtotal: cartSubtotalPaise / 100,
        appliedCoupon,
        setAppliedCoupon,
        addToCart,
        decrementFromCart,
        removeFromCart,
        clearCart,
        totals,
        selectedLocation,
        setSelectedLocation,
        socket,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
