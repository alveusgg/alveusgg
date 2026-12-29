import type {
  InferGetServerSidePropsType,
  NextPage,
  NextPageContext,
} from "next";
import { getSession } from "next-auth/react";

import { getAdminSSP } from "@/server/utils/admin";

import { permissions } from "@/data/permissions";

import { AdminPageLayout } from "@/components/admin/AdminPageLayout";
import { Headline } from "@/components/admin/Headline";
import { Panel } from "@/components/admin/Panel";
import { YouTubeChannelForm } from "@/components/admin/youtube-channels/YouTubeChannelForm";
import Meta from "@/components/content/Meta";

export async function getServerSideProps(context: NextPageContext) {
  const session = await getSession(context);
  const adminProps = await getAdminSSP(
    context,
    permissions.manageYouTubeChannels,
  );
  if (!adminProps) {
    return {
      redirect: {
        destination: session?.user?.id
          ? "/unauthorized"
          : "/auth/signin?callbackUrl=/admin/youtube-channels/create",
        permanent: false,
      },
    };
  }

  return { props: adminProps };
}

const AdminCreateYouTubeChannelPage: NextPage<
  InferGetServerSidePropsType<typeof getServerSideProps>
> = ({ menuItems }) => (
  <>
    <Meta title="Add YouTube Channel | Admin" />

    <AdminPageLayout title="Add YouTube Channel" menuItems={menuItems}>
      <Headline>Add YouTube channel</Headline>

      <Panel>
        <YouTubeChannelForm />
      </Panel>
    </AdminPageLayout>
  </>
);
export default AdminCreateYouTubeChannelPage;
