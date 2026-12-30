import { Award, BookOpen, ListOrdered, Flame, LayoutDashboard, Megaphone, Newspaper, Repeat, Settings2, Trophy, UserRound, UsersRound } from "lucide-react";

export const NAV = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/newsroom", label: "Newsroom", icon: Newspaper },
  { href: "/match-reports", label: "Match Reports", icon: Trophy },
  { href: "/competitions", label: "Competitions", icon: ListOrdered },
  { href: "/players", label: "Players", icon: UserRound },
  { href: "/transfers", label: "Transfer Insider", icon: Repeat },
  { href: "/rivalries", label: "Rivalries", icon: Flame },
  { href: "/league-hub", label: "League Hub", icon: UsersRound },
  { href: "/newspaper", label: "League Newspaper", icon: Megaphone },
  { href: "/year-in-review", label: "Year in Review", icon: Award },
  { href: "/documentary", label: "Career Documentary", icon: BookOpen },
  { href: "/settings", label: "My Save Settings", icon: Settings2 },
] as const;
