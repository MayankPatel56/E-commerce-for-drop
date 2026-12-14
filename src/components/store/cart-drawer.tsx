"use client";

import { ShoppingCart, ShoppingBag, Minus, Plus, Trash2, ArrowRight, Heart, Truck, Shield, X } from "lucide-react";
import Image from "next/image";
import { motion, AnimatePresence } from "framer-motion";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetClose,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { getCartLineTotal, useCart } from "@/context/cart-context";

interface CartDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onNavigate: (view: string, data?: Record<string, unknown>) => void;
}

function formatPrice(price: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(price);
}

const FREE_SHIPPING_THRESHOLD = 299;

export function CartDrawer({ open, onOpenChange, onNavigate }: CartDrawerProps) {
  const { items, removeItem, updateQuantity, clearCart, totalItems, cartTotal, subtotal, bundleDiscount } = useCart();

  const handleContinueShopping = () => {
    onOpenChange(false);
    onNavigate("shop");
  };

  const handleCheckout = () => {
    onOpenChange(false);
    onNavigate("checkout");
  };

  const shippingProgress = Math.min((subtotal / FREE_SHIPPING_THRESHOLD) * 100, 100);
  const isFreeShipping = subtotal >= FREE_SHIPPING_THRESHOLD;
  const total = cartTotal;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        hideClose
        className="sm:w-105 w-full flex flex-col p-0 bg-white dark:bg-background"
      >
        <SheetHeader className="px-6 pt-6 pb-4 border-b">
          <div className="flex items-center justify-between">
            <SheetTitle className="flex items-center gap-3 text-xl font-bold">
              <div className="relative">
                <ShoppingCart className="size-6 text-primary" />
                {totalItems > 0 && (
                  <span className="absolute -top-2 -right-2 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground">
                    {totalItems}
                  </span>
                )}
              </div>
              Your Cart
            </SheetTitle>
            <SheetClose className="rounded-full p-2 hover:bg-muted transition-colors">
              <X className="size-4" />
            </SheetClose>
          </div>
          {totalItems > 0 && (
            <p className="text-sm text-muted-foreground mt-1">
              {totalItems} {totalItems === 1 ? "item" : "items"} in your cart
            </p>
          )}
        </SheetHeader>

        {items.length === 0 ? (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex flex-1 flex-col items-center justify-center gap-6 px-6"
          >
            <div className="relative">
              <ShoppingCart className="size-20 text-muted-foreground/30" />
            </div>
            <div className="text-center space-y-2">
              <p className="text-xl font-semibold text-foreground">
                Your cart is empty
              </p>
              <p className="text-sm text-muted-foreground max-w-xs">
                Looks like you haven't added any items yet. Start shopping to fill your cart!
              </p>
            </div>
            <Button
              variant="default"
              className="min-h-12 px-8 rounded-full shadow-lg shadow-primary/20"
              onClick={handleContinueShopping}
            >
              <ShoppingBag className="size-4 mr-2" />
              Start Shopping
            </Button>
          </motion.div>
        ) : (
          <>
            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-2">
              <AnimatePresence initial={false}>
                {items.map((item, index) => (
                  <motion.div
                    key={item.cartLineId}
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 20, height: 0 }}
                    transition={{ duration: 0.2 }}
                    className="group"
                  >
                    <div className="flex items-start gap-4 p-3 rounded-2xl hover:bg-muted/30 transition-all duration-200">
                      <div className="relative shrink-0">
                        <Image
                          src={item.imageUrl}
                          alt={item.productName}
                          width={72}
                          height={72}
                          className="size-18 rounded-xl object-cover border shadow-sm group-hover:shadow-md transition-shadow"
                        />
                        {item.quantity > 1 && (
                          <div className="absolute -top-2 -right-2 bg-primary text-primary-foreground text-xs font-bold rounded-full w-5 h-5 flex items-center justify-center shadow-lg">
                            {item.quantity}
                          </div>
                        )}
                      </div>

                      <div className="flex-1 min-w-0 space-y-1">
                        <p className="font-semibold text-sm leading-tight line-clamp-1">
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
                        <p className="text-sm font-bold text-primary">
                          {formatPrice(getCartLineTotal(item))}
                        </p>
                        {item.bundleDiscount && item.bundleDiscount > 0 && (
                          <div className="inline-block bg-green-100 dark:bg-green-950/50 px-2 py-1 rounded-full">
                            <span className="text-[10px] text-green-700 dark:text-green-400 font-bold">
                              💚 Saved {formatPrice(item.bundleDiscount)}
                            </span>
                          </div>
                        )}
                        {item.stockAvailable <= 5 && (
                          <span className="text-[10px] text-amber-600 font-medium bg-amber-50 px-2 py-0.5 rounded-full">
                            Only {item.stockAvailable} left
                          </span>
                        )}
                      </div>

                      <div className="flex flex-col items-end gap-2 shrink-0">
                        <div className="flex items-center gap-1 bg-muted/50 rounded-full p-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-10 w-10 xs:h-11 xs:w-11 min-h-10 min-w-10 xs:min-h-11 xs:min-w-11 rounded-lg xs:rounded-full hover:bg-muted transition-colors"
                            disabled={item.quantity <= 1}
                            onClick={() => {
                              if (item.bundleQuantity != null) {
                                toast.info("Changing quantity removes bundle pricing; regular unit pricing will apply.");
                              }
                              updateQuantity(item.cartLineId, item.quantity - 1);
                            }}
                            aria-label="Decrease quantity"
                          >
                            <Minus className="size-4 xs:size-4.5" />
                          </Button>
                          <span className="w-6 text-center text-sm font-medium tabular-nums">
                            {item.quantity}
                          </span>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-10 w-10 xs:h-11 xs:w-11 min-h-10 min-w-10 xs:min-h-11 xs:min-w-11 rounded-lg xs:rounded-full hover:bg-muted transition-colors"
                            disabled={item.quantity >= item.stockAvailable}
                            onClick={() => {
                              if (item.bundleQuantity != null) {
                                toast.info("Changing quantity removes bundle pricing; regular unit pricing will apply.");
                              }
                              updateQuantity(item.cartLineId, item.quantity + 1);
                            }}
                            aria-label="Increase quantity"
                          >
                            <Plus className="size-4 xs:size-4.5" />
                          </Button>
                        </div>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-10 w-10 xs:h-11 xs:w-11 min-h-10 min-w-10 xs:min-h-11 xs:min-w-11 rounded-lg xs:rounded-full text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-all"
                          onClick={() => removeItem(item.cartLineId)}
                          aria-label={`Remove ${item.productName}`}
                        >
                          <Trash2 className="size-4 xs:size-5" />
                        </Button>
                      </div>
                    </div>
                    {index < items.length - 1 && (
                      <Separator className="my-2 opacity-50" />
                    )}
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>

            <div className="mt-auto border-t bg-background px-6 pt-6 pb-8">
              {/* Custom progress bar - no Progress import needed */}
              <div className="mb-6 space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground flex items-center gap-2">
                    <Truck className="size-4" />
                    {isFreeShipping ? (
                      <span className="text-green-600 font-medium">✨ Free Shipping</span>
                    ) : (
                      <span>Add {formatPrice(FREE_SHIPPING_THRESHOLD - subtotal)} more for free shipping</span>
                    )}
                  </span>
                  {isFreeShipping && (
                    <span className="font-medium text-green-600">Free!</span>
                  )}
                </div>
                {/* Custom progress bar */}
                <div className="h-2 w-full bg-muted rounded-full overflow-hidden">
                  <div
                    className="h-full bg-primary rounded-full transition-all duration-500 ease-out"
                    style={{ width: `${isFreeShipping ? 100 : Math.min(shippingProgress, 100)}%` }}
                  />
                </div>
              </div>

              <div className="space-y-2 mb-4">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Subtotal</span>
                  <span className="font-medium">{formatPrice(subtotal)}</span>
                </div>
                {bundleDiscount > 0 && (
                  <div className="flex items-center justify-between text-sm bg-green-50 dark:bg-green-950/30 px-3 py-2 rounded-lg">
                    <span className="text-green-700 dark:text-green-400 font-medium flex items-center gap-2">
                      <span>✨ Bundle Savings</span>
                    </span>
                    <span className="font-bold text-green-700 dark:text-green-400">
                      -{formatPrice(bundleDiscount)}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Delivery</span>
                  <span className="font-medium text-green-600">Free</span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Taxes</span>
                  <span className="font-medium text-green-600">₹0.00</span>
                </div>
                <Separator className="my-2" />
                <div className="flex items-center justify-between text-lg font-bold">
                  <span>Total</span>
                  <span className="text-primary">{formatPrice(total)}</span>
                </div>
              </div>

              <div className="space-y-3">
                <Button
                  className="w-full min-h-13 rounded-2xl text-base font-semibold shadow-lg shadow-primary/25 hover:shadow-xl transition-all"
                  onClick={handleCheckout}
                >
                  Proceed to Checkout
                  <ArrowRight className="size-5 ml-2 group-hover:translate-x-1 transition-transform" />
                </Button>

                <div className="flex items-center justify-center gap-4">
                  <Button
                    variant="ghost"
                    className="min-h-11 text-sm text-muted-foreground hover:text-foreground"
                    onClick={handleContinueShopping}
                  >
                    Continue Shopping
                  </Button>
                  <Button
                    variant="ghost"
                    className="min-h-11 text-sm text-muted-foreground hover:text-destructive"
                    onClick={() => {
                      if (confirm("Are you sure you want to clear your cart?")) {
                        clearCart();
                      }
                    }}
                  >
                    Clear Cart
                  </Button>
                </div>

                <div className="flex items-center justify-center gap-6 pt-2">
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Shield className="size-3.5" />
                    <span>Secure Checkout</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Heart className="size-3.5" />
                    <span>100% Safe</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Truck className="size-3.5" />
                    <span>Free Returns</span>
                  </div>
                </div>
              </div>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}