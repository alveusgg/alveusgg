import {
  Disclosure,
  DisclosureButton,
  DisclosurePanel,
} from "@headlessui/react";
import Link from "next/link";
import { useRouter } from "next/router";

import { classes } from "@/utils/classes";

import { type DefaultPageLayoutProps } from "@/components/DefaultPageLayout";

import IconChevronDown from "@/icons/IconChevronDown";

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

const isAdminSubMenuItemActive = (
  pathname: string,
  { href, exact }: Pick<AdminSubMenuItem, "href" | "exact">,
) => pathname === href || (!exact && pathname.startsWith(`${href}/`));

const AdminNav = ({
  items,
  pathname,
}: {
  items: Array<AdminMenuItem>;
  pathname: string;
}) => {
  const activeItem = items.find(({ href }) =>
    isAdminSubMenuItemActive(pathname, { href }),
  );

  return (
    <Disclosure
      as="nav"
      aria-label="Admin navigation"
      id="main-nav"
      tabIndex={-1}
      className="shrink-0 border-b border-black p-3 lg:w-[200px] lg:border-r lg:border-b-0"
    >
      {({ open }) => (
        <>
          <DisclosureButton className="flex w-full items-center justify-between gap-2 rounded-2xl px-4 py-2 hover:bg-black/30 focus:bg-black/30 lg:hidden">
            <span>
              <span className="sr-only">Admin navigation: </span>
              {activeItem?.label ?? "Admin pages"}
            </span>
            <IconChevronDown
              aria-hidden="true"
              className={classes("size-5", open && "rotate-180")}
            />
          </DisclosureButton>
          <DisclosurePanel static className={classes(!open && "max-lg:hidden")}>
            <ul className="mt-2 flex flex-col gap-1 lg:mt-0">
              {items.map(({ href, label }) => {
                const isActive = activeItem?.href === href;
                return (
                  <li key={href}>
                    <Link
                      href={href}
                      aria-current={
                        pathname === href
                          ? "page"
                          : isActive
                            ? "location"
                            : undefined
                      }
                      className={classes(
                        "block rounded-2xl px-4 py-2 hover:bg-black/30 focus:bg-black/30",
                        isActive && "bg-black/20",
                      )}
                    >
                      {label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </DisclosurePanel>
        </>
      )}
    </Disclosure>
  );
};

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
    <div
      {...props}
      className="flex grow flex-col border-b border-black bg-gray-800 text-gray-200"
    >
      <h1 className="border-b border-black bg-gray-900 p-4 text-xl font-semibold">
        Admin / {title}
      </h1>
      <div className="flex flex-1 flex-col lg:flex-row">
        <AdminNav items={menuItems} pathname={pathname} />

        <div className="min-w-0 flex-1 overflow-x-auto p-4">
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
  );
};
