// @vitest-environment jsdom
import { act, createElement } from "react";
import { type Root, createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { AdminPageLayout } from "@/components/admin/AdminPageLayout";
import Layout from "@/components/layout/Layout";

const { router } = vi.hoisted(() => ({
  router: { pathname: "/admin/dashboard" },
}));

vi.mock("next/router", () => ({ useRouter: () => router }));
vi.mock("@/data/env/global-promotion", () => ({
  default: { excluded: [], link: "/promotion", title: "Public promotion" },
}));
vi.mock("@/components/content/Meta", () => ({ default: () => null }));
vi.mock("@/components/layout/navbar/Navbar", () => ({
  Navbar: () => createElement("header", null, "Public navigation"),
}));
vi.mock("@/components/layout/Footer", () => ({
  default: () => createElement("footer", null, "Public footer"),
}));
vi.mock("@/components/layout/navbar/UserMenuDesktop", () => ({
  default: () => createElement("button", null, "Sign in"),
}));

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

let container: HTMLDivElement;
let root: Root;

const menuItems = [
  { label: "Dashboard", href: "/admin/dashboard" },
  {
    label: "Wishlist",
    href: "/admin/wishlist",
    children: [
      { label: "Items", href: "/admin/wishlist", exact: true },
      { label: "Categories", href: "/admin/wishlist/categories" },
    ],
  },
];

const render = (pathname: string, admin = true) => {
  router.pathname = pathname;
  act(() => {
    root.render(
      createElement(
        Layout,
        null,
        admin
          ? createElement(
              AdminPageLayout,
              { title: "Test page", menuItems },
              "Page content",
            )
          : "Page content",
      ),
    );
  });
};

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("Admin layout", () => {
  test("uses a compact header and skips the public promotion and footer", () => {
    render("/admin/dashboard");
    const header = container.querySelector("header");
    expect(
      header?.querySelector('a[href="/"] img')?.getAttribute("width"),
    ).toBe("40");
    expect(
      header?.querySelector('a[href="/admin/dashboard"]')?.textContent,
    ).toBe("Admin");
    expect(header?.textContent).toContain("Sign in");
    expect(container.textContent).not.toContain("Public navigation");
    expect(container.textContent).not.toContain("Public promotion");
    expect(container.querySelector("footer")).toBeNull();
    expect(
      container.querySelector('#main-nav a[aria-current="page"]')?.textContent,
    ).toBe("Dashboard");
  });

  test.each(["/about", "/admin/show-and-tell/review/[entryId]/preview"])(
    "preserves the public layout on %s",
    (pathname) => {
      render(pathname, false);
      expect(container.textContent).toContain("Public navigation");
      expect(container.textContent).toContain("Public promotion");
      expect(container.querySelector("footer")?.textContent).toBe(
        "Public footer",
      );
    },
  );

  test("renders the permitted sections and expands and collapses mobile navigation", () => {
    render("/admin/dashboard");
    const nav = container.querySelector<HTMLElement>("#main-nav");
    const button = nav?.querySelector("button");
    if (!nav || !button) throw new Error("Admin navigation is missing");
    expect(
      [...nav.querySelectorAll("a")].map((link) => link.getAttribute("href")),
    ).toEqual(["/admin/dashboard", "/admin/wishlist"]);
    expect(button.getAttribute("aria-expanded")).toBe("false");
    act(() => button.click());
    expect(button.getAttribute("aria-expanded")).toBe("true");
    act(() => button.click());
    expect(button.getAttribute("aria-expanded")).toBe("false");
  });

  test("keeps the active parent and exact wishlist subpage accessible", () => {
    render("/admin/wishlist/categories");
    const nav = container.querySelector("#main-nav");
    const subNav = container.querySelector('nav[aria-label="Wishlist admin"]');
    expect(nav?.querySelector('a[aria-current="location"]')?.textContent).toBe(
      "Wishlist",
    );
    expect(subNav?.querySelector('a[aria-current="page"]')?.textContent).toBe(
      "Categories",
    );
    expect(
      subNav
        ?.querySelector('a[href="/admin/wishlist"]')
        ?.hasAttribute("aria-current"),
    ).toBe(false);
    render("/admin/wishlist");
    expect(
      container.querySelector(
        'nav[aria-label="Wishlist admin"] a[aria-current="page"]',
      )?.textContent,
    ).toBe("Items");
  });
});
