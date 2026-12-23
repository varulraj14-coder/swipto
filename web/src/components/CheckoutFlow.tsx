'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Banknote,
  Bike,
  CheckCircle2,
  CreditCard,
  MapPin,
  Plus,
  ShoppingBag,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { PAYMENT_METHODS, formatInrFromPaise } from '@/shared/constants';
import type {
  CheckoutQuoteDto,
  CheckoutSessionDto,
  DeliveryInstructionOptionDto,
  DeliverySettingsDto,
  OrderDto,
  UserDto,
} from '@/shared/types';
import { customerApi, getProductImageUrl, RAZORPAY_KEY_ID } from '@/lib/api';
import { useStore, getCartLineKey } from '@/providers/StoreProvider';
import { AddressDrawer, formatFullAddress } from '@/components/checkout/AddressDrawer';

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

function formatArrivalTime(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  });
}

export function CheckoutFlow({ payment = false }: { payment?: boolean }) {
  const completed = useRef(false);
  const hydratedRef = useRef(false);
  const router = useRouter();
  const {
    user,
    isAuthenticated,
    authLoading,
    cartItems,
    appliedCoupon,
    refreshUser,
    clearCart,
  } = useStore();

  const [settings, setSettings] = useState<DeliverySettingsDto | null>(null);
  const [selectedAddressId, setSelectedAddressId] = useState<string>('');
  const [selectedInstructions, setSelectedInstructions] = useState<string[]>([]);
  const [deliveryNote, setDeliveryNote] = useState<string>('');
  const [quote, setQuote] = useState<CheckoutQuoteDto | null>(null);
  const [quoteLoading, setQuoteLoading] = useState<boolean>(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState<boolean>(false);
  const [paymentMethod, setPaymentMethod] = useState<'COD' | 'ONLINE'>('COD');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [processingOnline, setProcessingOnline] = useState<boolean>(false);

  const itemsPayload = useMemo(
    () =>
      cartItems.map((i) => ({
        productId: i.productId,
        ...(i.variantId ? { variantId: i.variantId } : {}),
        quantity: i.quantity,
      })),
    [cartItems],
  );

  // Auth & empty cart guards
  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      router.replace(payment ? '/login?redirect=/payment' : '/login?redirect=/checkout');
    }
  }, [authLoading, isAuthenticated, payment, router]);

  useEffect(() => {
    if (!completed.current && !authLoading && cartItems.length === 0) {
      router.replace('/cart');
    }
  }, [authLoading, cartItems.length, router]);

  // Hydrate delivery settings + persisted backend CheckoutSession
  useEffect(() => {
    if (authLoading || !isAuthenticated || hydratedRef.current) return;
    hydratedRef.current = true;

    Promise.all([
      customerApi.get<{ success: true; settings: DeliverySettingsDto }>('/checkout/settings'),
      customerApi.get<{ success: true; session: CheckoutSessionDto }>('/checkout/session'),
    ])
      .then(([setRes, sessRes]) => {
        setSettings(setRes.settings);
        const sess = sessRes.session;
        if (sess.deliveryInstructions?.length) {
          setSelectedInstructions(sess.deliveryInstructions);
        }
        if (sess.deliveryNote) {
          setDeliveryNote(sess.deliveryNote);
        }
        const addrs = user?.addresses ?? [];
        const fromSess =
          sess.addressId && addrs.some((a) => a.id === sess.addressId) ? sess.addressId : '';
        const defaultAddr = addrs.find((a) => a.isDefault)?.id ?? addrs[0]?.id ?? '';
        setSelectedAddressId(fromSess || defaultAddr);
      })
      .catch(() => {
        const addrs = user?.addresses ?? [];
        const defaultAddr = addrs.find((a) => a.isDefault)?.id ?? addrs[0]?.id ?? '';
        setSelectedAddressId(defaultAddr);
      });
  }, [authLoading, isAuthenticated, user?.addresses]);

  // Keep selectedAddressId valid if addresses arrive after hydration
  useEffect(() => {
    const addrs = user?.addresses ?? [];
    if (addrs.length > 0 && (!selectedAddressId || !addrs.some((a) => a.id === selectedAddressId))) {
      setSelectedAddressId(addrs.find((a) => a.isDefault)?.id ?? addrs[0].id);
    }
  }, [user?.addresses, selectedAddressId]);

  // Server-authoritative quote refresh whenever items, address, or coupon change
  const refreshQuote = useCallback(async () => {
    if (!isAuthenticated || itemsPayload.length === 0) return;
    setQuoteLoading(true);
    setQuoteError(null);
    try {
      const res = await customerApi.post<{ success: true; quote: CheckoutQuoteDto }>(
        '/checkout/quote',
        {
          items: itemsPayload,
          addressId: selectedAddressId || null,
          couponCode: appliedCoupon?.code || null,
        },
      );
      setQuote(res.quote);
    } catch (err) {
      setQuoteError((err as Error).message || 'Unable to verify checkout pricing.');
    } finally {
      setQuoteLoading(false);
    }
  }, [isAuthenticated, itemsPayload, selectedAddressId, appliedCoupon?.code]);

  useEffect(() => {
    void refreshQuote();
  }, [refreshQuote]);

  // Persist draft checkout session on user changes (debounced for note)
  const persistSession = useCallback(
    async (next: {
      addressId?: string | null;
      deliveryInstructions?: string[];
      deliveryNote?: string;
    }) => {
      if (!isAuthenticated) return;
      try {
        await customerApi.put('/checkout/session', {
          ...(next.addressId !== undefined ? { addressId: next.addressId || null } : {}),
          ...(next.deliveryInstructions !== undefined
            ? { deliveryInstructions: next.deliveryInstructions }
            : {}),
          ...(next.deliveryNote !== undefined ? { deliveryNote: next.deliveryNote } : {}),
          couponCode: appliedCoupon?.code || null,
        });
      } catch {
        // Non-fatal draft save error; authoritative validation happens on continue/order
      }
    },
    [isAuthenticated, appliedCoupon?.code],
  );

  const noteTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const handleNoteChange = (val: string) => {
    setDeliveryNote(val);
    if (noteTimerRef.current) clearTimeout(noteTimerRef.current);
    noteTimerRef.current = setTimeout(() => {
      void persistSession({ deliveryNote: val });
    }, 450);
  };

  useEffect(() => {
    return () => {
      if (noteTimerRef.current) clearTimeout(noteTimerRef.current);
    };
  }, []);

  const enabledInstructions: DeliveryInstructionOptionDto[] = useMemo(
    () =>
      (settings?.instructionOptions ?? [])
        .filter((o) => o.enabled)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [settings?.instructionOptions],
  );

  const handleToggleInstruction = (option: DeliveryInstructionOptionDto) => {
    setSelectedInstructions((prev) => {
      const exists = prev.includes(option.label);
      let next: string[];
      if (exists) {
        next = prev.filter((l) => l !== option.label);
      } else {
        const conflictIds = new Set((option.conflictsWith ?? []).map((c) => c.toLowerCase()));
        next = prev.filter((label) => {
          const match = enabledInstructions.find((o) => o.label === label);
          if (!match) return true;
          const matchConflicts = new Set((match.conflictsWith ?? []).map((c) => c.toLowerCase()));
          if (
            conflictIds.has(match.id.toLowerCase()) ||
            conflictIds.has(match.label.toLowerCase()) ||
            matchConflicts.has(option.id.toLowerCase()) ||
            matchConflicts.has(option.label.toLowerCase())
          ) {
            return false;
          }
          return true;
        });
        next.push(option.label);
      }
      void persistSession({ deliveryInstructions: next });
      return next;
    });
  };

  const handleSelectAddress = (addrId: string) => {
    setSelectedAddressId(addrId);
    void persistSession({ addressId: addrId });
  };

  const handleAddressesUpdated = async (_updatedUser: UserDto, newlySelectedId?: string) => {
    await refreshUser();
    if (newlySelectedId) {
      setSelectedAddressId(newlySelectedId);
      void persistSession({ addressId: newlySelectedId });
    }
  };

  const handleContinueToPayment = async () => {
    if (!selectedAddressId) {
      setDrawerOpen(true);
      toast.error('Please select a delivery address');
      return;
    }
    if (quote && !quote.canProceed) {
      toast.error(quote.blockingReasons[0] || 'Please resolve checkout issues before continuing.');
      return;
    }

    setSubmitting(true);
    try {
      await customerApi.post('/checkout/continue', {
        items: itemsPayload,
        addressId: selectedAddressId,
        deliveryInstructions: selectedInstructions,
        deliveryNote: deliveryNote.trim() || null,
        couponCode: appliedCoupon?.code || null,
      });
      router.push('/payment');
    } catch (err) {
      toast.error((err as Error).message || 'Could not validate checkout');
      void refreshQuote();
    } finally {
      setSubmitting(false);
    }
  };

  const loadRazorpayScript = (): Promise<boolean> => {
    if (typeof window === 'undefined') return Promise.resolve(false);
    if (window.Razorpay) return Promise.resolve(true);
    return new Promise((resolve) => {
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });
  };

  const handlePlaceOrder = async () => {
    if (!selectedAddressId) {
      router.push('/checkout');
      toast.error('Please select a delivery address');
      return;
    }
    if (quote && !quote.canProceed) {
      toast.error(quote.blockingReasons[0] || 'Unable to place order with current selection.');
      return;
    }

    setSubmitting(true);
    const idempotencyKey =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `ord_${Date.now()}`;

    try {
      await customerApi.post('/cart/validate', { items: itemsPayload });

      if (paymentMethod === PAYMENT_METHODS.ONLINE) {
        const orderData = await customerApi.post<{
          id: string;
          amount: number;
          currency: string;
          keyId?: string;
        }>('/orders/create-payment', {
          items: itemsPayload,
          addressId: selectedAddressId,
          couponCode: appliedCoupon?.code,
        });

        const loaded = await loadRazorpayScript();
        if (!loaded || !window.Razorpay) {
          toast.error('Unable to load Razorpay checkout SDK');
          setSubmitting(false);
          return;
        }

        const rzp = new window.Razorpay({
          key: orderData.keyId || RAZORPAY_KEY_ID,
          amount: orderData.amount,
          currency: orderData.currency,
          name: 'Swipto',
          description: 'Swipto Grocery Order',
          order_id: orderData.id,
          prefill: {
            name: user?.name,
            email: user?.email,
            contact: user?.phone,
          },
          modal: { ondismiss: () => setProcessingOnline(false) },
          theme: { color: '#008749' },
          handler: async (response: Record<string, string>) => {
            try {
              const verified = await customerApi.post<{
                success: true;
                orderId: string;
              }>('/orders/verify-payment', {
                razorpayOrderId: response.razorpay_order_id,
                razorpayPaymentId: response.razorpay_payment_id,
                razorpaySignature: response.razorpay_signature,
                items: itemsPayload,
                addressId: selectedAddressId,
                couponCode: appliedCoupon?.code,
                deliveryInstructions: selectedInstructions,
                deliveryNote: deliveryNote.trim() || null,
                idempotencyKey,
              });
              completed.current = true;
              clearCart();
              router.replace(`/order-success/${verified.orderId}`);
            } catch {
              toast.error('Verification incomplete. Check My orders before paying again.');
              router.replace('/orders');
            }
          },
        });
        rzp.open();
        setProcessingOnline(true);
        setSubmitting(false);
        return;
      }

      const res = await customerApi.post<{ success: true; order: OrderDto }>('/orders', {
        items: itemsPayload,
        addressId: selectedAddressId,
        paymentMethod: PAYMENT_METHODS.COD,
        couponCode: appliedCoupon?.code,
        deliveryInstructions: selectedInstructions,
        deliveryNote: deliveryNote.trim() || null,
        idempotencyKey,
      });

      completed.current = true;
      clearCart();
      router.replace(`/order-success/${res.order.id}`);
    } catch (err) {
      toast.error((err as Error).message || 'Failed to place order');
    } finally {
      setSubmitting(false);
    }
  };

  const selectedAddress = user?.addresses?.find((a) => a.id === selectedAddressId) ?? null;
  const serviceability = quote?.serviceability ?? null;
  const isUnserviceable = serviceability !== null && !serviceability.serviceable;
  const ctaDisabled =
    submitting ||
    processingOnline ||
    quoteLoading ||
    !selectedAddress ||
    (quote !== null && !quote.canProceed) ||
    cartItems.length === 0;

  return (
    <>
      <main className="flex-1 max-w-[1320px] w-full mx-auto px-4 lg:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column — 8 cols */}
        <div className="lg:col-span-8 flex flex-col gap-4">
          {/* Section 1: Delivery Address */}
          <section className="bg-white border border-[#E8E8E8] rounded-[12px] p-5 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <h1 className="text-[16px] leading-[22px] font-semibold text-[#161616] flex items-center gap-2">
                <MapPin size={19} className="text-[#008749]" aria-hidden="true" />
                <span>Delivery Address</span>
              </h1>
              <button
                type="button"
                onClick={() => (payment ? router.push('/checkout') : setDrawerOpen(true))}
                className="text-[14px] font-semibold text-[#008749] hover:underline cursor-pointer"
              >
                {selectedAddress ? 'Change' : 'Add Address'}
              </button>
            </div>

            {selectedAddress ? (
              <div
                className={`p-4 rounded-[12px] border flex items-start justify-between gap-4 ${
                  isUnserviceable
                    ? 'bg-[#FEF2F2] border-[#DC2626]'
                    : 'bg-[#EFFAF3] border-[#008749]'
                }`}
              >
                <div className="min-w-0">
                  <span
                    className={`inline-block px-2 py-0.5 rounded-[6px] text-[12px] font-bold mb-1 ${
                      isUnserviceable
                        ? 'bg-[#DC2626] text-white'
                        : 'bg-[#008749] text-white'
                    }`}
                  >
                    {selectedAddress.label}
                  </span>
                  <p className="text-[14px] font-semibold text-[#161616]">
                    {selectedAddress.recipientName || user?.name || 'Customer'}
                    {selectedAddress.phone || user?.phone
                      ? ` • ${selectedAddress.phone || user?.phone}`
                      : ''}
                  </p>
                  <p className="text-[14px] text-[#525252] mt-0.5 leading-relaxed">
                    {formatFullAddress(selectedAddress)}
                  </p>
                </div>
                {isUnserviceable ? (
                  <AlertTriangle
                    size={22}
                    className="text-[#DC2626] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                ) : (
                  <CheckCircle2
                    size={22}
                    className="text-[#008749] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                className="p-5 rounded-[12px] border border-dashed border-[#008749] bg-[#EFFAF3]/50 hover:bg-[#EFFAF3] text-[#006B39] flex items-center justify-center gap-2 text-sm font-semibold cursor-pointer"
              >
                <Plus size={18} />
                Add New Address
              </button>
            )}

            {isUnserviceable && serviceability?.reason && (
              <div
                role="alert"
                className="px-3.5 py-2.5 rounded-[10px] bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] text-xs font-semibold flex items-start gap-2"
              >
                <AlertTriangle size={15} className="shrink-0 mt-0.5" />
                <span>{serviceability.reason}</span>
              </div>
            )}
          </section>

          {/* Section 2: Delivery Time */}
          {serviceability && serviceability.serviceable && (
            <section className="bg-white border border-[#E8E8E8] rounded-[12px] p-5 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-11 h-11 rounded-full bg-[#EFFAF3] text-[#006B39] flex items-center justify-center shrink-0">
                  <Bike size={22} aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-[16px] leading-[22px] font-semibold text-[#161616]">
                    Delivery in {serviceability.estimatedMinutes} minutes
                  </h2>
                  <p className="text-[12px] leading-[16px] text-[#737373] mt-0.5">
                    Expected arrival by {formatArrivalTime(serviceability.estimatedArrivalAt)}
                    {serviceability.zoneName ? ` • ${serviceability.zoneName}` : ''}
                    {serviceability.storeName ? ` • ${serviceability.storeName}` : ''}
                  </p>
                </div>
              </div>
              {serviceability.expressAvailable && (
                <span className="px-2.5 py-1 rounded-full bg-[#FFD600] text-[#161616] text-[12px] font-bold tracking-[0.2px] shrink-0">
                  {serviceability.expressLabel || 'EXPRESS'}
                </span>
              )}
            </section>
          )}

          {payment ? (
            /* Payment Method Selector on /payment */
            <section className="bg-white border border-[#E8E8E8] rounded-[12px] p-5 flex flex-col gap-3">
              <h2 className="text-[16px] leading-[22px] font-semibold text-[#161616]">
                Payment Method
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setPaymentMethod('COD')}
                  className={`p-4 rounded-[12px] border flex items-center gap-3 text-left cursor-pointer transition-colors ${
                    paymentMethod === 'COD'
                      ? 'border-[#008749] bg-[#EFFAF3]'
                      : 'border-[#E8E8E8] bg-white hover:border-[#008749]/50'
                  }`}
                >
                  <Banknote size={22} className="text-[#008749] shrink-0" />
                  <div>
                    <p className="font-semibold text-[14px] text-[#161616]">Cash on Delivery</p>
                    <p className="text-[12px] text-[#737373]">Pay when your order arrives</p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setPaymentMethod('ONLINE')}
                  className={`p-4 rounded-[12px] border flex items-center gap-3 text-left cursor-pointer transition-colors ${
                    paymentMethod === 'ONLINE'
                      ? 'border-[#008749] bg-[#EFFAF3]'
                      : 'border-[#E8E8E8] bg-white hover:border-[#008749]/50'
                  }`}
                >
                  <CreditCard size={22} className="text-[#008749] shrink-0" />
                  <div>
                    <p className="font-semibold text-[14px] text-[#161616]">
                      Pay Online (Razorpay)
                    </p>
                    <p className="text-[12px] text-[#737373]">UPI, Cards &amp; Netbanking</p>
                  </div>
                </button>
              </div>
              {(selectedInstructions.length > 0 || deliveryNote.trim()) && (
                <div className="pt-2 border-t border-[#E8E8E8] text-xs text-[#525252]">
                  <span className="font-semibold text-[#161616]">Delivery Instructions: </span>
                  {[...selectedInstructions, deliveryNote.trim()].filter(Boolean).join(' · ')}
                  <Link href="/checkout" className="ml-2 text-[#008749] font-semibold hover:underline">
                    Edit
                  </Link>
                </div>
              )}
            </section>
          ) : (
            /* Section 3: Delivery Instructions on /checkout */
            (enabledInstructions.length > 0 || settings?.customNoteEnabled !== false) && (
              <section className="bg-white border border-[#E8E8E8] rounded-[12px] p-5 flex flex-col gap-3">
                <h2 className="text-[16px] leading-[22px] font-semibold text-[#161616]">
                  Delivery Instructions
                </h2>
                {enabledInstructions.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {enabledInstructions.map((opt) => {
                      const active = selectedInstructions.includes(opt.label);
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleToggleInstruction(opt)}
                          aria-pressed={active}
                          className={`px-3.5 py-2 rounded-[10px] border text-[12px] leading-[16px] cursor-pointer transition-colors ${
                            active
                              ? 'border-[#008749] bg-[#EFFAF3] text-[#006B39] font-semibold'
                              : 'border-[#E8E8E8] bg-white text-[#525252] hover:border-[#008749]/50'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                )}
                {settings?.customNoteEnabled !== false && (
                  <input
                    type="text"
                    maxLength={300}
                    value={deliveryNote}
                    onChange={(e) => handleNoteChange(e.target.value)}
                    placeholder={
                      settings?.customNotePlaceholder || 'Add custom delivery note (optional)'
                    }
                    className="px-3.5 py-2 bg-[#F7F8FA] border border-[#E8E8E8] rounded-[10px] text-[14px] text-[#161616] placeholder:text-[#737373] focus:outline-none focus:border-[#008749]"
                  />
                )}
              </section>
            )
          )}

          {/* Section 4: Review Items */}
          <section className="bg-white border border-[#E8E8E8] rounded-[12px] p-5 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[16px] leading-[22px] font-semibold text-[#161616] flex items-center gap-2">
                <ShoppingBag size={18} className="text-[#008749]" aria-hidden="true" />
                <span>Review Items</span>
              </h2>
              <Link
                href="/cart"
                className="text-[14px] font-semibold text-[#008749] hover:underline"
              >
                Edit Cart
              </Link>
            </div>

            <div className="divide-y divide-[#E8E8E8]">
              {(quote?.items ??
                cartItems.map((i) => ({
                  productId: i.productId,
                  variantId: i.variantId ?? null,
                  variantLabel: i.variantLabel ?? i.weight ?? null,
                  productName: i.name,
                  productImage: i.image ?? null,
                  quantity: i.quantity,
                  unitPricePaise: i.pricePaise,
                  mrpPaise: i.mrp ? Math.round(i.mrp * 100) : i.pricePaise,
                  lineTotalPaise: i.pricePaise * i.quantity,
                  lineMrpTotalPaise: (i.mrp ? Math.round(i.mrp * 100) : i.pricePaise) * i.quantity,
                  availableStock: i.stock,
                  isAvailable: true,
                  issue: null,
                }))
              ).map((item) => (
                <div
                  key={getCartLineKey(item.productId, item.variantId)}
                  className="py-3 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={getProductImageUrl(item.productImage)}
                      alt={item.productName}
                      className="w-12 h-12 rounded-[6px] object-contain bg-[#F7F8FA] p-0.5 border border-[#E8E8E8] shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-[14px] font-semibold text-[#161616] truncate">
                        {item.productName}
                      </p>
                      <p className="text-[12px] text-[#737373]">
                        {item.variantLabel ? `${item.variantLabel} × ${item.quantity}` : `Qty ${item.quantity}`}
                      </p>
                      {!item.isAvailable && item.issue && (
                        <p className="text-[11px] font-semibold text-[#DC2626] mt-0.5">
                          {item.issue}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="text-right shrink-0 tabular-nums">
                    <span className="text-[14px] font-semibold text-[#161616] block">
                      {formatInrFromPaise(item.lineTotalPaise)}
                    </span>
                    {item.lineMrpTotalPaise > item.lineTotalPaise && (
                      <span className="text-[11px] text-[#737373] line-through">
                        {formatInrFromPaise(item.lineMrpTotalPaise)}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Right Column — 4 cols Sticky Order Summary */}
        <aside className="lg:col-span-4 bg-white border border-[#E8E8E8] rounded-[12px] p-5 flex flex-col gap-4 lg:sticky lg:top-24">
          <h2 className="text-[16px] leading-[22px] font-semibold text-[#161616]">
            Order Summary
          </h2>

          {quoteLoading && !quote ? (
            <div className="py-6 text-center text-xs text-[#737373]">Calculating bill…</div>
          ) : quoteError ? (
            <div className="p-3 rounded-[10px] bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] text-xs font-semibold">
              {quoteError}
            </div>
          ) : quote ? (
            <div className="flex flex-col gap-2 text-[14px] leading-[20px] text-[#525252]">
              <div className="flex justify-between">
                <span>Item Total</span>
                <span className="tabular-nums text-[#161616]">
                  {formatInrFromPaise(quote.itemTotalPaise)}
                </span>
              </div>

              {quote.productDiscountPaise > 0 && (
                <div className="flex justify-between text-[#008749] font-medium">
                  <span>Product Discount</span>
                  <span className="tabular-nums">
                    -{formatInrFromPaise(quote.productDiscountPaise)}
                  </span>
                </div>
              )}

              {quote.couponDiscountPaise > 0 && (
                <div className="flex justify-between text-[#008749] font-semibold">
                  <span>Coupon ({quote.couponCode})</span>
                  <span className="tabular-nums">
                    -{formatInrFromPaise(quote.couponDiscountPaise)}
                  </span>
                </div>
              )}

              {quote.couponError && (
                <p className="text-[11px] text-[#DC2626] font-medium">{quote.couponError}</p>
              )}

              <div className="flex justify-between">
                <span>Delivery Fee</span>
                {quote.deliveryFeePaise === 0 ? (
                  <span className="text-[#008749] font-semibold">FREE</span>
                ) : (
                  <span className="tabular-nums text-[#161616]">
                    {formatInrFromPaise(quote.deliveryFeePaise)}
                  </span>
                )}
              </div>

              {quote.distanceFeePaise > 0 && (
                <div className="flex justify-between">
                  <span>Distance Charge</span>
                  <span className="tabular-nums text-[#161616]">
                    {formatInrFromPaise(quote.distanceFeePaise)}
                  </span>
                </div>
              )}

              {quote.handlingFeePaise > 0 && (
                <div className="flex justify-between">
                  <span>Handling Fee</span>
                  <span className="tabular-nums text-[#161616]">
                    {formatInrFromPaise(quote.handlingFeePaise)}
                  </span>
                </div>
              )}

              {quote.platformFeePaise > 0 && (
                <div className="flex justify-between">
                  <span>Platform Fee</span>
                  <span className="tabular-nums text-[#161616]">
                    {formatInrFromPaise(quote.platformFeePaise)}
                  </span>
                </div>
              )}

              {quote.taxPaise > 0 && (
                <div className="flex justify-between">
                  <span>Taxes ({quote.taxRatePercent}%)</span>
                  <span className="tabular-nums text-[#161616]">
                    {formatInrFromPaise(quote.taxPaise)}
                  </span>
                </div>
              )}

              <div className="flex justify-between pt-3 mt-1 border-t border-[#E8E8E8] text-[16px] font-semibold text-[#161616]">
                <span>Grand Total</span>
                <span className="tabular-nums">{formatInrFromPaise(quote.grandTotalPaise)}</span>
              </div>

              {quote.totalSavingsPaise > 0 && (
                <div className="mt-1 px-3 py-2 rounded-[10px] bg-[#EFFAF3] border border-[#CFEBD9] text-[#006B39] text-xs font-semibold text-center">
                  You save {formatInrFromPaise(quote.totalSavingsPaise)} on this order
                </div>
              )}

              {quote.blockingReasons.length > 0 && (
                <div className="mt-1 p-3 rounded-[10px] bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] text-xs font-semibold">
                  {quote.blockingReasons[0]}
                </div>
              )}
            </div>
          ) : null}

          <button
            type="button"
            disabled={ctaDisabled}
            onClick={() => (payment ? void handlePlaceOrder() : void handleContinueToPayment())}
            className="w-full py-3 bg-[#008749] hover:bg-[#006B39] disabled:bg-[#9CA3AF] disabled:cursor-not-allowed text-white rounded-[10px] text-[14px] font-semibold text-center cursor-pointer transition-colors"
          >
            {!payment
              ? submitting
                ? 'Validating…'
                : 'Continue to Payment →'
              : processingOnline
                ? 'Awaiting payment…'
                : submitting
                  ? 'Placing order…'
                  : `${paymentMethod === 'COD' ? 'Place Order' : 'Pay'} · ${
                      quote ? formatInrFromPaise(quote.grandTotalPaise) : '…'
                    }`}
          </button>

          {payment && (
            <Link
              href="/checkout"
              className="text-center text-xs font-semibold text-[#008749] hover:underline"
            >
              ← Back to Checkout
            </Link>
          )}
        </aside>
      </main>

      <AddressDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        addresses={user?.addresses ?? []}
        selectedAddressId={selectedAddressId}
        defaultName={user?.name ?? ''}
        defaultPhone={user?.phone ?? ''}
        onSelect={handleSelectAddress}
        onUpdated={handleAddressesUpdated}
      />
    </>
  );
}
