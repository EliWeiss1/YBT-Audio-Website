import { S3Client, GetObjectCommand } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'

const r2 = new S3Client({
  region: 'auto',
  endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID!,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
  },
})

/** Every public base URL that serves the current bucket's objects: R2_PUBLIC_URL
 *  plus any comma-separated R2_LEGACY_PUBLIC_URLS (an old bucket whose objects were
 *  copied, same keys, into the current one — e.g. the pre-move r2.dev bucket). */
export function r2PublicBases(): string[] {
  return [process.env.R2_PUBLIC_URL ?? '', ...(process.env.R2_LEGACY_PUBLIC_URLS ?? '').split(',')]
    .map(s => s.trim().replace(/\/$/, ''))
    .filter(Boolean)
}

/** If `url` points at our R2 public bucket (current or legacy host), return its object key (decoded); else null. */
export function r2KeyFromUrl(url: string): string | null {
  for (const base of r2PublicBases()) {
    if (url.startsWith(`${base}/`)) return decodeURIComponent(url.slice(base.length + 1))
  }
  return null
}

/** A short-lived signed URL that serves `key` directly from R2 with a forced download filename. */
export function presignR2Download(key: string, filename: string): Promise<string> {
  const command = new GetObjectCommand({
    Bucket: process.env.R2_BUCKET_NAME!,
    Key: key,
    ResponseContentDisposition: `attachment; filename="${filename}"`,
    ResponseContentType: 'audio/mpeg',
  })
  return getSignedUrl(r2, command, { expiresIn: 60 })
}
