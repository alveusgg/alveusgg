import {
  DeleteObjectCommand,
  GetObjectCommand,
  type ObjectCannedACL,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { createId } from "@paralleldrive/cuid2";
import { DateTime } from "luxon";
import { z } from "zod";

import {
  type FileStorageObject,
  type ImageMetadata,
  prisma,
} from "@alveusgg/database";

import { env } from "@/env";

import { probeImageMeta } from "@/server/utils/probe-image-meta";

import { imageMimeTypes, maxImageUploadSize } from "@/utils/files";

export const imageUploadInputSchema = z.object({
  // Becomes part of the storage key, which S3 limits to 1024 bytes
  fileName: z.string().max(255),
  fileType: z.literal(imageMimeTypes),
  fileSize: z.number().int().positive().max(maxImageUploadSize),
});

export function getBucketUrl() {
  const endpointUrl = new URL(env.FILE_STORAGE_ENDPOINT);
  if (env.FILE_STORAGE_PATH_STYLE)
    endpointUrl.pathname = `/${env.FILE_STORAGE_BUCKET}/`;
  else
    endpointUrl.hostname = `${env.FILE_STORAGE_BUCKET}.${endpointUrl.hostname}`;
  return endpointUrl.toString();
}

let __client: S3Client;

export function getFileStorageClient() {
  if (!__client) {
    if (env.FILE_STORAGE_ENDPOINT === "")
      throw new Error("File storage: FILE_STORAGE_ENDPOINT is not set");
    if (env.FILE_STORAGE_KEY === "")
      throw new Error("File storage: FILE_STORAGE_KEY is not set");
    if (env.FILE_STORAGE_SECRET === "")
      throw new Error("File storage: FILE_STORAGE_SECRET is not set");

    __client = new S3Client({
      // Presigned uploads do not know the eventual body. Avoid signing an
      // optional checksum of an empty body; capture uploads verify SHA-256 later.
      requestChecksumCalculation: "WHEN_REQUIRED",
      forcePathStyle: env.FILE_STORAGE_PATH_STYLE,
      endpoint: env.FILE_STORAGE_ENDPOINT,
      region: env.FILE_STORAGE_REGION,
      credentials: {
        accessKeyId: env.FILE_STORAGE_KEY,
        secretAccessKey: env.FILE_STORAGE_SECRET,
      },
    });
  }

  return __client;
}

// Returns null if the object is missing, empty or larger than maxSize
async function getFileStorageObjectContent(key: string, maxSize: number) {
  try {
    // Request one byte more than allowed to detect larger objects without
    // reading them completely
    const res = await getFileStorageClient().send(
      new GetObjectCommand({
        Bucket: env.FILE_STORAGE_BUCKET,
        Key: key,
        Range: `bytes=0-${maxSize}`,
      }),
    );
    const content = await res.Body?.transformToByteArray();
    if (!content?.length || content.length > maxSize) return null;
    return content;
  } catch (err) {
    console.error("Failed to get file storage object", key, err);
    return null;
  }
}

export function getViewUrlForFileStorageObjectKey(key: string) {
  return new URL(key, env.FILE_STORAGE_CDN_URL || getBucketUrl());
}

async function sendDeleteObjectCommand(key: string) {
  try {
    await getFileStorageClient().send(
      new DeleteObjectCommand({ Bucket: env.FILE_STORAGE_BUCKET, Key: key }),
    );
    return true;
  } catch (err) {
    console.error("Failed to delete file storage object", key, err);
    return false;
  }
}

export async function deleteFileStorageObject(id: string) {
  const data = await prisma.fileStorageObject.findUniqueOrThrow({
    where: { id },
  });

  const deleted = await sendDeleteObjectCommand(data.key);
  if (!deleted) throw new Error("Failed to delete file storage object");

  await prisma.fileStorageObject.update({
    where: { id },
    data: {
      deletedAt: new Date(),
      // Deleted objects are no longer pending, so cleanup must not retry them
      expiresAt: null,
    },
  });
}

// Expiry selection can be stale by the time cleanup runs. Claim deletion with
// the same row predicate that publication updates before touching S3. Keep the
// expiry on failures so the cleanup job can retry an interrupted deletion, and
// keep the first deletion time when retrying.
export async function deleteExpiredFileStorageObject(id: string, before: Date) {
  // relationMode=prisma may split updateMany into SELECT + UPDATE by ID.
  // Keep the expiry predicate on the actual write that acquires the row lock.
  const claimed = await prisma.$executeRaw`
    UPDATE FileStorageObject SET deletedAt = COALESCE(deletedAt, ${new Date()})
    WHERE id = ${id} AND expiresAt < ${before}
  `;
  if (claimed !== 1) return;
  const data = await prisma.fileStorageObject.findUniqueOrThrow({
    where: { id },
  });
  if (!(await sendDeleteObjectCommand(data.key)))
    throw new Error("Failed to delete expired file storage object");
  await prisma.fileStorageObject.update({
    where: { id },
    data: { expiresAt: null },
  });
}

export async function createFileStorageUpload({
  fileName,
  fileType,
  fileSize,
  prefix = "",
  acl = "public-read",
  expires = 3600,
}: {
  fileName: string;
  fileType: string;
  fileSize: number;
  acl?: ObjectCannedACL;
  prefix?: string;
  expires?: number;
}) {
  const normalizedFileName = fileName.replaceAll(" ", "_");
  const id = createId();
  const key = `${prefix}${id}-${encodeURIComponent(normalizedFileName)}`;
  const command = new PutObjectCommand({
    Key: key,
    Bucket: env.FILE_STORAGE_BUCKET,
    ContentType: fileType,
    // Signed, so the upload has to be exactly the requested size
    ContentLength: fileSize,
    ACL: acl,
    Metadata: {
      acl,
    },
  });

  const signedUrlString = await getSignedUrl(getFileStorageClient(), command, {
    expiresIn: expires,
    signableHeaders: new Set(["content-type", "content-length", "x-amz-acl"]),
    unhoistableHeaders: new Set(["x-amz-acl"]),
  });

  const fileStorageObject = await prisma.fileStorageObject.create({
    data: {
      type: fileType,
      name: normalizedFileName,
      key: key,
      acl: acl,
      prefix: prefix,
      expiresAt: DateTime.now().plus({ seconds: expires }).toJSDate(),
    },
  });

  return {
    uploadUrl: new URL(signedUrlString),
    viewUrl: getViewUrlForFileStorageObjectKey(key),
    fileStorageObject,
  };
}

type FileStorageObjectWithImageMetadata = FileStorageObject & {
  imageMetadata: ImageMetadata | null;
};

type UploadedImageMetaData = Exclude<
  ReturnType<typeof probeImageMeta>,
  false
> & {
  url: string;
};

export type CheckedUploadedImage = {
  fileStorageObject: FileStorageObjectWithImageMetadata;
  metaData: UploadedImageMetaData;
};

// Check an upload before using it. This doesn't mark it as uploaded, so it can
// run before the transaction that uses it. The only write is deleting an upload
// that isn't a valid image.
export async function checkUploadedImage(
  fileStorageObject: FileStorageObjectWithImageMetadata,
) {
  if (
    fileStorageObject.deletedAt !== null ||
    (fileStorageObject.expiresAt && fileStorageObject.expiresAt < new Date())
  ) {
    return { error: "Upload has expired" };
  }

  const content = await getFileStorageObjectContent(
    fileStorageObject.key,
    maxImageUploadSize,
  );
  const image = content && probeImageMeta(content);

  if (!image || image.mimeType !== fileStorageObject.type) {
    await deleteFileStorageObject(fileStorageObject.id);
    return { error: "Invalid image" };
  }

  const metaData: UploadedImageMetaData = {
    ...image,
    url: String(getViewUrlForFileStorageObjectKey(fileStorageObject.key)),
  };

  return { fileStorageObject, metaData };
}

// Returns the queries without running them, so they can be part of a transaction
export function markImageFileStorageObjectUploaded({
  fileStorageObject,
  metaData,
}: CheckedUploadedImage) {
  return [
    prisma.fileStorageObject.update({
      where: { id: fileStorageObject.id, deletedAt: null },
      data: {
        uploadedAt: new Date(),
        expiresAt: null,
      },
    }),
    ...(fileStorageObject.imageMetadata
      ? []
      : [
          prisma.imageMetadata.create({
            data: {
              fileStorageObjectId: fileStorageObject.id,
              mimeType: metaData.mimeType,
              width: metaData.width,
              height: metaData.height,
            },
          }),
        ]),
  ];
}

export async function checkAndFixUploadedImageFileStorageObject(id: string) {
  const data = await prisma.fileStorageObject.findUniqueOrThrow({
    where: { id },
    include: { imageMetadata: true },
  });

  const image = await checkUploadedImage(data);
  if (image.error !== undefined) {
    return { error: image.error };
  }

  await Promise.allSettled(markImageFileStorageObjectUploaded(image));

  return { success: true, metaData: image.metaData };
}

// Renew the URL for an existing pending upload without changing its object identity.
export async function renewFileStorageUpload({
  key,
  type,
  size,
  acl = "public-read",
  expires = 3600,
}: {
  key: string;
  type: string;
  size: number;
  acl?: ObjectCannedACL;
  expires?: number;
}) {
  const command = new PutObjectCommand({
    Key: key,
    Bucket: env.FILE_STORAGE_BUCKET,
    ContentType: type,
    // Signed, so the upload has to be exactly the declared size
    ContentLength: size,
    ACL: acl,
    Metadata: { acl },
  });
  return getSignedUrl(getFileStorageClient(), command, {
    expiresIn: expires,
    signableHeaders: new Set(["content-type", "content-length", "x-amz-acl"]),
    unhoistableHeaders: new Set(["x-amz-acl"]),
  });
}
