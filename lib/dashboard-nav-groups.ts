import type { LucideIcon } from "lucide-react";
import {
  Bookmark,
  FileText,
  LayoutDashboard,
  MessageSquare,
  Search,
  Send,
} from "lucide-react";
import type { DashboardRouteId } from "@/lib/dashboard-routes";

export type NavItem = {
  id: DashboardRouteId | "interview-vault" | "settings";
  label: string;
  icon: LucideIcon;
  href?: string;
  description?: string;
  /** Supportive micro-copy on hover — coach tone, not corporate */
  benefitHint?: string;
  /** Hide or prompt until the seeker has a usable profile/resume */
  requiresProfile?: boolean;
};

export type NavGroup = {
  id: string;
  label: string;
  subtitle?: string;
  items: NavItem[];
  /** Section can be toggled open/closed */
  collapsible?: boolean;
  /** Collapsed by default when profile completeness is below threshold */
  defaultCollapsedForNewUsers?: boolean;
  /** Pinned to the bottom of the sidebar */
  pinned?: boolean;
};

export const NEW_USER_PROFILE_THRESHOLD = 60;

export const DASHBOARD_NAV_GROUPS: NavGroup[] = [
  {
    id: "primary",
    label: "",
    items: [
      {
        id: "home",
        label: "Dashboard",
        icon: LayoutDashboard,
        benefitHint: "Your job search overview",
      },
      {
        id: "jobs",
        label: "Find Jobs",
        icon: Search,
        benefitHint: "Browse roles in the catalog",
      },
      {
        id: "hidden-jobs",
        label: "Saved Jobs",
        icon: Bookmark,
        benefitHint: "Jobs you're excited about",
      },
    ],
  },
  {
    id: "intelligence",
    label: "AI Tools",
    subtitle: "AI-powered tools",
    collapsible: true,
    defaultCollapsedForNewUsers: true,
    items: [
      {
        id: "resume-intelligence",
        label: "Resume Intelligence",
        icon: FileText,
        benefitHint: "Make your resume stand out",
      },
      {
        id: "cover-letters",
        label: "Cover Letters",
        icon: FileText,
        benefitHint: "AI-powered cover letter generation",
        requiresProfile: true,
      },
      {
        id: "applications",
        label: "My Applications",
        icon: Send,
        benefitHint: "Track your progress",
      },
      {
        id: "interview-vault",
        label: "Interview Vault",
        icon: MessageSquare,
        href: "/interview-vault",
        benefitHint: "Learn from real interview experiences",
      },
    ],
  },
];

export function isNavRouteId(id: string): id is DashboardRouteId {
  return id !== "interview-vault" && id !== "settings" || id === "settings";
}
