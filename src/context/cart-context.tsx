"use client";

import React, { createContext, useContext, useReducer, useEffect, useLayoutEffect, useCallback, useRef, useState } from "react";

// ─── Types ──────────────────────────────────────────────────────────────────

export interface CartItem {
  cartLineId: string;
  variantId: number;
  productId: number;
  productName: string;
  variantDescription: string; // e.g. "Size: M, Color: Black"
  price: number; // Effective price (after bundle discount if applied)
  quantity: number;
  imageUrl: string;
  stockAvailable: number;
  // Bundle offer fields are display data; the server resolves bundle_quantity.
  originalPrice?: number; // Price before bundle discount
  payableMinor?: number;
  bundleLabel?: string | null;
  bundleDiscount?: number;
  bundleQuantity?: number | null;
}

interface CartState {
  items: CartItem[];
  hydrated: boolean;
}

type CartAction =
  | { type: "ADD_ITEM"; payload: CartItem }
  | { type: "REMOVE_ITEM"; payload: { cartLineId: string } }
  | { type: "REMOVE_QUANTITIES"; payload: Array<{ cartLineId: string; quantity: number }> }
  | { type: "UPDATE_QUANTITY"; payload: { cartLineId: string; quantity: number } }
  | { type: "APPLY_SERVER_PRICING"; payload: Array<{ cartLineId: string; price: number; originalPrice: number; payableMinor: number; bundleDiscount: number; bundleQuantity: number | null; bundleLabel: string | null; stockAvailable: number }> }
  | { type: "CLEAR_CART" }
  | { type: "HYDRATE"; payload: CartItem[] };

interface CartContextType {
  items: CartItem[];
  addItem: (item: Omit<CartItem, "cartLineId"> & { cartLineId?: string }) => void;
  removeItem: (cartLineId: string) => void;
  removeQuantities: (items: Array<{ cartLineId: string; quantity: number }>) => void;
  updateQuantity: (cartLineId: string, quantity: number) => void;
  applyServerPricing: (items: Extract<CartAction, { type: "APPLY_SERVER_PRICING" }>["payload"]) => void;
  clearCart: () => void;
  totalItems: number;
  cartTotal: number;
  subtotal: number; // Sum of original prices (before bundle discount)
  bundleDiscount: number; // Total savings from bundle offers
}

// ─── Context ────────────────────────────────────────────────────────────────

const CartContext = createContext<CartContextType | undefined>(undefined);

const CART_STORAGE_KEY = "indicore_cart";

export function getCartLineTotal(item: CartItem): number {
  const payableMinor = item.payableMinor ??
    Math.round((item.price * item.quantity * 100) + Number.EPSILON);
  return payableMinor / 100;
}

function normalizeStoredCart(value: unknown): CartItem[] {
  if (!Array.isArray(value)) return [];
  const usedLineIds = new Set<string>();
  return value.flatMap((entry, index) => {
    if (typeof entry !== "object" || entry === null) return [];
    const item = entry as Partial<CartItem>;
    if (
      typeof item.variantId !== "number" ||
      !Number.isSafeInteger(item.variantId) ||
      typeof item.quantity !== "number" ||
      !Number.isSafeInteger(item.quantity) ||
      (item.quantity ?? 0) <= 0 ||
      typeof item.productId !== "number" ||
      !Number.isSafeInteger(item.productId) ||
      typeof item.productName !== "string" ||
      typeof item.price !== "number" ||
      !Number.isFinite(item.price) ||
      item.price < 0 ||
      typeof item.stockAvailable !== "number" ||
      !Number.isSafeInteger(item.stockAvailable) ||
      item.stockAvailable < 0
    ) {
      return [];
    }

    const originalPrice =
      typeof item.originalPrice === "number" &&
      Number.isFinite(item.originalPrice) &&
      item.originalPrice >= 0
        ? item.originalPrice
        : item.price;
    const bundleQuantity =
      typeof item.bundleQuantity === "number" &&
      Number.isSafeInteger(item.bundleQuantity) &&
      item.bundleQuantity > 0
        ? item.bundleQuantity
        : null;
    const price = bundleQuantity === null ? originalPrice : item.price;
    let cartLineId =
      typeof item.cartLineId === "string" && item.cartLineId.length > 0
        ? item.cartLineId
        : `legacy-${item.variantId}-${index}`;
    if (usedLineIds.has(cartLineId)) {
      cartLineId = `legacy-${item.variantId}-${index}`;
    }
    while (usedLineIds.has(cartLineId)) {
      cartLineId = `${cartLineId}-${index}`;
    }
    usedLineIds.add(cartLineId);
    const bundleDiscount =
      typeof item.bundleDiscount === "number" &&
      Number.isFinite(item.bundleDiscount) &&
      item.bundleDiscount >= 0
        ? item.bundleDiscount
        : 0;

    return [{
      ...item,
      cartLineId,
      variantDescription: typeof item.variantDescription === "string" ? item.variantDescription : "",
      imageUrl: typeof item.imageUrl === "string" ? item.imageUrl : "",
      price,
      originalPrice,
      bundleQuantity,
      bundleLabel: bundleQuantity === null || typeof item.bundleLabel !== "string"
        ? null
        : item.bundleLabel,
      bundleDiscount: bundleQuantity === null ? 0 : bundleDiscount,
      payableMinor: Number.isSafeInteger(item.payableMinor) && (item.payableMinor ?? -1) >= 0
        ? item.payableMinor
        : undefined,
    } as CartItem];
  });
}

// ─── Reducer ────────────────────────────────────────────────────────────────

function cartReducer(state: CartState, action: CartAction): CartState {
  switch (action.type) {
    case "ADD_ITEM": {
      const { payload } = action;
      const sameRegularItem = payload.bundleQuantity == null
        ? state.items.findIndex(
            (item) => item.variantId === payload.variantId && item.bundleQuantity == null
          )
        : -1;
      const otherVariantQuantity = state.items.reduce(
        (sum, item) => item.variantId === payload.variantId ? sum + item.quantity : sum,
        0
      );
      const availableStock = Math.max(0, payload.stockAvailable - otherVariantQuantity);
      if (payload.bundleQuantity != null && payload.quantity > availableStock) {
        return state;
      }

      if (sameRegularItem >= 0) {
        const existingIndex = sameRegularItem;
        const existing = state.items[existingIndex];
        const newQuantity = Math.min(
          existing.quantity + payload.quantity,
          existing.quantity + availableStock
        );
        const newItems = [...state.items];
        newItems[existingIndex] = {
          ...existing,
          quantity: newQuantity,
          bundleQuantity: null,
          bundleLabel: null,
          bundleDiscount: 0,
          price: existing.originalPrice ?? existing.price,
          payableMinor: Math.round(((existing.originalPrice ?? existing.price) * 100) + Number.EPSILON) * newQuantity,
        };
        return { ...state, items: newItems };
      }
      const cappedItem = {
        ...payload,
        quantity: Math.min(payload.quantity, availableStock),
        payableMinor: payload.bundleQuantity == null
          ? Math.round(((payload.originalPrice ?? payload.price) * 100) + Number.EPSILON) *
            Math.min(payload.quantity, availableStock)
          : payload.payableMinor,
      };
      if (cappedItem.quantity === 0) return state;
      return { ...state, items: [...state.items, cappedItem] };
    }

    case "REMOVE_ITEM": {
      return { ...state, items: state.items.filter((item) => item.cartLineId !== action.payload.cartLineId) };
    }

    case "REMOVE_QUANTITIES": {
      const quantities = new Map(
        action.payload.map(({ cartLineId, quantity }) => [cartLineId, quantity])
      );
      return {
        ...state,
        items: state.items.flatMap((item) => {
          const purchasedQuantity = quantities.get(item.cartLineId) ?? 0;
          if (purchasedQuantity <= 0) return [item];
          const remaining = item.quantity - purchasedQuantity;
          if (remaining <= 0) return [];

          const unitPrice = item.originalPrice ?? item.price;
          const isPartialBundle = item.bundleQuantity != null && purchasedQuantity > 0;
          return [{
            ...item,
            quantity: remaining,
            ...(isPartialBundle
              ? {
                  price: unitPrice,
                  bundleQuantity: null,
                  bundleLabel: null,
                  bundleDiscount: 0,
                }
              : {}),
            payableMinor:
              Math.round((unitPrice * 100) + Number.EPSILON) * remaining,
          }];
        }),
      };
    }

    case "UPDATE_QUANTITY": {
      const target = state.items.find((item) => item.cartLineId === action.payload.cartLineId);
      if (!target) return state;

      const otherItems = state.items.filter((item) => item.cartLineId !== target.cartLineId);
      const otherVariantQuantity = otherItems.reduce(
        (sum, item) => item.variantId === target.variantId ? sum + item.quantity : sum,
        0
      );
      const quantity = Math.max(
        0,
        Math.min(action.payload.quantity, Math.max(0, target.stockAvailable - otherVariantQuantity))
      );
      if (quantity === 0) {
        return { ...state, items: otherItems };
      }

      const regularPrice = target.originalPrice ?? target.price;
      const regularItem = otherItems.find(
        (item) => item.variantId === target.variantId && item.bundleQuantity == null
      );
      if (regularItem) {
        const mergedQuantity = regularItem.quantity + quantity;
        const mergedItem = {
          ...regularItem,
          quantity: mergedQuantity,
          price: regularItem.originalPrice ?? regularItem.price,
          payableMinor: Math.round(((regularItem.originalPrice ?? regularItem.price) * 100) + Number.EPSILON) *
            mergedQuantity,
        };
        return {
          ...state,
          items: otherItems.map((item) => item.cartLineId === regularItem.cartLineId ? mergedItem : item),
        };
      }

      return {
        ...state,
        items: [
          ...otherItems,
          {
            ...target,
            quantity,
            price: regularPrice,
            bundleQuantity: null,
            bundleLabel: null,
            bundleDiscount: 0,
            payableMinor: Math.round((regularPrice * 100) + Number.EPSILON) * quantity,
          },
        ],
      };
    }

    case "APPLY_SERVER_PRICING": {
      const prices = new Map(action.payload.map((item) => [item.cartLineId, item]));
      return {
        ...state,
        items: state.items.map((item) => {
          const pricing = prices.get(item.cartLineId);
          return pricing
            ? {
                ...item,
                price: pricing.price,
                originalPrice: pricing.originalPrice,
                bundleDiscount: pricing.bundleDiscount,
                bundleQuantity: pricing.bundleQuantity,
                bundleLabel: pricing.bundleLabel,
                stockAvailable: pricing.stockAvailable,
                payableMinor: pricing.payableMinor,
              }
            : item;
        }),
      };
    }

    case "CLEAR_CART": {
      return { ...state, items: [] };
    }

    case "HYDRATE": {
      return { items: action.payload, hydrated: true };
    }

    default:
      return state;
  }
}

// ─── Provider ───────────────────────────────────────────────────────────────

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(cartReducer, { items: [], hydrated: false });
  const persistRef = useRef(false);
  const skipNextPersistRef = useRef(false);
  const itemsRef = useRef(state.items);
  // Synchronize only after React commits the latest cart state.
  useLayoutEffect(() => {
    itemsRef.current = state.items;
  }, [state.items]);

  // Hydrate from localStorage on mount
  useEffect(() => {
    try {
      const stored = localStorage.getItem(CART_STORAGE_KEY);
      if (stored) {
        const items = normalizeStoredCart(JSON.parse(stored));
        dispatch({ type: "HYDRATE", payload: items });
      } else {
        dispatch({ type: "HYDRATE", payload: [] });
      }
    } catch {
      dispatch({ type: "HYDRATE", payload: [] });
    }
    // Mark persistence as active after first hydration
    persistRef.current = true;
  }, []);

  useEffect(() => {
    function syncCartFromAnotherTab(event: StorageEvent) {
      if (event.key !== CART_STORAGE_KEY) return;
      try {
        const items = event.newValue
          ? normalizeStoredCart(JSON.parse(event.newValue))
          : [];
        skipNextPersistRef.current = true;
        dispatch({ type: "HYDRATE", payload: items });
      } catch {
        skipNextPersistRef.current = true;
        dispatch({ type: "HYDRATE", payload: [] });
      }
    }

    window.addEventListener("storage", syncCartFromAnotherTab);
    return () => window.removeEventListener("storage", syncCartFromAnotherTab);
  }, []);

  // Persist to localStorage on every change (after hydration)
  const prevItemsRef = useRef(state.items);
  useEffect(() => {
    if (!persistRef.current) return;
    // Only persist if items actually changed (not during hydration)
    if (prevItemsRef.current !== state.items) {
      prevItemsRef.current = state.items;
      if (skipNextPersistRef.current) {
        skipNextPersistRef.current = false;
        return;
      }
      if (state.items.length === 0) {
        localStorage.removeItem(CART_STORAGE_KEY);
      } else {
        localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(state.items));
      }
    }
  });

  const addItem = useCallback((item: Omit<CartItem, "cartLineId"> & { cartLineId?: string }) => {
    const cartLineId = item.cartLineId ?? (
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}`
    );
    dispatch({ type: "ADD_ITEM", payload: { ...item, cartLineId } });
  }, []);

  const removeItem = useCallback((cartLineId: string) => {
    dispatch({ type: "REMOVE_ITEM", payload: { cartLineId } });
  }, []);

  const removeQuantities = useCallback((items: Array<{ cartLineId: string; quantity: number }>) => {
    const action: CartAction = { type: "REMOVE_QUANTITIES", payload: items };
    let currentItems = itemsRef.current;
    try {
      const stored = localStorage.getItem(CART_STORAGE_KEY);
      currentItems = stored ? normalizeStoredCart(JSON.parse(stored)) : [];
    } catch (error) {
      console.error("Could not read the latest cart before removing purchased quantities:", error);
    }

    const nextItems = cartReducer(
      { items: currentItems, hydrated: true },
      action
    ).items;
    try {
      if (nextItems.length === 0) {
        localStorage.removeItem(CART_STORAGE_KEY);
      } else {
        localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(nextItems));
      }
      skipNextPersistRef.current = true;
      dispatch({ type: "HYDRATE", payload: nextItems });
    } catch (error) {
      console.error("Could not persist the updated cart after order completion:", error);
      dispatch(action);
    }
  }, []);

  const updateQuantity = useCallback((cartLineId: string, quantity: number) => {
    dispatch({ type: "UPDATE_QUANTITY", payload: { cartLineId, quantity } });
  }, []);

  const applyServerPricing = useCallback((items: Extract<CartAction, { type: "APPLY_SERVER_PRICING" }>["payload"]) => {
    dispatch({ type: "APPLY_SERVER_PRICING", payload: items });
  }, []);

  const clearCart = useCallback(() => {
    localStorage.removeItem(CART_STORAGE_KEY);
    dispatch({ type: "CLEAR_CART" });
  }, []);

  const totalItems = state.items.reduce((sum, i) => sum + i.quantity, 0);
  const subtotalMinor = state.items.reduce(
    (sum, item) => sum + Math.round(((item.originalPrice ?? item.price) * 100) + Number.EPSILON) * item.quantity,
    0
  );
  const cartTotalMinor = state.items.reduce(
    (sum, item) => sum + (item.payableMinor ??
      Math.round((item.price * item.quantity * 100) + Number.EPSILON)),
    0
  );
  const subtotal = subtotalMinor / 100;
  const cartTotal = cartTotalMinor / 100;
  const bundleDiscount = (subtotalMinor - cartTotalMinor) / 100;

  return (
    <CartContext.Provider
      value={{
        items: state.hydrated ? state.items : [],
        addItem,
        removeItem,
        removeQuantities,
        updateQuantity,
        applyServerPricing,
        clearCart,
        totalItems,
        subtotal,
        bundleDiscount,
        cartTotal,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

// ─── Hook ───────────────────────────────────────────────────────────────────

export function useCart() {
  const context = useContext(CartContext);
  if (context === undefined) {
    throw new Error("useCart must be used within a CartProvider");
  }
  return context;
}