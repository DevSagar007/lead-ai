"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import type { LucideIcon } from "lucide-react";
import { BrainCircuit, Flame, LayoutList, Plus, Sparkles } from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/client/components/ui/sidebar";

type NavItem = { title: string; url: string; icon: LucideIcon; match?: (path: string) => boolean };

const navGroups: { label: string; items: NavItem[] }[] = [
  {
    label: "Leads",
    items: [
      {
        title: "All leads",
        url: "/",
        icon: LayoutList,
        // Lead detail pages belong to "All leads".
        match: (p) => p === "/" || (p.startsWith("/leads/") && p !== "/leads/new"),
      },
      { title: "New lead", url: "/leads/new", icon: Plus },
    ],
  },
  {
    label: "Views",
    items: [
      { title: "Hot leads", url: "/?category=HOT", icon: Flame, match: () => false },
      { title: "Qualified", url: "/?status=QUALIFIED", icon: Sparkles, match: () => false },
    ],
  },
];

/** The nav links; `pathname` null = nothing highlighted (used while the URL is not known yet). */
function NavGroups({ pathname }: { pathname: string | null }) {
  return navGroups.map((group) => (
    <SidebarGroup key={group.label}>
      <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
      <SidebarGroupContent>
        <SidebarMenu>
          {group.items.map((item) => (
            <SidebarMenuItem key={item.title}>
              <SidebarMenuButton
                tooltip={item.title}
                isActive={pathname !== null && (item.match ? item.match(pathname) : pathname === item.url)}
                render={<Link href={item.url} />}
              >
                <item.icon />
                <span>{item.title}</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          ))}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  ));
}

function ActiveNavGroups() {
  return <NavGroups pathname={usePathname()} />;
}

export function AppSidebar() {
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" tooltip="Lead AI" render={<Link href="/" />}>
              <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
                <BrainCircuit className="size-4" />
              </div>
              <div className="grid flex-1 text-left leading-tight group-data-[collapsible=icon]:hidden">
                <span className="truncate font-semibold">Lead AI</span>
                <span className="truncate text-xs text-sidebar-foreground/70">Lead management</span>
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        {/* With cacheComponents, usePathname suspends on dynamic routes (/leads/[id]) during
            prerendering, so only the part that highlights the active link waits for the URL. */}
        <Suspense fallback={<NavGroups pathname={null} />}>
          <ActiveNavGroups />
        </Suspense>
      </SidebarContent>

      <SidebarFooter>
        <p className="px-2 text-xs text-sidebar-foreground/60 group-data-[collapsible=icon]:hidden">
          AI scoring by Claude · alerts in Slack
        </p>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
