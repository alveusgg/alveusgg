import type { InferGetStaticPropsType, NextPage, NextPageContext } from "next";
import { getSession } from "next-auth/react";

import { getAdminSSP } from "@/server/utils/admin";

import { permissions } from "@/data/permissions";

import { WishlistAdminLayout } from "@/components/admin/wishlist/WishlistAdminLayout";
import { WishlistFulfillmentAdmin } from "@/components/admin/wishlist/WishlistFulfillmentAdmin";
import Meta from "@/components/content/Meta";

export async function getServerSideProps(context: NextPageContext) {
  const session = await getSession(context);
  const adminProps = await getAdminSSP(context, permissions.manageWishlist);

  if (!adminProps) {
    return {
      redirect: {
        destination: session?.user?.id
          ? "/unauthorized"
          : "/auth/signin?callbackUrl=/admin/wishlist/fulfillment",
        permanent: false,
      },
    };
  }

  return { props: adminProps };
}

const AdminWishlistFulfillmentPage: NextPage<
  InferGetStaticPropsType<typeof getServerSideProps>
> = ({ menuItems }) => {
  return (
    <>
      <Meta title="Wishlist Fulfillment | Admin" />
      <WishlistAdminLayout title="Wishlist Fulfillment" menuItems={menuItems}>
        <WishlistFulfillmentAdmin />
      </WishlistAdminLayout>
    </>
  );
};

export default AdminWishlistFulfillmentPage;
