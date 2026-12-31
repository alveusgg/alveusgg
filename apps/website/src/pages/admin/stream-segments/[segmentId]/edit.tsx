import type {
  GetServerSidePropsContext,
  InferGetStaticPropsType,
  NextPage,
} from "next";
import { getSession } from "next-auth/react";

import { getAdminSSP } from "@/server/utils/admin";

import { permissions } from "@/data/permissions";

import { trpc } from "@/utils/trpc";

import { AdminPageLayout } from "@/components/admin/AdminPageLayout";
import { Headline } from "@/components/admin/Headline";
import { Panel } from "@/components/admin/Panel";
import { StreamSegmentForm } from "@/components/admin/stream-segments/StreamSegmentForm";
import Meta from "@/components/content/Meta";
import { MessageBox } from "@/components/shared/MessageBox";
import { ProcedureErrorMessage } from "@/components/shared/ProcedureErrorMessage";

export async function getServerSideProps(context: GetServerSidePropsContext) {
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
          : `/auth/signin?callbackUrl=${encodeURIComponent(context.resolvedUrl)}`,
        permanent: false,
      },
    };
  }

  const id = context.params?.segmentId;
  if (!id) {
    return { notFound: true };
  }

  return {
    props: {
      ...adminProps,
      segmentId: String(id),
    },
  };
}

const AdminEditStreamSegmentPage: NextPage<
  InferGetStaticPropsType<typeof getServerSideProps>
> = ({ menuItems, segmentId }) => {
  const segment = trpc.adminStreamSegments.getSegment.useQuery(segmentId);

  return (
    <>
      <Meta title="Edit Stream Segment | Admin" />

      <AdminPageLayout title="Edit Stream Segment" menuItems={menuItems}>
        <Headline>Edit Stream Segment</Headline>

        <Panel>
          {segment.data ? (
            <StreamSegmentForm segment={segment.data} />
          ) : segment.error ? (
            <MessageBox variant="failure">
              <ProcedureErrorMessage error={segment.error} />
            </MessageBox>
          ) : (
            <MessageBox>Loading …</MessageBox>
          )}
        </Panel>
      </AdminPageLayout>
    </>
  );
};
export default AdminEditStreamSegmentPage;
