import { Column, Entity, PrimaryColumn } from 'typeorm';

/** Bảng `core_tickets` — vé một lần để web đổi lấy phiên sau khi đăng nhập ở Core; xóa ngay khi dùng. */
@Entity('core_tickets')
export class CoreTicketEntity {
  /** SHA-256 của vé, không lưu vé gốc. */
  @PrimaryColumn({ type: 'varchar', length: 64 }) id: string;
  @Column({ type: 'uuid' }) userId: string;
  @Column({ type: 'varchar', length: 100, nullable: true }) coreSid?: string | null;
  /** SHA-256 của chuỗi trình duyệt giữ, để vé bị lộ cũng không dùng được ở máy khác. */
  @Column({ type: 'varchar', length: 64 }) challenge: string;
  @Column({ type: 'timestamptz' }) expiresAt: Date;
}
