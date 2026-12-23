import { Global, Injectable, Module, BadRequestException } from '@nestjs/common';
import { S3Client, PutObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as crypto from 'node:crypto';
import type { Request } from 'express';
import { EnvService } from '../config/env.module';

export interface UploadedFileInput {
  originalname: string;
  mimetype: string;
  buffer: Buffer;
  size: number;
}

export const imageFileFilter = (
  _req: Request,
  file: Express.Multer.File,
  cb: (error: Error | null, acceptFile: boolean) => void,
) => {
  const allowed = /jpeg|jpg|png|webp/;
  const extOk = allowed.test(path.extname(file.originalname).toLowerCase());
  const mimeOk = allowed.test(file.mimetype.toLowerCase());
  if (extOk && mimeOk) {
    cb(null, true);
  } else {
    cb(new BadRequestException('Only image files (jpg, jpeg, png, webp) are allowed'), false);
  }
};

@Injectable()
export class StorageService {
  private readonly s3Client: S3Client | null;
  private readonly driver: 'local' | 's3';
  private readonly localDir: string;

  constructor(private readonly envService: EnvService) {
    this.driver = this.envService.get('STORAGE_DRIVER');
    this.localDir = path.resolve(process.cwd(), this.envService.get('LOCAL_UPLOAD_DIR'));

    if (this.driver === 's3') {
      const bucket = this.envService.get('S3_BUCKET');
      const keyId = this.envService.get('S3_ACCESS_KEY_ID');
      const secret = this.envService.get('S3_SECRET_ACCESS_KEY');
      if (!bucket || !keyId || !secret) {
        throw new Error('S3 storage driver selected, but S3_BUCKET/credentials are missing');
      }
      this.s3Client = new S3Client({
        region: this.envService.get('S3_REGION'),
        endpoint: this.envService.get('S3_ENDPOINT') || undefined,
        forcePathStyle: Boolean(this.envService.get('S3_ENDPOINT')),
        credentials: {
          accessKeyId: keyId,
          secretAccessKey: secret,
        },
      });
    } else {
      this.s3Client = null;
      fs.mkdirSync(this.localDir, { recursive: true });
    }
  }

  async saveImage(file: UploadedFileInput): Promise<string> {
    const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    const uniqueName = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}-${safeName}`;
    const key = `uploads/${uniqueName}`;

    if (this.driver === 's3' && this.s3Client) {
      const bucket = this.envService.get('S3_BUCKET');
      await this.s3Client.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          Body: file.buffer,
          ContentType: file.mimetype,
        }),
      );
      const publicBase =
        this.envService.get('S3_PUBLIC_BASE_URL') ||
        `https://${bucket}.s3.${this.envService.get('S3_REGION')}.amazonaws.com`;
      return `${publicBase.replace(/\/$/, '')}/${key}`;
    }

    await fs.promises.mkdir(this.localDir, { recursive: true });
    await fs.promises.writeFile(path.join(this.localDir, uniqueName), file.buffer);
    return key;
  }

  async deleteImage(urlOrPath: string): Promise<void> {
    if (!urlOrPath) return;

    if (this.driver === 's3' && this.s3Client) {
      const bucket = this.envService.get('S3_BUCKET');
      const uploadsIdx = urlOrPath.indexOf('uploads/');
      if (uploadsIdx !== -1) {
        const key = urlOrPath.slice(uploadsIdx);
        await this.s3Client
          .send(new DeleteObjectCommand({ Bucket: bucket, Key: key }))
          .catch(() => undefined);
      }
      return;
    }

    if (urlOrPath.startsWith('uploads/')) {
      const filename = urlOrPath.replace(/^uploads\//, '');
      const fullPath = path.join(this.localDir, filename);
      if (fullPath.startsWith(this.localDir) && fs.existsSync(fullPath)) {
        await fs.promises.unlink(fullPath).catch(() => undefined);
      }
    }
  }
}

@Global()
@Module({
  providers: [StorageService],
  exports: [StorageService],
})
export class StorageModule {}
