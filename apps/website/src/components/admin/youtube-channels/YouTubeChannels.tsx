import type { YouTubeChannel } from "@alveusgg/database";

import { trpc } from "@/utils/trpc";

import Link from "@/components/content/Link";
import { MessageBox } from "@/components/shared/MessageBox";
import {
  Button,
  LinkButton,
  dangerButtonClasses,
} from "@/components/shared/form/Button";

import IconPencil from "@/icons/IconPencil";
import IconTrash from "@/icons/IconTrash";

function YouTubeChannelRow({
  channel,
  onDelete,
}: {
  channel: YouTubeChannel;
  onDelete: () => void;
}) {
  return (
    <tr className="border-b border-gray-700">
      <td className="p-1">{channel.name}</td>
      <td className="p-1">
        <Link
          href={`https://www.youtube.com/@${encodeURIComponent(channel.handle)}`}
          external
          dark
        >
          @{channel.handle}
        </Link>
      </td>
      <td className="p-1 font-mono">
        <Link
          href={`https://www.youtube.com/channel/${encodeURIComponent(channel.channelId)}`}
          external
          dark
        >
          {channel.channelId}
        </Link>
      </td>
      <td className="flex flex-row flex-wrap gap-2 p-1">
        <LinkButton
          size="small"
          width="auto"
          href={`/admin/youtube-channels/${encodeURIComponent(channel.channelId)}/edit`}
        >
          <IconPencil className="size-4" />
          Edit
        </LinkButton>

        <Button
          size="small"
          width="auto"
          className={dangerButtonClasses}
          confirmationMessage={`Do you really want to delete ${channel.name}?`}
          onClick={onDelete}
        >
          <IconTrash className="size-4" />
          Delete
        </Button>
      </td>
    </tr>
  );
}

export function YouTubeChannels() {
  const channels = trpc.adminYouTubeChannels.getChannels.useQuery();
  const deleteMutation = trpc.adminYouTubeChannels.deleteChannel.useMutation({
    onSettled: () => channels.refetch(),
  });

  return (
    <>
      {deleteMutation.error && (
        <MessageBox variant="failure">
          Could not delete the channel: {deleteMutation.error.message}
        </MessageBox>
      )}

      {channels.isPending && <p>Loading channels …</p>}

      {channels.isError && (
        <MessageBox variant="failure">Error loading channels …</MessageBox>
      )}

      {channels.data?.length === 0 && <p>No channels configured yet.</p>}

      {!!channels.data?.length && (
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-gray-700 text-left">
                <th className="p-1">Name</th>
                <th className="p-1">Handle</th>
                <th className="p-1">Channel ID</th>
                <th className="p-1">Actions</th>
              </tr>
            </thead>
            <tbody>
              {channels.data.map((channel) => (
                <YouTubeChannelRow
                  key={channel.channelId}
                  channel={channel}
                  onDelete={() => deleteMutation.mutate(channel.channelId)}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
