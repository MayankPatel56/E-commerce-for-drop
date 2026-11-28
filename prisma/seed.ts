import { config } from "dotenv";
config();

import bcrypt from "bcryptjs";
import { PrismaClient, Prisma } from "@prisma/client";

type ProductWithRelations = Prisma.ProductGetPayload<{
  include: { variants: true };
}>;


const db = new PrismaClient();

async function seed() {
  // Refuse to run unless explicitly allowed
  if (process.env.ALLOW_SEED !== "true") {
    console.error("❌ Seed refused: set ALLOW_SEED=true to run");
    process.exit(1);
  }

  console.log("🌱 Seeding database...");

  // 1. Create admin user (password from env only — never logged)
  const adminPasswordPlain = process.env.SEED_ADMIN_PASSWORD;
  if (!adminPasswordPlain) {
    throw new Error("SEED_ADMIN_PASSWORD env variable is required to run the seed script");
  }
  const adminPassword = await bcrypt.hash(adminPasswordPlain, 10);

  const adminUser = await db.user.upsert({
    where: { email: "admin@indicoreoriginals.com" },
    update: { password: adminPassword },
    create: {
      email: "admin@indicoreoriginals.com",
      name: "Indicore Admin",
      password: adminPassword,
      customer: {
        create: {
          email: "admin@indicoreoriginals.com",
          name: "Indicore Admin",
          phone: "9999999999",
          role: "admin",
          isRegistered: true,
          emailConsentGiven: false,
        },
      },
    },
    include: { customer: true },
  });

  console.log(`✅ Admin user created: ${adminUser.email} (role: ${adminUser.customer?.role})`);

  // 2. Seed default settings (no email config — V1 sends no emails)
  // Uses native Json type — no JSON.stringify needed
  const defaultSettings = [
    { key: "cod_min_order", value: { value: 299 } },
    { key: "cod_max_order", value: { value: 50000 } },
    { key: "store_name", value: { value: "Indicore Originals" } },
    { key: "store_email", value: { value: "support@indicoreoriginals.com" } },
    { key: "store_phone", value: { value: "+91XXXXXXXXXX" } },
    {
      key: "social_links",
      value: {
        instagram: "https://instagram.com/indicore",
        facebook: "https://facebook.com/indicore",
      },
    },
  ];

  for (const setting of defaultSettings) {
    await db.setting.upsert({
      where: { key: setting.key },
      update: { value: setting.value },
      create: setting,
    });
  }

  console.log("✅ Settings seeded (6 keys)");

  // 3. Seed homepage content singleton (includes customer_reviews — Resolution #6)
  // Uses native Json type — no JSON.stringify needed
  const homepageContentData = {
  heroBanner: {
    image_url: "/Hero-bana.png",
    text: "Welcome to Indicore Originals",
    cta_text: "Shop Now",
    cta_link: "/shop",
  },
  featuredProductIds: [],
  whyChooseUs: [
    { icon: "truck", title: "Free Shipping", description: "On orders above ₹299" },
    { icon: "shield-check", title: "Secure Payments", description: "COD available" },
    { icon: "refresh-cw", title: "Easy Returns", description: "Hassle-free return policy" },
    { icon: "headphones", title: "24/7 Support", description: "We're here to help" },
  ],
  customerReviews: { max_reviews_to_show: 6 },
  footer: {
    contact_text: "support@indicoreoriginals.com",
    social_links: {
      instagram: "https://instagram.com/indicore",
      facebook: "https://facebook.com/indicore",
    },
    copyright_text: "© 2026 Indicore Originals. All rights reserved.",
  },
};

await db.homepageContent.upsert({
  where: { id: 1 },
  update: homepageContentData,   // ✅ now actually updates on re-seed
  create: { id: 1, ...homepageContentData },
});
  console.log("✅ Homepage content singleton seeded (id: 1)");

  // ─── Phase 3: Seed sample storefront data ──────────────────────────────

  // 4. Seed FAQs
  const faqs = [
    { question: "What payment methods do you accept?", answer: "We currently accept Cash on Delivery (COD) for all orders. Pay when your order arrives at your doorstep.", displayOrder: 1 },
    { question: "How long does delivery take?", answer: "Standard delivery takes 5-7 business days across India. You will receive updates via phone from our team.", displayOrder: 2 },
    { question: "Can I return or exchange a product?", answer: "Yes! We offer hassle-free returns within 7 days of delivery. Contact us via phone or WhatsApp to initiate a return.", displayOrder: 3 },
    { question: "How do I track my order?", answer: "You can track your order using the Order ID and email address on our Track Order page. Our team also provides updates via phone.", displayOrder: 4 },
    { question: "Do you ship across India?", answer: "Yes, we ship to all pin codes across India. Free shipping on orders above ₹299.", displayOrder: 5 },
    { question: "How can I contact customer support?", answer: "You can reach us via email at support@indicoreoriginals.com or message us on Instagram @indicore for quick support.", displayOrder: 6 },
  ];

  for (const faq of faqs) {
    await db.faq.upsert({
      where: { id: faq.displayOrder },
      update: { question: faq.question, answer: faq.answer },
      create: faq,
    });
  }
  console.log(`✅ FAQs seeded (${faqs.length})`);

  // 5. Seed sample products with variants
  const productsData = [
    {
      name: "Classic Black T-Shirt",
      slug: "classic-black-tshirt",
      description: "A timeless black t-shirt crafted from premium 100% cotton. Features a relaxed fit with a soft hand feel, perfect for everyday wear. Durable stitching and color that lasts.",
      price: 599,
      primaryImage: "",
      isPublished: true,
      variants: [
        { sku: "CBT-S", variantType: "size", variantValue: "S", stockQuantity: 15 },
        { sku: "CBT-M", variantType: "size", variantValue: "M", stockQuantity: 20 },
        { sku: "CBT-L", variantType: "size", variantValue: "L", stockQuantity: 18 },
        { sku: "CBT-XL", variantType: "size", variantValue: "XL", stockQuantity: 10 },
      ],
    },
    {
      name: "White Essential Tee",
      slug: "white-essential-tee",
      description: "Your wardrobe essential — a crisp white t-shirt in premium combed cotton. Features a slim fit design with reinforced shoulders and a clean neckline.",
      price: 499,
      primaryImage: "",
      isPublished: true,
      variants: [
        { sku: "WET-S", variantType: "size", variantValue: "S", stockQuantity: 12 },
        { sku: "WET-M", variantType: "size", variantValue: "M", stockQuantity: 25 },
        { sku: "WET-L", variantType: "size", variantValue: "L", stockQuantity: 20 },
        { sku: "WET-XL", variantType: "size", variantValue: "XL", stockQuantity: 8 },
      ],
    },
    {
      name: "Midnight Blue Hoodie",
      slug: "midnight-blue-hoodie",
      description: "Stay cozy in our premium midnight blue hoodie. Made from a cotton-polyester blend with a brushed fleece interior. Features kangaroo pocket and adjustable drawstring hood.",
      price: 1299,
      primaryImage: "",
      isPublished: true,
      variants: [
        { sku: "MBH-S", variantType: "size", variantValue: "S", stockQuantity: 8 },
        { sku: "MBH-M", variantType: "size", variantValue: "M", stockQuantity: 15 },
        { sku: "MBH-L", variantType: "size", variantValue: "L", stockQuantity: 12 },
        { sku: "MBH-XL", variantType: "size", variantValue: "XL", stockQuantity: 5 },
      ],
    },
    {
      name: "Olive Green Oversized Tee",
      slug: "olive-green-oversized-tee",
      description: "Make a statement with our oversized olive green tee. Drop-shoulder design with a boxy fit. Perfect for a relaxed, street-style look.",
      price: 749,
      primaryImage: "",
      isPublished: true,
      variants: [
        { sku: "OGOT-M", variantType: "size", variantValue: "M", stockQuantity: 10 },
        { sku: "OGOT-L", variantType: "size", variantValue: "L", stockQuantity: 14 },
        { sku: "OGOT-XL", variantType: "size", variantValue: "XL", stockQuantity: 7 },
      ],
    },
    {
      name: "Charcoal Bomber Jacket",
      slug: "charcoal-bomber-jacket",
      description: "Elevate your outerwear with our charcoal bomber jacket. Water-resistant shell with quilted lining. Ribbed cuffs and hem for a classic bomber silhouette.",
      price: 2499,
      primaryImage: "",
      isPublished: true,
      variants: [
        { sku: "CBJ-M", variantType: "size", variantValue: "M", stockQuantity: 6 },
        { sku: "CBJ-L", variantType: "size", variantValue: "L", stockQuantity: 8 },
        { sku: "CBJ-XL", variantType: "size", variantValue: "XL", stockQuantity: 4 },
      ],
    },
    {
      name: "Navy Blue Polo",
      slug: "navy-blue-polo",
      description: "A classic navy blue polo shirt. Made from premium pique cotton with a two-button placket. Perfect for smart-casual occasions.",
      price: 899,
      primaryImage: "",
      isPublished: true,
      variants: [
        { sku: "NBP-S", variantType: "size", variantValue: "S", stockQuantity: 10 },
        { sku: "NBP-M", variantType: "size", variantValue: "M", stockQuantity: 18 },
        { sku: "NBP-L", variantType: "size", variantValue: "L", stockQuantity: 15 },
        { sku: "NBP-XL", variantType: "size", variantValue: "XL", stockQuantity: 8 },
      ],
    },
    {
      name: "Maroon Crew Neck Sweatshirt",
      slug: "maroon-crew-neck-sweatshirt",
      description: "Stay warm in style with our maroon crew neck sweatshirt. Heavyweight cotton blend with a soft fleece lining. Ribbed cuffs and hem for a comfortable fit.",
      price: 1099,
      primaryImage: "",
      isPublished: true,
      variants: [
        { sku: "MCNS-S", variantType: "size", variantValue: "S", stockQuantity: 5 },
        { sku: "MCNS-M", variantType: "size", variantValue: "M", stockQuantity: 12 },
        { sku: "MCNS-L", variantType: "size", variantValue: "L", stockQuantity: 9 },
        { sku: "MCNS-XL", variantType: "size", variantValue: "XL", stockQuantity: 3 },
      ],
    },
    {
      name: "Minimalist Canvas Belt",
      slug: "minimalist-canvas-belt",
      description: "Complete your look with our minimalist canvas belt. Durable canvas strap with a matte black metal buckle. Adjustable length for a perfect fit.",
      price: 349,
      primaryImage: "",
      isPublished: true,
      variants: [
        { sku: "MCB-BLK", variantType: "color", variantValue: "Black", colorHex: "#000000", stockQuantity: 20 },
        { sku: "MCB-BRN", variantType: "color", variantValue: "Brown", colorHex: "#8B4513", stockQuantity: 15 },
        { sku: "MCB-OLV", variantType: "color", variantValue: "Olive", colorHex: "#808000", stockQuantity: 10 },
      ],
    },
  ];

  const createdProducts: ProductWithRelations[] = [];
  for (const pData of productsData) {
    const product = await db.product.upsert({
      where: { slug: pData.slug },
      update: {},
      create: {
        name: pData.name,
        slug: pData.slug,
        description: pData.description,
        price: pData.price,
        primaryImage: pData.primaryImage,
        isPublished: pData.isPublished,
        variants: {
          create: pData.variants.map((v) => ({
            sku: v.sku,
            variantType: v.variantType,
            variantValue: v.variantValue,
            colorHex: v.colorHex ?? null,
            stockQuantity: v.stockQuantity ?? v.stock,
            isOutOfStock: (v.stockQuantity ?? v.stock) <= 0,
          })),
        },
      },
      include: { variants: true },
    });
    createdProducts.push(product);
  }
  console.log(`✅ Products seeded (${createdProducts.length})`);

  // 6. Update featured product IDs on homepage (first 4 products)
  // Uses native Json type — no JSON.stringify needed
  const featuredIds = createdProducts.slice(0, 4).map((p) => p.id);
  await db.homepageContent.update({
    where: { id: 1 },
    data: { featuredProductIds: featuredIds },
  });
  console.log(`✅ Featured products set (IDs: ${featuredIds.join(", ")})`);

  // 7. Seed sample approved reviews (from "delivered" customers)
  // First create a sample customer
  const reviewCustomer = await db.user.upsert({
    where: { email: "reviewer@example.com" },
    update: {},
    create: {
      email: "reviewer@example.com",
      name: "Priya Sharma",
      password: await bcrypt.hash("ReviewerPass123", 10),
      customer: {
        create: {
          email: "reviewer@example.com",
          name: "Priya Sharma",
          phone: "9876543210",
          role: "customer",
          isRegistered: true,
          emailConsentGiven: true,
        },
      },
    },
    include: { customer: true },
  });

  const customerId = reviewCustomer.customer!.id;

  // Check if sample data already exists
  const existingReviews = await db.review.count({ where: { customerId } });
  if (existingReviews > 0) {
    console.log("✅ Sample reviews already exist — skipping");
  } else {
    // Create a delivered order for review validation
    // Uses native Json type — no JSON.stringify needed
    const sampleOrder = await db.order.upsert({
      where: { orderNumber: "ORD-1700000000-ABC123" },
      update: {},
      create: {
        orderNumber: "ORD-1700000000-ABC123",
        customerId: customerId,
        status: "delivered",
        cartTotal: 599,
        shippingAddress: { street: "123 MG Road", city: "Mumbai", state: "Maharashtra", pincode: "400001" },
        consentGiven: false,
      },
    });

    // Create order item
    const firstProduct = createdProducts[0];
    const firstVariant = firstProduct.variants[0];
    await db.orderItem.create({
      data: {
        orderId: sampleOrder.id,
        variantId: firstVariant.id,
        quantity: 1,
        unitPrice: firstProduct.price,
        variantSnapshot: { type: firstVariant.variantType, value: firstVariant.variantValue },
      },
    });

    // Create sample reviews (one per product per customer due to unique constraint)
    const sampleReviews = [
      { productId: firstProduct.id, rating: 5, title: "Amazing quality!", comment: "The fabric is super soft and the fit is perfect. Will definitely buy more colors.", daysAgo: 2 },
      { productId: createdProducts[1].id, rating: 5, title: "Perfect white tee", comment: "Finally found a white tee that doesn't become see-through after washing. The cotton quality is excellent.", daysAgo: 1 },
      { productId: createdProducts[2].id, rating: 4, title: "Super cozy", comment: "The fleece lining makes it incredibly warm. Only wish it came in more colors.", daysAgo: 7 },
      { productId: createdProducts[3].id, rating: 4, title: "Great oversized fit", comment: "Love the drop-shoulder design. The olive green color is beautiful in person.", daysAgo: 3 },
    ];

    for (const r of sampleReviews) {
      await db.review.create({
        data: {
          productId: r.productId,
          customerId: customerId,
          orderId: sampleOrder.id,
          rating: r.rating,
          title: r.title,
          comment: r.comment,
          status: "approved",
          reviewedAt: new Date(Date.now() - r.daysAgo * 24 * 60 * 60 * 1000),
        },
      });
    }
    console.log(`✅ Sample reviews seeded (${sampleReviews.length})`);
  }

  console.log("🎉 Seed complete!");
}

seed()
  .catch((e) => {
    console.error("Seed failed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
  });