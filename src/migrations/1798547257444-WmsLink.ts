import { MigrationInterface, QueryRunner } from 'typeorm';

export class WmsLink1798547257444 implements MigrationInterface {
  name = 'WmsLink1798547257444';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "outbox_events" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "sequence" BIGSERIAL NOT NULL, "type" character varying(50) NOT NULL, "key" character varying(100) NOT NULL, "data" jsonb NOT NULL, "status" character varying(10) NOT NULL DEFAULT 'waiting', "attempts" integer NOT NULL DEFAULT '0', "nextAttemptAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "lastError" character varying(1000), "doneAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "CHK_8a35f929ed5c05e8ae24be239e" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_6689a16c00d09b8089f6237f1d2" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_dec4cfcc6dff7c099f34f533bf" ON "outbox_events"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_outbox_events_key" ON "outbox_events"  ("type", "key") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_outbox_events_waiting" ON "outbox_events"  ("status", "nextAttemptAt", "sequence") `,
    );
    await queryRunner.query(
      `CREATE TABLE "inbox_events" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "sequence" bigint NOT NULL, "type" character varying(50) NOT NULL, "key" character varying(100) NOT NULL, "occurredAt" TIMESTAMP WITH TIME ZONE NOT NULL, "data" jsonb, "status" character varying(10) NOT NULL DEFAULT 'failed', "attempts" integer NOT NULL DEFAULT '0', "nextAttemptAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "lastError" character varying(1000), "doneAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "CHK_5b2efc5d28c35dee8f43a1137e" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_774766668269f8c2c12f13649fc" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_6b118bc1be8f9825ca31c6ab22" ON "inbox_events"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_inbox_events_status" ON "inbox_events"  ("status", "nextAttemptAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_inbox_events_key" ON "inbox_events"  ("key", "sequence") `,
    );
    await queryRunner.query(
      `CREATE TABLE "stock_availability" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "productId" uuid NOT NULL, "warehouseCode" character varying(50) NOT NULL, "warehouseName" character varying(255) NOT NULL, "available" numeric(18,6) NOT NULL DEFAULT '0', CONSTRAINT "CHK_6a99ed47c268e28ee5b21a8a70" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_f8e9a675d722e2399d4a5706533" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_9ee66fecfc6e9dd00a9399a784" ON "stock_availability"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_stock_availability" ON "stock_availability"  ("productId", "warehouseCode") `,
    );
    await queryRunner.query(`ALTER TABLE "products" ADD "wmsItemId" uuid`);
    await queryRunner.query(
      `ALTER TABLE "products" ADD "isService" boolean NOT NULL DEFAULT false`,
    );
    await queryRunner.query(
      `ALTER TABLE "marketplace_connections" ADD "autoPushStock" boolean NOT NULL DEFAULT false`,
    );
    await queryRunner.query(
      `ALTER TABLE "marketplace_connections" ADD "lastStockPushAt" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(
      `ALTER TABLE "marketplace_orders" ADD "wmsSentAt" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(`ALTER TABLE "sales_orders" ADD "wmsSentAt" TIMESTAMP WITH TIME ZONE`);
    await queryRunner.query(`ALTER TABLE "sales_orders" ADD "wmsNo" character varying(50)`);
    await queryRunner.query(`ALTER TABLE "sales_order_lines" ADD "issuedCost" numeric(18,2)`);
    await queryRunner.query(`ALTER TABLE "sales_order_lines" ADD "reservedQty" numeric(18,4)`);
    await queryRunner.query(`ALTER TABLE "sales_order_lines" ADD "shortageQty" numeric(18,4)`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_products_wms_item" ON "products"  ("wmsItemId") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `ALTER TABLE "stock_availability" ADD CONSTRAINT "FK_3b48fff087e3f6766e3793f39cb" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "stock_availability" DROP CONSTRAINT "FK_3b48fff087e3f6766e3793f39cb"`,
    );
    await queryRunner.query(`DROP INDEX "public"."ux_products_wms_item"`);
    await queryRunner.query(`ALTER TABLE "sales_order_lines" DROP COLUMN "shortageQty"`);
    await queryRunner.query(`ALTER TABLE "sales_order_lines" DROP COLUMN "reservedQty"`);
    await queryRunner.query(`ALTER TABLE "sales_order_lines" DROP COLUMN "issuedCost"`);
    await queryRunner.query(`ALTER TABLE "sales_orders" DROP COLUMN "wmsNo"`);
    await queryRunner.query(`ALTER TABLE "sales_orders" DROP COLUMN "wmsSentAt"`);
    await queryRunner.query(`ALTER TABLE "marketplace_orders" DROP COLUMN "wmsSentAt"`);
    await queryRunner.query(`ALTER TABLE "marketplace_connections" DROP COLUMN "lastStockPushAt"`);
    await queryRunner.query(`ALTER TABLE "marketplace_connections" DROP COLUMN "autoPushStock"`);
    await queryRunner.query(`ALTER TABLE "products" DROP COLUMN "isService"`);
    await queryRunner.query(`ALTER TABLE "products" DROP COLUMN "wmsItemId"`);
    await queryRunner.query(`DROP INDEX "public"."ux_stock_availability"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_9ee66fecfc6e9dd00a9399a784"`);
    await queryRunner.query(`DROP TABLE "stock_availability"`);
    await queryRunner.query(`DROP INDEX "public"."ix_inbox_events_key"`);
    await queryRunner.query(`DROP INDEX "public"."ix_inbox_events_status"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_6b118bc1be8f9825ca31c6ab22"`);
    await queryRunner.query(`DROP TABLE "inbox_events"`);
    await queryRunner.query(`DROP INDEX "public"."ix_outbox_events_waiting"`);
    await queryRunner.query(`DROP INDEX "public"."ix_outbox_events_key"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_dec4cfcc6dff7c099f34f533bf"`);
    await queryRunner.query(`DROP TABLE "outbox_events"`);
  }
}
