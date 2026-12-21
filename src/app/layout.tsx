import type { Metadata } from "next";
import Link from "next/link";
import { Inter } from "next/font/google";
import { Plus } from "lucide-react";
import { AppSidebar } from "@/client/components/app-sidebar";
import { PageBreadcrumb } from "@/client/components/page-breadcrumb";
import { Button } from "@/client/components/ui/button";
import { Separator } from "@/client/components/ui/separator";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/client/components/ui/sidebar";
import { TooltipProvider } from "@/client/components/ui/tooltip";
import { cn } from "@/client/lib/utils";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-sans" });

export const metadata: Metadata = {
  title: "Lead AI",
  description: "AI-powered lead management",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={cn("h-full antialiased font-sans", inter.variable)}>
      <body className="flex min-h-full flex-col">
        <TooltipProvider>
          <SidebarProvider>
            <AppSidebar />
            <SidebarInset>
              <header className="flex h-14 shrink-0 items-center gap-2 border-b px-4">
                <SidebarTrigger className="-ml-1" />
                <Separator orientation="vertical" className="mr-2 h-full" />
                <PageBreadcrumb />
                <Button size="sm" className="ml-auto" render={<Link href="/leads/new" />} nativeButton={false}>
                  <Plus /> New lead
                </Button>
              </header>
              <main className="flex flex-1 flex-col p-4 md:p-6">{children}</main>
            </SidebarInset>
          </SidebarProvider>
        </TooltipProvider>
      </body>
    </html>
  );
}
