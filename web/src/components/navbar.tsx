"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import {
  Mic2,
  Music,
  Users,
  BarChart3,
  BookOpen,
  Home,
  LogIn,
  UserRound,
} from "lucide-react";

const baseNavItems = [
  { href: "/", label: "Home", icon: Home },
  { href: "/practice", label: "Practice", icon: Mic2 },
  { href: "/harmony", label: "Harmony", icon: Music },
  { href: "/virtual-choir", label: "Virtual Choir", icon: Users },
  { href: "/dashboard", label: "Dashboard", icon: BarChart3 },
  { href: "/journal", label: "Journal", icon: BookOpen },
  { href: "/login", label: "Login", icon: LogIn },
];

export function Navbar() {
  const pathname = usePathname();
  const [loggedIn, setLoggedIn] = useState(false);
  const [accountLabel, setAccountLabel] = useState("Login");

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch("/api/auth/me");
        const data = await res.json();
        if (data.member) {
          setLoggedIn(true);
          setAccountLabel(data.member.name.split(" ")[0] || "Account");
        } else {
          setLoggedIn(false);
          setAccountLabel("Login");
        }
      } catch {
        setLoggedIn(false);
        setAccountLabel("Login");
      }
    }
    void load();
  }, [pathname]);

  const navItems = loggedIn
    ? [
        ...baseNavItems.slice(0, -1),
        { href: "/profile", label: "My Profile", icon: UserRound },
        { href: "/login", label: "Login", icon: LogIn },
      ]
    : baseNavItems;

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 border-b border-stage-border bg-stage-dark/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4">
        <Link href="/" className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-choir-500 to-choir-700">
            <Music className="h-5 w-5 text-white" />
          </div>
          <span className="font-display text-xl font-semibold text-white">
            Hamelo Studio
          </span>
        </Link>

        <div className="hidden items-center gap-1 md:flex">
          {navItems.slice(1).map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className={cn(
                "flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                pathname === href || (href === "/profile" && pathname.startsWith("/profile"))
                  ? "bg-choir-600/30 text-choir-300"
                  : "text-gray-400 hover:bg-stage-card hover:text-white"
              )}
            >
              <Icon className="h-4 w-4" />
              {href === "/login" ? accountLabel : label}
            </Link>
          ))}
        </div>
      </div>

      <div className="flex border-t border-stage-border md:hidden">
        {navItems.slice(1).map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            className={cn(
              "flex flex-1 flex-col items-center gap-1 py-2 text-[10px]",
              pathname === href || (href === "/profile" && pathname.startsWith("/profile"))
                ? "text-choir-400"
                : "text-gray-500"
            )}
          >
            <Icon className="h-4 w-4" />
            {href === "/login" ? accountLabel : label}
          </Link>
        ))}
      </div>
    </nav>
  );
}
