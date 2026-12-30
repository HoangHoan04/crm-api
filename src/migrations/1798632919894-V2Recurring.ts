import { MigrationInterface, QueryRunner } from 'typeorm';

export class V2Recurring1798632919894 implements MigrationInterface {
  name = 'V2Recurring1798632919894';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "recurring_orders" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "code" character varying(50) NOT NULL, "name" character varying(255) NOT NULL, "customerId" uuid NOT NULL, "ownerEmployeeId" uuid NOT NULL, "intervalUnit" character varying(10) NOT NULL, "intervalCount" integer NOT NULL, "startDate" date NOT NULL, "endDate" date, "leadDays" integer NOT NULL DEFAULT '2', "autoConfirm" boolean NOT NULL DEFAULT false, "lines" jsonb NOT NULL, "orderDiscountPercent" numeric(7,4) NOT NULL DEFAULT '0', "paymentTermId" uuid, "shipToAddress" character varying(500), "note" text, "status" character varying(10) NOT NULL DEFAULT 'active', "nextIndex" integer NOT NULL DEFAULT '0', "nextDate" date, CONSTRAINT "CHK_586f504fe104b74d0ec5ace792" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "CHK_be2ebf8ebe37097d2bb9e39e9f" CHECK ("status" IN ('active','paused','ended')), CONSTRAINT "CHK_d6dcffc1fa1fa46de621f1930d" CHECK ("intervalCount" BETWEEN 1 AND 24), CONSTRAINT "CHK_97f44a9660177b77dd02899795" CHECK ("intervalUnit" IN ('week','month')), CONSTRAINT "PK_c82de106cca324d5434c8031454" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_3d6b58040e1ce80f18bcd3fe9a" ON "recurring_orders"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_recurring_orders_next" ON "recurring_orders"  ("status", "nextDate") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_recurring_orders_customer" ON "recurring_orders"  ("customerId") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_recurring_orders_code" ON "recurring_orders"  ("code") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "recurring_order_runs" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "recurringOrderId" uuid NOT NULL, "dueDate" date NOT NULL, "status" character varying(10) NOT NULL, "salesOrderId" uuid, "note" character varying(500), CONSTRAINT "CHK_5be2286b8fb00843da66697f65" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "CHK_6327512c03f68a4ab0387aaead" CHECK ("status" IN ('created','failed','skipped')), CONSTRAINT "PK_ee6910705456d764676969fa33e" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_ff3f30c4ef83621e728b415c18" ON "recurring_order_runs"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_recurring_order_runs" ON "recurring_order_runs"  ("recurringOrderId", "dueDate") `,
    );
    await queryRunner.query(
      `CREATE TABLE "purchase_forecasts" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "customerId" uuid NOT NULL, "productId" uuid NOT NULL, "purchases" integer NOT NULL, "lastDate" date NOT NULL, "intervalDays" integer NOT NULL, "nextDate" date NOT NULL, "usualQty" numeric(18,4) NOT NULL, "confidence" character varying(10) NOT NULL, "taskedFor" date, CONSTRAINT "CHK_b59d7d137d7679dfbbbb627759" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "CHK_83f556b00378287a1df34405a5" CHECK ("confidence" IN ('low','medium','high')), CONSTRAINT "PK_f5a2f4135334afd27691402e221" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_8ccaef7878125cbb9a23586768" ON "purchase_forecasts"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_purchase_forecasts_next" ON "purchase_forecasts"  ("nextDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_purchase_forecasts" ON "purchase_forecasts"  ("customerId", "productId") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(`ALTER TABLE "customers" ADD "openFrom" character varying(5)`);
    await queryRunner.query(`ALTER TABLE "customers" ADD "openTo" character varying(5)`);
    await queryRunner.query(
      `ALTER TABLE "calendar_accounts" ALTER COLUMN "activityTypes" SET DEFAULT '["meeting","visit","call"]'`,
    );
    await queryRunner.query(
      `ALTER TABLE "recurring_orders" ADD CONSTRAINT "FK_d76de4c1624e5af4d59f02c058b" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "recurring_orders" ADD CONSTRAINT "FK_deb7924ed2a5a0cb445fbef334e" FOREIGN KEY ("ownerEmployeeId") REFERENCES "employees"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "purchase_forecasts" ADD CONSTRAINT "FK_74d1d11dae8a0a5fab15594d30b" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "purchase_forecasts" ADD CONSTRAINT "FK_d95cfa60acde677852dce4e551b" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "purchase_forecasts" DROP CONSTRAINT "FK_d95cfa60acde677852dce4e551b"`,
    );
    await queryRunner.query(
      `ALTER TABLE "purchase_forecasts" DROP CONSTRAINT "FK_74d1d11dae8a0a5fab15594d30b"`,
    );
    await queryRunner.query(
      `ALTER TABLE "recurring_orders" DROP CONSTRAINT "FK_deb7924ed2a5a0cb445fbef334e"`,
    );
    await queryRunner.query(
      `ALTER TABLE "recurring_orders" DROP CONSTRAINT "FK_d76de4c1624e5af4d59f02c058b"`,
    );
    await queryRunner.query(
      `ALTER TABLE "calendar_accounts" ALTER COLUMN "activityTypes" SET DEFAULT '["meeting", "visit", "call"]'`,
    );
    await queryRunner.query(`ALTER TABLE "customers" DROP COLUMN "openTo"`);
    await queryRunner.query(`ALTER TABLE "customers" DROP COLUMN "openFrom"`);
    await queryRunner.query(`DROP INDEX "public"."ux_purchase_forecasts"`);
    await queryRunner.query(`DROP INDEX "public"."ix_purchase_forecasts_next"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_8ccaef7878125cbb9a23586768"`);
    await queryRunner.query(`DROP TABLE "purchase_forecasts"`);
    await queryRunner.query(`DROP INDEX "public"."ux_recurring_order_runs"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_ff3f30c4ef83621e728b415c18"`);
    await queryRunner.query(`DROP TABLE "recurring_order_runs"`);
    await queryRunner.query(`DROP INDEX "public"."ux_recurring_orders_code"`);
    await queryRunner.query(`DROP INDEX "public"."ix_recurring_orders_customer"`);
    await queryRunner.query(`DROP INDEX "public"."ix_recurring_orders_next"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_3d6b58040e1ce80f18bcd3fe9a"`);
    await queryRunner.query(`DROP TABLE "recurring_orders"`);
  }
}
