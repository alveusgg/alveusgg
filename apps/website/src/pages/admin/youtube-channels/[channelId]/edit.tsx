import type {
  GetServerSidePropsContext,
  InferGetServerSidePropsType,
  NextPage,
} from "next";
import { getSession } from "next-auth/react";

import { getYouTubeChannel } from "@/server/db/youtube-channels";
import { getAdminSSP } from "@/server/utils/admin";

import { permissions } from "@/data/permissions";

import { AdminPageLayout } from "@/components/admin/AdminPageLayout";
import { Headline } from "@/components/admin/Headline";
import { Panel } from "@/components/admin/Panel";
import { YouTubeChannelForm } from "@/components/admin/youtube-channels/YouTubeChannelForm";
import Meta from "@/components/content/Meta";

export async function getServerSideProps(context: GetServerSidePropsContext) {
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
          : `/auth/signin?callbackUrl=${encodeURIComponent(context.resolvedUrl)}`,
        permanent: false,
      },
    };
  }

  const channel = await getYouTubeChannel(String(context.params?.channelId));
  if (!channel) {
    return { notFound: true };
  }

  return { props: { ...adminProps, channel } };
}

const AdminEditYouTubeChannelPage: NextPage<
  InferGetServerSidePropsType<typeof getServerSideProps>
> = ({ menuItems, channel }) => (
  <>
    <Meta title="Edit YouTube Channel | Admin" />

    <AdminPageLayout title="Edit YouTube Channel" menuItems={menuItems}>
      <Headline>Edit YouTube channel</Headline>

      <Panel>
        <YouTubeChannelForm channel={channel} />
      </Panel>
    </AdminPageLayout>
  </>
);
export default AdminEditYouTubeChannelPage;
