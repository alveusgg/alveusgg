import { type FormEvent, useState } from "react";

import { classes } from "@/utils/classes";
import { trpc } from "@/utils/trpc";
import { formatPrice, parsePriceCents } from "@/utils/wishlist";

import { Headline } from "@/components/admin/Headline";
import { Panel } from "@/components/admin/Panel";
import Link from "@/components/content/Link";
import { MessageBox } from "@/components/shared/MessageBox";
import { ProcedureErrorMessage } from "@/components/shared/ProcedureErrorMessage";
import {
  Button,
  approveButtonClasses,
  secondaryButtonClasses,
} from "@/components/shared/form/Button";
import { CheckboxField } from "@/components/shared/form/CheckboxField";
import { TextField } from "@/components/shared/form/TextField";

import IconAmazon from "@/icons/IconAmazon";
import IconCheck from "@/icons/IconCheck";

const displayPrice = (price: string | null) => {
  const cents = parsePriceCents(price);
  return cents != null ? formatPrice(cents) : (price ?? "Not set");
};

const formatDate = (date: Date) =>
  new Date(date).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

function OrderNumberForm({
  item,
  disabled,
  onSave,
}: {
  item: { title: string; orderNumber: string | null };
  disabled: boolean;
  onSave: (orderNumber: string) => void;
}) {
  const saved = item.orderNumber ?? "";
  const [value, setValue] = useState(saved);
  const hasChanged = value.trim() !== saved;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (hasChanged && !disabled) onSave(value);
  };

  return (
    <form className="flex items-center gap-2" onSubmit={handleSubmit}>
      <TextField
        label={`Order number for ${item.title}`}
        labelClassName="sr-only"
        className="w-52"
        placeholder="Order number"
        maxLength={100}
        autoComplete="off"
        value={value}
        onChange={setValue}
      />
      {hasChanged && (
        <Button
          type="submit"
          size="small"
          width="auto"
          className={secondaryButtonClasses}
          disabled={disabled}
        >
          Save
        </Button>
      )}
    </form>
  );
}

export function WishlistFulfillmentAdmin() {
  const fundedQuery = trpc.adminWishlist.adminGetFullyFundedProducts.useQuery();
  const messagesQuery =
    trpc.adminWishlist.adminGetFundedItemMessages.useQuery();
  const markOpened = trpc.adminWishlist.markAsOpened.useMutation({
    onSettled: () => void fundedQuery.refetch(),
  });
  const setOrdered = trpc.adminWishlist.setOrdered.useMutation({
    onSettled: () => void fundedQuery.refetch(),
  });
  const setOrderNumber = trpc.adminWishlist.setOrderNumber.useMutation({
    onSettled: () => void fundedQuery.refetch(),
  });
  const setArrived = trpc.adminWishlist.setArrived.useMutation({
    onSettled: () => void fundedQuery.refetch(),
  });
  const markRead = trpc.adminWishlist.markMessageRead.useMutation({
    onSettled: () => void messagesQuery.refetch(),
  });
  const markAllRead = trpc.adminWishlist.markItemMessagesRead.useMutation({
    onSettled: () => void messagesQuery.refetch(),
  });

  const funded = fundedQuery.data?.items ?? [];
  const fundedError =
    markOpened.error ??
    setOrdered.error ??
    setOrderNumber.error ??
    setArrived.error;
  const messageItems = messagesQuery.data ?? [];
  const readError = markRead.error ?? markAllRead.error;

  return (
    <>
      <Headline>Fully funded, ready to buy ({funded.length})</Headline>

      <Panel>
        {fundedError && (
          <MessageBox variant="failure" className="mb-4">
            <ProcedureErrorMessage error={fundedError} />
          </MessageBox>
        )}

        {fundedQuery.data?.amazonCartUrl && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <p>
              {funded.filter((i) => i.url?.includes("amazon.")).length} item(s)
              are on Amazon.
            </p>
            <Link
              href={fundedQuery.data.amazonCartUrl}
              external
              className="flex items-center gap-1"
            >
              <IconAmazon className="size-4" />
              Open Amazon cart
            </Link>
          </div>
        )}

        {fundedQuery.isPending ? (
          <MessageBox>Loading …</MessageBox>
        ) : funded.length === 0 ? (
          <MessageBox>
            No fully funded items waiting on purchase right now.
          </MessageBox>
        ) : (
          <table className="w-full">
            <thead>
              <tr className="border-b border-gray-700">
                <th className="text-left">Ordered</th>
                <th className="text-left">Order number</th>
                <th className="text-left">Arrived</th>
                <th className="text-left">Item</th>
                <th className="text-left">Category</th>
                <th className="text-left">Price</th>
                <th className="text-left">Actions</th>
              </tr>
            </thead>
            <tbody>
              {funded.map((item) => (
                <tr key={item.id} className="border-b border-gray-700">
                  <td className="p-1">
                    <CheckboxField
                      isSelected={item.orderedAt !== null}
                      isDisabled={setOrdered.isPending}
                      onChange={(ordered) =>
                        setOrdered.mutate({ id: item.id, ordered })
                      }
                      aria-label={`Ordered ${item.title}`}
                    >
                      {item.orderedAt && (
                        <span className="text-sm text-gray-400">
                          {formatDate(item.orderedAt)}
                        </span>
                      )}
                    </CheckboxField>
                  </td>
                  <td className="p-1">
                    {item.orderedAt && (
                      <OrderNumberForm
                        item={item}
                        disabled={setOrderNumber.isPending}
                        onSave={(orderNumber) =>
                          setOrderNumber.mutate({ id: item.id, orderNumber })
                        }
                      />
                    )}
                  </td>
                  <td className="p-1">
                    {item.orderedAt && (
                      <CheckboxField
                        isSelected={item.arrivedAt !== null}
                        isDisabled={setArrived.isPending}
                        onChange={(arrived) =>
                          setArrived.mutate({ id: item.id, arrived })
                        }
                        aria-label={`Arrived ${item.title}`}
                      >
                        {item.arrivedAt && (
                          <span className="text-sm text-gray-400">
                            {formatDate(item.arrivedAt)}
                          </span>
                        )}
                      </CheckboxField>
                    )}
                  </td>
                  <td className="p-1">
                    <div className="text-lg">{item.title}</div>
                    {item.url && (
                      <Link href={item.url} external className="text-sm">
                        View item
                      </Link>
                    )}
                  </td>
                  <td className="p-1">
                    {item.category?.name ?? "Uncategorized"}
                  </td>
                  <td className="p-1">{displayPrice(item.price)}</td>
                  <td className="p-1">
                    <Button
                      size="small"
                      width="auto"
                      className={approveButtonClasses}
                      disabled={markOpened.isPending}
                      onClick={() => markOpened.mutate({ id: item.id })}
                    >
                      <IconCheck className="size-4" />
                      Mark as opened
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>

      <Headline>
        Donor messages on funded items ({messageItems.length})
      </Headline>

      {readError && (
        <MessageBox variant="failure" className="mb-4">
          <ProcedureErrorMessage error={readError} />
        </MessageBox>
      )}

      {messagesQuery.isPending ? (
        <Panel>
          <MessageBox>Loading …</MessageBox>
        </Panel>
      ) : messageItems.length === 0 ? (
        <Panel>
          <MessageBox>No unread donor messages on funded items.</MessageBox>
        </Panel>
      ) : (
        messageItems.map((item) => (
          <Panel key={item.id}>
            <section aria-labelledby={`messages-${item.id}`}>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 id={`messages-${item.id}`} className="text-lg">
                    {item.title}
                  </h3>
                  <p className="text-sm text-gray-400">
                    {item.unreadCount} unread of {item.messages.length}
                  </p>
                </div>
                <Button
                  size="small"
                  width="auto"
                  className={secondaryButtonClasses}
                  disabled={markAllRead.isPending || item.unreadCount === 0}
                  onClick={() =>
                    markAllRead.mutate({ wishlistItemId: item.id })
                  }
                >
                  Mark all read
                </Button>
              </div>

              <ul className="flex flex-col gap-4">
                {item.messages.map((d) => {
                  const isRead = d.messageReadAt !== null;
                  return (
                    <li
                      key={d.id}
                      className={classes(
                        "border-l-4 pl-3",
                        isRead
                          ? "border-gray-700 opacity-70"
                          : "border-blue-400",
                      )}
                    >
                      <div className="mb-1 flex flex-wrap items-start justify-between gap-2">
                        <p>
                          <span className="font-semibold">
                            {d.donorName ?? "Anonymous"}
                          </span>
                          {`, $${(d.capturedAmount ?? d.amount).toFixed(2)}`}
                          {d.capturedAt && (
                            <span className="text-sm text-gray-400">
                              {" on "}
                              {formatDate(d.capturedAt)}
                            </span>
                          )}
                        </p>
                        {isRead ? (
                          <span className="text-sm text-gray-400">Read</span>
                        ) : (
                          <Button
                            size="small"
                            width="auto"
                            className={secondaryButtonClasses}
                            disabled={markRead.isPending}
                            onClick={() =>
                              markRead.mutate({ donationOrderId: d.id })
                            }
                          >
                            Mark as read on stream
                          </Button>
                        )}
                      </div>
                      <blockquote className="italic">
                        &ldquo;{d.donorMessage}&rdquo;
                      </blockquote>
                    </li>
                  );
                })}
              </ul>
            </section>
          </Panel>
        ))
      )}
    </>
  );
}
