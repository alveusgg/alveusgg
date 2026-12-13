// @vitest-environment jsdom
import { act, createElement } from "react";
import { type Root, createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { getAdminSSP } from "@/server/utils/admin";

import { permissions } from "@/data/permissions";

import { AdminPageLayout } from "@/components/admin/AdminPageLayout";
import {
  WishlistAdminSubNav,
  isWishlistAdminLinkActive,
  wishlistAdminLinks,
} from "@/components/admin/wishlist/WishlistAdminLayout";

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

const renderAt = (pathname: string, element: Parameters<Root["render"]>[0]) => {
  router.pathname = pathname;
  act(() => root.render(element));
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
  test("has a single Wishlist entry", async () => {
    const props = await getAdminSSP({}, permissions.manageWishlist);
    if (!props) throw new Error("Expected admin props");

    const wishlistItems = props.menuItems.filter((item) =>
      item.href.startsWith("/admin/wishlist"),
    );
    expect(wishlistItems).toEqual([
      { label: "Wishlist", href: "/admin/wishlist" },
    ]);
  });

  test.each([
    "/admin/wishlist",
    "/admin/wishlist/donations",
    "/admin/wishlist/fulfillment",
    "/admin/wishlist/categories",
  ])("keeps Wishlist active on %s", (pathname) => {
    renderAt(
      pathname,
      createElement(AdminPageLayout, {
        title: "Wishlist",
        menuItems: [
          { label: "Dashboard", href: "/admin/dashboard" },
          { label: "Wishlist", href: "/admin/wishlist" },
        ],
      }),
    );

    const links = Array.from(container.querySelectorAll("nav a"));
    const active = links.filter((link) =>
      link.className.includes("bg-black/20"),
    );
    expect(active.map((link) => link.textContent)).toEqual(["Wishlist"]);
  });
});

describe("wishlist admin sub-nav", () => {
  test("links the four pages in order", () => {
    renderAt("/admin/wishlist", createElement(WishlistAdminSubNav));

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
  ])("marks only the current page on %s", (pathname, label) => {
    renderAt(pathname, createElement(WishlistAdminSubNav));

    expect(currentLabels()).toEqual([label]);
  });

  test("matches Items exactly and the other pages by prefix", () => {
    const [items, donations] = wishlistAdminLinks;

    expect(isWishlistAdminLinkActive("/admin/wishlist", items)).toBe(true);
    expect(isWishlistAdminLinkActive("/admin/wishlist/donations", items)).toBe(
      false,
    );
    expect(
      isWishlistAdminLinkActive("/admin/wishlist/donations", donations),
    ).toBe(true);
    expect(
      isWishlistAdminLinkActive("/admin/wishlist/donations/123", donations),
    ).toBe(true);
    expect(
      isWishlistAdminLinkActive("/admin/wishlist/donations-old", donations),
    ).toBe(false);
  });
});
