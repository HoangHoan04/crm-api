import { MigrationInterface, QueryRunner } from 'typeorm';

export class SalesChannels1797999575660 implements MigrationInterface {
  name = 'SalesChannels1797999575660';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "pos_profiles" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "code" character varying(50) NOT NULL, "name" character varying(255) NOT NULL, "description" character varying(500), "warehouseCode" character varying(50), "priceListId" uuid, "cashVarianceLimit" numeric(18,2) NOT NULL DEFAULT '0', "walkInCustomerId" uuid NOT NULL, CONSTRAINT "CHK_66700299cbfa34d3a7c149df38" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_22df063b86d7b8cd32f75a3fe98" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_a516f39d152ce4efee6e45dcf2" ON "pos_profiles"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_pos_profiles_code" ON "pos_profiles"  ("code") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "pos_shifts" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "code" character varying(50) NOT NULL, "posProfileId" uuid NOT NULL, "cashierEmployeeId" uuid NOT NULL, "openedAt" TIMESTAMP WITH TIME ZONE NOT NULL, "closedAt" TIMESTAMP WITH TIME ZONE, "status" character varying(20) NOT NULL, "varianceReason" character varying(500), "approvedBy" uuid, "approvedByName" character varying(255), "approvedAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "CHK_280f381215928228e156c1e0f5" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_48c3a5a8edb67abfa198992a0fa" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_defe077629503eeb8104539f71" ON "pos_shifts"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_pos_shifts_open_cashier" ON "pos_shifts"  ("cashierEmployeeId") WHERE "isDeleted" = false AND status = 'open'`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_pos_shifts_open_profile" ON "pos_shifts"  ("posProfileId") WHERE "isDeleted" = false AND status = 'open'`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_pos_shifts_code" ON "pos_shifts"  ("code") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "pos_shift_payments" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "shiftId" uuid NOT NULL, "method" character varying(20) NOT NULL, "openingAmount" numeric(18,2) NOT NULL DEFAULT '0', "expectedAmount" numeric(18,2), "countedAmount" numeric(18,2), "differenceAmount" numeric(18,2), CONSTRAINT "CHK_158babaee7d0ec9b4b82eb2405" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_d3bd947f0743e298e50fc51411f" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_d3210f91efefdfa7dd36ace2f1" ON "pos_shift_payments"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_pos_shift_payments" ON "pos_shift_payments"  ("shiftId", "method") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "pos_cash_moves" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "shiftId" uuid NOT NULL, "direction" character varying(10) NOT NULL, "amount" numeric(18,2) NOT NULL DEFAULT '0', "reason" character varying(255) NOT NULL, CONSTRAINT "CHK_20be9b651cf86192e09c6dca47" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_a3d84af99e57f3acdcdfd5e1fff" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_a55c237093c07c18ea114d459c" ON "pos_cash_moves"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE TABLE "pos_sales" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "code" character varying(50) NOT NULL, "shiftId" uuid NOT NULL, "posProfileId" uuid NOT NULL, "customerId" uuid NOT NULL, "customerPhone" character varying(20), "saleType" character varying(10) NOT NULL, "returnOfId" uuid, "subtotal" numeric(18,2) NOT NULL DEFAULT '0', "discountAmount" numeric(18,2) NOT NULL DEFAULT '0', "vatAmount" numeric(18,2) NOT NULL DEFAULT '0', "grandTotal" numeric(18,2) NOT NULL DEFAULT '0', "payments" jsonb NOT NULL, "changeAmount" numeric(18,2) NOT NULL DEFAULT '0', "status" character varying(20) NOT NULL, "clientRef" character varying(100), "soldAt" TIMESTAMP WITH TIME ZONE NOT NULL, CONSTRAINT "CHK_3dd284ea6b7f9ef10944f41c94" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_ae373d79543e016f6028c0061aa" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_a888c9be4511cc18166aea6cc1" ON "pos_sales"  ("createdDate") `,
    );
    await queryRunner.query(`CREATE INDEX "ix_pos_sales_shift" ON "pos_sales"  ("shiftId") `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_pos_sales_client_ref" ON "pos_sales"  ("clientRef") WHERE "clientRef" IS NOT NULL`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_pos_sales_code" ON "pos_sales"  ("code") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "pos_sale_lines" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "saleId" uuid NOT NULL, "productId" uuid NOT NULL, "returnOfLineId" uuid, "description" character varying(255) NOT NULL, "qty" numeric(18,3) NOT NULL, "unitPrice" numeric(18,2) NOT NULL DEFAULT '0', "discountAmount" numeric(18,2) NOT NULL DEFAULT '0', "vatRate" numeric(5,2) NOT NULL DEFAULT '0', "vatAmount" numeric(18,2) NOT NULL DEFAULT '0', "lineTotal" numeric(18,2) NOT NULL DEFAULT '0', "returnedQty" numeric(18,3) NOT NULL DEFAULT '0', CONSTRAINT "CHK_b5fafd89964b74357309450224" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "ck_pos_sale_lines_returned" CHECK ("returnedQty" >= 0 AND "returnedQty" <= ABS("qty")), CONSTRAINT "PK_cb96fc4812688afd69d1f6f9d5f" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_e705d0250ab5fb377805e8834c" ON "pos_sale_lines"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE TABLE "marketplace_shops" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "platform" character varying(20) NOT NULL, "shopCode" character varying(100) NOT NULL, "name" character varying(255) NOT NULL, "defaultCustomerId" uuid NOT NULL, "stockSyncPercent" numeric(5,2) NOT NULL DEFAULT '100', "stockThreshold" numeric(18,3) NOT NULL DEFAULT '0', "warehouseCode" character varying(50), "settlementDays" integer NOT NULL DEFAULT '14', CONSTRAINT "CHK_016e467cf26e9a3443cb3a18d4" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_4e82008b9c25c77da792857ca76" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_9c1605be4929c521cdf37472bb" ON "marketplace_shops"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_marketplace_shops" ON "marketplace_shops"  ("platform", "shopCode") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "marketplace_item_maps" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "shopId" uuid NOT NULL, "platformSku" character varying(100) NOT NULL, "productId" uuid NOT NULL, "qtyPerSku" numeric(18,3) NOT NULL DEFAULT '1', CONSTRAINT "CHK_91db70331d3f2af5df4c096e8f" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_87f900dc127400c76ff97c994db" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_cab1ee061fbd3c7cf8c42c61e1" ON "marketplace_item_maps"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_marketplace_item_maps" ON "marketplace_item_maps"  ("shopId", "platformSku") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "marketplace_orders" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "shopId" uuid NOT NULL, "platformOrderNo" character varying(100) NOT NULL, "customerId" uuid NOT NULL, "buyerName" character varying(255), "orderedAt" TIMESTAMP WITH TIME ZONE NOT NULL, "status" character varying(30) NOT NULL, "needsMapping" boolean NOT NULL DEFAULT false, "itemsAmount" numeric(18,2) NOT NULL DEFAULT '0', "sellerDiscount" numeric(18,2) NOT NULL DEFAULT '0', "saleAmount" numeric(18,2) NOT NULL DEFAULT '0', "deliveredAt" TIMESTAMP WITH TIME ZONE, "returnReceivedAt" TIMESTAMP WITH TIME ZONE, "returnCondition" character varying(255), "statusHistory" jsonb NOT NULL DEFAULT '[]', "settlementId" uuid, "settledNet" numeric(18,2), CONSTRAINT "CHK_49ed51d38a6e020e5cec292e2b" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_357fa54c892b12b528e30d2b550" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_85211c8549cbc8a4e540469394" ON "marketplace_orders"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_marketplace_orders_status" ON "marketplace_orders"  ("status") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_marketplace_orders" ON "marketplace_orders"  ("shopId", "platformOrderNo") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "marketplace_order_lines" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "orderId" uuid NOT NULL, "platformSku" character varying(100) NOT NULL, "itemName" character varying(255) NOT NULL, "productId" uuid, "qty" numeric(18,3) NOT NULL, "baseQty" numeric(18,3), "unitPrice" numeric(18,2) NOT NULL DEFAULT '0', "sellerDiscount" numeric(18,2) NOT NULL DEFAULT '0', "saleAmount" numeric(18,2) NOT NULL DEFAULT '0', CONSTRAINT "CHK_1013ce6bfa55933cec1a8999ef" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_8c11c18cb7af6c76fa1f29388e9" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_32e51ce25f10a6180bd5cfc4d8" ON "marketplace_order_lines"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE TABLE "marketplace_settlements" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "shopId" uuid NOT NULL, "settlementNo" character varying(100) NOT NULL, "periodFrom" date NOT NULL, "periodTo" date NOT NULL, "paidAt" date, "totalSale" numeric(18,2) NOT NULL DEFAULT '0', "totalFee" numeric(18,2) NOT NULL DEFAULT '0', "totalNet" numeric(18,2) NOT NULL DEFAULT '0', "mismatchCount" integer NOT NULL DEFAULT '0', CONSTRAINT "CHK_208f1dc207c74d391d46d39e71" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_65dd69a79858e2b07d7c1f406cd" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_1299ac59f4b538e46e21df34d6" ON "marketplace_settlements"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_marketplace_settlements" ON "marketplace_settlements"  ("shopId", "settlementNo") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "marketplace_settlement_lines" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "settlementId" uuid NOT NULL, "orderId" uuid, "platformOrderNo" character varying(100) NOT NULL, "saleAmount" numeric(18,2) NOT NULL DEFAULT '0', "platformFee" numeric(18,2) NOT NULL DEFAULT '0', "shippingFee" numeric(18,2) NOT NULL DEFAULT '0', "otherFee" numeric(18,2) NOT NULL DEFAULT '0', "netAmount" numeric(18,2) NOT NULL DEFAULT '0', "matchStatus" character varying(30) NOT NULL, "note" character varying(255), CONSTRAINT "CHK_24cd1be3ba324f9ccf21907877" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_a2b689381fd75fa3d4466b41397" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_1d37fb66ac817297350daf198f" ON "marketplace_settlement_lines"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_marketplace_settlement_lines" ON "marketplace_settlement_lines"  ("settlementId", "platformOrderNo") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "distributor_profiles" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "customerId" uuid NOT NULL, "level" integer NOT NULL DEFAULT '1', "parentDistributorId" uuid, "stockPolicy" character varying(10) NOT NULL DEFAULT 'warn', CONSTRAINT "CHK_1b210eb97dd04d581d096fcb37" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_3f821bf424e84b490834ac6e590" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_522d8cfbb6a24ae9b1638144d6" ON "distributor_profiles"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_distributor_profiles_customer" ON "distributor_profiles"  ("customerId") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "distributor_outlets" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "distributorId" uuid NOT NULL, "outletId" uuid NOT NULL, "itemGroupCode" character varying(50) NOT NULL DEFAULT 'ALL', "effectiveFrom" date NOT NULL, "effectiveTo" date, CONSTRAINT "CHK_2ccf301bce6af78a3008afedc8" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_31b056805731c94f3661a5df878" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_8fd24c62982e1ba9c5c7dfb4c8" ON "distributor_outlets"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_distributor_outlets_outlet" ON "distributor_outlets"  ("outletId", "itemGroupCode") `,
    );
    await queryRunner.query(
      `CREATE TABLE "distributor_orders" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "code" character varying(50) NOT NULL, "distributorId" uuid NOT NULL, "outletId" uuid NOT NULL, "employeeId" uuid, "orderDate" date NOT NULL, "status" character varying(20) NOT NULL, "totalAmount" numeric(18,2) NOT NULL DEFAULT '0', "outOfTerritory" boolean NOT NULL DEFAULT false, "overStock" boolean NOT NULL DEFAULT false, "note" character varying(500), CONSTRAINT "CHK_46b33cbaf9d881cd26a261f953" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_f54e27611a4a5a4ba464dd35542" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_a40eaed71c2705a608c2ee59a7" ON "distributor_orders"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_distributor_orders_code" ON "distributor_orders"  ("code") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "distributor_order_lines" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "orderId" uuid NOT NULL, "productId" uuid NOT NULL, "qty" numeric(18,3) NOT NULL, "returnedQty" numeric(18,3) NOT NULL DEFAULT '0', "unitPrice" numeric(18,2) NOT NULL DEFAULT '0', "amount" numeric(18,2) NOT NULL DEFAULT '0', CONSTRAINT "CHK_e771573ea559524b38d49d5696" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_acdec6ec410f9c68f0d82bd4d3a" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_5f607790b494bd62636d53108b" ON "distributor_order_lines"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE TABLE "distributor_stock_moves" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "distributorId" uuid NOT NULL, "productId" uuid NOT NULL, "moveDate" date NOT NULL, "moveType" character varying(30) NOT NULL, "qtyChange" numeric(18,3) NOT NULL, "refType" character varying(30), "refId" uuid, "note" character varying(255), CONSTRAINT "CHK_4d107f7cfca081dc0028383228" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_ae87cd3377a0a8f78130837cfac" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_e3712760aad81e85034bbefd77" ON "distributor_stock_moves"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_distributor_stock_moves" ON "distributor_stock_moves"  ("distributorId", "productId", "moveDate") `,
    );
    await queryRunner.query(
      `ALTER TABLE "pos_profiles" ADD CONSTRAINT "FK_b9760a96bd94978ac16e954910d" FOREIGN KEY ("priceListId") REFERENCES "price_lists"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "pos_profiles" ADD CONSTRAINT "FK_f06ae565077dbcdefa8a7bce33a" FOREIGN KEY ("walkInCustomerId") REFERENCES "customers"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "pos_shifts" ADD CONSTRAINT "FK_6114bee4bc06c382a055821811f" FOREIGN KEY ("posProfileId") REFERENCES "pos_profiles"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "pos_shifts" ADD CONSTRAINT "FK_ce268250901fb451c41be64e2d9" FOREIGN KEY ("cashierEmployeeId") REFERENCES "employees"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "pos_shift_payments" ADD CONSTRAINT "FK_b851bc1786a3975a7d29d727d1a" FOREIGN KEY ("shiftId") REFERENCES "pos_shifts"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "pos_sales" ADD CONSTRAINT "FK_dfbc38eefc15e3ac71d147634df" FOREIGN KEY ("shiftId") REFERENCES "pos_shifts"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "pos_sales" ADD CONSTRAINT "FK_f7fa23b32ee30c6a046a849237a" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "pos_sale_lines" ADD CONSTRAINT "FK_9391c70b068ca0737da425514f5" FOREIGN KEY ("saleId") REFERENCES "pos_sales"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "pos_sale_lines" ADD CONSTRAINT "FK_39eececfb2c9551851441bbc641" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "marketplace_shops" ADD CONSTRAINT "FK_ed94f55e00cc49b528baba0a2c2" FOREIGN KEY ("defaultCustomerId") REFERENCES "customers"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "marketplace_item_maps" ADD CONSTRAINT "FK_bc4d219c960250f5bb5fee4f44d" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "marketplace_orders" ADD CONSTRAINT "FK_7b61c2b2d20bc0450cd2df5376c" FOREIGN KEY ("shopId") REFERENCES "marketplace_shops"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "marketplace_order_lines" ADD CONSTRAINT "FK_ddfc180a3a5777b11b99c3837ec" FOREIGN KEY ("orderId") REFERENCES "marketplace_orders"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "marketplace_order_lines" ADD CONSTRAINT "FK_5a21ed4aff64652b51acc1ccfa3" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "marketplace_settlements" ADD CONSTRAINT "FK_63b8a541b4ba71f639b7314ba38" FOREIGN KEY ("shopId") REFERENCES "marketplace_shops"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "marketplace_settlement_lines" ADD CONSTRAINT "FK_4dd5fe58609dbb5a4a8bae6a55d" FOREIGN KEY ("settlementId") REFERENCES "marketplace_settlements"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "distributor_profiles" ADD CONSTRAINT "FK_3c8e0faaa58b0a711e230cfc5e9" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "distributor_profiles" ADD CONSTRAINT "FK_ac810fe2cbed84bf2120d2c3ee7" FOREIGN KEY ("parentDistributorId") REFERENCES "customers"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "distributor_outlets" ADD CONSTRAINT "FK_001ae6ba1a6c4382d3257494d29" FOREIGN KEY ("outletId") REFERENCES "customers"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "distributor_outlets" ADD CONSTRAINT "FK_a0825a18259abed30c03c760bf7" FOREIGN KEY ("distributorId") REFERENCES "customers"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "distributor_orders" ADD CONSTRAINT "FK_49baf9f3e61caaac9267cc5fbf5" FOREIGN KEY ("distributorId") REFERENCES "customers"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "distributor_orders" ADD CONSTRAINT "FK_88f1273b6209d99f8a87d1b966a" FOREIGN KEY ("outletId") REFERENCES "customers"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "distributor_orders" ADD CONSTRAINT "FK_86e003f3685843cecca2fe1e03e" FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "distributor_order_lines" ADD CONSTRAINT "FK_22e963e76944c4759d98eb62374" FOREIGN KEY ("orderId") REFERENCES "distributor_orders"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "distributor_order_lines" ADD CONSTRAINT "FK_8c23ced888bb182703952c79852" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "distributor_stock_moves" ADD CONSTRAINT "FK_151ce2926e01b72f4d9dc448a85" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "distributor_stock_moves" DROP CONSTRAINT "FK_151ce2926e01b72f4d9dc448a85"`,
    );
    await queryRunner.query(
      `ALTER TABLE "distributor_order_lines" DROP CONSTRAINT "FK_8c23ced888bb182703952c79852"`,
    );
    await queryRunner.query(
      `ALTER TABLE "distributor_order_lines" DROP CONSTRAINT "FK_22e963e76944c4759d98eb62374"`,
    );
    await queryRunner.query(
      `ALTER TABLE "distributor_orders" DROP CONSTRAINT "FK_86e003f3685843cecca2fe1e03e"`,
    );
    await queryRunner.query(
      `ALTER TABLE "distributor_orders" DROP CONSTRAINT "FK_88f1273b6209d99f8a87d1b966a"`,
    );
    await queryRunner.query(
      `ALTER TABLE "distributor_orders" DROP CONSTRAINT "FK_49baf9f3e61caaac9267cc5fbf5"`,
    );
    await queryRunner.query(
      `ALTER TABLE "distributor_outlets" DROP CONSTRAINT "FK_a0825a18259abed30c03c760bf7"`,
    );
    await queryRunner.query(
      `ALTER TABLE "distributor_outlets" DROP CONSTRAINT "FK_001ae6ba1a6c4382d3257494d29"`,
    );
    await queryRunner.query(
      `ALTER TABLE "distributor_profiles" DROP CONSTRAINT "FK_ac810fe2cbed84bf2120d2c3ee7"`,
    );
    await queryRunner.query(
      `ALTER TABLE "distributor_profiles" DROP CONSTRAINT "FK_3c8e0faaa58b0a711e230cfc5e9"`,
    );
    await queryRunner.query(
      `ALTER TABLE "marketplace_settlement_lines" DROP CONSTRAINT "FK_4dd5fe58609dbb5a4a8bae6a55d"`,
    );
    await queryRunner.query(
      `ALTER TABLE "marketplace_settlements" DROP CONSTRAINT "FK_63b8a541b4ba71f639b7314ba38"`,
    );
    await queryRunner.query(
      `ALTER TABLE "marketplace_order_lines" DROP CONSTRAINT "FK_5a21ed4aff64652b51acc1ccfa3"`,
    );
    await queryRunner.query(
      `ALTER TABLE "marketplace_order_lines" DROP CONSTRAINT "FK_ddfc180a3a5777b11b99c3837ec"`,
    );
    await queryRunner.query(
      `ALTER TABLE "marketplace_orders" DROP CONSTRAINT "FK_7b61c2b2d20bc0450cd2df5376c"`,
    );
    await queryRunner.query(
      `ALTER TABLE "marketplace_item_maps" DROP CONSTRAINT "FK_bc4d219c960250f5bb5fee4f44d"`,
    );
    await queryRunner.query(
      `ALTER TABLE "marketplace_shops" DROP CONSTRAINT "FK_ed94f55e00cc49b528baba0a2c2"`,
    );
    await queryRunner.query(
      `ALTER TABLE "pos_sale_lines" DROP CONSTRAINT "FK_39eececfb2c9551851441bbc641"`,
    );
    await queryRunner.query(
      `ALTER TABLE "pos_sale_lines" DROP CONSTRAINT "FK_9391c70b068ca0737da425514f5"`,
    );
    await queryRunner.query(
      `ALTER TABLE "pos_sales" DROP CONSTRAINT "FK_f7fa23b32ee30c6a046a849237a"`,
    );
    await queryRunner.query(
      `ALTER TABLE "pos_sales" DROP CONSTRAINT "FK_dfbc38eefc15e3ac71d147634df"`,
    );
    await queryRunner.query(
      `ALTER TABLE "pos_shift_payments" DROP CONSTRAINT "FK_b851bc1786a3975a7d29d727d1a"`,
    );
    await queryRunner.query(
      `ALTER TABLE "pos_shifts" DROP CONSTRAINT "FK_ce268250901fb451c41be64e2d9"`,
    );
    await queryRunner.query(
      `ALTER TABLE "pos_shifts" DROP CONSTRAINT "FK_6114bee4bc06c382a055821811f"`,
    );
    await queryRunner.query(
      `ALTER TABLE "pos_profiles" DROP CONSTRAINT "FK_f06ae565077dbcdefa8a7bce33a"`,
    );
    await queryRunner.query(
      `ALTER TABLE "pos_profiles" DROP CONSTRAINT "FK_b9760a96bd94978ac16e954910d"`,
    );
    await queryRunner.query(`DROP INDEX "public"."ix_distributor_stock_moves"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_e3712760aad81e85034bbefd77"`);
    await queryRunner.query(`DROP TABLE "distributor_stock_moves"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_5f607790b494bd62636d53108b"`);
    await queryRunner.query(`DROP TABLE "distributor_order_lines"`);
    await queryRunner.query(`DROP INDEX "public"."ux_distributor_orders_code"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_a40eaed71c2705a608c2ee59a7"`);
    await queryRunner.query(`DROP TABLE "distributor_orders"`);
    await queryRunner.query(`DROP INDEX "public"."ix_distributor_outlets_outlet"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_8fd24c62982e1ba9c5c7dfb4c8"`);
    await queryRunner.query(`DROP TABLE "distributor_outlets"`);
    await queryRunner.query(`DROP INDEX "public"."ux_distributor_profiles_customer"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_522d8cfbb6a24ae9b1638144d6"`);
    await queryRunner.query(`DROP TABLE "distributor_profiles"`);
    await queryRunner.query(`DROP INDEX "public"."ux_marketplace_settlement_lines"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_1d37fb66ac817297350daf198f"`);
    await queryRunner.query(`DROP TABLE "marketplace_settlement_lines"`);
    await queryRunner.query(`DROP INDEX "public"."ux_marketplace_settlements"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_1299ac59f4b538e46e21df34d6"`);
    await queryRunner.query(`DROP TABLE "marketplace_settlements"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_32e51ce25f10a6180bd5cfc4d8"`);
    await queryRunner.query(`DROP TABLE "marketplace_order_lines"`);
    await queryRunner.query(`DROP INDEX "public"."ux_marketplace_orders"`);
    await queryRunner.query(`DROP INDEX "public"."ix_marketplace_orders_status"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_85211c8549cbc8a4e540469394"`);
    await queryRunner.query(`DROP TABLE "marketplace_orders"`);
    await queryRunner.query(`DROP INDEX "public"."ux_marketplace_item_maps"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_cab1ee061fbd3c7cf8c42c61e1"`);
    await queryRunner.query(`DROP TABLE "marketplace_item_maps"`);
    await queryRunner.query(`DROP INDEX "public"."ux_marketplace_shops"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_9c1605be4929c521cdf37472bb"`);
    await queryRunner.query(`DROP TABLE "marketplace_shops"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_e705d0250ab5fb377805e8834c"`);
    await queryRunner.query(`DROP TABLE "pos_sale_lines"`);
    await queryRunner.query(`DROP INDEX "public"."ux_pos_sales_code"`);
    await queryRunner.query(`DROP INDEX "public"."ux_pos_sales_client_ref"`);
    await queryRunner.query(`DROP INDEX "public"."ix_pos_sales_shift"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_a888c9be4511cc18166aea6cc1"`);
    await queryRunner.query(`DROP TABLE "pos_sales"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_a55c237093c07c18ea114d459c"`);
    await queryRunner.query(`DROP TABLE "pos_cash_moves"`);
    await queryRunner.query(`DROP INDEX "public"."ux_pos_shift_payments"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_d3210f91efefdfa7dd36ace2f1"`);
    await queryRunner.query(`DROP TABLE "pos_shift_payments"`);
    await queryRunner.query(`DROP INDEX "public"."ux_pos_shifts_code"`);
    await queryRunner.query(`DROP INDEX "public"."ux_pos_shifts_open_profile"`);
    await queryRunner.query(`DROP INDEX "public"."ux_pos_shifts_open_cashier"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_defe077629503eeb8104539f71"`);
    await queryRunner.query(`DROP TABLE "pos_shifts"`);
    await queryRunner.query(`DROP INDEX "public"."ux_pos_profiles_code"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_a516f39d152ce4efee6e45dcf2"`);
    await queryRunner.query(`DROP TABLE "pos_profiles"`);
  }
}
