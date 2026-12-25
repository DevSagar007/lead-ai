"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment, Suspense } from "react";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";

type Crumb = { label: string; href?: string };

function crumbsFor(pathname: string): Crumb[] {
  if (pathname === "/") return [{ label: "Leads" }];
  if (pathname === "/leads/new") return [{ label: "Leads", href: "/" }, { label: "New lead" }];
  if (pathname.startsWith("/leads/")) return [{ label: "Leads", href: "/" }, { label: "Lead details" }];
  return [{ label: "Lead AI" }];
}

function Crumbs({ crumbs }: { crumbs: Crumb[] }) {
  return (
    <Breadcrumb>
      <BreadcrumbList>
        {crumbs.map((crumb, i) => (
          <Fragment key={crumb.label}>
            {i > 0 && <BreadcrumbSeparator />}
            <BreadcrumbItem>
              {crumb.href ? (
                <BreadcrumbLink render={<Link href={crumb.href} />}>{crumb.label}</BreadcrumbLink>
              ) : (
                <BreadcrumbPage>{crumb.label}</BreadcrumbPage>
              )}
            </BreadcrumbItem>
          </Fragment>
        ))}
      </BreadcrumbList>
    </Breadcrumb>
  );
}

function CurrentCrumbs() {
  return <Crumbs crumbs={crumbsFor(usePathname())} />;
}

export function PageBreadcrumb() {
  return (
    <Suspense fallback={<Crumbs crumbs={[{ label: "Lead AI" }]} />}>
      <CurrentCrumbs />
    </Suspense>
  );
}
