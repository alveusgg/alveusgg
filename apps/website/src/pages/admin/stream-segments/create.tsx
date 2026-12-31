import type { InferGetStaticPropsType, NextPage, NextPageContext } from "next";
import { getSession } from "next-auth/react";

import { getAdminSSP } from "@/server/utils/admin";

import { permissions } from "@/data/permissions";

import { AdminPageLayout } from "@/components/admin/AdminPageLayout";
import { Headline } from "@/components/admin/Headline";
import { Panel } from "@/components/admin/Panel";
import { StreamSegmentForm } from "@/components/admin/stream-segments/StreamSegmentForm";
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
          : "/auth/signin?callbackUrl=/admin/stream-segments/create",
        permanent: false,
      },
    };
  }

  return { props: adminProps };
}

const AdminCreateStreamSegmentPage: NextPage<
  InferGetStaticPropsType<typeof getServerSideProps>
> = ({ menuItems }) => {
  return (
    <>
      <Meta title="Create Stream Segment | Admin" />

      <AdminPageLayout title="Create Stream Segment" menuItems={menuItems}>
        <Headline>Create new stream segment</Headline>

        <Panel>
          <StreamSegmentForm />
        </Panel>
      </AdminPageLayout>
    </>
  );
};
export default AdminCreateStreamSegmentPage;
