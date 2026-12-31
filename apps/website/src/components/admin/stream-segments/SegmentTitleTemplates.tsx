import { type FormEvent, useState } from "react";

import {
  getSegmentStreamTitle,
  segmentTitlePrefixMaxLength,
  segmentTitleSuffixMaxLength,
} from "@/data/stream-segments";

import { type RouterOutputs, trpc } from "@/utils/trpc";

import { Headline } from "@/components/admin/Headline";
import { Panel } from "@/components/admin/Panel";
import { MessageBox } from "@/components/shared/MessageBox";
import { ProcedureErrorMessage } from "@/components/shared/ProcedureErrorMessage";
import { Button } from "@/components/shared/form/Button";
import { FieldGroup } from "@/components/shared/form/FieldGroup";
import { Fieldset } from "@/components/shared/form/Fieldset";
import { TextField } from "@/components/shared/form/TextField";

import IconWarningTriangle from "@/icons/IconWarningTriangle";

type Channel = RouterOutputs["adminStreamSegments"]["getChannels"][number];

function SegmentTitleTemplate({ channel }: { channel: Channel }) {
  const utils = trpc.useUtils();
  const edit = trpc.adminStreamSegments.editTitleTemplate.useMutation({
    onSuccess: () => utils.adminStreamSegments.getChannels.invalidate(),
  });

  const [prefix, setPrefix] = useState(channel.segmentTitlePrefix ?? "");
  const [suffix, setSuffix] = useState(channel.segmentTitleSuffix ?? "");

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    edit.mutate({ channelId: channel.channelId, prefix, suffix });
  };

  return (
    <form onSubmit={handleSubmit}>
      <Fieldset legend={`${channel.label} (${channel.username})`}>
        {!channel.canUpdate && (
          <p className="flex items-center gap-1 text-sm">
            <IconWarningTriangle className="size-4 shrink-0" />
            The title and category can&apos;t be set until the broadcaster logs
            in again under Twitch API.
          </p>
        )}
        {edit.error && (
          <MessageBox variant="failure">
            <ProcedureErrorMessage error={edit.error} />
          </MessageBox>
        )}
        {edit.isSuccess && (
          <MessageBox variant="success">Stream title saved!</MessageBox>
        )}

        <FieldGroup>
          <TextField
            label="Before the title"
            name="prefix"
            maxLength={segmentTitlePrefixMaxLength}
            value={prefix}
            onChange={setPrefix}
          />
          <TextField
            label="After the title"
            name="suffix"
            maxLength={segmentTitleSuffixMaxLength}
            placeholder="!alveus !schedule"
            value={suffix}
            onChange={setSuffix}
          />
        </FieldGroup>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm">
            Example:{" "}
            <strong>
              {getSegmentStreamTitle({
                title: "Animal Care Chats",
                prefix: prefix.trim(),
                suffix: suffix.trim(),
              })}
            </strong>
          </p>
          <Button
            type="submit"
            size="small"
            width="auto"
            disabled={edit.isPending}
          >
            Save
          </Button>
        </div>
      </Fieldset>
    </form>
  );
}

export function SegmentTitleTemplates() {
  const channels = trpc.adminStreamSegments.getChannels.useQuery();

  return (
    <>
      <Headline>Stream titles</Headline>
      <Panel>
        <p className="mb-4">
          Added around the title of every segment. The part after the title is
          left out if the stream title would get too long for Twitch.
        </p>
        {channels.error && (
          <MessageBox variant="failure">
            <ProcedureErrorMessage error={channels.error} />
          </MessageBox>
        )}
        <div className="flex flex-col gap-6">
          {channels.data?.map((channel) => (
            <SegmentTitleTemplate key={channel.channelId} channel={channel} />
          ))}
        </div>
      </Panel>
    </>
  );
}
