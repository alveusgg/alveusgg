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
import { YouTubeChannels } from "@/components/admin/youtube-channels/YouTubeChannels";
import Meta from "@/components/content/Meta";
import { LinkButton } from "@/components/shared/form/Button";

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
          : "/auth/signin?callbackUrl=/admin/youtube-channels",
        permanent: false,
      },
    };
  }

  return { props: adminProps };
}

const AdminYouTubeChannelsPage: NextPage<
  InferGetServerSidePropsType<typeof getServerSideProps>
> = ({ menuItems }) => (
  <>
    <Meta title="YouTube Channels | Admin" />

    <AdminPageLayout title="YouTube Channels" menuItems={menuItems}>
      <Headline>Configured channels</Headline>
      <Panel>
        <YouTubeChannels />

        <div className="mt-4 flex">
          <LinkButton
            href="/admin/youtube-channels/create"
            size="small"
            width="auto"
          >
            + Add channel
          </LinkButton>
        </div>
      </Panel>
    </AdminPageLayout>
  </>
);
export default AdminYouTubeChannelsPage;
