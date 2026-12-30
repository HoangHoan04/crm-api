import { MigrationInterface, QueryRunner } from 'typeorm';

export class V2Promotion1798615972124 implements MigrationInterface {
  name = 'V2Promotion1798615972124';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "promotions" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "code" character varying(50) NOT NULL, "name" character varying(255) NOT NULL, "description" character varying(500), "promoType" character varying(20) NOT NULL, "validFrom" date NOT NULL, "validTo" date, "timeFrom" character varying(5), "timeTo" character varying(5), "weekdays" jsonb NOT NULL DEFAULT '[]', "channels" jsonb NOT NULL DEFAULT '["direct","pos"]', "customerGroupId" uuid, "minAmount" numeric(18,2) NOT NULL DEFAULT '0', "productIds" jsonb NOT NULL DEFAULT '[]', "discountPercent" numeric(7,4) NOT NULL DEFAULT '0', "discountAmount" numeric(18,2) NOT NULL DEFAULT '0', "maxDiscount" numeric(18,2), "buyQty" numeric(18,3), "getQty" numeric(18,3), "getProductId" uuid, "requiresCode" boolean NOT NULL DEFAULT false, "stackable" boolean NOT NULL DEFAULT false, "priority" integer NOT NULL DEFAULT '100', "usageLimit" integer, "perCustomerLimit" integer, "usedCount" integer NOT NULL DEFAULT '0', CONSTRAINT "CHK_dfb31db7bf1dce314876fddf18" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "CHK_00c4ae226efafaefa201fe83ed" CHECK ("discountAmount" >= 0 AND "minAmount" >= 0 AND "usedCount" >= 0), CONSTRAINT "CHK_417797b954a0d5877fb9086c54" CHECK ("discountPercent" BETWEEN 0 AND 100), CONSTRAINT "CHK_8ec2a060382ded97c13723358a" CHECK ("validTo" IS NULL OR "validTo" >= "validFrom"), CONSTRAINT "CHK_8414fb42c0a670d062fe6bd258" CHECK ("promoType" IN ('order','product','buy_get')), CONSTRAINT "PK_380cecbbe3ac11f0e5a7c452c34" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_c2aeff3070a085010d3884be09" ON "promotions"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_promotions_code" ON "promotions"  ("code") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "promotion_codes" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "promotionId" uuid NOT NULL, "code" character varying(50) NOT NULL, "customerId" uuid, "usageLimit" integer, "usedCount" integer NOT NULL DEFAULT '0', "expiresOn" date, CONSTRAINT "CHK_ca397d2604061a9a28a2e9b907" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_b6f3dec18649d320e859b0dc09b" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_1d5eac4cf5692c366dd1647721" ON "promotion_codes"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_promotion_codes_promotion" ON "promotion_codes"  ("promotionId") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_promotion_codes_code" ON "promotion_codes"  ("code") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "promotion_uses" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "promotionId" uuid NOT NULL, "codeId" uuid, "customerId" uuid NOT NULL, "docType" character varying(20) NOT NULL, "docId" uuid NOT NULL, "docCode" character varying(50) NOT NULL, "discountAmount" numeric(18,2) NOT NULL, "netAmount" numeric(18,2) NOT NULL, "releasedAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "CHK_a7061a816ded7616c0d5f00452" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_f7c6e2ffc759088c1bb9dc6ac89" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_969e5ca7de60ff0f47c1ebe866" ON "promotion_uses"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_promotion_uses_customer" ON "promotion_uses"  ("promotionId", "customerId") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_promotion_uses_doc" ON "promotion_uses"  ("docType", "docId", "promotionId") WHERE "isDeleted" = false AND "releasedAt" IS NULL`,
    );
    await queryRunner.query(`ALTER TABLE "pos_sales" ADD "promotions" jsonb NOT NULL DEFAULT '[]'`);
    await queryRunner.query(
      `ALTER TABLE "pos_sales" ADD "promotionAmount" numeric(18,2) NOT NULL DEFAULT '0'`,
    );
    await queryRunner.query(
      `ALTER TABLE "sales_orders" ADD "orderDiscountPercent" numeric(7,4) NOT NULL DEFAULT '0'`,
    );
    await queryRunner.query(
      `ALTER TABLE "sales_orders" ADD "promotions" jsonb NOT NULL DEFAULT '[]'`,
    );
    await queryRunner.query(
      `ALTER TABLE "sales_orders" ADD "promotionAmount" numeric(18,2) NOT NULL DEFAULT '0'`,
    );
    await queryRunner.query(
      `ALTER TABLE "sales_orders" ADD "couponCodes" jsonb NOT NULL DEFAULT '[]'`,
    );
    await queryRunner.query(
      `ALTER TABLE "sales_order_lines" ADD "lineDiscountPercent" numeric(7,4)`,
    );
    await queryRunner.query(
      `ALTER TABLE "promotion_codes" ADD CONSTRAINT "FK_ba7d4b1f16ca0bf3bc665e4d889" FOREIGN KEY ("promotionId") REFERENCES "promotions"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "promotion_codes" DROP CONSTRAINT "FK_ba7d4b1f16ca0bf3bc665e4d889"`,
    );
    await queryRunner.query(`ALTER TABLE "sales_order_lines" DROP COLUMN "lineDiscountPercent"`);
    await queryRunner.query(`ALTER TABLE "sales_orders" DROP COLUMN "couponCodes"`);
    await queryRunner.query(`ALTER TABLE "sales_orders" DROP COLUMN "promotionAmount"`);
    await queryRunner.query(`ALTER TABLE "sales_orders" DROP COLUMN "promotions"`);
    await queryRunner.query(`ALTER TABLE "sales_orders" DROP COLUMN "orderDiscountPercent"`);
    await queryRunner.query(`ALTER TABLE "pos_sales" DROP COLUMN "promotionAmount"`);
    await queryRunner.query(`ALTER TABLE "pos_sales" DROP COLUMN "promotions"`);
    await queryRunner.query(`DROP INDEX "public"."ux_promotion_uses_doc"`);
    await queryRunner.query(`DROP INDEX "public"."ix_promotion_uses_customer"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_969e5ca7de60ff0f47c1ebe866"`);
    await queryRunner.query(`DROP TABLE "promotion_uses"`);
    await queryRunner.query(`DROP INDEX "public"."ux_promotion_codes_code"`);
    await queryRunner.query(`DROP INDEX "public"."ix_promotion_codes_promotion"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_1d5eac4cf5692c366dd1647721"`);
    await queryRunner.query(`DROP TABLE "promotion_codes"`);
    await queryRunner.query(`DROP INDEX "public"."ux_promotions_code"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_c2aeff3070a085010d3884be09"`);
    await queryRunner.query(`DROP TABLE "promotions"`);
  }
}
