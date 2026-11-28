"use client";

import React, { useCallback } from "react";
import { signOut } from "next-auth/react";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import {
  LayoutDashboard,
  Package,
  ClipboardList,
  MessageSquare,
  LogOut,
  Store,
  Home,
  Settings,
  Users,
} from "lucide-react";

interface AdminSidebarProps {
  activeView: string;
  onViewChange: (view: string) => void;
  onLogout?: () => void;
}

const NAV_ITEMS = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "orders", label: "Orders", icon: ClipboardList },
  { id: "products", label: "Products", icon: Package },
  { id: "reviews", label: "Reviews", icon: MessageSquare },
] as const;

const CMS_ITEMS = [
  { id: "homepage", label: "Homepage", icon: Home },
  { id: "settings", label: "Settings", icon: Settings },
] as const;

const DATA_ITEMS = [
  { id: "customers", label: "Customers", icon: Users },
] as const;

function NavContent({
  activeView,
  onViewChange,
  onLogout,
}: {
  activeView: string;
  onViewChange: (view: string) => void;
  onLogout?: () => void;
}) {
  // ✅ Stable callbacks to prevent re-renders
  const handleLogout = useCallback(() => {
    if (onLogout) {
      onLogout();
    } else {
      signOut({ callbackUrl: "/" });
    }
  }, [onLogout]);

  return (
    <div className="flex flex-col h-full">
      {/* Logo */}
      <div className="flex items-center gap-2 px-4 py-5">
        <Store className="h-6 w-6 text-primary shrink-0" />
        <span className="text-lg font-bold tracking-tight whitespace-nowrap">
          Indicore Originals
        </span>
      </div>

      <Separator />

      {/* Navigation */}
      <nav className="flex-1 px-3 py-4 overflow-auto" aria-label="Admin navigation">
        <ul className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeView === item.id;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => onViewChange(item.id)}
                  className={`flex items-center gap-3 w-full rounded-md px-3 py-2.5 text-sm font-medium transition-colors min-h-11 text-left ${
                    isActive
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                  }`}
                  aria-current={isActive ? "page" : undefined}
                >
                  <Icon className="h-5 w-5 shrink-0" />
                  <span>{item.label}</span>
                </button>
              </li>
            );
          })}
        </ul>

        <div className="my-3">
          <p className="px-3 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/60 mb-1">Content</p>
          <ul className="space-y-1">
            {CMS_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeView === item.id;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => onViewChange(item.id)}
                    className={`flex items-center gap-3 w-full rounded-md px-3 py-2.5 text-sm font-medium transition-colors min-h-11 text-left ${
                      isActive
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                    }`}
                    aria-current={isActive ? "page" : undefined}
                  >
                    <Icon className="h-5 w-5 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="mb-3">
          <p className="px-3 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/60 mb-1">Data</p>
          <ul className="space-y-1">
            {DATA_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeView === item.id;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => onViewChange(item.id)}
                    className={`flex items-center gap-3 w-full rounded-md px-3 py-2.5 text-sm font-medium transition-colors min-h-11 text-left ${
                      isActive
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                    }`}
                    aria-current={isActive ? "page" : undefined}
                  >
                    <Icon className="h-5 w-5 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </nav>

      <Separator />

      {/* Logout */}
      <div className="px-3 py-4">
        <Button
          variant="ghost"
          className="w-full justify-start gap-3 min-h-11 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
          onClick={handleLogout}
        >
          <LogOut className="h-5 w-5 shrink-0" />
          <span>Logout</span>
        </Button>
      </div>
    </div>
  );
}

// ✅ Memoize NavContent to prevent unnecessary re-renders
const MemoizedNavContent = React.memo(NavContent);

export function AdminSidebar({ activeView, onViewChange, onLogout }: AdminSidebarProps) {
  // ✅ Stable callbacks
  const handleViewChange = useCallback((view: string) => {
    onViewChange(view);
  }, [onViewChange]);

  return (
    <aside className="flex flex-col w-56 border-r bg-background">
      <MemoizedNavContent
        activeView={activeView}
        onViewChange={handleViewChange}
        onLogout={onLogout}
      />
    </aside>
  );
}