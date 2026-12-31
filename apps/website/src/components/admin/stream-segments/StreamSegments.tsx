import Image from "next/image";

import { type RouterOutputs, trpc } from "@/utils/trpc";

import { Headline } from "@/components/admin/Headline";
import { Panel } from "@/components/admin/Panel";
import { MessageBox } from "@/components/shared/MessageBox";
import { ProcedureErrorMessage } from "@/components/shared/ProcedureErrorMessage";
import {
  Button,
  LinkButton,
  dangerButtonClasses,
} from "@/components/shared/form/Button";

import IconPencil from "@/icons/IconPencil";
import IconTrash from "@/icons/IconTrash";

type StreamSegment =
  RouterOutputs["adminStreamSegments"]["getSegments"][number];

function StreamSegmentRow({ segment }: { segment: StreamSegment }) {
  const utils = trpc.useUtils();
  const deleteMutation = trpc.adminStreamSegments.deleteSegment.useMutation({
    onSettled: () => utils.adminStreamSegments.getSegments.invalidate(),
  });

  return (
    <li className="flex flex-wrap items-center gap-4 border-b border-gray-700 py-3">
      {segment.imageUrl ? (
        <Image
          src={segment.imageUrl}
          alt=""
          width={128}
          height={72}
          unoptimized
          className="h-18 w-32 rounded-sm object-contain"
        />
      ) : (
        <div className="flex h-18 w-32 items-center justify-center rounded-sm border border-gray-700 text-sm">
          No image
        </div>
      )}

      <div className="min-w-0 flex-1 basis-64 wrap-break-word">
        <h3 className="text-xl">{segment.title}</h3>
        <ul className="flex flex-wrap gap-x-2 font-mono text-sm">
          {segment.commands.map(({ name }) => (
            <li key={name}>!{name}</li>
          ))}
        </ul>
        {segment.description && (
          <p className="text-sm">{segment.description}</p>
        )}
        <p className="text-sm">
          {segment.categoryName} &middot;{" "}
          {segment.channels.map(({ channel }) => channel.label).join(", ") ||
            "No channels"}
          {!segment.sendNotification && <> &middot; No notification</>}
        </p>
        {deleteMutation.error && (
          <MessageBox variant="failure">
            <ProcedureErrorMessage error={deleteMutation.error} />
          </MessageBox>
        )}
      </div>

      <div className="flex gap-2">
        <LinkButton
          size="small"
          width="auto"
          href={`/admin/stream-segments/${segment.id}/edit`}
        >
          <IconPencil className="size-4" />
          Edit
        </LinkButton>
        <Button
          size="small"
          width="auto"
          className={dangerButtonClasses}
          confirmationMessage={`Delete ${segment.title}? Its commands will stop working.`}
          onClick={() => deleteMutation.mutate(segment.id)}
        >
          <IconTrash className="size-4" />
          Delete
        </Button>
      </div>
    </li>
  );
}

export function StreamSegments() {
  const segments = trpc.adminStreamSegments.getSegments.useQuery();

  return (
    <>
      <Headline>Segments</Headline>
      <Panel>
        <p>
          Mods start a segment by using its command in chat. The chatbot then
          sets the stream title and category, and queues a notification.
        </p>

        {segments.error && (
          <MessageBox variant="failure">
            <ProcedureErrorMessage error={segments.error} />
          </MessageBox>
        )}
        {segments.isPending && <MessageBox>Loading...</MessageBox>}
        {segments.data && !segments.data.length && (
          <p className="my-4 italic">There are no segments yet.</p>
        )}
        <ul>
          {segments.data?.map((segment) => (
            <StreamSegmentRow key={segment.id} segment={segment} />
          ))}
        </ul>

        <div className="mt-4 flex">
          <LinkButton
            href="/admin/stream-segments/create"
            size="small"
            width="auto"
          >
            + Create segment
          </LinkButton>
        </div>
      </Panel>
    </>
  );
}
