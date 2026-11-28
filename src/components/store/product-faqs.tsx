"use client";

import React, { useEffect, useState } from "react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { HelpCircle } from "lucide-react";
import { motion } from "framer-motion";

interface FaqItem {
  id: number;
  question: string;
  answer: string;
  displayOrder: number;
}

function ProductFaqs() {
  const [faqs, setFaqs] = useState<FaqItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchFaqs() {
      try {
        const res = await fetch("/api/faq");
        if (res.ok) {
          const data = await res.json();
          const items = Array.isArray(data) ? data : [];
          items.sort((a: FaqItem, b: FaqItem) => a.displayOrder - b.displayOrder);
          setFaqs(items);
        }
      } catch {
        // Silently fail
      } finally {
        setLoading(false);
      }
    }
    fetchFaqs();
  }, []);

  if (loading || faqs.length === 0) {
    return null;
  }

  return (
    <motion.section
      className="space-y-4 sm:space-y-6 pt-6"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: 0.3 }}
    >
      <div className="flex items-center gap-2">
        <HelpCircle className="size-5 text-primary" />
        <h2 className="text-xl sm:text-2xl font-bold">Frequently Asked Questions</h2>
      </div>

      <Accordion type="single" collapsible className="w-full space-y-2">
        {faqs.map((faq) => (
          <AccordionItem
            key={faq.id}
            value={`faq-${faq.id}`}
            className="border rounded-xl px-4 bg-card/50 backdrop-blur-sm"
          >
            <AccordionTrigger className="text-sm sm:text-base font-semibold py-4 text-left hover:no-underline">
              {faq.question}
            </AccordionTrigger>
            <AccordionContent className="text-sm text-muted-foreground pb-4 leading-relaxed">
              {faq.answer}
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </motion.section>
  );
}
export default ProductFaqs;
