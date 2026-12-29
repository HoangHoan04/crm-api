import { MigrationInterface, QueryRunner } from 'typeorm';

export class Integrations1798530522793 implements MigrationInterface {
  name = 'Integrations1798530522793';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "marketplace_connections" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "shopId" uuid NOT NULL, "credentials" text NOT NULL, "externalShopId" character varying(100), "status" character varying(20) NOT NULL DEFAULT 'connected', "autoPull" boolean NOT NULL DEFAULT true, "pulledUntil" TIMESTAMP WITH TIME ZONE, "lastPullAt" TIMESTAMP WITH TIME ZONE, "lastError" character varying(500), CONSTRAINT "CHK_ce5ddaef9642bf420d28f9a66e" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_9a70cbab701e4687297c51365ba" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_e1fff7cbe2df8e419359289d79" ON "marketplace_connections"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_marketplace_connections_shop" ON "marketplace_connections"  ("shopId") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "bank_transactions" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "source" character varying(20) NOT NULL, "externalId" character varying(100) NOT NULL, "bankName" character varying(100), "accountNumber" character varying(50) NOT NULL, "transactedAt" TIMESTAMP WITH TIME ZONE NOT NULL, "direction" character varying(5) NOT NULL, "amount" numeric(18,2) NOT NULL DEFAULT '0', "content" character varying(1000) NOT NULL DEFAULT '', "referenceCode" character varying(100), "status" character varying(20) NOT NULL DEFAULT 'new', "paymentId" uuid, "note" character varying(500), CONSTRAINT "CHK_ab28c1bce1dce2c9595d5291d5" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "CHK_60e522e27c2219396a015e122d" CHECK ("amount" > 0), CONSTRAINT "PK_123cc87304eefb2c497b4acdd10" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_38119423deb1b3eb4b876dfecb" ON "bank_transactions"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_bank_transactions_status" ON "bank_transactions"  ("status", "transactedAt") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_bank_transactions_external" ON "bank_transactions"  ("source", "accountNumber", "externalId") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `ALTER TABLE "marketplace_item_maps" ADD "platformItemId" character varying(50)`,
    );
    await queryRunner.query(
      `ALTER TABLE "marketplace_item_maps" ADD "platformModelId" character varying(50)`,
    );
    await queryRunner.query(
      `ALTER TABLE "marketplace_order_lines" ADD "platformItemId" character varying(50)`,
    );
    await queryRunner.query(
      `ALTER TABLE "marketplace_order_lines" ADD "platformModelId" character varying(50)`,
    );
    await queryRunner.query(`ALTER TABLE "invoices" ADD "einvoiceStatus" character varying(20)`);
    await queryRunner.query(`ALTER TABLE "invoices" ADD "einvoiceSentAt" TIMESTAMP WITH TIME ZONE`);
    await queryRunner.query(`ALTER TABLE "invoices" ADD "einvoiceResult" jsonb`);
    await queryRunner.query(`ALTER TABLE "invoices" ADD "einvoiceError" character varying(500)`);
    await queryRunner.query(
      `ALTER TABLE "bank_transactions" ADD CONSTRAINT "FK_bed792eea75b8f6a785a0792600" FOREIGN KEY ("paymentId") REFERENCES "payments"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "bank_transactions" DROP CONSTRAINT "FK_bed792eea75b8f6a785a0792600"`,
    );
    await queryRunner.query(`ALTER TABLE "invoices" DROP COLUMN "einvoiceError"`);
    await queryRunner.query(`ALTER TABLE "invoices" DROP COLUMN "einvoiceResult"`);
    await queryRunner.query(`ALTER TABLE "invoices" DROP COLUMN "einvoiceSentAt"`);
    await queryRunner.query(`ALTER TABLE "invoices" DROP COLUMN "einvoiceStatus"`);
    await queryRunner.query(`ALTER TABLE "marketplace_order_lines" DROP COLUMN "platformModelId"`);
    await queryRunner.query(`ALTER TABLE "marketplace_order_lines" DROP COLUMN "platformItemId"`);
    await queryRunner.query(`ALTER TABLE "marketplace_item_maps" DROP COLUMN "platformModelId"`);
    await queryRunner.query(`ALTER TABLE "marketplace_item_maps" DROP COLUMN "platformItemId"`);
    await queryRunner.query(`DROP INDEX "public"."ux_bank_transactions_external"`);
    await queryRunner.query(`DROP INDEX "public"."ix_bank_transactions_status"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_38119423deb1b3eb4b876dfecb"`);
    await queryRunner.query(`DROP TABLE "bank_transactions"`);
    await queryRunner.query(`DROP INDEX "public"."ux_marketplace_connections_shop"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_e1fff7cbe2df8e419359289d79"`);
    await queryRunner.query(`DROP TABLE "marketplace_connections"`);
  }
}
