import {
  Calendar,
  ClipboardList,
  Users,
  Scissors,
  ShoppingBag,
  Megaphone,
  Star,
  Clock,
  BarChart3,
  Receipt,
  type LucideIcon,
} from "lucide-react";


export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  /** exact match only (used for the /admin index route) */
  exact?: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  { to: "/admin", label: "Agenda", icon: Calendar, exact: true },
  { to: "/admin/boekingen", label: "Boekingen", icon: ClipboardList },
  { to: "/admin/klanten", label: "Klanten", icon: Users },
  { to: "/admin/diensten", label: "Diensten", icon: Scissors },
  { to: "/admin/webshop", label: "Webshop", icon: ShoppingBag },
  { to: "/admin/aankondigingen", label: "Aankondigingen", icon: Megaphone },
  { to: "/admin/reviews", label: "Reviews", icon: Star },
  { to: "/admin/beschikbaarheid", label: "Beschikbaarheid", icon: Clock },
  { to: "/admin/statistieken", label: "Statistieken", icon: BarChart3 },
  { to: "/admin/facturen", label: "Facturen", icon: Receipt },

];

export function isNavActive(pathname: string, item: NavItem) {
  if (item.exact) return pathname === item.to || pathname === item.to + "/";
  return pathname === item.to || pathname.startsWith(item.to + "/");
}
