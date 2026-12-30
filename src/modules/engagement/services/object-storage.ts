import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { NextFunction, Request, Response } from 'express';
import { Readable } from 'stream';

const env = (k: string) => process.env[k]?.trim() || '';
/** Có S3_BUCKET thì tệp nằm ở S3 hoặc MinIO, không thì nằm trên đĩa. */
export const s3Enabled = () => !!env('S3_BUCKET');

let client: S3Client | undefined;
const s3 = () =>
  (client ??= new S3Client({
    region: env('S3_REGION') || 'us-east-1',
    // MinIO cần địa chỉ riêng và đường dẫn dạng /bucket/key.
    ...(env('S3_ENDPOINT') ? { endpoint: env('S3_ENDPOINT'), forcePathStyle: true } : {}),
    // Trống khóa thì dùng quyền gắn sẵn của máy chủ (IAM role).
    ...(env('S3_ACCESS_KEY')
      ? {
          credentials: { accessKeyId: env('S3_ACCESS_KEY'), secretAccessKey: env('S3_SECRET_KEY') },
        }
      : {}),
  }));

export async function putObject(key: string, body: Buffer, contentType: string) {
  await s3().send(
    new PutObjectCommand({
      Bucket: env('S3_BUCKET'),
      Key: key,
      Body: body,
      ContentType: contentType,
    }),
  );
}

const KEY = /^\/(\d{4}-\d{2}\/[0-9a-f-]{36}\.[a-z0-9]{1,5})$/;

/** Phục vụ /files từ S3, đặt sau thư mục cục bộ để tệp cũ trên đĩa vẫn xem được. */
export async function serveObject(req: Request, res: Response, next: NextFunction) {
  const m = req.path.match(KEY);
  if (!s3Enabled() || !m || !['GET', 'HEAD'].includes(req.method)) return next();
  try {
    const o = await s3().send(new GetObjectCommand({ Bucket: env('S3_BUCKET'), Key: m[1] }));
    res.setHeader('Content-Type', o.ContentType || 'application/octet-stream');
    if (o.ContentLength) res.setHeader('Content-Length', String(o.ContentLength));
    res.setHeader('Cache-Control', 'public, max-age=604800');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const body = o.Body as Readable;
    body.on('error', () => res.destroy());
    res.on('close', () => body.destroy());
    if (req.method === 'HEAD') {
      body.destroy();
      res.end();
    } else body.pipe(res);
  } catch (e: any) {
    const missing = e?.name === 'NoSuchKey' || e?.$metadata?.httpStatusCode === 404;
    res.status(missing ? 404 : 502).end();
  }
}
