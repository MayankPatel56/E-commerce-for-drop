"use client";

import React, { useState, useEffect, useMemo, useCallback, useRef, useSyncExternalStore } from "react";
import {
  ArrowLeft,
  Loader2,
  ShieldCheck,
  Package,
  MapPin,
  AlertCircle,
  Truck,
  CreditCard,
  CheckCircle,
  ChevronRight,
  User,
  Phone,
  Mail,
  Home,
  Building2,
  MapPinIcon,
  IndianRupee,
  ShoppingBag,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Separator } from "@/components/ui/separator";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

import { getCartLineTotal, useCart } from "@/context/cart-context";
import Image from "next/image";
import { trackInitiateCheckout } from "@/lib/tracking";

// ─── Types ──────────────────────────────────────────────────────────────────

interface CheckoutPageProps {
  onOrderSuccess: (orderNumber: string, orderDetails: { total: number; items: Array<{ variantId: number; productName: string; quantity: number; price: number; } > }) => void;
  onNavigate: (view: string, data?: Record<string, unknown>) => void;
}

interface FormData {
  name: string;
  phone: string;
  street: string;
  city: string;
  state: string;
  pincode: string;
  email: string;
  consent: boolean;
}

interface FieldErrors {
  name?: string;
  phone?: string;
  street?: string;
  city?: string;
  state?: string;
  pincode?: string;
  email?: string;
}

interface CodSettings {
  cod_min: number;
  cod_max: number;
}

interface PendingOrderAttempt {
  key: string;
  fingerprint: string;
  expectedTotalMinor: number;
  state: "uncertain" | "retryable";
}

interface CheckoutCoordinationMessage {
  type:
    | "claim"
    | "busy"
    | "submission-started"
    | "submission-finished"
    | "pending-changed"
    | "order-completed";
  ownerId: string;
  claimantId?: string;
  orderNumber?: string;
}

// ─── Helpers ────────────────────────────────────────────────────────────────

const PENDING_ORDER_STORAGE_KEY = "indicore_pending_order_v1";
const CHECKOUT_CHANNEL_NAME = "indicore-checkout-coordination-v1";
const CHECKOUT_LOCK_NAME = "indicore-order-submission-v1";
const UUID_V4_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function formatPrice(price: number): string {
  return `₹${price.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function createIdempotencyKey(): string {
  if (typeof crypto === "undefined" || typeof crypto.getRandomValues !== "function") {
    throw new Error("Secure random generation is unavailable in this browser.");
  }
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

async function fingerprintOrderRequest(value: unknown): Promise<string> {
  if (typeof crypto === "undefined" || !crypto.subtle) {
    throw new Error("Secure checkout retry protection is unavailable in this browser.");
  }
  const encoded = new TextEncoder().encode(JSON.stringify(value));
  const digest = await crypto.subtle.digest("SHA-256", encoded);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function parsePendingOrderAttempt(stored: string | null): PendingOrderAttempt | null {
  if (!stored) return null;

  let value: unknown;
  try {
    value = JSON.parse(stored);
  } catch {
    return null;
  }

  if (
    typeof value === "object" &&
    value !== null &&
    "key" in value &&
    typeof value.key === "string" &&
    UUID_V4_REGEX.test(value.key) &&
    "fingerprint" in value &&
    typeof value.fingerprint === "string" &&
    /^[0-9a-f]{64}$/i.test(value.fingerprint) &&
    "expectedTotalMinor" in value &&
    typeof value.expectedTotalMinor === "number" &&
    Number.isSafeInteger(value.expectedTotalMinor) &&
    value.expectedTotalMinor >= 0 &&
    "state" in value &&
    (value.state === "uncertain" || value.state === "retryable")
  ) {
    return {
      key: value.key,
      fingerprint: value.fingerprint,
      expectedTotalMinor: value.expectedTotalMinor,
      state: value.state,
    };
  }

  return null;
}

// Keep the external-store snapshot primitive and stable across renders.
const PENDING_ORDER_CHANGED_EVENT = "indicore-pending-order-changed";

function getPendingOrderSnapshot(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(PENDING_ORDER_STORAGE_KEY);
  } catch {
    return null;
  }
}

function getPendingOrderServerSnapshot(): null {
  return null;
}

function subscribePendingOrder(onChange: () => void): () => void {
  function handleStorage(event: StorageEvent) {
    if (event.key === PENDING_ORDER_STORAGE_KEY || event.key === null) {
      onChange();
    }
  }
  window.addEventListener("storage", handleStorage);
  window.addEventListener(PENDING_ORDER_CHANGED_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(PENDING_ORDER_CHANGED_EVENT, onChange);
  };
}

function notifyPendingOrderChanged(): void {
  window.dispatchEvent(new Event(PENDING_ORDER_CHANGED_EVENT));
}

// Submission reads remain strict: storage access failures must stop checkout.
function readPendingOrderAttempt(): PendingOrderAttempt | null {
  return parsePendingOrderAttempt(window.localStorage.getItem(PENDING_ORDER_STORAGE_KEY));
}

function savePendingOrderAttempt(attempt: PendingOrderAttempt): void {
  localStorage.setItem(PENDING_ORDER_STORAGE_KEY, JSON.stringify(attempt));
  notifyPendingOrderChanged();
}

function clearPendingOrderAttempt(expectedKey: string): boolean {
  const current = readPendingOrderAttempt();
  if (!current || current.key !== expectedKey) return false;
  localStorage.removeItem(PENDING_ORDER_STORAGE_KEY);
  notifyPendingOrderChanged();
  return true;
}

const PHONE_REGEX = /^[0-9]{10}$/;
const PINCODE_REGEX = /^[0-9]{6}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validateField(name: keyof FieldErrors, value: string): string | undefined {
  switch (name) {
    case "name":
      if (!value.trim()) return "Full name is required";
      if (value.trim().length < 2) return "Name must be at least 2 characters";
      return undefined;
    case "phone":
      if (!value.trim()) return "Phone number is required";
      if (!PHONE_REGEX.test(value.trim()))
        return "Enter a valid 10-digit phone number";
      return undefined;
    case "street":
      if (!value.trim()) return "Street address is required";
      return undefined;
    case "city":
      if (!value.trim()) return "City is required";
      return undefined;
    case "state":
      if (!value.trim()) return "State is required";
      return undefined;
    case "pincode":
      if (!value.trim()) return "Pincode is required";
      if (!PINCODE_REGEX.test(value.trim()))
        return "Pincode must be a 6-digit number";
      return undefined;
    case "email":
      if (!value.trim()) return "Email is required";
      if (!EMAIL_REGEX.test(value.trim())) return "Enter a valid email address";
      return undefined;
    default:
      return undefined;
  }
}

function validateForm(formData: FormData): FieldErrors {
  const errors: FieldErrors = {};
  const fields: (keyof FieldErrors)[] = [
    "name",
    "phone",
    "street",
    "city",
    "state",
    "pincode",
    "email",
  ];
  for (const field of fields) {
    const error = validateField(field, formData[field]);
    if (error) errors[field] = error;
  }
  return errors;
}

// ─── Component ──────────────────────────────────────────────────────────────

export function CheckoutPage({ onOrderSuccess, onNavigate }: CheckoutPageProps) {
  const { items, cartTotal, totalItems, removeQuantities, subtotal, bundleDiscount, applyServerPricing } = useCart();

  // COD settings state
  const [codSettings, setCodSettings] = useState<CodSettings | null>(null);
  const [codLoading, setCodLoading] = useState(true);
  const [codFetchError, setCodFetchError] = useState<string | null>(null);

  // Track InitiateCheckout when page loads
  useEffect(() => {
    if (items.length > 0) {
      const eventId = `${Date.now()}-${Math.random().toString(36).substring(2, 10)}`;
      trackInitiateCheckout({
        content_ids: items.map((item) => String(item.variantId)),
        content_type: "product",
        content_name: items.map((item) => item.productName).join(", "),
        value: cartTotal,
        currency: "INR",
        num_items: totalItems,
        event_id: eventId,
      });
    }
  }, [items, cartTotal, totalItems]);

  // Form state
  const [formData, setFormData] = useState<FormData>({
    name: "",
    phone: "",
    street: "",
    city: "",
    state: "",
    pincode: "",
    email: "",
    consent: false,
  });

  // Validation state
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [touched, setTouched] = useState<Record<string, boolean>>({});

  // Submission state
  const [submitting, setSubmitting] = useState(false);
  const submissionInFlightRef = useRef(false);
  const coordinatedSubmissionActiveRef = useRef(false);
  const tabIdRef = useRef(`checkout-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const checkoutChannelRef = useRef<BroadcastChannel | null>(null);
  const competingClaimIdsRef = useRef(new Set<string>());
  const activeTabTimersRef = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const pendingOrderSnapshot = useSyncExternalStore(
    subscribePendingOrder,
    getPendingOrderSnapshot,
    getPendingOrderServerSnapshot
  );
  const pendingAttempt = useMemo(
    () => parsePendingOrderAttempt(pendingOrderSnapshot),
    [pendingOrderSnapshot]
  );
  const [otherTabSubmitting, setOtherTabSubmitting] = useState(false);
  const [orderCompletedInAnotherTab, setOrderCompletedInAnotherTab] = useState<string | null>(null);
  const [coordinationWarning, setCoordinationWarning] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [priceUpdateNotice, setPriceUpdateNotice] = useState<string | null>(null);
  const [focusedField, setFocusedField] = useState<string | null>(null);

  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;

    const channel = new BroadcastChannel(CHECKOUT_CHANNEL_NAME);
    checkoutChannelRef.current = channel;

    function setRemoteSubmissionActive(ownerId: string, active: boolean) {
      const currentTimer = activeTabTimersRef.current.get(ownerId);
      if (currentTimer) clearTimeout(currentTimer);
      activeTabTimersRef.current.delete(ownerId);

      if (active) {
        const timer = setTimeout(() => {
          activeTabTimersRef.current.delete(ownerId);
          setOtherTabSubmitting(activeTabTimersRef.current.size > 0);
        }, 15000);
        activeTabTimersRef.current.set(ownerId, timer);
      }
      setOtherTabSubmitting(activeTabTimersRef.current.size > 0);
    }

    channel.onmessage = (event: MessageEvent<CheckoutCoordinationMessage>) => {
      const message = event.data;
      if (!message || message.ownerId === tabIdRef.current) return;

      if (message.type === "claim") {
        competingClaimIdsRef.current.add(message.ownerId);
        if (coordinatedSubmissionActiveRef.current) {
          channel.postMessage({
            type: "busy",
            ownerId: tabIdRef.current,
            claimantId: message.ownerId,
          } satisfies CheckoutCoordinationMessage);
        }
      } else if (message.type === "busy" && message.claimantId === tabIdRef.current) {
        competingClaimIdsRef.current.add(message.ownerId);
        setRemoteSubmissionActive(message.ownerId, true);
      } else if (message.type === "submission-started") {
        setRemoteSubmissionActive(message.ownerId, true);
      } else if (message.type === "submission-finished") {
        setRemoteSubmissionActive(message.ownerId, false);
      } else if (message.type === "pending-changed") {
        notifyPendingOrderChanged();
      } else if (message.type === "order-completed" && message.orderNumber) {
        setOrderCompletedInAnotherTab(message.orderNumber);
      }
    };

    return () => {
      for (const timer of activeTabTimersRef.current.values()) clearTimeout(timer);
      activeTabTimersRef.current.clear();
      channel.close();
      checkoutChannelRef.current = null;
    };
  }, []);

  // ─── Fetch COD Settings ─────────────────────────────────────────────────

  useEffect(() => {
    let cancelled = false;

    async function fetchCodSettings() {
      try {
        const res = await fetch("/api/checkout/settings");
        if (!res.ok) throw new Error("Failed to fetch settings");
        const data: CodSettings = await res.json();
        if (!cancelled) {
          setCodSettings(data);
          setCodLoading(false);
        }
      } catch {
        if (!cancelled) {
          setCodFetchError("Could not load checkout settings. Please refresh the page.");
          setCodLoading(false);
        }
      }
    }

    fetchCodSettings();
    return () => {
      cancelled = true;
    };
  }, []);

  // ─── COD Range Check ─────────────────────────────────────────────────────

  const codOutOfRange = useMemo(() => {
    if (!codSettings) return null;
    if (cartTotal < codSettings.cod_min) {
      return { type: "below" as const, min: codSettings.cod_min, max: codSettings.cod_max };
    }
    if (cartTotal > codSettings.cod_max) {
      return { type: "above" as const, min: codSettings.cod_min, max: codSettings.cod_max };
    }
    return null;
  }, [codSettings, cartTotal]);

  // ─── Form Handlers ──────────────────────────────────────────────────────

  const handleFieldChange = useCallback(
    (field: keyof FormData, value: string | boolean) => {
      setFormData((prev) => ({ ...prev, [field]: value }));

      if (touched[field]) {
        const error =
          typeof value === "string"
            ? validateField(field as keyof FieldErrors, value)
            : undefined;
        setFieldErrors((prev) => ({ ...prev, [field]: error }));
      }
    },
    [touched]
  );

  const handleBlur = useCallback(
    (field: keyof FieldErrors) => {
      setTouched((prev) => ({ ...prev, [field]: true }));
      const error = validateField(field, formData[field]);
      setFieldErrors((prev) => ({ ...prev, [field]: error }));
    },
    [formData]
  );

  const handleFocus = useCallback((field: string) => {
    setFocusedField(field);
  }, []);

  // ─── Form Validity ──────────────────────────────────────────────────────

  const isFormValid = useMemo(() => {
    const errors = validateForm(formData);
    return Object.keys(errors).length === 0;
  }, [formData]);

  const canSubmit = isFormValid && !submitting && !codLoading && items.length > 0;
  const isPlaceOrderDisabled =
    !canSubmit || submitting || Boolean(codFetchError) || Boolean(codOutOfRange);

  const persistPendingAttempt = useCallback((attempt: PendingOrderAttempt) => {
    savePendingOrderAttempt(attempt);
    checkoutChannelRef.current?.postMessage({
      type: "pending-changed",
      ownerId: tabIdRef.current,
    } satisfies CheckoutCoordinationMessage);
  }, []);

  const discardPendingAttempt = useCallback((key: string) => {
    try {
      if (!clearPendingOrderAttempt(key)) return;
    } catch (error) {
      console.error("Could not clear the completed checkout retry key:", error);
      setSubmitError("The order succeeded, but its local recovery key could not be cleared.");
      return;
    }
    checkoutChannelRef.current?.postMessage({
      type: "pending-changed",
      ownerId: tabIdRef.current,
    } satisfies CheckoutCoordinationMessage);
  }, []);

  const withCheckoutCoordination = useCallback(async (run: () => Promise<void>) => {
    const ownerId = tabIdRef.current;
    const channel = checkoutChannelRef.current;
    const announce = (type: CheckoutCoordinationMessage["type"]) => {
      if (channel && checkoutChannelRef.current === channel) {
        channel.postMessage({ type, ownerId } satisfies CheckoutCoordinationMessage);
      }
    };

    const lockManager =
      typeof navigator !== "undefined" ? navigator.locks : undefined;
    if (lockManager) {
      let acquired = false;
      await lockManager.request(
        CHECKOUT_LOCK_NAME,
        { ifAvailable: true },
        async (lock) => {
          if (!lock) return;
          acquired = true;
          coordinatedSubmissionActiveRef.current = true;
          announce("submission-started");
          try {
            await run();
          } finally {
            coordinatedSubmissionActiveRef.current = false;
            announce("submission-finished");
          }
        }
      );
      if (!acquired) {
        setSubmitError("This checkout is being submitted in another tab. Wait for it to finish, then retry here if needed.");
      }
      return acquired;
    }

    if (channel) {
      competingClaimIdsRef.current.clear();
      channel.postMessage({ type: "claim", ownerId } satisfies CheckoutCoordinationMessage);
      await new Promise((resolve) => window.setTimeout(resolve, 125));
      const competingOwners = [...competingClaimIdsRef.current].sort();
      if (
        activeTabTimersRef.current.size > 0 ||
        competingOwners.some((otherOwner) => otherOwner < ownerId)
      ) {
        setSubmitError("This checkout is being submitted in another tab. Wait for it to finish, then retry here if needed.");
        return false;
      }
      coordinatedSubmissionActiveRef.current = true;
      announce("submission-started");
      try {
        await run();
      } finally {
        coordinatedSubmissionActiveRef.current = false;
        announce("submission-finished");
      }
      return true;
    }

    setCoordinationWarning(
      "This browser cannot coordinate checkout submissions across tabs. Close other checkout tabs before placing an order."
    );
    await run();
    return true;
  }, []);

  const completeSuccessfulOrder = useCallback(
    (
      data: {
        orderNumber: string;
        pricing: {
          finalPayable: number;
          lines: Array<{
            variantId: number;
            productName: string;
            quantity: number;
            payable: number;
            clientLineId?: string;
          }>;
        };
      },
      key: string,
      purchasedQuantities?: Array<{ cartLineId: string; quantity: number }>
    ) => {
      const orderDetails = {
        total: data.pricing.finalPayable,
        items: data.pricing.lines.map((line) => ({
          variantId: line.variantId,
          productName: line.productName,
          quantity: line.quantity,
          price: line.payable / line.quantity,
        })),
      };

      discardPendingAttempt(key);
      removeQuantities(
        purchasedQuantities ??
          data.pricing.lines.flatMap((line) =>
            line.clientLineId
              ? [{ cartLineId: line.clientLineId, quantity: line.quantity }]
              : []
          )
      );
      checkoutChannelRef.current?.postMessage({
        type: "order-completed",
        ownerId: tabIdRef.current,
        orderNumber: data.orderNumber,
      } satisfies CheckoutCoordinationMessage);
      onOrderSuccess(data.orderNumber, orderDetails);
    },
    [discardPendingAttempt, onOrderSuccess, removeQuantities]
  );

  // ─── Submit Handler ──────────────────────────────────────────────────────

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (submissionInFlightRef.current) return;
      setSubmitError(null);
      setPriceUpdateNotice(null);

      const errors = validateForm(formData);
      if (Object.keys(errors).length > 0) {
        setTouched({
          name: true,
          phone: true,
          street: true,
          city: true,
          state: true,
          pincode: true,
          email: true,
        });
        setFieldErrors(errors);
        const firstError = document.querySelector('[aria-invalid="true"]');
        if (firstError) {
          firstError.scrollIntoView({ behavior: "smooth", block: "center" });
        }
        return;
      }

      submissionInFlightRef.current = true;
      setSubmitting(true);

      const runSubmission = async () => {
      try {
        const cartPayload = items.map((item) => ({
          variant_id: item.variantId,
          quantity: item.quantity,
          bundle_quantity: item.bundleQuantity ?? null,
          client_line_id: item.cartLineId,
        }));
        const submittedCartQuantities = items.map((item) => ({
          cartLineId: item.cartLineId,
          quantity: item.quantity,
        }));
        const baseBody = {
          email: formData.email.trim().toLowerCase(),
          name: formData.name.trim(),
          phone: formData.phone.trim(),
          address: {
            street: formData.street.trim(),
            city: formData.city.trim(),
            state: formData.state.trim(),
            pincode: formData.pincode.trim(),
          },
          cart: cartPayload,
          consent: formData.consent,
        };

        const previousAttempt = readPendingOrderAttempt();
        let body: typeof baseBody & { expected_total_minor: number };
        let idempotencyKey: string;
        let requestFingerprint: string;

        if (previousAttempt?.state === "uncertain") {
          body = {
            ...baseBody,
            expected_total_minor: previousAttempt.expectedTotalMinor,
          };
          requestFingerprint = await fingerprintOrderRequest({
            ...body,
            cart: [...body.cart].sort((left, right) =>
              left.client_line_id.localeCompare(right.client_line_id) ||
              left.variant_id - right.variant_id ||
              left.quantity - right.quantity ||
              (left.bundle_quantity ?? 0) - (right.bundle_quantity ?? 0)
            ),
          });
          if (requestFingerprint !== previousAttempt.fingerprint) {
            setSubmitError(
              "A previous order attempt may still be processing. Restore the same cart and delivery details, then retry to resolve it before changing this order."
            );
            return;
          }
          idempotencyKey = previousAttempt.key;
        } else {
          const validationResponse = await fetch("/api/orders/validate", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ cart: cartPayload }),
          });
          const validation = await validationResponse.json();

          if (validation.pricing?.lines) {
            const serverLines = validation.pricing.lines as Array<{
              clientLineId: string;
              unitPrice: number;
              regularUnitPrice: number;
              payableMinor: number;
              bundleDiscount: number;
              bundleQuantity: number | null;
              bundleLabel: string | null;
              stockAvailable: number;
            }>;
            applyServerPricing(serverLines.map((line) => ({
              cartLineId: line.clientLineId,
              price: line.unitPrice,
              originalPrice: line.regularUnitPrice,
              payableMinor: line.payableMinor,
              bundleDiscount: line.bundleDiscount,
              bundleQuantity: line.bundleQuantity,
              bundleLabel: line.bundleLabel,
              stockAvailable: line.stockAvailable,
            })));

            const serverTotalMinor = validation.pricing.finalPayableMinor as number;
            if (serverTotalMinor !== Math.round((cartTotal + Number.EPSILON) * 100)) {
              setPriceUpdateNotice(
                "The server updated one or more prices. Review the revised cart total, then select Place Order again to confirm."
              );
              return;
            }
          }

          if (!validationResponse.ok) {
            setSubmitError(validation.error || "Your cart could not be validated. Please review it and try again.");
            return;
          }

          body = {
            ...baseBody,
            expected_total_minor: validation.pricing.finalPayableMinor,
          };
          requestFingerprint = await fingerprintOrderRequest({
            ...body,
            cart: [...body.cart].sort((left, right) =>
              left.client_line_id.localeCompare(right.client_line_id) ||
              left.variant_id - right.variant_id ||
              left.quantity - right.quantity ||
              (left.bundle_quantity ?? 0) - (right.bundle_quantity ?? 0)
            ),
          });
          const latestAttempt = readPendingOrderAttempt();
          if (
            latestAttempt?.state === "uncertain" &&
            latestAttempt.fingerprint !== requestFingerprint
          ) {
            setSubmitError(
              "Another checkout attempt may still be processing. Resolve that attempt before changing this order."
            );
            return;
          }
          idempotencyKey =
            latestAttempt &&
            latestAttempt.fingerprint === requestFingerprint
              ? latestAttempt.key
              : createIdempotencyKey();
        }

        const pendingBeforeWrite = readPendingOrderAttempt();
        if (
          pendingBeforeWrite?.state === "uncertain" &&
          (pendingBeforeWrite.key !== idempotencyKey ||
            pendingBeforeWrite.fingerprint !== requestFingerprint)
        ) {
          setSubmitError(
            "A different checkout attempt became pending in another tab. No order request was sent; recover that attempt first."
          );
          return;
        }

        persistPendingAttempt({
          key: idempotencyKey,
          fingerprint: requestFingerprint,
          expectedTotalMinor: body.expected_total_minor,
          state: "uncertain",
        });

        const currentAttempt = readPendingOrderAttempt();
        if (
          !currentAttempt ||
          currentAttempt.key !== idempotencyKey ||
          currentAttempt.fingerprint !== requestFingerprint
        ) {
          setSubmitError(
            "The pending checkout changed in another tab. No order request was sent; refresh checkout and recover the active attempt."
          );
          return;
        }

        const res = await fetch("/api/orders", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-idempotency-key": idempotencyKey,
          },
          body: JSON.stringify(body),
        });

        const data = await res.json();

        if (res.status === 409 && data.code === "PRICE_CHANGED" && data.pricing?.lines) {
          persistPendingAttempt({
            key: idempotencyKey,
            fingerprint: requestFingerprint,
            expectedTotalMinor: body.expected_total_minor,
            state: "retryable",
          });
          const serverLines = data.pricing.lines as Array<{
            clientLineId: string;
            unitPrice: number;
            regularUnitPrice: number;
            payableMinor: number;
            bundleDiscount: number;
            bundleQuantity: number | null;
            bundleLabel: string | null;
            stockAvailable: number;
          }>;
          applyServerPricing(serverLines.map((line) => ({
            cartLineId: line.clientLineId,
            price: line.unitPrice,
            originalPrice: line.regularUnitPrice,
            payableMinor: line.payableMinor,
            bundleDiscount: line.bundleDiscount,
            bundleQuantity: line.bundleQuantity,
            bundleLabel: line.bundleLabel,
            stockAvailable: line.stockAvailable,
          })));
          setPriceUpdateNotice(
            "Prices changed while placing the order. Review the revised cart total, then select Place Order again to confirm."
          );
          return;
        }

        if (res.status === 409 && data.code === "IDEMPOTENCY_SCOPE_MISMATCH") {
          setSubmitError(
            "The previous order attempt could not be verified for this checkout identity. Sign in with the same account or contact support before trying again."
          );
          return;
        }

        if (res.status === 409 && data.code === "IDEMPOTENCY_CONFLICT") {
          setSubmitError(
            "This checkout key is associated with a different order request. Do not submit changed details; contact support to resolve the previous attempt."
          );
          return;
        }

        if (!res.ok) {
          if (res.status < 500) {
            persistPendingAttempt({
              key: idempotencyKey,
              fingerprint: requestFingerprint,
              expectedTotalMinor: body.expected_total_minor,
              state: "retryable",
            });
          }
          if (res.status === 400 && data.details) {
            const apiErrors: FieldErrors = {};
            const details = data.details as Record<string, string[]>;

            const fieldMap: Record<string, keyof FieldErrors> = {
              name: "name",
              phone: "phone",
              street: "street",
              city: "city",
              state: "state",
              pincode: "pincode",
              email: "email",
            };

            if (details.address && typeof details.address === "object" && !Array.isArray(details.address)) {
              const addrDetails = details.address as Record<string, string[]>;
              for (const [key, messages] of Object.entries(addrDetails)) {
                if (fieldMap[key]) {
                  apiErrors[fieldMap[key]] = messages[0];
                }
              }
            }

            for (const [key, messages] of Object.entries(details)) {
              if (key === "address" || key === "cart" || key === "consent") continue;
              if (fieldMap[key] && messages.length > 0) {
                apiErrors[fieldMap[key]] = messages[0];
              }
            }

            for (const key of Object.keys(details)) {
              if (key.startsWith("address.") && details[key] != null) {
                const subField = key.replace("address.", "");
                if (fieldMap[subField]) {
                  apiErrors[fieldMap[subField]] = (details[key] as string[])[0];
                }
              }
            }

            if (Object.keys(apiErrors).length > 0) {
              setFieldErrors(apiErrors);
              setTouched({
                name: true,
                phone: true,
                street: true,
                city: true,
                state: true,
                pincode: true,
                email: true,
              });
              setSubmitError(data.error || "Please fix the errors below.");
            } else {
              setSubmitError(data.error || "Validation failed. Please check your details.");
            }
          } else {
            setSubmitError(data.error || "Something went wrong. Please try again.");
          }
          return;
        }

        if (
          data.success !== true ||
          typeof data.orderNumber !== "string" ||
          typeof data.pricing?.finalPayable !== "number" ||
          !Array.isArray(data.pricing?.lines)
        ) {
          throw new Error("The order response could not be confirmed.");
        }

        // Prepare order details for tracking
        completeSuccessfulOrder(data, idempotencyKey, submittedCartQuantities);
      } catch (error) {
        if (
          error instanceof DOMException &&
          (error.name === "SecurityError" || error.name === "QuotaExceededError")
        ) {
          setSubmitError(
            "Browser security settings prevented checkout retry protection. Enable local storage and try again."
          );
        } else if (error instanceof Error && error.message.startsWith("Secure ")) {
          setSubmitError(error.message);
        } else {
          setSubmitError("Network error. Please check your connection and try again.");
        }
      }
      };

      try {
        await withCheckoutCoordination(runSubmission);
      } catch {
        setSubmitError("Checkout coordination failed. Keep this attempt and retry with the same checkout details.");
      } finally {
        coordinatedSubmissionActiveRef.current = false;
        submissionInFlightRef.current = false;
        setSubmitting(false);
      }
    },
    [
      formData,
      items,
      cartTotal,
      applyServerPricing,
      persistPendingAttempt,
      completeSuccessfulOrder,
      withCheckoutCoordination,
    ]
  );

  const handleRecoverOrder = useCallback(async () => {
    if (submissionInFlightRef.current) return;
    const emailError = validateField("email", formData.email);
    if (emailError) {
      setTouched((previous) => ({ ...previous, email: true }));
      setFieldErrors((previous) => ({ ...previous, email: emailError }));
      setSubmitError("Enter the email used for the pending checkout to recover its status.");
      return;
    }

    submissionInFlightRef.current = true;
    setSubmitting(true);
    setSubmitError(null);
    try {
      await withCheckoutCoordination(async () => {
        const attempt = readPendingOrderAttempt();
        if (!attempt || attempt.state !== "uncertain") {
          setSubmitError("There is no uncertain checkout attempt available to recover.");
          return;
        }

        const res = await fetch("/api/orders/recover", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-idempotency-key": attempt.key,
          },
          body: JSON.stringify({
            email: formData.email.trim().toLowerCase(),
            fingerprint: attempt.fingerprint,
          }),
        });
        const data = await res.json();

        if (!res.ok) {
          setSubmitError(
            `${data.error || "The order status could not be confirmed."} Your pending key is preserved; do not start a changed checkout.`
          );
          return;
        }
        if (
          data.success !== true ||
          typeof data.orderNumber !== "string" ||
          typeof data.pricing?.finalPayable !== "number" ||
          !Array.isArray(data.pricing?.lines)
        ) {
          throw new Error("The recovered order response could not be confirmed.");
        }

        completeSuccessfulOrder(data, attempt.key);
      });
    } catch {
      setSubmitError(
        "Recovery could not reach the server. The original checkout key is preserved; retry recovery or restore the original checkout details."
      );
    } finally {
      coordinatedSubmissionActiveRef.current = false;
      submissionInFlightRef.current = false;
      setSubmitting(false);
    }
  }, [formData.email, completeSuccessfulOrder, withCheckoutCoordination]);

  // ─── Render: Empty Cart ──────────────────────────────────────────────────

  if (items.length === 0 && !pendingAttempt) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8"
      >
        <Card className="border-2 border-dashed">
          <CardContent className="flex flex-col items-center justify-center gap-6 py-16">
            <div className="relative">
              <div className="absolute inset-0 bg-primary/5 rounded-full blur-2xl" />
              <ShoppingBag className="size-20 text-muted-foreground/30 relative" />
            </div>
            <div className="text-center space-y-2">
              <p className="text-2xl font-semibold">
                {orderCompletedInAnotherTab ? "Order completed in another tab" : "Your cart is empty"}
              </p>
              <p className="text-muted-foreground">
                {orderCompletedInAnotherTab
                  ? `Order ${orderCompletedInAnotherTab} was placed successfully.`
                  : "Looks like you haven't added any items yet."}
              </p>
            </div>
            <Button
              variant="default"
              className="min-h-12 px-8 rounded-full shadow-lg shadow-primary/20"
              onClick={() =>
                orderCompletedInAnotherTab
                  ? onNavigate("order-confirmation", { orderNumber: orderCompletedInAnotherTab })
                  : onNavigate("home")
              }
            >
              {orderCompletedInAnotherTab ? "View Order Confirmation" : (
                <>
                  <ArrowLeft className="size-4 mr-2" />
                  Continue Shopping
                </>
              )}
            </Button>
          </CardContent>
        </Card>
      </motion.div>
    );
  }

  // ─── Render: Main Checkout ───────────────────────────────────────────────

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="max-w-6xl mx-auto w-full px-4 pt-6 pb-[calc(7rem+env(safe-area-inset-bottom,0px))] sm:px-6 sm:pt-8 sm:pb-[calc(7rem+env(safe-area-inset-bottom,0px))] lg:px-8 md:pb-8"
    >
      <Button
        variant="ghost"
        className="mb-6 min-h-11 gap-2 px-2 text-muted-foreground hover:text-foreground -ml-2 group"
        onClick={() => onNavigate("home")}
      >
        <ArrowLeft className="size-4 group-hover:-translate-x-1 transition-transform" />
        Back to Cart
      </Button>

      <div className="mb-8">
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight flex items-center gap-3">
          <span>Checkout</span>
          <Badge variant="secondary" className="text-sm font-normal">
            {totalItems} {totalItems === 1 ? "item" : "items"}
          </Badge>
        </h1>
        <p className="text-muted-foreground mt-1">
          Complete your order with cash on delivery
        </p>
      </div>

      {pendingAttempt?.state === "uncertain" && (
        <Alert className="mb-6 border-amber-500/50 bg-amber-50/60 dark:bg-amber-950/20">
          <AlertCircle className="size-4" />
          <AlertTitle>Order status needs confirmation</AlertTitle>
          <AlertDescription>
            A previous submission may have completed. Enter the same checkout email and use the recovery button below before changing the cart or placing another order. If the status remains unavailable, restore the original checkout details and retry the same submission; the original key is retained.
          </AlertDescription>
        </Alert>
      )}
      {otherTabSubmitting && (
        <Alert className="mb-6">
          <Loader2 className="size-4 animate-spin" />
          <AlertTitle>Checkout active in another tab</AlertTitle>
          <AlertDescription>
            Wait for that submission to finish. If the tab was closed, retry after the browser releases its checkout lock.
          </AlertDescription>
        </Alert>
      )}
      {orderCompletedInAnotherTab && (
        <Alert className="mb-6 border-green-500/50 bg-green-50/60 dark:bg-green-950/20">
          <CheckCircle className="size-4" />
          <AlertTitle>Order completed in another tab</AlertTitle>
          <AlertDescription>
            Order {orderCompletedInAnotherTab} was placed. The cart has been updated to preserve any remaining quantities.
          </AlertDescription>
        </Alert>
      )}
      {coordinationWarning && (
        <Alert className="mb-6 border-amber-500/50">
          <AlertCircle className="size-4" />
          <AlertDescription>{coordinationWarning}</AlertDescription>
        </Alert>
      )}

      {bundleDiscount > 0 && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-6 bg-linear-to-r from-green-50 to-emerald-50 dark:from-green-950/40 dark:to-emerald-950/40 border border-green-200 dark:border-green-800 rounded-xl p-4 flex items-center gap-3"
        >
          <div className="shrink-0 text-2xl">💚</div>
          <div>
            <p className="font-semibold text-green-900 dark:text-green-100">
              You're saving {formatPrice(bundleDiscount)} with bundle discounts!
            </p>
            <p className="text-sm text-green-700 dark:text-green-300">
              Your cart includes discounted bundle offers. Continue to complete your purchase.
            </p>
          </div>
        </motion.div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_1.2fr] gap-4 sm:gap-6 lg:gap-10 items-start">
        {/* ── Left Column: Order Summary ── */}
        <div className="lg:sticky lg:top-6">
          <Card className="border-2 shadow-sm">
            <CardHeader className="bg-linear-to-r from-primary/5 to-transparent">
              <CardTitle className="flex items-center gap-2 text-lg">
                <Package className="size-5 text-primary" />
                Order Summary
              </CardTitle>
              <CardDescription className="flex items-center gap-2">
                <span>{totalItems} {totalItems === 1 ? "item" : "items"}</span>
                <span className="text-muted-foreground/30">|</span>
                <span className="text-primary font-medium">{formatPrice(cartTotal)}</span>
                {bundleDiscount > 0 && (
                  <>
                    <span className="text-muted-foreground/30">|</span>
                    <span className="text-green-600 font-medium text-sm">💚 Saved {formatPrice(bundleDiscount)}</span>
                  </>
                )}
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-0 pt-4">
              <div className="space-y-3 max-h-100 overflow-y-auto pr-2">
                {items.map((item, index) => (
                  <React.Fragment key={item.cartLineId}>
                    <motion.div
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: index * 0.05 }}
                      className="flex items-start gap-3 p-2 rounded-xl hover:bg-muted/30 transition-colors"
                    >
                      <div className="relative">
                        <Image
                          src={item.imageUrl}
                          alt={item.productName}
                          width={64}
                          height={64}
                          className="size-16 shrink-0 rounded-xl object-cover border shadow-sm"
                        />
                        <div className="absolute -top-2 -right-2 bg-primary text-primary-foreground text-xs font-bold rounded-full w-5 h-5 flex items-center justify-center shadow-lg">
                          {item.quantity}
                        </div>
                      </div>

                      <div className="flex-1 min-w-0">
                        <p className="font-medium leading-tight line-clamp-2 text-sm">
                          {item.productName}
                        </p>
                        <p className="text-xs text-muted-foreground line-clamp-1">
                          {item.variantDescription}
                        </p>
                        {item.bundleQuantity != null && item.bundleLabel && (
                          <p className="text-xs font-medium text-green-700 dark:text-green-400">
                            {item.bundleLabel}
                          </p>
                        )}
                        <p className="text-xs font-medium text-primary mt-0.5">
                          {item.bundleQuantity != null
                            ? `Regular ${formatPrice(item.originalPrice ?? item.price)} × ${item.quantity}`
                            : `${formatPrice(item.price)} × ${item.quantity}`}
                        </p>
                      </div>

                      <p className="font-semibold text-sm shrink-0 tabular-nums">
                        {formatPrice(getCartLineTotal(item))}
                      </p>
                    </motion.div>

                    {index < items.length - 1 && <Separator className="my-2" />}
                  </React.Fragment>
                ))}
              </div>

              <Separator className="my-4" />
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Subtotal</span>
                  <span className="font-medium">{formatPrice(subtotal)}</span>
                </div>
                {bundleDiscount > 0 && (
                  <div className="flex items-center justify-between bg-green-50 dark:bg-green-950/30 px-3 py-2 rounded-lg">
                    <span className="text-green-700 dark:text-green-400 font-medium flex items-center gap-2">
                      <span>✨ Bundle Savings</span>
                    </span>
                    <span className="font-bold text-green-700 dark:text-green-400">
                      -{formatPrice(bundleDiscount)}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Delivery</span>
                  <span className="text-green-600 font-medium">Free</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Taxes</span>
                  <span className="text-green-600 font-medium">₹0.00</span>
                </div>
                <Separator className="my-2" />
                <div className="flex items-center justify-between text-lg font-bold">
                  <span>Total Payable</span>
                  <span className="text-primary">{formatPrice(cartTotal)}</span>
                </div>
              </div>

              {codLoading && (
                <div className="mt-4 space-y-2">
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-4 w-1/2" />
                </div>
              )}

              {!codLoading && codSettings && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="mt-4 flex items-center gap-2 text-xs text-muted-foreground bg-muted/30 p-3 rounded-xl"
                >
                  <ShieldCheck className="size-4 shrink-0 text-primary" />
                  <span>
                    Pay on Delivery · Orders {formatPrice(codSettings.cod_min)}–{formatPrice(codSettings.cod_max)}
                  </span>
                </motion.div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* ── Right Column: Checkout Form ── */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
        >
          <Card className="border-2 shadow-sm">
            <CardHeader className="bg-linear-to-r from-primary/5 to-transparent">
              <CardTitle className="flex items-center gap-2 text-lg">
                <MapPin className="size-5 text-primary" />
                Delivery Details
              </CardTitle>
              <CardDescription>
                Enter your shipping address and contact information
              </CardDescription>
            </CardHeader>

            <CardContent className="pt-4 sm:pt-6 px-2 sm:px-0">
              <AnimatePresence>
                {codFetchError && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                  >
                    <Alert variant="destructive" className="mb-6 rounded-xl">
                      <AlertCircle className="size-4" />
                      <AlertTitle>Checkout Settings Unavailable</AlertTitle>
                      <AlertDescription>{codFetchError}</AlertDescription>
                    </Alert>
                  </motion.div>
                )}
              </AnimatePresence>

              <AnimatePresence>
                {!codLoading && codOutOfRange && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                  >
                    <Alert variant="destructive" className="mb-6 rounded-xl">
                      <AlertCircle className="size-4" />
                      <AlertTitle>Cash on Delivery Unavailable</AlertTitle>
                      <AlertDescription>
                        {codOutOfRange.type === "below"
                          ? `COD available for orders above ${formatPrice(codOutOfRange.min)}`
                          : `COD available for orders up to ${formatPrice(codOutOfRange.max)}`}
                      </AlertDescription>
                    </Alert>
                  </motion.div>
                )}
              </AnimatePresence>

              <AnimatePresence>
                {submitError && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                  >
                    <Alert variant="destructive" className="mb-6 rounded-xl">
                      <AlertCircle className="size-4" />
                      <AlertTitle>Order Failed</AlertTitle>
                      <AlertDescription>{submitError}</AlertDescription>
                    </Alert>
                  </motion.div>
                )}
              </AnimatePresence>

              <AnimatePresence>
                {priceUpdateNotice && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                  >
                    <Alert className="mb-6 rounded-xl">
                      <AlertTitle>Price updated</AlertTitle>
                      <AlertDescription>
                        {priceUpdateNotice} Updated total: {formatPrice(cartTotal)}.
                      </AlertDescription>
                    </Alert>
                  </motion.div>
                )}
              </AnimatePresence>

              {codLoading ? (
                <div className="space-y-5">
                  {[...Array(7)].map((_, i) => (
                    <div key={i} className="space-y-2">
                      <Skeleton className="h-4 w-24" />
                      <Skeleton className="h-11 w-full" />
                    </div>
                  ))}
                  <Skeleton className="h-12 w-full mt-4 rounded-xl" />
                </div>
              ) : (
                <form
                  id="checkout-order-form"
                  onSubmit={handleSubmit}
                  noValidate
                  className="space-y-3 sm:space-y-4"
                >
                  <div className="space-y-1.5">
                    <Label htmlFor="name" className="flex items-center gap-2 text-sm font-medium">
                      <User className="size-3.5 text-muted-foreground" />
                      Full Name <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      id="name"
                      type="text"
                      placeholder="Enter your full name"
                      value={formData.name}
                      onChange={(e) => handleFieldChange("name", e.target.value)}
                      onBlur={() => handleBlur("name")}
                      onFocus={() => handleFocus("name")}
                      aria-invalid={touched.name && !!fieldErrors.name}
                      className={`min-h-12 rounded-xl transition-all ${
                        touched.name && !fieldErrors.name && formData.name
                          ? "border-green-500 focus:border-green-500"
                          : ""
                      } ${
                        touched.name && fieldErrors.name
                          ? "border-destructive focus:border-destructive"
                          : ""
                      }`}
                    />
                    {touched.name && fieldErrors.name && (
                      <p className="text-sm text-destructive flex items-center gap-1">
                        <AlertCircle className="size-3.5" />
                        {fieldErrors.name}
                      </p>
                    )}
                    {touched.name && !fieldErrors.name && formData.name && (
                      <p className="text-sm text-green-600 flex items-center gap-1">
                        <CheckCircle className="size-3.5" />
                        Looks good
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="phone" className="flex items-center gap-2 text-sm font-medium">
                      <Phone className="size-3.5 text-muted-foreground" />
                      Phone Number <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      id="phone"
                      type="tel"
                      placeholder="10-digit mobile number"
                      value={formData.phone}
                      onChange={(e) => {
                        const val = e.target.value.replace(/[^0-9]/g, "").slice(0, 10);
                        handleFieldChange("phone", val);
                      }}
                      onBlur={() => handleBlur("phone")}
                      onFocus={() => handleFocus("phone")}
                      aria-invalid={touched.phone && !!fieldErrors.phone}
                      className={`min-h-12 rounded-xl transition-all ${
                        touched.phone && !fieldErrors.phone && formData.phone
                          ? "border-green-500 focus:border-green-500"
                          : ""
                      } ${
                        touched.phone && fieldErrors.phone
                          ? "border-destructive focus:border-destructive"
                          : ""
                      }`}
                      inputMode="numeric"
                    />
                    {touched.phone && fieldErrors.phone && (
                      <p className="text-sm text-destructive flex items-center gap-1">
                        <AlertCircle className="size-3.5" />
                        {fieldErrors.phone}
                      </p>
                    )}
                    {touched.phone && !fieldErrors.phone && formData.phone && (
                      <p className="text-sm text-green-600 flex items-center gap-1">
                        <CheckCircle className="size-3.5" />
                        Valid phone number
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="street" className="flex items-center gap-2 text-sm font-medium">
                      <Home className="size-3.5 text-muted-foreground" />
                      Street Address <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      id="street"
                      type="text"
                      placeholder="House no., building, street"
                      value={formData.street}
                      onChange={(e) => handleFieldChange("street", e.target.value)}
                      onBlur={() => handleBlur("street")}
                      onFocus={() => handleFocus("street")}
                      aria-invalid={touched.street && !!fieldErrors.street}
                      className={`min-h-12 rounded-xl transition-all ${
                        touched.street && !fieldErrors.street && formData.street
                          ? "border-green-500 focus:border-green-500"
                          : ""
                      } ${
                        touched.street && fieldErrors.street
                          ? "border-destructive focus:border-destructive"
                          : ""
                      }`}
                    />
                    {touched.street && fieldErrors.street && (
                      <p className="text-sm text-destructive flex items-center gap-1">
                        <AlertCircle className="size-3.5" />
                        {fieldErrors.street}
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="city" className="flex items-center gap-2 text-sm font-medium">
                        <Building2 className="size-3.5 text-muted-foreground" />
                        City <span className="text-destructive">*</span>
                      </Label>
                      <Input
                        id="city"
                        type="text"
                        placeholder="City"
                        value={formData.city}
                        onChange={(e) => handleFieldChange("city", e.target.value)}
                        onBlur={() => handleBlur("city")}
                        onFocus={() => handleFocus("city")}
                        aria-invalid={touched.city && !!fieldErrors.city}
                        className={`min-h-12 rounded-xl transition-all ${
                          touched.city && !fieldErrors.city && formData.city
                            ? "border-green-500 focus:border-green-500"
                            : ""
                        } ${
                          touched.city && fieldErrors.city
                            ? "border-destructive focus:border-destructive"
                            : ""
                        }`}
                      />
                      {touched.city && fieldErrors.city && (
                        <p className="text-sm text-destructive flex items-center gap-1">
                          <AlertCircle className="size-3.5" />
                          {fieldErrors.city}
                        </p>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="state" className="flex items-center gap-2 text-sm font-medium">
                        <MapPinIcon className="size-3.5 text-muted-foreground" />
                        State <span className="text-destructive">*</span>
                      </Label>
                      <Input
                        id="state"
                        type="text"
                        placeholder="State"
                        value={formData.state}
                        onChange={(e) => handleFieldChange("state", e.target.value)}
                        onBlur={() => handleBlur("state")}
                        onFocus={() => handleFocus("state")}
                        aria-invalid={touched.state && !!fieldErrors.state}
                        className={`min-h-12 rounded-xl transition-all ${
                          touched.state && !fieldErrors.state && formData.state
                            ? "border-green-500 focus:border-green-500"
                            : ""
                        } ${
                          touched.state && fieldErrors.state
                            ? "border-destructive focus:border-destructive"
                            : ""
                        }`}
                      />
                      {touched.state && fieldErrors.state && (
                        <p className="text-sm text-destructive flex items-center gap-1">
                          <AlertCircle className="size-3.5" />
                          {fieldErrors.state}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="pincode" className="flex items-center gap-2 text-sm font-medium">
                      <IndianRupee className="size-3.5 text-muted-foreground" />
                      Pincode <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      id="pincode"
                      type="text"
                      placeholder="6-digit pincode"
                      value={formData.pincode}
                      onChange={(e) => {
                        const val = e.target.value.replace(/[^0-9]/g, "").slice(0, 6);
                        handleFieldChange("pincode", val);
                      }}
                      onBlur={() => handleBlur("pincode")}
                      onFocus={() => handleFocus("pincode")}
                      aria-invalid={touched.pincode && !!fieldErrors.pincode}
                      className={`min-h-12 rounded-xl transition-all ${
                        touched.pincode && !fieldErrors.pincode && formData.pincode
                          ? "border-green-500 focus:border-green-500"
                          : ""
                      } ${
                        touched.pincode && fieldErrors.pincode
                          ? "border-destructive focus:border-destructive"
                          : ""
                      }`}
                      inputMode="numeric"
                    />
                    {touched.pincode && fieldErrors.pincode && (
                      <p className="text-sm text-destructive flex items-center gap-1">
                        <AlertCircle className="size-3.5" />
                        {fieldErrors.pincode}
                      </p>
                    )}
                    {touched.pincode && !fieldErrors.pincode && formData.pincode && (
                      <p className="text-sm text-green-600 flex items-center gap-1">
                        <CheckCircle className="size-3.5" />
                        Valid pincode
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="email" className="flex items-center gap-2 text-sm font-medium">
                      <Mail className="size-3.5 text-muted-foreground" />
                      Email Address <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      id="email"
                      type="email"
                      placeholder="you@example.com"
                      value={formData.email}
                      onChange={(e) => handleFieldChange("email", e.target.value)}
                      onBlur={() => handleBlur("email")}
                      onFocus={() => handleFocus("email")}
                      aria-invalid={touched.email && !!fieldErrors.email}
                      className={`min-h-12 rounded-xl transition-all ${
                        touched.email && !fieldErrors.email && formData.email
                          ? "border-green-500 focus:border-green-500"
                          : ""
                      } ${
                        touched.email && fieldErrors.email
                          ? "border-destructive focus:border-destructive"
                          : ""
                      }`}
                    />
                    {touched.email && fieldErrors.email && (
                      <p className="text-sm text-destructive flex items-center gap-1">
                        <AlertCircle className="size-3.5" />
                        {fieldErrors.email}
                      </p>
                    )}
                    {touched.email && !fieldErrors.email && formData.email && (
                      <p className="text-sm text-green-600 flex items-center gap-1">
                        <CheckCircle className="size-3.5" />
                        Valid email
                      </p>
                    )}
                  </div>

                  <div className="flex items-start gap-3 pt-2 p-4 bg-muted/20 rounded-xl">
                    <Checkbox
                      id="consent"
                      checked={formData.consent}
                      onCheckedChange={(checked) =>
                        handleFieldChange("consent", checked === true)
                      }
                      className="mt-0.5 size-5"
                    />
                    <Label
                      htmlFor="consent"
                      className="text-sm font-normal leading-relaxed text-muted-foreground cursor-pointer"
                    >
                      I agree to receive marketing communications from Indicore Originals
                    </Label>
                  </div>

                  <Separator className="my-6" />

                  <div className="space-y-3">
                    <Button
                      type="submit"
                      disabled={isPlaceOrderDisabled}
                      className="hidden w-full min-h-13 text-base font-semibold rounded-2xl shadow-lg shadow-primary/25 hover:shadow-xl transition-all md:flex sm:min-h-14 sm:text-lg"
                      size="lg"
                    >
                      {submitting ? (
                        <>
                          <Loader2 className="size-5 animate-spin mr-2" />
                          Placing Order...
                        </>
                      ) : (
                        <>
                          <ShieldCheck className="size-5 mr-2" />
                          Place Order · {formatPrice(cartTotal)}
                          <ChevronRight className="size-4 ml-2" />
                        </>
                      )}
                    </Button>

                    {pendingAttempt?.state === "uncertain" && (
                      <Button
                        type="button"
                        variant="outline"
                        className="w-full min-h-11"
                        disabled={submitting || !EMAIL_REGEX.test(formData.email.trim())}
                        onClick={handleRecoverOrder}
                      >
                        {submitting ? "Checking previous order..." : "Recover previous order"}
                      </Button>
                    )}

                    <div className="flex flex-col sm:flex-row items-center justify-center gap-2 sm:gap-4 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <Truck className="size-3.5" />
                        Free Delivery
                      </span>
                      <span className="text-muted-foreground/30 sm:inline hidden">|</span>
                      <span className="flex items-center gap-1">
                        <ShieldCheck className="size-3.5" />
                        COD Only
                      </span>
                      <span className="text-muted-foreground/30 sm:inline hidden">|</span>
                      <span className="flex items-center gap-1">
                        <CreditCard className="size-3.5" />
                        No Online Payment
                      </span>
                    </div>
                  </div>
                </form>
              )}
            </CardContent>
          </Card>
        </motion.div>
      </div>

      {items.length > 0 && (
        <div
          className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background/95 shadow-[0_-8px_24px_rgba(0,0,0,0.12)] backdrop-blur md:hidden"
          style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 0.5rem)" }}
          role="region"
          aria-label="Checkout order summary and submit"
        >
          <div className="mx-auto flex w-full max-w-6xl flex-col gap-2 px-3 pt-2">
            <div className="flex min-w-0 items-center justify-between gap-2">
              <div className="flex min-w-0 items-baseline gap-1.5">
                <span className="shrink-0 text-xs font-medium text-muted-foreground">
                  Total Payable
                </span>
                <span
                  className="truncate text-base font-bold tabular-nums text-foreground"
                  aria-live="polite"
                  aria-atomic="true"
                >
                  {formatPrice(cartTotal)}
                </span>
              </div>
              {bundleDiscount > 0 && (
                <span className="shrink-0 text-[11px] font-medium text-green-700 dark:text-green-400">
                  Saved {formatPrice(bundleDiscount)}
                </span>
              )}
            </div>
            <div className="flex min-w-0 items-center gap-2">
              <Button
                type="submit"
                form="checkout-order-form"
                disabled={isPlaceOrderDisabled}
                className="min-h-11 min-w-0 flex-1 rounded-xl px-2 text-sm font-semibold shadow-lg shadow-primary/20 sm:px-3"
                aria-label={submitting ? "Placing order" : `Place order for ${formatPrice(cartTotal)}`}
              >
                {submitting ? (
                  <>
                    <Loader2 className="mr-2 size-4 shrink-0 animate-spin" />
                    <span className="truncate">Placing Order...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="mr-2 size-4 shrink-0" />
                    <span className="truncate">Place Order</span>
                  </>
                )}
              </Button>
              <div
                className="flex min-h-11 shrink-0 items-center gap-1 rounded-xl border border-border bg-muted/40 px-2 text-[11px] font-medium text-muted-foreground sm:px-3 sm:text-xs"
                aria-label="Cash on Delivery"
              >
                <Truck className="size-3.5 shrink-0 text-primary" />
                <span className="whitespace-nowrap">Cash on Delivery</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </motion.div>
  );
}