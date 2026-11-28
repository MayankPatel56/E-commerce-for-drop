"use client";

import Image from "next/image";
import { motion } from "framer-motion";
import { Separator } from "@/components/ui/separator";
import { useStoreNavigate } from "@/hooks/useStoreNavigate";
import {
  Instagram,
  Facebook,
  Twitter,
  Youtube,
  ArrowUpRight,
} from "lucide-react";

interface StoreFooterProps {
  footer: {
    contact_text?: string;
    social_links?: {
      instagram?: string;
      facebook?: string;
      twitter?: string;
      youtube?: string;
    };
    copyright_text?: string;
  } | null;
}

const QUICK_LINKS = [
  { id: "home", label: "Home" },
  { id: "shop", label: "Shop" },
  { id: "track-order", label: "Track Order" },
  { id: "faq", label: "FAQ" },
  { id: "about", label: "About Us" },
] as const;

const LEGAL_LINKS = [
  { id: "privacy", label: "Privacy Policy" },
  { id: "terms", label: "Terms & Conditions" },
  { id: "returns", label: "Return Policy" },
] as const;

export function StoreFooter({ footer }: StoreFooterProps) {
  const navigate = useStoreNavigate();
  const copyrightText =
    footer?.copyright_text ?? `© ${new Date().getFullYear()} Indicore Originals. All rights reserved.`;
  
  const instagramUrl = footer?.social_links?.instagram ?? "";
  const facebookUrl = footer?.social_links?.facebook ?? "";
  const twitterUrl = footer?.social_links?.twitter ?? "";
  const youtubeUrl = footer?.social_links?.youtube ?? "";

  const socialLinks = [
    { url: instagramUrl, icon: Instagram, label: "Instagram", color: "hover:text-pink-500" },
    { url: facebookUrl, icon: Facebook, label: "Facebook", color: "hover:text-blue-500" },
    { url: twitterUrl, icon: Twitter, label: "Twitter", color: "hover:text-sky-400" },
    { url: youtubeUrl, icon: Youtube, label: "YouTube", color: "hover:text-red-500" },
  ].filter((link) => link.url);

  return (
    <footer className="relative border-t border-white/5 bg-gradient-to-b from-black via-black to-neutral-900 text-white/70 overflow-hidden">
      {/* Background decoration */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-24 -right-24 h-64 w-64 rounded-full bg-orange-500/5 blur-3xl" />
        <div className="absolute -bottom-24 -left-24 h-64 w-64 rounded-full bg-purple-500/5 blur-3xl" />
      </div>

      {/* Main footer content - Padding reduced from py-12/16 to py-8/10 */}
      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4 lg:gap-8">
          
          {/* Column 1: Brand - Made text smaller and tighter */}
          <motion.div
            className="space-y-3"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
          >
            <Image
              src="/logo.png"
              alt="Indicore Originals"
              width={343}
              height={120}
              className="h-8 w-auto object-contain"
            />
            <p className="text-xs text-white/50 leading-relaxed max-w-xs">
              Curated original products crafted with quality and care. Discover
              unique items that stand out from the crowd.
            </p>
            <div className="flex items-center gap-2 pt-1">
              <span className="flex h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <span className="text-[11px] text-white/40">Curated with care</span>
            </div>
          </motion.div>

          {/* Column 2: Quick Links - Reduced vertical spacing */}
          <motion.div
            className="space-y-3"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.1 }}
          >
            <h3 className="text-xs font-semibold uppercase tracking-wider text-white/90">
              Quick Links
            </h3>
            <nav aria-label="Footer navigation">
              <ul className="space-y-1">
                {QUICK_LINKS.map((link) => (
                  <li key={link.id}>
                    <button
                      type="button"
                      onClick={() => navigate(link.id)}
                      className="group flex items-center gap-2 text-sm text-white/50 hover:text-orange-400 transition-all duration-200 py-1 w-full text-left"
                    >
                      <span>{link.label}</span>
                      <ArrowUpRight className="h-3 w-3 opacity-0 group-hover:opacity-100 transition-all group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                    </button>
                  </li>
                ))}
              </ul>
            </nav>
          </motion.div>

          {/* Column 3: Legal - Reduced vertical spacing */}
          <motion.div
            className="space-y-3"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.2 }}
          >
            <h3 className="text-xs font-semibold uppercase tracking-wider text-white/90">
              Legal
            </h3>
            <nav aria-label="Legal links">
              <ul className="space-y-1">
                {LEGAL_LINKS.map((link) => (
                  <li key={link.id}>
                    <button
                      type="button"
                      onClick={() => navigate(link.id)}
                      className="group flex items-center gap-2 text-sm text-white/50 hover:text-orange-400 transition-all duration-200 py-1 w-full text-left"
                    >
                      <span>{link.label}</span>
                      <ArrowUpRight className="h-3 w-3 opacity-0 group-hover:opacity-100 transition-all group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                    </button>
                  </li>
                ))}
              </ul>
            </nav>
          </motion.div>

          {/* Column 4: Social (If available) */}
          {socialLinks.length > 0 && (
             <motion.div
             className="space-y-3"
             initial={{ opacity: 0, y: 20 }}
             animate={{ opacity: 1, y: 0 }}
             transition={{ duration: 0.5, delay: 0.3 }}
           >
             <h3 className="text-xs font-semibold uppercase tracking-wider text-white/90">
               Follow Us
             </h3>
             <div className="flex items-center gap-2">
                {socialLinks.map((social) => {
                  const Icon = social.icon;
                  return (
                    <a
                      key={social.label}
                      href={social.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`group flex items-center justify-center h-9 w-9 rounded-full bg-white/5 text-white/50 transition-all duration-300 hover:bg-white/10 ${social.color}`}
                      aria-label={`Follow us on ${social.label}`}
                    >
                      <Icon className="h-4 w-4 group-hover:scale-110 transition-transform" />
                    </a>
                  );
                })}
             </div>
           </motion.div>
          )}

        </div>
      </div>

      {/* Bottom bar - Reduced padding */}
      <Separator className="bg-white/5" />
      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-4">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-2">
          <p className="text-[11px] text-white/40 text-center sm:text-left">
            {copyrightText}
          </p>
          <div className="flex items-center gap-3 text-[11px] text-white/30">
            <span>Made with ❤️ in India</span>
            <span className="hidden sm:inline">|</span>
            <span className="flex items-center gap-1">
              <span className="relative flex h-1.5 w-1.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-500" />
              </span>
              Live
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
}