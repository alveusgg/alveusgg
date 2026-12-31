import type { inferRouterOutputs } from "@trpc/server";
import { useMemo, useState } from "react";

import type { AppRouter } from "@/server/trpc/router/_app";

import { getShortBaseUrl } from "@/utils/short-url";
import { trpc } from "@/utils/trpc";

import { Headline } from "@/components/admin/Headline";
import { Panel } from "@/components/admin/Panel";
import Link from "@/components/content/Link";
import Modal from "@/components/content/Modal";
import {
  Button,
  LinkButton,
  dangerButtonClasses,
} from "@/components/shared/form/Button";
import { TextField } from "@/components/shared/form/TextField";

import IconChevronDown from "@/icons/IconChevronDown";
import IconChevronUp from "@/icons/IconChevronUp";
import IconChevronVertical from "@/icons/IconChevronVertical";
import IconPencil from "@/icons/IconPencil";
import IconSearch from "@/icons/IconSearch";
import IconTrash from "@/icons/IconTrash";

type RouterOutput = inferRouterOutputs<AppRouter>;
type ShortLinkItem = RouterOutput["adminShortLinks"]["getShortLinks"][number];

type SortField = "label" | "clicks";
type SortDirection = "asc" | "desc";

const nf = new Intl.NumberFormat();

type SortHeaderProps = {
  label: string;
  field: SortField;
  activeField: SortField;
  direction: SortDirection;
  onSort: (field: SortField) => void;
  align?: "left" | "right";
};

function SortHeader({
  label,
  field,
  activeField,
  direction,
  onSort,
  align = "left",
}: SortHeaderProps) {
  const isActive = activeField === field;
  const ariaSort = isActive
    ? direction === "asc"
      ? "ascending"
      : "descending"
    : "none";

  return (
    <th
      scope="col"
      aria-sort={ariaSort}
      className={align === "right" ? "p-1 px-4 text-right" : "p-1 text-left"}
    >
      <button
        type="button"
        onClick={() => onSort(field)}
        className={`inline-flex cursor-pointer items-center gap-1 hover:text-white ${
          align === "right" ? "flex-row-reverse" : ""
        }`}
      >
        <span>{label}</span>
        {!isActive ? (
          <IconChevronVertical className="size-4 shrink-0 opacity-50" />
        ) : direction === "asc" ? (
          <IconChevronUp className="size-4 shrink-0 text-white" />
        ) : (
          <IconChevronDown className="size-4 shrink-0 text-white" />
        )}
      </button>
    </th>
  );
}

type LinkProps = {
  shortLink: ShortLinkItem;
  clicks: number | undefined;
  shortBaseUrl: string;
  onError: (error: string) => void;
  onUpdate: () => void;
};

function ShortLink({
  shortLink,
  clicks,
  shortBaseUrl,
  onError,
  onUpdate,
}: LinkProps) {
  const deleteMutation = trpc.adminShortLinks.deleteShortLink.useMutation({
    onError: (error) => onError(error.message),
    onSettled: () => onUpdate(),
  });
  const publicUrl = `${shortBaseUrl}/go/${shortLink.slug}`;

  return (
    <tr className="border-b border-gray-700">
      <td className="w-1/2 p-1">
        <div className="flex flex-col gap-0.5">
          <div className="text-xl">{shortLink.label}</div>
          <div className="flex flex-wrap gap-1">
            Public Link:
            <Link href={publicUrl} external className="break-all">
              {publicUrl}
            </Link>
          </div>
        </div>
      </td>
      <td className="p-1">
        <Link href={shortLink.link} external className="break-all">
          {shortLink.link}
        </Link>
      </td>
      <td className="p-1 px-4 text-right whitespace-nowrap tabular-nums">
        {clicks === undefined ? "—" : nf.format(clicks)}
      </td>
      <td className="flex flex-row flex-wrap gap-2 p-1">
        <LinkButton
          size="small"
          width="auto"
          href={`/admin/short-links/${shortLink.id}/edit`}
        >
          <IconPencil className="size-4" />
          Edit
        </LinkButton>

        <Button
          size="small"
          width="auto"
          className={dangerButtonClasses}
          confirmationMessage="Please confirm deletion!"
          onClick={() => deleteMutation.mutate(shortLink.id)}
        >
          <IconTrash className="size-4" />
          Delete
        </Button>
      </td>
    </tr>
  );
}

export function ShortLinks() {
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [sortField, setSortField] = useState<SortField>("label");
  const [sortDirection, setSortDirection] = useState<SortDirection>("asc");

  const links = trpc.adminShortLinks.getShortLinks.useQuery();
  const clicks = trpc.adminShortLinks.getShortLinkClicks.useQuery();

  const shortBaseUrl = getShortBaseUrl();

  const clicksMap = useMemo(
    () => new Map(clicks.data?.map((c) => [c.id, c.clicks])),
    [clicks.data],
  );

  const handleSort = (field: SortField) => {
    if (field === sortField) {
      setSortDirection((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDirection(field === "clicks" ? "desc" : "asc");
    }
  };

  const trimmedSearch = searchQuery.trim();
  const normalizedSearch = trimmedSearch.toLowerCase();

  const visibleLinks = useMemo(() => {
    const allLinks = links.data ?? [];

    const filtered = normalizedSearch
      ? allLinks.filter((link) => {
          const publicUrl = `${shortBaseUrl}/go/${link.slug}`.toLowerCase();
          return (
            link.label.toLowerCase().includes(normalizedSearch) ||
            link.slug.toLowerCase().includes(normalizedSearch) ||
            link.link.toLowerCase().includes(normalizedSearch) ||
            publicUrl.includes(normalizedSearch)
          );
        })
      : allLinks;

    return [...filtered].sort((a, b) => {
      if (sortField === "clicks") {
        const aClicks = clicksMap.get(a.id) ?? 0;
        const bClicks = clicksMap.get(b.id) ?? 0;
        if (aClicks !== bClicks) {
          return sortDirection === "asc"
            ? aClicks - bClicks
            : bClicks - aClicks;
        }
      }

      const labelOrder = a.label.localeCompare(b.label, undefined, {
        sensitivity: "base",
      });
      if (labelOrder !== 0) {
        return sortField === "label" && sortDirection === "desc"
          ? -labelOrder
          : labelOrder;
      }

      return a.id.localeCompare(b.id);
    });
  }, [
    links.data,
    normalizedSearch,
    shortBaseUrl,
    sortField,
    sortDirection,
    clicksMap,
  ]);

  const totalCount = links.data?.length ?? 0;

  return (
    <>
      <Headline>Short Links</Headline>

      {errorMessage && (
        <Modal
          open
          onClose={() => setErrorMessage(null)}
          title="Could not perform action"
          slim
        >
          <p>{errorMessage}</p>
        </Modal>
      )}

      <Panel>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <TextField
            label="Search short links"
            labelClassName="sr-only"
            className="w-full max-w-md"
            type="text"
            placeholder="Search by name or URL..."
            prefix={<IconSearch className="ml-2 size-4 shrink-0" />}
            value={searchQuery}
            onChange={setSearchQuery}
            showResetButton
          />

          {links.data && (
            <p className="text-sm text-gray-400 tabular-nums">
              {normalizedSearch
                ? `Showing ${nf.format(visibleLinks.length)} of ${nf.format(totalCount)}`
                : `${nf.format(totalCount)} ${totalCount === 1 ? "short link" : "short links"}`}
            </p>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-gray-700">
                <SortHeader
                  label="Name"
                  field="label"
                  activeField={sortField}
                  direction={sortDirection}
                  onSort={handleSort}
                />
                <th scope="col" className="p-1 text-left">
                  Redirects to
                </th>
                <SortHeader
                  label="Clicks"
                  field="clicks"
                  activeField={sortField}
                  direction={sortDirection}
                  onSort={handleSort}
                  align="right"
                />
                <th scope="col" className="p-1 text-left">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {links.isPending && (
                <tr className="border-b border-gray-700">
                  <td colSpan={4} className="p-4 text-center text-gray-400">
                    Loading short links...
                  </td>
                </tr>
              )}
              {links.isError && (
                <tr className="border-b border-gray-700">
                  <td colSpan={4} className="p-4 text-center text-red-400">
                    Could not load short links: {links.error.message}
                  </td>
                </tr>
              )}
              {!links.isPending &&
                !links.isError &&
                visibleLinks.length === 0 && (
                  <tr className="border-b border-gray-700">
                    <td colSpan={4} className="p-4 text-center text-gray-400">
                      {trimmedSearch
                        ? `No short links matching "${trimmedSearch}".`
                        : "No short links yet."}
                    </td>
                  </tr>
                )}
              {visibleLinks.map((link) => (
                <ShortLink
                  key={link.id}
                  shortLink={link}
                  clicks={
                    clicks.data !== undefined
                      ? (clicksMap.get(link.id) ?? 0)
                      : undefined
                  }
                  shortBaseUrl={shortBaseUrl}
                  onError={(err) => setErrorMessage(err)}
                  onUpdate={() => {
                    void links.refetch();
                    void clicks.refetch();
                  }}
                />
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-4 flex">
          <LinkButton
            href="/admin/short-links/create"
            size="small"
            width="auto"
          >
            + Create short link
          </LinkButton>
        </div>
      </Panel>
    </>
  );
}
