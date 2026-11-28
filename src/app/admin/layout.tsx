"use client";

import { Suspense, useState, useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";
import { AdminSidebar } from "@/components/admin/admin-sidebar";
import { Button } from "@/components/ui/button";
import { Menu, X } from "lucide-react";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { signOut } from "next-auth/react";

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);

  // Check admin auth on mount
  useEffect(() => {
    const checkAdmin = async () => {
      try {
        const res = await fetch("/api/admin/auth-check", { cache: "no-store" });
        if (!res.ok) {
          router.replace("/login");
          return;
        }
        setIsAdmin(true);
      } catch {
        router.replace("/login");
      }
    };
    checkAdmin();
  }, [router]);

  if (isAdmin === null) {
    return (
      <div className="flex h-screen w-full items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-2 border-primary border-t-transparent" />
      </div>
    );
  }
  if (!isAdmin) return null; // Not authorized (redirecting)

  // Extract the current view from the pathname
  const pathParts = pathname.split("/").filter(Boolean);
  const activeView = pathParts[1] || "dashboard";

  const handleViewChange = (view: string) => {
    if (view === "logout") {
      setMobileOpen(false);
      signOut({ callbackUrl: "/login" });
      return;
    }
    router.push(`/admin/${view}`);
    setMobileOpen(false);
  };

  return (
    <div className="flex h-screen w-full bg-background overflow-hidden">
      
      {/* ── DESKTOP SIDEBAR ── */}
      <div className="hidden lg:flex">
        <AdminSidebar
          activeView={activeView}
          onViewChange={handleViewChange}
          onLogout={() => handleViewChange("logout")}
        />
      </div>

      {/* ── MAIN CONTENT AREA ── */}
      <div className="flex-1 flex flex-col min-w-0">
        
        {/* Mobile Topbar */}
        <div className="lg:hidden flex items-center h-14 px-4 border-b bg-background shrink-0">
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="mr-2">
                <Menu className="h-5 w-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="p-0 w-64">
              {/* Mobile Sidebar wahi component use karega jo desktop use kar raha hai */}
              <AdminSidebar
                activeView={activeView}
                onViewChange={handleViewChange}
                onLogout={() => handleViewChange("logout")}
              />
            </SheetContent>
          </Sheet>
          <span className="font-semibold text-sm">Admin Panel</span>
        </div>

        {/* Page Content */}
        <main className="flex-1 p-6 overflow-y-auto">
          <Suspense fallback={<div className="p-8 text-center">Loading...</div>}>
            {children}
          </Suspense>
        </main>
      </div>
    </div>
  );
}