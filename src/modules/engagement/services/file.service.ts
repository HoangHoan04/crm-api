import { Injectable } from '@nestjs/common';
import { mkdir, writeFile } from 'fs/promises';
import { extname, join, resolve } from 'path';
import { v4 as uuidv4 } from 'uuid';
import { BusinessException } from '~/common/systems/exceptions';
import { UserDto } from '~/dto';
import { UploadedFileRepo } from '~/repositories';
import { putObject, s3Enabled } from './object-storage';

export const UPLOAD_DIR = resolve(process.env.UPLOAD_DIR || 'uploads');
export const UPLOAD_PUBLIC_PATH = '/files';
const MAX = Number(process.env.UPLOAD_MAX_MB || 8) * 1024 * 1024;
const ALLOWED = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf'];

/**
 * Lưu tệp vào thư mục cục bộ, hoặc vào S3/MinIO khi đặt S3_BUCKET (cần khi chạy nhiều máy chủ).
 * Cả hai cách đều xem qua /files nên đường dẫn đã lưu không đổi.
 */
@Injectable()
export class FileService {
  constructor(private readonly repo: UploadedFileRepo) {}

  async upload(
    user: UserDto,
    file: { originalname: string; mimetype: string; size: number; buffer: Buffer },
  ) {
    if (!file) throw new BusinessException('Chưa chọn tệp');
    if (!ALLOWED.includes(file.mimetype))
      throw new BusinessException('Chỉ nhận ảnh JPEG, PNG, WEBP, HEIC hoặc PDF');
    if (file.size > MAX) throw new BusinessException(`Tệp lớn hơn ${MAX / 1024 / 1024} MB`);
    const key = await this.store(file);
    const base = (process.env.PUBLIC_BASE_URL || '').replace(/\/$/, '');
    const url = `${base}${UPLOAD_PUBLIC_PATH}/${key}`;
    const r = await this.repo.save(
      this.repo.create({
        originalName: file.originalname.slice(0, 255),
        mimeType: file.mimetype,
        size: file.size,
        storageKey: key,
        url,
        createdBy: user.id,
      }),
    );
    return { data: { id: r.id, url } };
  }

  protected async store(file: { originalname: string; mimetype: string; buffer: Buffer }) {
    const month = new Date().toISOString().slice(0, 7);
    const key = `${month}/${uuidv4()}${extname(file.originalname).toLowerCase().slice(0, 6) || '.bin'}`;
    if (s3Enabled()) {
      await putObject(key, file.buffer, file.mimetype);
      return key;
    }
    await mkdir(join(UPLOAD_DIR, month), { recursive: true });
    await writeFile(join(UPLOAD_DIR, key), file.buffer);
    return key;
  }
}
