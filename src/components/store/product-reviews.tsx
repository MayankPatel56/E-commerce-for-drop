"use client";

import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { PenSquare, LogIn, Star, Package } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { motion, AnimatePresence } from "framer-motion";
import { useRouter } from "next/navigation";

interface Review {
  id: number;
  rating: number;
  title: string | null;
  comment: string | null;
  reviewedAt: string | Date;
  customerName: string;
}

interface ProductReviewsProps {
  productId: number;
  reviews: Review[];
  reviewCount: number;
  averageRating: number;
  isAuthenticated?: boolean;
}

function StarRating({ rating, size = "sm", showLabel = false }: { rating: number; size?: "sm" | "md" | "lg"; showLabel?: boolean }) {
  const sizeMap = { sm: "size-3 sm:size-3.5", md: "size-4 sm:size-5", lg: "size-5 sm:size-6" };
  const iconClass = sizeMap[size] || sizeMap.sm;

  return (
    <div className="flex items-center gap-1 sm:gap-1.5">
      <div className="flex items-center gap-0.5">
        {[1, 2, 3, 4, 5].map((star) => {
          const filled = star <= Math.round(rating);
          return (
            <Star
              key={star}
              className={`${iconClass} ${
                filled
                  ? "fill-yellow-400 text-yellow-400"
                  : "fill-muted/30 text-muted/30"
              } transition-colors`}
            />
          );
        })}
      </div>
      {showLabel && (
        <span className="text-xs sm:text-sm font-medium text-foreground">{rating.toFixed(1)}</span>
      )}
    </div>
  );
}

function formatDate(dateStr: string | Date): string {
  try {
    return new Date(dateStr).toLocaleDateString("en-IN", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  } catch {
    return String(dateStr);
  }
}

function getInitials(name: string): string {
  return name
    .split(" ")
    .map((w) => w[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

function ReviewForm({ productId, onSubmitted }: { productId: number; onSubmitted: () => void }) {
  const [rating, setRating] = useState(0);
  const [hoveredStar, setHoveredStar] = useState(0);
  const [title, setTitle] = useState("");
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const handleSubmit = async () => {
    if (rating === 0) { setFormError("Please select a rating"); return; }
    if (!comment.trim()) { setFormError("Please write a comment"); return; }
    setFormError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId,
          rating,
          title: title.trim() || undefined,
          comment: comment.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || "Failed to submit review");
        return;
      }
      setSuccess(true);
      setTimeout(() => onSubmitted(), 2000);
    } catch {
      setFormError("Failed to submit review");
    } finally {
      setSubmitting(false);
    }
  };

  if (success) {
    return (
      <Alert className="mb-4 border-green-200 bg-green-50 rounded-lg sm:rounded-xl">
        <AlertDescription className="text-green-700 text-sm sm:text-base">
          ✅ Review submitted successfully! It will appear after admin approval.
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-xl sm:rounded-2xl border bg-card/50 backdrop-blur-sm p-4 sm:p-6 space-y-4 sm:space-y-5 mb-4"
    >
      <h3 className="text-base sm:text-lg font-semibold flex items-center gap-2">
        <PenSquare className="h-4 w-4 sm:h-5 sm:w-5 text-primary" />
        Write Your Review
      </h3>

      {formError && (
        <p className="text-sm text-destructive bg-destructive/10 px-3 sm:px-4 py-2 rounded-lg">
          {formError}
        </p>
      )}

      <div className="space-y-2">
        <Label className="text-sm font-medium">Rating</Label>
        <div className="flex items-center gap-0.5 sm:gap-1">
          {[1, 2, 3, 4, 5].map((star) => (
            <button
              key={star}
              type="button"
              className="p-1.5 min-h-10 min-w-10 sm:min-h-11 sm:min-w-11 flex items-center justify-center rounded-full hover:bg-yellow-50 transition-all"
              onMouseEnter={() => setHoveredStar(star)}
              onMouseLeave={() => setHoveredStar(0)}
              onClick={() => setRating(star)}
              aria-label={`Rate ${star} star${star > 1 ? "s" : ""}`}
            >
              <Star
                size={24}
                className={`transition-all sm:size-7 ${
                  star <= (hoveredStar || rating)
                    ? "fill-yellow-400 text-yellow-400 scale-110"
                    : "fill-muted/30 text-muted/30"
                }`}
              />
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="review-title" className="text-sm font-medium">Title (optional)</Label>
        <Input
          id="review-title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Summarize your experience"
          maxLength={100}
          className="rounded-lg sm:rounded-xl min-h-10 sm:min-h-11"
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="review-comment" className="text-sm font-medium">Comment</Label>
        <Textarea
          id="review-comment"
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="Tell us about your experience with this product..."
          rows={4}
          maxLength={1000}
          className="rounded-lg sm:rounded-xl"
        />
        <p className="text-xs text-muted-foreground text-right">
          {comment.length}/1000
        </p>
      </div>

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 sm:gap-3 pt-2">
        <Button
          onClick={handleSubmit}
          disabled={submitting}
          className="min-h-11 sm:min-h-12 px-6 sm:px-8 rounded-full w-full sm:w-auto"
        >
          {submitting ? <Package className="h-4 w-4 animate-spin mr-2" /> : null}
          {submitting ? "Submitting..." : "Submit Review"}
        </Button>
        <Button variant="ghost" onClick={onSubmitted} className="min-h-11 sm:min-h-12 rounded-full w-full sm:w-auto">
          Cancel
        </Button>
      </div>
    </motion.div>
  );
}

function ProductReviews({ productId, reviews, reviewCount, averageRating, isAuthenticated }: ProductReviewsProps) {
  const router = useRouter();
  const [showReviewForm, setShowReviewForm] = useState(false);

  return (
    <motion.section
      className="space-y-4 sm:space-y-6"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: 0.2 }}
    >
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 sm:gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold">
            Customer Reviews
            <span className="ml-2 text-sm sm:text-base font-normal text-muted-foreground">
              ({reviewCount})
            </span>
          </h2>
          {reviewCount > 0 && (
            <div className="flex items-center gap-2 mt-1">
              <StarRating rating={averageRating} size="md" showLabel />
            </div>
          )}
        </div>
        {isAuthenticated ? (
          <Button
            variant="outline"
            className="min-h-11 sm:min-h-12 gap-2 rounded-full px-4 sm:px-6 border-2 hover:bg-primary hover:text-primary-foreground transition-all w-full sm:w-auto text-sm"
            onClick={() => setShowReviewForm(true)}
          >
            <PenSquare className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            Write a Review
          </Button>
        ) : (
          <Button
            variant="outline"
            className="min-h-11 sm:min-h-12 gap-2 rounded-full px-4 sm:px-6 border-2 w-full sm:w-auto text-sm"
            onClick={() => router.push("/login")}
          >
            <LogIn className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            Login to Review
          </Button>
        )}
      </div>

      <AnimatePresence>
        {showReviewForm && (
          <ReviewForm
            productId={productId}
            onSubmitted={() => setShowReviewForm(false)}
          />
        )}
      </AnimatePresence>

      {reviews.length > 0 ? (
        <div className="space-y-3 sm:space-y-4">
          {reviews.map((review, index) => (
            <motion.div
              key={review.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.05 }}
              className="rounded-xl sm:rounded-2xl border bg-card/50 backdrop-blur-sm p-4 sm:p-5 space-y-2.5 sm:space-y-3 hover:shadow-md transition-shadow"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-center gap-2 sm:gap-3">
                  <div className="flex size-8 sm:size-10 items-center justify-center rounded-full bg-primary/10 text-primary font-bold text-xs sm:text-sm">
                    {getInitials(review.customerName)}
                  </div>
                  <div>
                    <p className="text-sm font-medium">{review.customerName}</p>
                    <p className="text-[10px] sm:text-xs text-muted-foreground">
                      {formatDate(review.reviewedAt)}
                    </p>
                  </div>
                </div>
                <StarRating rating={review.rating} size="sm" />
              </div>

              {review.title && (
                <p className="text-sm font-semibold">{review.title}</p>
              )}
              {review.comment && (
                <p className="text-sm text-muted-foreground leading-relaxed">
                  {review.comment}
                </p>
              )}
            </motion.div>
          ))}
        </div>
      ) : (
        <div className="py-10 sm:py-12 text-center border rounded-xl sm:rounded-2xl bg-muted/10">
          <Package className="size-10 sm:size-12 text-muted-foreground mx-auto mb-2 sm:mb-3" />
          <p className="text-sm sm:text-base text-muted-foreground px-4">No reviews yet. Be the first to review this product!</p>
        </div>
      )}
    </motion.section>
  );
}

export default ProductReviews;
