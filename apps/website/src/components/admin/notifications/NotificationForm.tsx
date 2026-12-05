import { Duration } from "luxon";
import Image from "next/image";
import { type FormEvent, useCallback, useRef, useState } from "react";

import type { Notification } from "@alveusgg/database";

import {
  defaultTag,
  notificationCategories,
  notificationChannels,
  notificationLinkDefault,
  notificationLinkSuggestions,
  notificationTextMaxLength,
  notificationTitleMaxLength,
  notificationUrlMaxLength,
} from "@/data/notifications";

import {
  type ImageMimeType,
  imageMimeTypes,
  maxImageUploadSize,
} from "@/utils/files";
import { typeSafeObjectEntries } from "@/utils/helpers";
import { trpc } from "@/utils/trpc";

import useFileUpload from "@/hooks/files/upload";

import { MessageBox } from "@/components/shared/MessageBox";
import { ProcedureErrorMessage } from "@/components/shared/ProcedureErrorMessage";
import { Button, defaultButtonClasses } from "@/components/shared/form/Button";
import { CheckboxField } from "@/components/shared/form/CheckboxField";
import { Fieldset } from "@/components/shared/form/Fieldset";
import { ImageUploadAttachment } from "@/components/shared/form/ImageUploadAttachment";
import { SelectBoxField } from "@/components/shared/form/SelectBoxField";
import { TextAreaField } from "@/components/shared/form/TextAreaField";
import { TextField } from "@/components/shared/form/TextField";
import {
  UploadAttachmentsField,
  useUploadAttachmentsData,
} from "@/components/shared/form/UploadAttachmentsField";

import IconLoading from "@/icons/IconLoading";
import IconTrash from "@/icons/IconTrash";

const resizeImageOptions = {
  maxWidth: 1920,
  maxHeight: 1920,
  quality: 90,
};

export function NotificationForm({
  notification,
}: {
  notification?: Notification;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const utils = trpc.useUtils();
  const createNotification =
    trpc.adminNotifications.createNotification.useMutation({
      onSuccess: () => {
        if (formRef.current) {
          formRef.current.reset();
        }
      },
    });

  const editNotification = trpc.adminNotifications.editNotification.useMutation(
    {
      onSuccess: async () => {
        await Promise.all([
          utils.adminNotifications.getNotification.invalidate(notification?.id),
          utils.adminNotifications.getRecentNotifications.invalidate(),
          utils.notifications.getRecentNotificationsForTags.invalidate(),
        ]);
      },
    },
  );
  const mutation = notification ? editNotification : createNotification;

  const createFileUpload =
    trpc.adminNotifications.createFileUpload.useMutation();

  const upload = useFileUpload<ImageMimeType>(
    (signature) => createFileUpload.mutateAsync(signature),
    { allowedFileTypes: imageMimeTypes },
  );

  const imageAttachmentData = useUploadAttachmentsData();

  const image = imageAttachmentData.files[0];

  const [category, setCategory] = useState(
    notification ? notification.tag || "" : defaultTag,
  );
  const [title, setTitle] = useState(notification?.title || "");
  const [text, setText] = useState(notification?.message || "");
  const [link, setLink] = useState(
    notification?.linkUrl || notificationLinkDefault,
  );
  const [vodUrl, setVodUrl] = useState(notification?.vodUrl || "");
  const [existingImageUrl, setExistingImageUrl] = useState(
    notification?.imageUrl,
  );
  const [imageLink, setImageLink] = useState("");

  const submit = useCallback(
    (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      if (imageAttachmentData.isBusy || mutation.isPending) return;

      const data = new FormData(event.currentTarget);
      const imageUrl =
        image?.status === "upload.done"
          ? image.url
          : imageLink.trim() || undefined;
      const fileStorageObjectId =
        image?.status === "upload.done" ? image.fileStorageObjectId : undefined;
      const channels = data.getAll("channel").map(String);

      if (notification) {
        editNotification.mutate({
          id: notification.id,
          text: String(data.get("text") || ""),
          tag: String(data.get("tag") || "") || null,
          title: String(data.get("title") || "") || null,
          linkUrl: String(data.get("url") || "") || null,
          imageUrl: imageUrl || existingImageUrl || null,
          vodUrl: String(data.get("vodUrl") || "") || null,
          fileStorageObjectId,
        });
        return;
      }

      createNotification.mutate({
        text: String(data.get("text") || ""),
        tag: String(data.get("tag") || ""),
        title: String(data.get("title") || ""),
        linkUrl: String(data.get("url") || ""),
        imageUrl,
        vodUrl: String(data.get("vodUrl") || "") || undefined,
        fileStorageObjectId,
        isPush: channels.includes("push"),
        isDiscord: channels.includes("discord"),
      });
    },
    [
      image,
      imageAttachmentData.isBusy,
      mutation.isPending,
      notification,
      editNotification,
      existingImageUrl,
      imageLink,
      createNotification,
    ],
  );

  return (
    <div>
      <form ref={formRef} onSubmit={submit}>
        {mutation.isPending && (
          <MessageBox variant="default" className="flex items-center">
            <IconLoading className="mr-2 size-5 animate-spin" />
            {notification
              ? "Notification is being saved…"
              : "Notification is being published…"}
          </MessageBox>
        )}
        {mutation.isError && (
          <MessageBox variant="failure">
            <ProcedureErrorMessage error={mutation.error} />
          </MessageBox>
        )}
        {notification && editNotification.isSuccess && (
          <MessageBox variant="success">Notification updated!</MessageBox>
        )}

        <div className="flex flex-col gap-5">
          <SelectBoxField
            label="Category"
            name="tag"
            required={!notification}
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            size={
              notificationCategories.filter(
                ({ hidden }) => notification || !hidden,
              ).length
            }
          >
            {notification &&
              !notificationCategories.some(({ tag }) => tag === category) && (
                <option value={category}>{category || "No category"}</option>
              )}
            {notificationCategories.map(
              ({ tag, label, ttl, hidden }) =>
                (notification || !hidden) && (
                  <option key={tag} value={tag}>
                    {label}
                    {!notification && (
                      <>
                        {" "}
                        (push active for{" "}
                        {Duration.fromMillis(ttl * 1000, { locale: "en-US" })
                          .rescale()
                          .toHuman({ unitDisplay: "short" })}
                        )
                      </>
                    )}
                  </option>
                ),
            )}
          </SelectBoxField>

          <TextField
            label={`Title (${notificationTitleMaxLength} chars)`}
            name="title"
            isRequired={!notification}
            minLength={1}
            maxLength={notificationTitleMaxLength}
            value={title}
            onChange={(value) => setTitle(value)}
          />

          <TextAreaField
            label={`Message text (${notificationTextMaxLength} chars)`}
            name="text"
            isRequired={!notification}
            minLength={notification ? undefined : 2}
            maxLength={notificationTextMaxLength}
            value={text}
            onChange={(value) => setText(value)}
          />

          <TextField
            label="Link"
            name="url"
            inputMode="url"
            type="url"
            list="notification-link-suggestions"
            showResetButton={true}
            pattern="https?://.*"
            maxLength={notificationUrlMaxLength}
            inputClassName="font-mono"
            value={link}
            onChange={(value) => setLink(value)}
          />

          <datalist id="notification-link-suggestions">
            {notificationLinkSuggestions.map((link) => (
              <option key={link.url} value={link.url}>
                {link.label}
              </option>
            ))}
          </datalist>

          {existingImageUrl ? (
            <div className="flex items-center gap-4">
              <Image
                src={existingImageUrl}
                alt="Current notification image"
                width={256}
                height={144}
                unoptimized
                className="h-36 w-64 rounded-lg object-contain"
              />
              <Button width="auto" onClick={() => setExistingImageUrl(null)}>
                <IconTrash className="size-5" />
                Remove image
              </Button>
            </div>
          ) : (
            <Fieldset legend="Image">
              <TextField
                label="Image URL"
                name="imageUrl"
                inputMode="url"
                type="url"
                pattern="https?://.*"
                maxLength={notificationUrlMaxLength}
                inputClassName="font-mono"
                value={imageLink}
                onChange={setImageLink}
                isDisabled={!!image || imageAttachmentData.isBusy}
              />
              <UploadAttachmentsField
                label="or, Image upload"
                {...imageAttachmentData}
                disabled={!!imageLink.trim()}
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
          )}

          <TextField
            label="VoD URL"
            name="vodUrl"
            inputMode="url"
            type="url"
            showResetButton={true}
            pattern="https?://.*"
            maxLength={notificationUrlMaxLength}
            inputClassName="font-mono"
            value={notification ? vodUrl : undefined}
            onChange={notification ? setVodUrl : undefined}
          />

          {!notification && (
            <Fieldset legend="Publication channels">
              <div className="flex flex-wrap gap-4">
                {typeSafeObjectEntries(notificationChannels).map(
                  ([id, options]) => (
                    <CheckboxField
                      key={id}
                      name="channel"
                      value={id}
                      className="rounded-lg border border-white/20 px-2"
                      defaultSelected={options.isDefault}
                    >
                      {options.label}
                    </CheckboxField>
                  ),
                )}
              </div>
            </Fieldset>
          )}

          <Button
            type="submit"
            className={defaultButtonClasses}
            disabled={imageAttachmentData.isBusy || mutation.isPending}
          >
            {notification ? "Save notification" : "Send notification"}
          </Button>
        </div>
      </form>
    </div>
  );
}
