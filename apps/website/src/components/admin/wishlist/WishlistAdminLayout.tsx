import Link from "next/link";
import { useRouter } from "next/router";
import { type ReactNode } from "react";

import { classes } from "@/utils/classes";

import {
  type AdminMenuItem,
  AdminPageLayout,
} from "@/components/admin/AdminPageLayout";

export const wishlistAdminLinks = [
  { label: "Items", href: "/admin/wishlist", exact: true },
  { label: "Donations", href: "/admin/wishlist/donations", exact: false },
  { label: "Fulfillment", href: "/admin/wishlist/fulfillment", exact: false },
  { label: "Categories", href: "/admin/wishlist/categories", exact: false },
] as const;

export const isWishlistAdminLinkActive = (
  pathname: string,
  { href, exact }: { href: string; exact: boolean },
) => pathname === href || (!exact && pathname.startsWith(`${href}/`));

export function WishlistAdminSubNav() {
  const { pathname } = useRouter();

  return (
    <nav
      aria-label="Wishlist admin"
      className="mb-4 flex justify-start sm:justify-end"
    >
      <ul className="flex flex-wrap justify-start gap-1 sm:justify-end">
        {wishlistAdminLinks.map((link) => {
          const isActive = isWishlistAdminLinkActive(pathname, link);
          return (
            <li key={link.href}>
              <Link
                href={link.href}
                aria-current={isActive ? "page" : undefined}
                className={classes(
                  "block rounded-2xl px-4 py-2 hover:bg-black/30 focus:bg-black/30",
                  isActive && "bg-black/20",
                )}
              >
                {link.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function WishlistAdminLayout({
  title,
  menuItems,
  children,
}: {
  title: string;
  menuItems: AdminMenuItem[];
  children: ReactNode;
}) {
  return (
    <AdminPageLayout title={title} menuItems={menuItems}>
      <WishlistAdminSubNav />
      {children}
    </AdminPageLayout>
  );
}
