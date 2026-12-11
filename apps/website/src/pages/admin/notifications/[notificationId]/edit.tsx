import type {
  GetServerSidePropsContext,
  InferGetServerSidePropsType,
  NextPage,
} from "next";
import { getSession } from "next-auth/react";

import { getAdminSSP } from "@/server/utils/admin";

import { permissions } from "@/data/permissions";

import { trpc } from "@/utils/trpc";

import { AdminPageLayout } from "@/components/admin/AdminPageLayout";
import { Headline } from "@/components/admin/Headline";
import { Panel } from "@/components/admin/Panel";
import { NotificationForm } from "@/components/admin/notifications/NotificationForm";
import Meta from "@/components/content/Meta";
import { MessageBox } from "@/components/shared/MessageBox";
import { ProcedureErrorMessage } from "@/components/shared/ProcedureErrorMessage";
import { LinkButton } from "@/components/shared/form/Button";

export async function getServerSideProps(context: GetServerSidePropsContext) {
  const session = await getSession(context);
  const adminProps = await getAdminSSP(
    context,
    permissions.manageNotifications,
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

  const id = context.params?.notificationId;
  if (typeof id !== "string") {
    return { notFound: true };
  }

  return { props: { ...adminProps, notificationId: id } };
}

const AdminEditNotificationPage: NextPage<
  InferGetServerSidePropsType<typeof getServerSideProps>
> = ({ menuItems, notificationId }) => {
  const notification =
    trpc.adminNotifications.getNotification.useQuery(notificationId);

  return (
    <>
      <Meta title="Edit Notification | Admin" />

      <AdminPageLayout title="Edit Notification" menuItems={menuItems}>
        <Headline>Edit Notification</Headline>
        <Panel>
          <MessageBox variant="warning" className="mb-2 flex flex-col gap-1">
            <p>
              Saving updates the Recent Notifications section on the site. It
              does not resend notifications.
            </p>
            <p>
              Changing the Link or VoD URL can change where people are taken
              when they open an already-sent push or Discord notification. It
              won't change the title, text, or image for notifications already
              sent.
            </p>
          </MessageBox>

          {notification.isError ? (
            <MessageBox variant="failure">
              <ProcedureErrorMessage error={notification.error} />
            </MessageBox>
          ) : notification.data ? (
            <NotificationForm
              key={notification.data.id}
              notification={notification.data}
            />
          ) : (
            <MessageBox>Loading …</MessageBox>
          )}

          <LinkButton href="/admin/notifications" className="mt-4">
            Back to notifications
          </LinkButton>
        </Panel>
      </AdminPageLayout>
    </>
  );
};

export default AdminEditNotificationPage;
