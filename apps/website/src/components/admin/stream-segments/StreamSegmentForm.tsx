import Image from "next/image";
import { useRouter } from "next/router";
import { type FormEvent, useState } from "react";

import {
  getSegmentNotificationText,
  getSegmentStreamTitle,
  segmentDescriptionMaxLength,
  segmentImageUrlMaxLength,
  segmentTitleMaxLength,
} from "@/data/stream-segments";

import {
  type ImageMimeType,
  imageMimeTypes,
  maxImageUploadSize,
} from "@/utils/files";
import { type RouterOutputs, trpc } from "@/utils/trpc";
import makeFileUploader from "@/utils/upload";

import {
  type Category,
  CategoryField,
} from "@/components/admin/stream-segments/CategoryField";
import { MessageBox } from "@/components/shared/MessageBox";
import { ProcedureErrorMessage } from "@/components/shared/ProcedureErrorMessage";
import { Button, defaultButtonClasses } from "@/components/shared/form/Button";
import { CheckboxField } from "@/components/shared/form/CheckboxField";
import { FieldGroup } from "@/components/shared/form/FieldGroup";
import { Fieldset } from "@/components/shared/form/Fieldset";
import { ImageUploadAttachment } from "@/components/shared/form/ImageUploadAttachment";
import { TextAreaField } from "@/components/shared/form/TextAreaField";
import { TextField } from "@/components/shared/form/TextField";
import {
  UploadAttachmentsField,
  useUploadAttachmentsData,
} from "@/components/shared/form/UploadAttachmentsField";

import IconTrash from "@/icons/IconTrash";
import IconWarningTriangle from "@/icons/IconWarningTriangle";

type StreamSegment = RouterOutputs["adminStreamSegments"]["getSegment"];

type StreamSegmentFormProps = {
  segment?: StreamSegment;
};

const resizeImageOptions = {
  maxWidth: 1920,
  maxHeight: 1920,
  quality: 90,
};

const commandPrefix = (
  <span className="cursor-default pl-2 font-mono select-none">!</span>
);

export function StreamSegmentForm({ segment }: StreamSegmentFormProps) {
  const router = useRouter();
  const utils = trpc.useUtils();
  const channels = trpc.adminStreamSegments.getChannels.useQuery();
  const submit = trpc.adminStreamSegments.createOrEditSegment.useMutation({
    onSuccess: async () => {
      await utils.adminStreamSegments.invalidate();
      await router.push("/admin/stream-segments");
    },
  });

  const createFileUpload =
    trpc.adminStreamSegments.createFileUpload.useMutation();
  const upload = makeFileUploader<ImageMimeType>(
    (signature) => createFileUpload.mutateAsync(signature),
    { allowedFileTypes: imageMimeTypes },
  );
  const imageAttachmentData = useUploadAttachmentsData();
  const image = imageAttachmentData.files[0];

  const [title, setTitle] = useState(segment?.title ?? "");
  const [description, setDescription] = useState(segment?.description ?? "");
  const [category, setCategory] = useState<Category | null>(
    segment ? { id: segment.categoryId, name: segment.categoryName } : null,
  );
  const [imageUrl, setImageUrl] = useState(segment?.imageUrl ?? "");
  const [sendNotification, setSendNotification] = useState(
    segment?.sendNotification ?? true,
  );
  const [channelIds, setChannelIds] = useState(
    () => segment?.channels.map(({ channel }) => channel.channelId) ?? [],
  );

  const previewTitle = title.trim() || "Segment title";
  // An uploaded image already shows its own preview
  const previewImage = !image && URL.canParse(imageUrl) ? imageUrl : undefined;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (imageAttachmentData.isBusy || submit.isPending || !category) return;

    const data = new FormData(event.currentTarget);
    const uploaded = image?.status === "upload.done" ? image : undefined;

    submit.mutate({
      ...(segment ? { action: "edit", id: segment.id } : { action: "create" }),
      command: String(data.get("command")),
      aliases: String(data.get("aliases"))
        .split(/[\s,]+/)
        .filter(Boolean),
      title,
      description,
      imageUrl: uploaded?.url ?? (imageUrl.trim() || null),
      fileStorageObjectId: uploaded?.fileStorageObjectId,
      categoryId: category.id,
      categoryName: category.name,
      sendNotification,
      channelIds,
    });
  };

  return (
    <form className="flex flex-col gap-5" onSubmit={handleSubmit}>
      {submit.error && (
        <MessageBox variant="failure">
          <ProcedureErrorMessage error={submit.error} />
        </MessageBox>
      )}

      <FieldGroup>
        <TextField
          label="Command"
          name="command"
          isRequired
          placeholder="setanimalcarechats"
          defaultValue={segment?.commands.find(({ isAlias }) => !isAlias)?.name}
          inputClassName="font-mono"
          prefix={commandPrefix}
        />
        <TextField
          label="Aliases (optional, separated by spaces)"
          name="aliases"
          placeholder="setacc setcarechats"
          defaultValue={segment?.commands
            .filter(({ isAlias }) => isAlias)
            .map(({ name }) => name)
            .join(" ")}
          inputClassName="font-mono"
        />
      </FieldGroup>

      <FieldGroup>
        <TextField
          label={`Title (${segmentTitleMaxLength} chars)`}
          name="title"
          isRequired
          maxLength={segmentTitleMaxLength}
          value={title}
          onChange={setTitle}
        />
        <CategoryField value={category} onChange={setCategory} />
      </FieldGroup>

      <TextAreaField
        label={`Description (optional, ${segmentDescriptionMaxLength} chars)`}
        name="description"
        maxLength={segmentDescriptionMaxLength}
        value={description}
        onChange={setDescription}
      />

      <Fieldset legend="Channels">
        <p className="text-sm">
          The command works in the chat of each of these channels, and only
          changes the title and category of the channel it is used in.
        </p>
        {channels.error && (
          <MessageBox variant="failure">
            <ProcedureErrorMessage error={channels.error} />
          </MessageBox>
        )}
        {channels.data?.map((channel) => {
          const { channelId, username, label, canUpdate } = channel;
          const isSelected = channelIds.includes(channelId);

          return (
            <CheckboxField
              key={channelId}
              isSelected={isSelected}
              onChange={(selected) =>
                setChannelIds((ids) =>
                  selected
                    ? [...ids, channelId]
                    : ids.filter((id) => id !== channelId),
                )
              }
            >
              {label} ({username})
              {isSelected && (
                <span className="block text-sm">
                  Stream title:{" "}
                  <strong>
                    {getSegmentStreamTitle({
                      title: previewTitle,
                      prefix: channel.segmentTitlePrefix,
                      suffix: channel.segmentTitleSuffix,
                    })}
                  </strong>
                </span>
              )}
              {isSelected && !canUpdate && (
                <span className="flex items-center gap-1 text-sm">
                  <IconWarningTriangle className="size-4 shrink-0" />
                  The title and category can&apos;t be set until the broadcaster
                  logs in again under Twitch API.
                </span>
              )}
            </CheckboxField>
          );
        })}
      </Fieldset>

      <Fieldset legend="Cover image (optional)">
        <TextField
          label="Image URL"
          name="imageUrl"
          inputMode="url"
          type="url"
          pattern="https?://.*"
          maxLength={segmentImageUrlMaxLength}
          inputClassName="font-mono"
          value={imageUrl}
          onChange={setImageUrl}
          isDisabled={!!image || imageAttachmentData.isBusy}
        />
        <UploadAttachmentsField
          label="or, upload a new image"
          {...imageAttachmentData}
          maxNumber={1}
          upload={upload}
          allowedFileTypes={imageMimeTypes}
          maxFileSize={maxImageUploadSize}
          resizeImageOptions={resizeImageOptions}
          renderAttachment={(props) => (
            <ImageUploadAttachment {...props}>
              <div className="flex h-full flex-col items-start justify-center">
                <Button
                  size="small"
                  width="auto"
                  onClick={() =>
                    imageAttachmentData.dispatch({
                      type: "remove",
                      id: props.fileReference.id,
                    })
                  }
                  disabled={props.disabled}
                >
                  <IconTrash className="size-5" />
                  Remove
                </Button>
              </div>
            </ImageUploadAttachment>
          )}
        />
      </Fieldset>

      <Fieldset legend="Notification">
        <CheckboxField
          isSelected={sendNotification}
          onChange={setSendNotification}
        >
          Queue a push and Discord notification. Mods have one minute to replace
          it with <code>!notify</code>, or stop it with{" "}
          <code>!notify cancel</code>.
        </CheckboxField>
        {sendNotification ? (
          <div className="flex items-center gap-4 rounded-lg border border-white/20 p-3">
            {previewImage && (
              <Image
                src={previewImage}
                alt=""
                width={128}
                height={72}
                unoptimized
                className="h-18 w-32 rounded-sm object-contain"
              />
            )}
            <div>
              <strong>{previewTitle}</strong>
              <p>{getSegmentNotificationText(description.trim())}</p>
            </div>
          </div>
        ) : (
          <p className="text-sm">
            The chatbot will reply with a <code>!notify</code> command for mods
            to adjust and send instead.
          </p>
        )}
      </Fieldset>

      <Button
        type="submit"
        className={defaultButtonClasses}
        disabled={
          imageAttachmentData.isBusy ||
          submit.isPending ||
          !category ||
          !channelIds.length
        }
      >
        {segment ? "Save segment" : "Create segment"}
      </Button>
    </form>
  );
}
