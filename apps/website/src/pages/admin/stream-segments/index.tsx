import type { InferGetStaticPropsType, NextPage, NextPageContext } from "next";
import { getSession } from "next-auth/react";

import { getAdminSSP } from "@/server/utils/admin";

import { permissions } from "@/data/permissions";

import { AdminPageLayout } from "@/components/admin/AdminPageLayout";
import { SegmentTitleTemplates } from "@/components/admin/stream-segments/SegmentTitleTemplates";
import { StreamSegments } from "@/components/admin/stream-segments/StreamSegments";
import Meta from "@/components/content/Meta";

export async function getServerSideProps(context: NextPageContext) {
  const session = await getSession(context);
  const adminProps = await getAdminSSP(
    context,
    permissions.manageStreamSegments,
  );
  if (!adminProps) {
    return {
      redirect: {
        destination: session?.user?.id
          ? "/unauthorized"
          : "/auth/signin?callbackUrl=/admin/stream-segments",
        permanent: false,
      },
    };
  }

  return { props: adminProps };
}

const AdminStreamSegmentsPage: NextPage<
  InferGetStaticPropsType<typeof getServerSideProps>
> = ({ menuItems }) => {
  return (
    <>
      <Meta title="Stream Segments | Admin" />
      <AdminPageLayout title="Stream Segments" menuItems={menuItems}>
        <StreamSegments />
        <SegmentTitleTemplates />
      </AdminPageLayout>
    </>
  );
};

export default AdminStreamSegmentsPage;
