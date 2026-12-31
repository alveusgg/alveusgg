import { useRouter } from "next/router";
import type { FormEvent } from "react";

import type { YouTubeChannel } from "@alveusgg/database";

import { trpc } from "@/utils/trpc";

import { MessageBox } from "@/components/shared/MessageBox";
import { ProcedureErrorMessage } from "@/components/shared/ProcedureErrorMessage";
import { Button, defaultButtonClasses } from "@/components/shared/form/Button";
import { Fieldset } from "@/components/shared/form/Fieldset";
import { TextField } from "@/components/shared/form/TextField";

type YouTubeChannelFormProps = {
  // The channel to edit, or nothing to create a new one
  channel?: YouTubeChannel;
};

export function YouTubeChannelForm({ channel }: YouTubeChannelFormProps) {
  const router = useRouter();
  const onSuccess = async () => {
    await router.push("/admin/youtube-channels");
  };
  const create = trpc.adminYouTubeChannels.createChannel.useMutation({
    onSuccess,
  });
  const edit = trpc.adminYouTubeChannels.editChannel.useMutation({ onSuccess });
  const submit = channel ? edit : create;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const formData = new FormData(event.currentTarget);
    submit.mutate({
      channelId: channel?.channelId ?? String(formData.get("channelId")),
      handle: String(formData.get("handle")),
      name: String(formData.get("name")),
    });
  };

  return (
    <form className="flex flex-col gap-10" onSubmit={handleSubmit}>
      {submit.error && (
        <MessageBox variant="failure">
          <ProcedureErrorMessage error={submit.error} />
        </MessageBox>
      )}

      <Fieldset legend="YouTube Channel">
        <TextField
          label="Name"
          name="name"
          defaultValue={channel?.name}
          placeholder="Alveus"
          maxLength={100}
          isRequired
        />
        <TextField
          label="Handle"
          name="handle"
          defaultValue={channel && `@${channel.handle}`}
          placeholder="@Alveus"
          isRequired
        />
        <TextField
          label="Channel ID (starts with UC, found under Share channel on the channel's About section)"
          name="channelId"
          defaultValue={channel?.channelId}
          inputClassName="font-mono"
          isReadOnly={!!channel}
          isRequired
        />
      </Fieldset>

      <Button
        type="submit"
        className={defaultButtonClasses}
        disabled={submit.isPending}
      >
        {channel ? "Update" : "Create"}
      </Button>
    </form>
  );
}
