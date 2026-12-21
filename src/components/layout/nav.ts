import { Award, BookOpen, ListOrdered, Flame, LayoutDashboard, Mic, MessagesSquare, Newspaper, Repeat, Settings2, Trophy } from "lucide-react";

export const NAV = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/newsroom", label: "Newsroom", icon: Newspaper },
  { href: "/match-reports", label: "Match Reports", icon: Trophy },
  { href: "/competitions", label: "Competitions", icon: ListOrdered },
  { href: "/transfers", label: "Transfer Insider", icon: Repeat },
  { href: "/press-conferences", label: "Press Conferences", icon: Mic },
  { href: "/fan-reactions", label: "Fan Reactions", icon: MessagesSquare },
  { href: "/rivalries", label: "Rivalries", icon: Flame },
  { href: "/year-in-review", label: "Year in Review", icon: Award },
  { href: "/documentary", label: "Career Documentary", icon: BookOpen },
  { href: "/settings", label: "My Save Settings", icon: Settings2 },
] as const;
