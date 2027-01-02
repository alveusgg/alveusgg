import { useCallback, useState } from "react";

import { trpc } from "@/utils/trpc";

import { Headline } from "@/components/admin/Headline";
import { Panel } from "@/components/admin/Panel";
import {
  Button,
  secondaryButtonClasses,
} from "@/components/shared/form/Button";
import WishlistAdminTable from "@/components/wishlist/WishlistAdminTable";
import { WishlistItemForm } from "@/components/wishlist/WishlistItemForm";

import IconPlus from "@/icons/IconPlus";

type FormState = {
  action: "create" | "edit";
  // The item to edit, or to fill in a new item from when duplicating
  itemId: string | null;
};

export function WishlistItemsAdmin() {
  const [form, setForm] = useState<FormState | null>(null);

  const itemsQuery = trpc.adminWishlist.adminGetAllItems.useQuery({});
  const categoriesQuery = trpc.adminWishlist.adminGetAllCategories.useQuery();

  const handleEdit = useCallback((id: string) => {
    setForm({ action: "edit", itemId: id });
  }, []);

  const handleDuplicate = useCallback((id: string) => {
    setForm({ action: "create", itemId: id });
  }, []);

  const handleCreateSuccess = useCallback(() => {
    setForm(null);
    void itemsQuery.refetch();
  }, [itemsQuery]);

  const formItem = form?.itemId
    ? itemsQuery.data?.find((i) => i.id === form.itemId)
    : undefined;

  // Archived categories are hidden from the dropdown, but an item already
  // in one keeps it as an option so saving doesn't drop the link.
  const categories = (categoriesQuery.data ?? []).filter(
    (category) => !category.archivedAt || category.id === formItem?.categoryId,
  );

  return (
    <>
      <Headline>Wishlist items</Headline>

      {form ? (
        <Panel>
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-lg font-semibold">
              {form.action === "edit"
                ? "Edit item"
                : formItem
                  ? `Duplicate ${formItem.title}`
                  : "Add item"}
            </h3>
            <Button
              size="small"
              width="auto"
              className={secondaryButtonClasses}
              onClick={() => setForm(null)}
            >
              Cancel
            </Button>
          </div>
          <WishlistItemForm
            key={`${form.action}-${formItem?.id}`}
            action={form.action}
            item={formItem}
            categories={categories}
            onCreate={handleCreateSuccess}
          />
        </Panel>
      ) : (
        <Panel>
          <p className="mb-4 text-sm text-gray-400">
            Manage items needed for Alveus ambassadors and sanctuary operations.
            Donors contribute through PayPal and staff buy the items.
          </p>

          <WishlistAdminTable
            items={itemsQuery.data ?? []}
            isLoading={itemsQuery.isPending}
            onEdit={handleEdit}
            onDuplicate={handleDuplicate}
            onRefresh={() => void itemsQuery.refetch()}
          />

          <div className="mt-4 flex">
            <Button
              size="small"
              width="auto"
              onClick={() => setForm({ action: "create", itemId: null })}
            >
              <IconPlus className="size-4" />
              Add item
            </Button>
          </div>
        </Panel>
      )}
    </>
  );
}
