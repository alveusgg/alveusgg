import type { InferGetStaticPropsType, NextPage, NextPageContext } from "next";
import { getSession } from "next-auth/react";

import { getAdminSSP } from "@/server/utils/admin";

import { permissions } from "@/data/permissions";

import { WishlistAdminLayout } from "@/components/admin/wishlist/WishlistAdminLayout";
import { WishlistItemsAdmin } from "@/components/admin/wishlist/WishlistItemsAdmin";
import Meta from "@/components/content/Meta";

export async function getServerSideProps(context: NextPageContext) {
  const session = await getSession(context);
  const adminProps = await getAdminSSP(context, permissions.manageWishlist);

  if (!adminProps) {
    return {
      redirect: {
        destination: session?.user?.id
          ? "/unauthorized"
          : "/auth/signin?callbackUrl=/admin/wishlist",
        permanent: false,
      },
    };
  }

  return { props: adminProps };
}

const AdminWishlistPage: NextPage<
  InferGetStaticPropsType<typeof getServerSideProps>
> = ({ menuItems }) => {
  return (
    <>
      <Meta title="Wishlist | Admin" />
      <WishlistAdminLayout title="Wishlist" menuItems={menuItems}>
        <WishlistItemsAdmin />
      </WishlistAdminLayout>
    </>
  );
};

export default AdminWishlistPage;
