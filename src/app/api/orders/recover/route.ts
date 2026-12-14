import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { createHash } from "node:crypto";
import { z } from "zod";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";

const recoveryRequestSchema = z.object({
  email: z.string().trim().email(),
  fingerprint: z.string().regex(/^[0-9a-f]{64}$/i),
});

function isJsonObject(value: Prisma.JsonValue): value is Prisma.JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function POST(request: NextRequest) {
  const parsedKey = z.string().uuid().safeParse(request.headers.get("x-idempotency-key"));
  if (!parsedKey.success) {
    return NextResponse.json(
      { error: "A valid idempotency key is required.", code: "INVALID_IDEMPOTENCY_KEY" },
      { status: 400 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid recovery request.", code: "INVALID_RECOVERY_REQUEST" },
      { status: 400 }
    );
  }

  const parsedBody = recoveryRequestSchema.safeParse(body);
  if (!parsedBody.success) {
    return NextResponse.json(
      { error: "Enter the checkout email to recover this order.", code: "INVALID_RECOVERY_REQUEST" },
      { status: 400 }
    );
  }

  const email = parsedBody.data.email.toLowerCase();
  const session = await getServerSession(authOptions);
  const sessionEmail = session?.user?.email?.trim().toLowerCase();
  const isAuthenticatedCheckout = sessionEmail === email;
  const scopeHash = createHash("sha256")
    .update(`${isAuthenticatedCheckout ? "authenticated" : "guest"}\0${email}`)
    .digest("hex");

  const attempt = await db.orderIdempotency.findUnique({
    where: { idempotencyKey: parsedKey.data.toLowerCase() },
    select: {
      scopeHash: true,
      requestFingerprint: true,
      orderId: true,
      response: true,
    },
  });

  if (!attempt) {
    return NextResponse.json(
      {
        error: "The order status is not yet available. Keep this checkout attempt and try recovery again.",
        code: "RECOVERY_STATUS_UNKNOWN",
      },
      { status: 503 }
    );
  }

  if (attempt.scopeHash !== scopeHash) {
    return NextResponse.json(
      { error: "This checkout identity cannot recover the order.", code: "IDEMPOTENCY_SCOPE_MISMATCH" },
      { status: 409 }
    );
  }

  if (attempt.requestFingerprint !== parsedBody.data.fingerprint) {
    return NextResponse.json(
      { error: "This recovery proof does not match the checkout attempt.", code: "IDEMPOTENCY_CONFLICT" },
      { status: 409 }
    );
  }

  if (attempt.orderId === null || !attempt.response || !isJsonObject(attempt.response)) {
    return NextResponse.json(
      {
        error: "The order is still being resolved. Keep this checkout attempt and try again.",
        code: "IDEMPOTENCY_IN_PROGRESS",
      },
      { status: 503 }
    );
  }

  return NextResponse.json({ ...attempt.response, duplicate: true });
}
