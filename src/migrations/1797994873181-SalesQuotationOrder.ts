import { MigrationInterface, QueryRunner } from 'typeorm';

export class SalesQuotationOrder1797994873181 implements MigrationInterface {
  name = 'SalesQuotationOrder1797994873181';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "customer_credits" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "customerId" uuid NOT NULL, "creditLimit" numeric(18,2) NOT NULL, "maxOverdueDays" integer NOT NULL DEFAULT '0', "controlLevel" character varying(10) NOT NULL DEFAULT 'block', "effectiveFrom" date NOT NULL, "approvedBy" uuid NOT NULL, CONSTRAINT "CHK_6861c6add52c38dfe80bbee06c" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "CHK_317fed658eb5a77353bf5a8818" CHECK ("controlLevel" IN ('block','warn','allow')), CONSTRAINT "CHK_ad15061e7de391a1e887f6d349" CHECK ("maxOverdueDays" >= 0), CONSTRAINT "CHK_d787928ac3850cf8d75d70fb7b" CHECK ("creditLimit" >= 0), CONSTRAINT "PK_21549f837f9a7edaa4120792a86" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_d32dd0011d5b8da0e2bc75571d" ON "customer_credits"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_customer_credits_customer_from" ON "customer_credits"  ("customerId", "effectiveFrom") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "products" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "code" character varying(50) NOT NULL, "name" character varying(255) NOT NULL, "description" character varying(500), "uomCode" character varying(50) NOT NULL, "vatRate" numeric(7,4) NOT NULL DEFAULT '10', "standardCost" numeric(18,2), "sourceUpdatedAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "CHK_0de5d75fc209142d5ff496845d" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "CHK_7cf2b8eb123c7149350ff7c8d2" CHECK ("vatRate" BETWEEN 0 AND 100), CONSTRAINT "PK_0806c755e0aca124e67c0cf6d7d" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_67c4ed39ebe793e6829b934613" ON "products"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_products_code" ON "products"  ("code") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "price_lists" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "code" character varying(50) NOT NULL, "name" character varying(255) NOT NULL, "currency" character varying(10) NOT NULL DEFAULT 'VND', "validFrom" date NOT NULL, "validTo" date, "customerGroupId" uuid, "customerId" uuid, "status" character varying(20) NOT NULL DEFAULT 'draft', "approvedAt" TIMESTAMP WITH TIME ZONE, "approvedBy" uuid, CONSTRAINT "CHK_44d476cdb93ab4a86d21bc2d4a" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "CHK_6ad42682cfdcf4044478753a93" CHECK ("customerId" IS NULL OR "customerGroupId" IS NULL), CONSTRAINT "CHK_0d7c6b8ddc1ca2510caef2f18b" CHECK ("status" IN ('draft','approved','expired')), CONSTRAINT "CHK_8187423b006833dc883b45da6b" CHECK ("validTo" IS NULL OR "validTo" >= "validFrom"), CONSTRAINT "PK_fd66ee20b065696da25c97fa45a" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_8bc8421f32efc92d6fca69ce11" ON "price_lists"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_price_lists_code" ON "price_lists"  ("code") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "price_list_items" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "priceListId" uuid NOT NULL, "productId" uuid NOT NULL, "uomCode" character varying(50) NOT NULL, "minQty" numeric(18,4) NOT NULL DEFAULT '1', "unitPrice" numeric(18,2) NOT NULL, "floorPrice" numeric(18,2), CONSTRAINT "CHK_a15d6ef854c332cb2245932cfc" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "CHK_8ee004557fe7f3b258be4167b6" CHECK ("floorPrice" IS NULL OR "floorPrice" <= "unitPrice"), CONSTRAINT "CHK_9ea1238913134f0904ff79f45f" CHECK ("minQty" > 0), CONSTRAINT "CHK_232faa71f0e7ba83d89da38abf" CHECK ("unitPrice" >= 0), CONSTRAINT "PK_cdb44449658589feac39de86695" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_046a76dbaa891d2aa6e8c44986" ON "price_list_items"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_price_list_items_key" ON "price_list_items"  ("priceListId", "productId", "uomCode", "minQty") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "quotations" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "code" character varying(50) NOT NULL, "revision" integer NOT NULL DEFAULT '1', "supersedesId" uuid, "opportunityId" uuid, "customerId" uuid NOT NULL, "contactId" uuid, "ownerEmployeeId" uuid NOT NULL, "quoteDate" date NOT NULL, "validUntil" date NOT NULL, "priceListId" uuid, "status" character varying(20) NOT NULL DEFAULT 'draft', "grossAmount" numeric(18,2) NOT NULL DEFAULT '0', "lineDiscountAmount" numeric(18,2) NOT NULL DEFAULT '0', "orderDiscountPercent" numeric(7,4) NOT NULL DEFAULT '0', "orderDiscountAmount" numeric(18,2) NOT NULL DEFAULT '0', "netAmount" numeric(18,2) NOT NULL DEFAULT '0', "taxAmount" numeric(18,2) NOT NULL DEFAULT '0', "grandTotal" numeric(18,2) NOT NULL DEFAULT '0', "totalDiscountPercent" numeric(7,4) NOT NULL DEFAULT '0', "unitCostTotal" numeric(18,2), "belowFloor" boolean NOT NULL DEFAULT false, "requiredApprovalLevel" integer NOT NULL DEFAULT '0', "approvedAt" TIMESTAMP WITH TIME ZONE, "approvedBy" uuid, "sentAt" TIMESTAMP WITH TIME ZONE, "acceptedAt" TIMESTAMP WITH TIME ZONE, "rejectReasonId" uuid, "note" text, "terms" text, CONSTRAINT "CHK_f8156334fcbff2127a87512713" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "CHK_4f321e55b16ac92d830536b812" CHECK ("revision" >= 1), CONSTRAINT "CHK_f412c29d208fcedc49dfa86fa9" CHECK ("status" IN ('draft','pending','approved','sent','accepted','rejected','expired','superseded')), CONSTRAINT "CHK_d26c0bd672fe69933041768dd9" CHECK ("orderDiscountPercent" BETWEEN 0 AND 100), CONSTRAINT "CHK_d6da865e5bbc92ce689585df0d" CHECK ("validUntil" >= "quoteDate"), CONSTRAINT "PK_6c00eb8ba181f28c21ffba7ecb1" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_034c7ee487be574dd170839bfa" ON "quotations"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_quotations_customer" ON "quotations"  ("customerId") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_quotations_accepted_per_opportunity" ON "quotations"  ("opportunityId") WHERE "isDeleted" = false AND "status" = 'accepted'`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_quotations_code_revision" ON "quotations"  ("code", "revision") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "quotation_lines" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "quotationId" uuid NOT NULL, "lineNo" integer NOT NULL, "productId" uuid NOT NULL, "description" character varying(255) NOT NULL, "uomCode" character varying(50) NOT NULL, "qty" numeric(18,4) NOT NULL, "listPrice" numeric(18,2) NOT NULL, "floorPrice" numeric(18,2), "lineDiscountPercent" numeric(7,4) NOT NULL DEFAULT '0', "lineAmount" numeric(18,2) NOT NULL, "allocatedOrderDiscount" numeric(18,2) NOT NULL DEFAULT '0', "netAmount" numeric(18,2) NOT NULL, "taxRate" numeric(7,4) NOT NULL, "taxAmount" numeric(18,2) NOT NULL, "unitCost" numeric(18,2), CONSTRAINT "CHK_decd340c2a565257f14556c7fc" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "CHK_48c792bbd4ff2634c85f5a7c65" CHECK ("listPrice" >= 0), CONSTRAINT "CHK_a9f07fb7c8ae82d7bd36da9c3a" CHECK ("lineDiscountPercent" BETWEEN 0 AND 100), CONSTRAINT "CHK_b07fd4d5b5f04cdc580dc9c9b6" CHECK ("qty" > 0), CONSTRAINT "PK_facdcaf4d7c7974c5d9adb63c23" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_0cbb2688660d88c04b5029e3d0" ON "quotation_lines"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_quotation_lines_no" ON "quotation_lines"  ("quotationId", "lineNo") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "payment_terms" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "code" character varying(50) NOT NULL, "name" character varying(255) NOT NULL, "description" character varying(500), "depositPercent" numeric(7,4) NOT NULL DEFAULT '0', "creditDays" integer NOT NULL DEFAULT '0', "dueBasis" character varying(30) NOT NULL DEFAULT 'invoice_date', CONSTRAINT "CHK_8cf78a887622e42fd169ef61e2" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "CHK_a05df61ded8947aaeec50e681f" CHECK ("dueBasis" IN ('order_date','invoice_date','delivery_date')), CONSTRAINT "CHK_ee92e99ce38fbf0f5d3a12196d" CHECK ("creditDays" >= 0), CONSTRAINT "CHK_a95c77ab48d4af3cdf6093a6db" CHECK ("depositPercent" BETWEEN 0 AND 100), CONSTRAINT "PK_a7e7ab8cabd8982c57d817b7164" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_d15e0f030d62f593448b0b118d" ON "payment_terms"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_payment_terms_code" ON "payment_terms"  ("code") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "discount_approval_rules" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "level" integer NOT NULL, "name" character varying(255) NOT NULL, "maxDiscountPercent" numeric(7,4) NOT NULL, "approverRoleCode" character varying(50), CONSTRAINT "CHK_d340f96dcead6dc6db9cb95a7a" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "CHK_4666787d78b495bcdb486402ea" CHECK ("level" >= 0), CONSTRAINT "CHK_4685233d0939e32bd5756a09d9" CHECK ("maxDiscountPercent" BETWEEN 0 AND 100), CONSTRAINT "PK_26b6f42916855ca143d8b9f9db0" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_781540f42d43020cd0a9b64303" ON "discount_approval_rules"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_discount_approval_rules_level" ON "discount_approval_rules"  ("level") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "sales_orders" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "code" character varying(50) NOT NULL, "channel" character varying(30) NOT NULL DEFAULT 'direct', "customerId" uuid NOT NULL, "contactId" uuid, "quotationId" uuid, "opportunityId" uuid, "ownerEmployeeId" uuid NOT NULL, "orderDate" date NOT NULL, "expectedDeliveryDate" date, "shipToAddress" character varying(500), "paymentTermId" uuid, "status" character varying(20) NOT NULL DEFAULT 'draft', "holdReason" character varying(20), "holdNote" character varying(500), "deliveryStatus" character varying(10) NOT NULL DEFAULT 'none', "billingStatus" character varying(10) NOT NULL DEFAULT 'none', "grossAmount" numeric(18,2) NOT NULL DEFAULT '0', "discountAmount" numeric(18,2) NOT NULL DEFAULT '0', "netAmount" numeric(18,2) NOT NULL DEFAULT '0', "taxAmount" numeric(18,2) NOT NULL DEFAULT '0', "grandTotal" numeric(18,2) NOT NULL DEFAULT '0', "depositAmount" numeric(18,2) NOT NULL DEFAULT '0', "confirmedAt" TIMESTAMP WITH TIME ZONE, "closeReason" character varying(500), "note" text, CONSTRAINT "CHK_012119ca996e087044149732c0" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "CHK_0ad4a20730b02bd60301530119" CHECK ("status" NOT IN ('closed','cancelled') OR "closeReason" IS NOT NULL), CONSTRAINT "CHK_8667b99d23d2f13cf2dedac25b" CHECK ("billingStatus" IN ('none','partial','full')), CONSTRAINT "CHK_eb4fee62aad781f21864e2495f" CHECK ("deliveryStatus" IN ('none','partial','full')), CONSTRAINT "CHK_f879ffdb6923951326920bc2d1" CHECK ("status" <> 'on_hold' OR "holdReason" IS NOT NULL), CONSTRAINT "CHK_cf53f4e629590d06a11d0aad27" CHECK ("holdReason" IS NULL OR "holdReason" IN ('credit_limit','overdue','price_floor','stock')), CONSTRAINT "CHK_ed600e91a6e6ff312ba5fb00e5" CHECK ("status" IN ('draft','confirmed','in_progress','completed','on_hold','closed','cancelled')), CONSTRAINT "CHK_1eebdf8bf1c9ff0221f9eeabfc" CHECK ("channel" IN ('direct','pos','marketplace','distributor_sellin')), CONSTRAINT "PK_5328297e067ca929fbe7cf989dd" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_cc00121fb03b57d4a266e0dde4" ON "sales_orders"  ("createdDate") `,
    );
    await queryRunner.query(`CREATE INDEX "ix_sales_orders_status" ON "sales_orders"  ("status") `);
    await queryRunner.query(
      `CREATE INDEX "ix_sales_orders_customer_date" ON "sales_orders"  ("customerId", "orderDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_sales_orders_code" ON "sales_orders"  ("code") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "sales_order_lines" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "salesOrderId" uuid NOT NULL, "lineNo" integer NOT NULL, "productId" uuid NOT NULL, "description" character varying(255) NOT NULL, "uomCode" character varying(50) NOT NULL, "qty" numeric(18,4) NOT NULL, "listPrice" numeric(18,2) NOT NULL, "unitPrice" numeric(18,2) NOT NULL, "discountAmount" numeric(18,2) NOT NULL DEFAULT '0', "netAmount" numeric(18,2) NOT NULL, "taxRate" numeric(7,4) NOT NULL, "taxAmount" numeric(18,2) NOT NULL, "deliveredQty" numeric(18,4) NOT NULL DEFAULT '0', "billedQty" numeric(18,4) NOT NULL DEFAULT '0', "overDeliveryPercent" numeric(7,4) NOT NULL DEFAULT '0', "unitCost" numeric(18,2), CONSTRAINT "CHK_a83766314bd00d9341b3a9358c" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "CHK_59f3111344ed46c49b18703acb" CHECK ("billedQty" >= 0), CONSTRAINT "CHK_a105bedd0446117393d4660f6e" CHECK ("deliveredQty" <= "qty" * (1 + "overDeliveryPercent" / 100)), CONSTRAINT "CHK_83f774ad595bb95436125b45ac" CHECK ("deliveredQty" >= 0), CONSTRAINT "CHK_d3cd2fee21c56895d968358934" CHECK ("qty" > 0), CONSTRAINT "PK_91a9fd0ffdb8572374cf89df4da" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_85e4ea2fc8389854987e8f9b85" ON "sales_order_lines"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_sales_order_lines_no" ON "sales_order_lines"  ("salesOrderId", "lineNo") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "approval_logs" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "docType" character varying(50) NOT NULL, "docId" uuid NOT NULL, "stepNo" integer NOT NULL DEFAULT '0', "action" character varying(20) NOT NULL, "actorId" uuid NOT NULL, "actorName" character varying(255), "actedAt" TIMESTAMP WITH TIME ZONE NOT NULL, "comment" character varying(500), CONSTRAINT "CHK_92da55757f9ab1b6b2ca86e762" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "CHK_b01422c95441186281fc7d3a4c" CHECK ("action" IN ('submit','approve','reject','recall','cancel','release')), CONSTRAINT "PK_5ea530f8eff8a9e5e143c3b60be" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_eaaf4960799ed809638bdd1b34" ON "approval_logs"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_approval_logs_doc" ON "approval_logs"  ("docType", "docId") `,
    );
    await queryRunner.query(
      `ALTER TABLE "customer_credits" ADD CONSTRAINT "FK_d5331f832808a202d0508a0ff11" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "price_lists" ADD CONSTRAINT "FK_01dcc9396684a84ebe615a6d198" FOREIGN KEY ("customerGroupId") REFERENCES "customer_groups"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "price_lists" ADD CONSTRAINT "FK_2797dbb3c534c65e6638da6b396" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "price_list_items" ADD CONSTRAINT "FK_97f080960141255e54eecb9bdbd" FOREIGN KEY ("priceListId") REFERENCES "price_lists"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "price_list_items" ADD CONSTRAINT "FK_f4460b6ee8677a87247e107e2b7" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "quotations" ADD CONSTRAINT "FK_116e4084cf9a95beea7e502ac0d" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "quotations" ADD CONSTRAINT "FK_f1384b2fb0f48b6f8d57e20d2cd" FOREIGN KEY ("contactId") REFERENCES "contacts"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "quotations" ADD CONSTRAINT "FK_e721ceebe00469b8e392093fc16" FOREIGN KEY ("opportunityId") REFERENCES "opportunities"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "quotations" ADD CONSTRAINT "FK_01258ecebe2f6cdc3c4912ff59f" FOREIGN KEY ("ownerEmployeeId") REFERENCES "employees"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "quotations" ADD CONSTRAINT "FK_a3b5c6eb0b48bdae5a943597c89" FOREIGN KEY ("priceListId") REFERENCES "price_lists"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "quotation_lines" ADD CONSTRAINT "FK_3bcebd04377d4c558966f62067c" FOREIGN KEY ("quotationId") REFERENCES "quotations"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "quotation_lines" ADD CONSTRAINT "FK_d8cf59ea125be7c563277c2c325" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "sales_orders" ADD CONSTRAINT "FK_9978ca165b4c0f27571f3d1d924" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "sales_orders" ADD CONSTRAINT "FK_e60251b5fe84249b3cfd473095d" FOREIGN KEY ("contactId") REFERENCES "contacts"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "sales_orders" ADD CONSTRAINT "FK_01722fa36be5da34ca66c3d88ff" FOREIGN KEY ("quotationId") REFERENCES "quotations"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "sales_orders" ADD CONSTRAINT "FK_82a92557312590e832e664c3fde" FOREIGN KEY ("ownerEmployeeId") REFERENCES "employees"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "sales_orders" ADD CONSTRAINT "FK_8523e5ce91ffed2de14f0b25f7b" FOREIGN KEY ("paymentTermId") REFERENCES "payment_terms"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "sales_order_lines" ADD CONSTRAINT "FK_c8335d5de22aaa49db80418e3b7" FOREIGN KEY ("salesOrderId") REFERENCES "sales_orders"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "sales_order_lines" ADD CONSTRAINT "FK_45f26c0adba749544cd43c56ff0" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "sales_order_lines" DROP CONSTRAINT "FK_45f26c0adba749544cd43c56ff0"`,
    );
    await queryRunner.query(
      `ALTER TABLE "sales_order_lines" DROP CONSTRAINT "FK_c8335d5de22aaa49db80418e3b7"`,
    );
    await queryRunner.query(
      `ALTER TABLE "sales_orders" DROP CONSTRAINT "FK_8523e5ce91ffed2de14f0b25f7b"`,
    );
    await queryRunner.query(
      `ALTER TABLE "sales_orders" DROP CONSTRAINT "FK_82a92557312590e832e664c3fde"`,
    );
    await queryRunner.query(
      `ALTER TABLE "sales_orders" DROP CONSTRAINT "FK_01722fa36be5da34ca66c3d88ff"`,
    );
    await queryRunner.query(
      `ALTER TABLE "sales_orders" DROP CONSTRAINT "FK_e60251b5fe84249b3cfd473095d"`,
    );
    await queryRunner.query(
      `ALTER TABLE "sales_orders" DROP CONSTRAINT "FK_9978ca165b4c0f27571f3d1d924"`,
    );
    await queryRunner.query(
      `ALTER TABLE "quotation_lines" DROP CONSTRAINT "FK_d8cf59ea125be7c563277c2c325"`,
    );
    await queryRunner.query(
      `ALTER TABLE "quotation_lines" DROP CONSTRAINT "FK_3bcebd04377d4c558966f62067c"`,
    );
    await queryRunner.query(
      `ALTER TABLE "quotations" DROP CONSTRAINT "FK_a3b5c6eb0b48bdae5a943597c89"`,
    );
    await queryRunner.query(
      `ALTER TABLE "quotations" DROP CONSTRAINT "FK_01258ecebe2f6cdc3c4912ff59f"`,
    );
    await queryRunner.query(
      `ALTER TABLE "quotations" DROP CONSTRAINT "FK_e721ceebe00469b8e392093fc16"`,
    );
    await queryRunner.query(
      `ALTER TABLE "quotations" DROP CONSTRAINT "FK_f1384b2fb0f48b6f8d57e20d2cd"`,
    );
    await queryRunner.query(
      `ALTER TABLE "quotations" DROP CONSTRAINT "FK_116e4084cf9a95beea7e502ac0d"`,
    );
    await queryRunner.query(
      `ALTER TABLE "price_list_items" DROP CONSTRAINT "FK_f4460b6ee8677a87247e107e2b7"`,
    );
    await queryRunner.query(
      `ALTER TABLE "price_list_items" DROP CONSTRAINT "FK_97f080960141255e54eecb9bdbd"`,
    );
    await queryRunner.query(
      `ALTER TABLE "price_lists" DROP CONSTRAINT "FK_2797dbb3c534c65e6638da6b396"`,
    );
    await queryRunner.query(
      `ALTER TABLE "price_lists" DROP CONSTRAINT "FK_01dcc9396684a84ebe615a6d198"`,
    );
    await queryRunner.query(
      `ALTER TABLE "customer_credits" DROP CONSTRAINT "FK_d5331f832808a202d0508a0ff11"`,
    );
    await queryRunner.query(`DROP INDEX "public"."ix_approval_logs_doc"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_eaaf4960799ed809638bdd1b34"`);
    await queryRunner.query(`DROP TABLE "approval_logs"`);
    await queryRunner.query(`DROP INDEX "public"."ux_sales_order_lines_no"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_85e4ea2fc8389854987e8f9b85"`);
    await queryRunner.query(`DROP TABLE "sales_order_lines"`);
    await queryRunner.query(`DROP INDEX "public"."ux_sales_orders_code"`);
    await queryRunner.query(`DROP INDEX "public"."ix_sales_orders_customer_date"`);
    await queryRunner.query(`DROP INDEX "public"."ix_sales_orders_status"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_cc00121fb03b57d4a266e0dde4"`);
    await queryRunner.query(`DROP TABLE "sales_orders"`);
    await queryRunner.query(`DROP INDEX "public"."ux_discount_approval_rules_level"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_781540f42d43020cd0a9b64303"`);
    await queryRunner.query(`DROP TABLE "discount_approval_rules"`);
    await queryRunner.query(`DROP INDEX "public"."ux_payment_terms_code"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_d15e0f030d62f593448b0b118d"`);
    await queryRunner.query(`DROP TABLE "payment_terms"`);
    await queryRunner.query(`DROP INDEX "public"."ux_quotation_lines_no"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_0cbb2688660d88c04b5029e3d0"`);
    await queryRunner.query(`DROP TABLE "quotation_lines"`);
    await queryRunner.query(`DROP INDEX "public"."ux_quotations_code_revision"`);
    await queryRunner.query(`DROP INDEX "public"."ux_quotations_accepted_per_opportunity"`);
    await queryRunner.query(`DROP INDEX "public"."ix_quotations_customer"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_034c7ee487be574dd170839bfa"`);
    await queryRunner.query(`DROP TABLE "quotations"`);
    await queryRunner.query(`DROP INDEX "public"."ux_price_list_items_key"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_046a76dbaa891d2aa6e8c44986"`);
    await queryRunner.query(`DROP TABLE "price_list_items"`);
    await queryRunner.query(`DROP INDEX "public"."ux_price_lists_code"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_8bc8421f32efc92d6fca69ce11"`);
    await queryRunner.query(`DROP TABLE "price_lists"`);
    await queryRunner.query(`DROP INDEX "public"."ux_products_code"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_67c4ed39ebe793e6829b934613"`);
    await queryRunner.query(`DROP TABLE "products"`);
    await queryRunner.query(`DROP INDEX "public"."ux_customer_credits_customer_from"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_d32dd0011d5b8da0e2bc75571d"`);
    await queryRunner.query(`DROP TABLE "customer_credits"`);
  }
}
