import Link, { type LinkProps } from "next/link";
import { useRouter } from "next/router";
import {
  type AnchorHTMLAttributes,
  type ReactNode,
  type RefAttributes,
} from "react";

import { classes } from "@/utils/classes";

import { useActivePath } from "@/hooks/active";

import { type DefaultPageLayoutProps } from "@/components/DefaultPageLayout";

export type AdminSubMenuItem = {
  label: string;
  href: string;
  exact?: boolean;
};

export type AdminMenuItem = {
  label: string;
  href: string;
  children?: Array<AdminSubMenuItem>;
};

export type AdminPageLayoutProps = DefaultPageLayoutProps & {
  menuItems: Array<AdminMenuItem>;
};

type NavLinkProps = Omit<
  AnchorHTMLAttributes<HTMLAnchorElement>,
  keyof LinkProps
> &
  LinkProps & {
    children?: ReactNode;
  } & RefAttributes<HTMLAnchorElement>;
const NavLink = (props: NavLinkProps) => {
  const isActive = useActivePath(props.href);

  return (
    <Link
      {...props}
      className={classes(
        "rounded-2xl px-4 py-2 hover:bg-black/30 focus:bg-black/30",
        props.className,
        isActive && "bg-black/20",
      )}
    />
  );
};

export const isAdminSubMenuItemActive = (
  pathname: string,
  { href, exact }: AdminSubMenuItem,
) => pathname === href || (!exact && pathname.startsWith(`${href}/`));

const AdminSubNav = ({
  label,
  items,
  pathname,
}: {
  label: string;
  items: Array<AdminSubMenuItem>;
  pathname: string;
}) => (
  <nav
    aria-label={`${label} admin`}
    className="mb-4 flex justify-start sm:justify-end"
  >
    <ul className="flex flex-wrap justify-start gap-1 sm:justify-end">
      {items.map((item) => {
        const isActive = isAdminSubMenuItemActive(pathname, item);
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={isActive ? "page" : undefined}
              className={classes(
                "block rounded-2xl px-4 py-2 hover:bg-black/30 focus:bg-black/30",
                isActive && "bg-black/20",
              )}
            >
              {item.label}
            </Link>
          </li>
        );
      })}
    </ul>
  </nav>
);

export const AdminPageLayout = ({
  children,
  title,
  menuItems,
  ...props
}: AdminPageLayoutProps) => {
  const { pathname } = useRouter();
  const subNavParent = menuItems.find((item) =>
    item.children?.some((child) => isAdminSubMenuItemActive(pathname, child)),
  );

  return (
    <>
      {/* Nav background */}
      <div className="-mt-40 hidden h-40 bg-gray-900 lg:block" />

      <div
        {...props}
        className="flex grow flex-col border-b border-black bg-gray-800 text-gray-200"
      >
        <h1 className="border-b border-black bg-gray-900 p-4 text-xl font-semibold">
          Admin / {title}
        </h1>
        <div className="flex flex-1 flex-row">
          <nav className="w-[200px] border-r border-black p-3">
            <ul className="flex flex-col justify-stretch gap-1">
              {menuItems.map(({ href, label }) => (
                <NavLink key={href} href={href}>
                  {label}
                </NavLink>
              ))}
            </ul>
          </nav>

          <div className="flex-1 p-4">
            <div>
              {subNavParent?.children && (
                <AdminSubNav
                  label={subNavParent.label}
                  items={subNavParent.children}
                  pathname={pathname}
                />
              )}
              {children}
            </div>
          </div>
        </div>
      </div>
    </>
  );
};
