"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ChartNoAxesCombined,
  ChevronRight,
  ClipboardList,
  Cpu,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  ScanLine,
  Settings,
  Sun,
  Users,
  X,
} from "lucide-react";
import { IsdLabLogo } from "@/components/IsdLabLogo";
import { Footer } from "@/components/Footer";
import { useTheme } from "@/components/ThemeProvider";
import type { DeviceStatus } from "@/lib/types";

type NavItem = {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
};

type NavSection = {
  label: string;
  items: NavItem[];
};

const NAV_SECTIONS: NavSection[] = [
  {
    label: "Workspace",
    items: [
      { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
      { href: "/members", label: "Members", icon: Users },
      { href: "/attendance/records", label: "Attendance Records", icon: ClipboardList },
      { href: "/attendance/scanner-activity", label: "Scanner Activity", icon: ScanLine },
    ],
  },
  {
    label: "Management",
    items: [
      { href: "/devices", label: "Devices", icon: Cpu },
      { href: "/export", label: "Reports & Analytics", icon: ChartNoAxesCombined },
    ],
  },
  {
    label: "Preferences",
    items: [{ href: "/settings", label: "Settings", icon: Settings }],
  },
];

const PAGE_CONFIG: Record<
  string,
  { title: string; breadcrumbs: Array<{ label: string; href?: string }> }
> = {
  "/dashboard": { title: "Overview", breadcrumbs: [{ label: "Workspace" }, { label: "Overview" }] },
  "/members": { title: "Members", breadcrumbs: [{ label: "Workspace" }, { label: "Members" }] },
  "/attendance/records": {
    title: "Attendance Records",
    breadcrumbs: [{ label: "Workspace" }, { label: "Attendance Records" }],
  },
  "/attendance/scanner-activity": {
    title: "Scanner Activity",
    breadcrumbs: [{ label: "Workspace" }, { label: "Scanner Activity" }],
  },
  "/devices": { title: "Devices", breadcrumbs: [{ label: "Management" }, { label: "Devices" }] },
  "/export": {
    title: "Reports & Analytics",
    breadcrumbs: [{ label: "Management" }, { label: "Reports & Analytics" }],
  },
  "/settings": { title: "Settings", breadcrumbs: [{ label: "Preferences" }, { label: "Settings" }] },
};

function DeviceIndicator({ collapsed = false }: { collapsed?: boolean }) {
  const [status, setStatus] = useState<DeviceStatus | null>(null);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    let active = true;
    const refresh = async () => {
      try {
        const response = await fetch("/api/device-status", { cache: "no-store" });
        const payload = (await response.json()) as { status?: DeviceStatus };
        if (!active) return;
        if (!response.ok || !payload.status) {
          setStatus(null);
          setUnavailable(true);
          return;
        }
        setStatus(payload.status);
        setUnavailable(false);
      } catch {
        if (!active) return;
        setStatus(null);
        setUnavailable(true);
      }
    };

    void refresh();
    const intervalId = window.setInterval(() => void refresh(), 15_000);
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, []);

  const label = status
    ? status.is_online
      ? "Device online"
      : "Device offline"
    : unavailable
      ? "Status unavailable"
      : "Checking device";
  const dotClass = status
    ? status.is_online
      ? "bg-emerald-500"
      : "bg-red-500"
    : unavailable
      ? "bg-amber-500"
      : "bg-zinc-500";

  return (
    <div
      className={`flex items-center rounded-md border border-[var(--ds-border)] bg-[var(--ds-surface)] text-[var(--ds-text-secondary)] ${
        collapsed ? "justify-center p-2" : "gap-2 px-3 py-2"
      }`}
      role="status"
      aria-label={label}
      title={collapsed ? label : undefined}
    >
      <span className={`h-2 w-2 shrink-0 rounded-full ${dotClass}`} aria-hidden="true" />
      {!collapsed && <span className="truncate text-xs font-medium">{label}</span>}
    </div>
  );
}

function SidebarContent({
  collapsed,
  onNavigate,
}: {
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [loggingOut, setLoggingOut] = useState(false);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      onNavigate?.();
      router.push("/login");
      router.refresh();
    }
  }

  return (
    <div className="flex h-full flex-col border-r border-[var(--ds-border)] bg-[var(--ds-sidebar)]">
      <div
        className={`flex min-h-16 items-center border-b border-[var(--ds-border)] ${
          collapsed ? "justify-center px-2" : "gap-3 px-4"
        }`}
      >
        <IsdLabLogo className="h-9 w-9 shrink-0" />
        {!collapsed && (
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold tracking-tight text-[var(--ds-text)]">
              ISD Lab Attendance
            </div>
            <div className="truncate text-[11px] leading-4 text-[var(--ds-text-muted)]">
              Intelligent Systems Design Lab
            </div>
          </div>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-2 py-3" aria-label="Main navigation">
        {NAV_SECTIONS.map((section) => (
          <div key={section.label} className="mb-4">
            {!collapsed && (
              <p className="mb-1.5 px-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--ds-text-muted)]">
                {section.label}
              </p>
            )}
            <div className="space-y-1">
              {section.items.map((item) => {
                const isActive = pathname === item.href;
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={onNavigate}
                    title={collapsed ? item.label : undefined}
                    aria-current={isActive ? "page" : undefined}
                    className={`flex h-9 items-center rounded-md text-sm font-medium transition ${
                      collapsed ? "justify-center" : "gap-3 px-3"
                    } ${
                      isActive
                        ? "border border-[var(--ds-accent-border)] bg-[var(--ds-accent-soft)] text-[var(--ds-accent)]"
                        : "border border-transparent text-[var(--ds-text-secondary)] hover:bg-[var(--ds-surface-hover)] hover:text-[var(--ds-text)]"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="space-y-2 border-t border-[var(--ds-border)] p-2">
        <DeviceIndicator collapsed={collapsed} />
        <button
          type="button"
          role="switch"
          aria-checked={theme === "dark"}
          onClick={toggleTheme}
          title={collapsed ? (theme === "dark" ? "Dark mode" : "Light mode") : undefined}
          className={`flex h-9 w-full items-center rounded-md border border-[var(--ds-border)] bg-[var(--ds-surface)] text-sm font-medium text-[var(--ds-text-secondary)] transition hover:border-[var(--ds-border-strong)] hover:bg-[var(--ds-surface-hover)] ${
            collapsed ? "justify-center" : "justify-between px-3"
          }`}
        >
          <span className="flex items-center gap-2">
            {theme === "dark" ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            {!collapsed && <span>{theme === "dark" ? "Dark Mode" : "Light Mode"}</span>}
          </span>
          {!collapsed && (
            <span
              className={`relative h-4 w-7 rounded-full ${
                theme === "dark" ? "bg-emerald-600" : "bg-zinc-300"
              }`}
            >
              <span
                className={`absolute top-0.5 h-3 w-3 rounded-full bg-white transition-transform ${
                  theme === "dark" ? "translate-x-3.5" : "translate-x-0.5"
                }`}
              />
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={handleLogout}
          disabled={loggingOut}
          title={collapsed ? "Log out" : undefined}
          className={`flex h-9 w-full items-center rounded-md border border-transparent text-sm font-medium text-[var(--ds-error)] transition hover:border-red-500/20 hover:bg-[var(--ds-error-soft)] disabled:opacity-60 ${
            collapsed ? "justify-center" : "gap-2 px-3"
          }`}
        >
          <LogOut className="h-4 w-4 shrink-0" />
          {!collapsed && <span>{loggingOut ? "Logging out..." : "Log out"}</span>}
        </button>
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    if (!mobileOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mobileOpen]);

  const page = PAGE_CONFIG[pathname] ?? {
    title: "ISD Lab",
    breadcrumbs: [{ label: "Workspace" }],
  };

  return (
    <div className="flex min-h-screen min-w-0 flex-col lg:flex-row">
      <aside
        className={`hidden shrink-0 lg:block ${
          collapsed ? "lg:w-[72px]" : "lg:w-[248px]"
        } transition-[width] duration-150`}
      >
        <div className="sticky top-0 h-screen">
          <SidebarContent collapsed={collapsed} />
        </div>
      </aside>

      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-[var(--ds-border)] bg-[var(--ds-bg)]/95 backdrop-blur">
          <div className="flex h-14 items-center justify-between px-4 lg:px-6">
            <div className="min-w-0">
              <nav className="hidden items-center gap-1 text-xs text-[var(--ds-text-muted)] sm:flex" aria-label="Breadcrumb">
                {page.breadcrumbs.map((item, index) => (
                  <span key={`${item.label}-${index}`} className="flex items-center gap-1">
                    {index > 0 && <ChevronRight className="h-3 w-3" aria-hidden="true" />}
                    {item.href ? (
                      <Link href={item.href} className="hover:text-[var(--ds-text)]">
                        {item.label}
                      </Link>
                    ) : (
                      <span>{item.label}</span>
                    )}
                  </span>
                ))}
              </nav>
              <h1 className="mt-0.5 truncate text-base font-semibold tracking-tight text-[var(--ds-text)]">
                {page.title}
              </h1>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCollapsed((current) => !current)}
                className="hidden h-9 w-9 items-center justify-center rounded-md border border-[var(--ds-border)] text-[var(--ds-text-secondary)] hover:bg-[var(--ds-surface-hover)] lg:flex"
                aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
                aria-expanded={!collapsed}
              >
                {collapsed ? (
                  <PanelLeftOpen className="h-4 w-4" />
                ) : (
                  <PanelLeftClose className="h-4 w-4" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="flex h-9 w-9 items-center justify-center rounded-md border border-[var(--ds-border)] text-[var(--ds-text-secondary)] hover:bg-[var(--ds-surface-hover)] lg:hidden"
                aria-label="Open navigation menu"
                aria-controls="mobile-navigation"
                aria-expanded={mobileOpen}
              >
                <Menu className="h-4 w-4" />
              </button>
            </div>
          </div>
        </header>

        {mobileOpen && (
          <div
            id="mobile-navigation"
            className="fixed inset-0 z-50 flex lg:hidden"
            role="dialog"
            aria-modal="true"
            aria-label="Mobile navigation"
          >
            <button
              type="button"
              className="absolute inset-0 bg-black/60"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation menu"
            />
            <div className="relative h-full w-[272px] max-w-[85vw] shadow-2xl">
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
                className="absolute right-3 top-3 z-10 flex h-8 w-8 items-center justify-center rounded-md text-[var(--ds-text-secondary)] hover:bg-[var(--ds-surface-hover)]"
              >
                <X className="h-4 w-4" />
              </button>
              <SidebarContent collapsed={false} onNavigate={() => setMobileOpen(false)} />
            </div>
          </div>
        )}

        <main className="flex-1">{children}</main>
        <Footer />
      </div>
    </div>
  );
}
