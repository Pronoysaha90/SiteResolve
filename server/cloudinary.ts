/**
 * SiteResolve Cloudinary + Multer Upload Helper
 *
 * Install inside Express backend before importing:
 *   npm i multer cloudinary
 *   npm i -D @types/multer
 *
 * Env required:
 *   CLOUDINARY_URL=cloudinary://API_KEY:API_SECRET@CLOUD_NAME
 *
 * Security rule:
 *   - Protect ALL upload routes behind auth middleware.
 *   - Public images/videos use default `type: "upload"`.
 *   - Private NID, rental agreements & receipts MUST use `type: "authenticated"`
 *     and be served only via short-lived signed URLs after role/ownership checks.
 */
import multer from "multer";
import { v2 as cloudinary } from "cloudinary";

const ALLOWED_IMAGE_MIME = ["image/jpeg", "image/png", "image/webp"];
const ALLOWED_VIDEO_MIME = ["video/mp4", "video/webm", "video/quicktime"];
const ALLOWED_DOC_MIME = [...ALLOWED_IMAGE_MIME, "application/pdf"];

/** Ticket / Notice photo upload: max 5 MB each, up to 3 photos per call */
export const uploadPhotos = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 3 },
  fileFilter: (_req, file, cb) => cb(null, ALLOWED_IMAGE_MIME.includes(file.mimetype)),
});

/** Separate video upload validator: max 25 MB (Cloudinary free allows 100 MB), 1 video per call */
export const uploadVideo = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => cb(null, ALLOWED_VIDEO_MIME.includes(file.mimetype)),
});

/** Private resident document upload (NID / rental agreement / receipt): max 5 MB, max 2 files */
export const uploadPrivateDocs = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 2 },
  fileFilter: (_req, file, cb) => cb(null, ALLOWED_DOC_MIME.includes(file.mimetype)),
});

export type CloudinaryUploadResult = {
  url: string;
  publicId: string;
  resourceType: "IMAGE" | "VIDEO";
  deliveryType: "UPLOAD" | "AUTHENTICATED";
  sizeBytes: number;
};

/** Upload public ticket / notice / avatar image to Cloudinary */
export function uploadImageToCloudinary(
  buffer: Buffer,
  folder = "siteresolve/tickets",
): Promise<CloudinaryUploadResult> {
  return new Promise((resolve, reject) => {
    cloudinary.uploader
      .upload_stream({ folder, resource_type: "image", type: "upload" }, (err, result) => {
        if (err || !result) return reject(err ?? new Error("Cloudinary image upload failed"));
        resolve({
          url: result.secure_url,
          publicId: result.public_id,
          resourceType: "IMAGE",
          deliveryType: "UPLOAD",
          sizeBytes: result.bytes,
        });
      })
      .end(buffer);
  });
}

/** Upload ticket / notice video to Cloudinary */
export function uploadVideoToCloudinary(
  buffer: Buffer,
  folder = "siteresolve/tickets/videos",
): Promise<CloudinaryUploadResult> {
  return new Promise((resolve, reject) => {
    cloudinary.uploader
      .upload_stream({ folder, resource_type: "video", type: "upload" }, (err, result) => {
        if (err || !result) return reject(err ?? new Error("Cloudinary video upload failed"));
        resolve({
          url: result.secure_url,
          publicId: result.public_id,
          resourceType: "VIDEO",
          deliveryType: "UPLOAD",
          sizeBytes: result.bytes,
        });
      })
      .end(buffer);
  });
}

/** Upload private NID / Rental Agreement / Receipt with `type: "authenticated"` */
export function uploadPrivateDocToCloudinary(
  buffer: Buffer,
  folder = "siteresolve/private/docs",
  resourceType: "image" | "raw" = "image",
): Promise<CloudinaryUploadResult> {
  return new Promise((resolve, reject) => {
    cloudinary.uploader
      .upload_stream({ folder, resource_type: resourceType, type: "authenticated" }, (err, result) => {
        if (err || !result) return reject(err ?? new Error("Cloudinary private upload failed"));
        resolve({
          url: result.secure_url,
          publicId: result.public_id,
          resourceType: "IMAGE",
          deliveryType: "AUTHENTICATED",
          sizeBytes: result.bytes,
        });
      })
      .end(buffer);
  });
}

/** Generate lightweight optimized display URL (`f_auto,q_auto,w_800`) for public images */
export function optimizeCloudinaryImageUrl(url: string, width = 800): string {
  if (!url.includes("/upload/")) return url;
  return url.replace("/upload/", `/upload/f_auto,q_auto,w_${width}/`);
}

/** Generate short-lived signed URL for authenticated private docs (NID / lease / receipt) */
export function getPrivateSignedUrl(publicId: string, expiresInSeconds = 300): string {
  return cloudinary.url(publicId, {
    type: "authenticated",
    sign_url: true,
    secure: true,
    expires_at: Math.floor(Date.now() / 1000) + expiresInSeconds,
  });
}
