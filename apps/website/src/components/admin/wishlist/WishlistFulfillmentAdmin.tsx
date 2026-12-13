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

import IconAmazon from "@/icons/IconAmazon";
import IconCheck from "@/icons/IconCheck";

const displayPrice = (price: string | null) => {
  const cents = parsePriceCents(price);
  return cents != null ? formatPrice(cents) : (price ?? "Not set");
};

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
  const markRead = trpc.adminWishlist.markMessageRead.useMutation({
    onSettled: () => void messagesQuery.refetch(),
  });
  const markAllRead = trpc.adminWishlist.markItemMessagesRead.useMutation({
    onSettled: () => void messagesQuery.refetch(),
  });

  const funded = fundedQuery.data?.items ?? [];
  const fundedError = markOpened.error ?? setOrdered.error;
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
              can be added to an Amazon cart in one click.
            </p>
            <Link
              href={fundedQuery.data.amazonCartUrl}
              external
              className="flex items-center gap-1"
            >
              <IconAmazon className="size-4" />
              Open pre-filled cart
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
                          {new Date(item.orderedAt).toLocaleDateString(
                            "en-US",
                            { month: "short", day: "numeric", year: "numeric" },
                          )}
                        </span>
                      )}
                    </CheckboxField>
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
                              {new Date(d.capturedAt).toLocaleDateString(
                                "en-US",
                                {
                                  month: "short",
                                  day: "numeric",
                                  year: "numeric",
                                },
                              )}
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
