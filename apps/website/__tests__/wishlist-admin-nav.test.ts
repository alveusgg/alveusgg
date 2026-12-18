// @vitest-environment jsdom
import { act, createElement } from "react";
import { type Root, createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { getAdminSSP } from "@/server/utils/admin";

import { permissions } from "@/data/permissions";

import {
  type AdminMenuItem,
  AdminPageLayout,
  isAdminSubMenuItemActive,
} from "@/components/admin/AdminPageLayout";

const router = vi.hoisted(() => ({ pathname: "/admin/wishlist" }));

vi.mock("next/router", () => ({
  useRouter: () => ({ pathname: router.pathname, asPath: router.pathname }),
}));
vi.mock("@/env", () => ({
  env: { NODE_ENV: "development", DISABLE_ADMIN_AUTH: true },
}));
vi.mock("@/server/utils/auth", () => ({
  checkPermissions: () => true,
  checkIsSuperUserSession: () => true,
}));

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const getMenuItems = async () => {
  const props = await getAdminSSP({}, permissions.manageWishlist);
  if (!props) throw new Error("Expected admin props");
  return props.menuItems;
};

const renderAt = (pathname: string, menuItems: AdminMenuItem[]) => {
  router.pathname = pathname;
  act(() =>
    root.render(
      createElement(AdminPageLayout, { title: "Wishlist", menuItems }),
    ),
  );
};

const subNavLinks = () =>
  Array.from(
    container.querySelectorAll<HTMLAnchorElement>(
      'nav[aria-label="Wishlist admin"] a',
    ),
  );

const currentLabels = () =>
  subNavLinks()
    .filter((link) => link.getAttribute("aria-current") === "page")
    .map((link) => link.textContent);

describe("left admin menu", () => {
  test("has a single Wishlist entry with the wishlist pages as children", async () => {
    const wishlistItems = (await getMenuItems()).filter((item) =>
      item.href.startsWith("/admin/wishlist"),
    );
    expect(wishlistItems).toEqual([
      {
        label: "Wishlist",
        href: "/admin/wishlist",
        children: [
          { label: "Items", href: "/admin/wishlist", exact: true },
          { label: "Donations", href: "/admin/wishlist/donations" },
          { label: "Fulfillment", href: "/admin/wishlist/fulfillment" },
          { label: "Categories", href: "/admin/wishlist/categories" },
        ],
      },
    ]);
  });

  test("only adds children to entries that have them", async () => {
    const withChildren = (await getMenuItems()).filter(
      (item) => "children" in item,
    );
    expect(withChildren.map((item) => item.label)).toEqual(["Wishlist"]);
  });

  test.each([
    "/admin/wishlist",
    "/admin/wishlist/donations",
    "/admin/wishlist/fulfillment",
    "/admin/wishlist/categories",
  ])("keeps Wishlist active on %s", async (pathname) => {
    renderAt(pathname, await getMenuItems());

    const links = Array.from(
      container.querySelectorAll("nav:not([aria-label]) a"),
    );
    const active = links.filter((link) =>
      link.className.includes("bg-black/20"),
    );
    expect(active.map((link) => link.textContent)).toEqual(["Wishlist"]);
  });
});

describe("admin sub-nav", () => {
  test("links the four wishlist pages in order", async () => {
    renderAt("/admin/wishlist", await getMenuItems());

    expect(
      subNavLinks().map((link) => [
        link.textContent,
        link.getAttribute("href"),
      ]),
    ).toEqual([
      ["Items", "/admin/wishlist"],
      ["Donations", "/admin/wishlist/donations"],
      ["Fulfillment", "/admin/wishlist/fulfillment"],
      ["Categories", "/admin/wishlist/categories"],
    ]);
  });

  test.each([
    ["/admin/wishlist", "Items"],
    ["/admin/wishlist/donations", "Donations"],
    ["/admin/wishlist/fulfillment", "Fulfillment"],
    ["/admin/wishlist/categories", "Categories"],
  ])("marks only the current page on %s", async (pathname, label) => {
    renderAt(pathname, await getMenuItems());

    expect(currentLabels()).toEqual([label]);
  });

  test("is not shown on pages outside an entry with children", async () => {
    renderAt("/admin/dashboard", await getMenuItems());

    expect(container.querySelector('nav[aria-label$=" admin"]')).toBeNull();
  });

  test("matches exact children exactly and the others by prefix", () => {
    const items = { label: "Items", href: "/admin/wishlist", exact: true };
    const donations = {
      label: "Donations",
      href: "/admin/wishlist/donations",
    };

    expect(isAdminSubMenuItemActive("/admin/wishlist", items)).toBe(true);
    expect(isAdminSubMenuItemActive("/admin/wishlist/donations", items)).toBe(
      false,
    );
    expect(
      isAdminSubMenuItemActive("/admin/wishlist/donations", donations),
    ).toBe(true);
    expect(
      isAdminSubMenuItemActive("/admin/wishlist/donations/123", donations),
    ).toBe(true);
    expect(
      isAdminSubMenuItemActive("/admin/wishlist/donations-old", donations),
    ).toBe(false);
  });
});
