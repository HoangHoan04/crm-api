import { MigrationInterface, QueryRunner } from 'typeorm';

export class FinancePerformanceEngagement1798012600443 implements MigrationInterface {
  name = 'FinancePerformanceEngagement1798012600443';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "activities" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "activityType" character varying(20) NOT NULL, "subject" character varying(255) NOT NULL, "description" text, "customerId" uuid, "leadId" uuid, "opportunityId" uuid, "ownerEmployeeId" uuid NOT NULL, "dueAt" TIMESTAMP WITH TIME ZONE, "priority" character varying(10) NOT NULL DEFAULT 'normal', "status" character varying(20) NOT NULL DEFAULT 'planned', "completedAt" TIMESTAMP WITH TIME ZONE, "result" text, "callDirection" character varying(10), "durationMinutes" integer, "location" character varying(255), "participants" character varying(500), "nextStep" character varying(500), "source" character varying(20) NOT NULL DEFAULT 'manual', "refType" character varying(30), "refId" uuid, CONSTRAINT "CHK_23622c72509d456d749db06831" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_7f4004429f731ffb9c88eb486a8" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_979c76d32bdf98fe4b0ec2f3fc" ON "activities"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_activities_opportunity" ON "activities"  ("opportunityId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_activities_customer" ON "activities"  ("customerId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_activities_owner_due" ON "activities"  ("ownerEmployeeId", "status", "dueAt") `,
    );
    await queryRunner.query(
      `CREATE TABLE "routes" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "code" character varying(50) NOT NULL, "name" character varying(255) NOT NULL, "employeeId" uuid NOT NULL, "weekdays" integer array NOT NULL DEFAULT '{}', "frequency" character varying(10) NOT NULL DEFAULT 'weekly', "anchorDate" date, "radiusMeters" integer NOT NULL DEFAULT '200', CONSTRAINT "CHK_cbd7fd87806ada7c6b2dfda6a7" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_76100511cdfa1d013c859f01d8b" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_a5605ff9275783adf684bea3ce" ON "routes"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_routes_code" ON "routes"  ("code") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "route_stops" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "routeId" uuid NOT NULL, "customerId" uuid NOT NULL, "sequence" integer NOT NULL, CONSTRAINT "CHK_ab5817fa90d85bea6c61436dd4" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_22c09afc24c0a7a13644c629073" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_550e7755ddc96e0f9e291bb870" ON "route_stops"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_route_stops" ON "route_stops"  ("routeId", "customerId") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "visits" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "employeeId" uuid NOT NULL, "customerId" uuid NOT NULL, "routeId" uuid, "visitDate" date NOT NULL, "planned" boolean NOT NULL DEFAULT false, "checkInAt" TIMESTAMP WITH TIME ZONE NOT NULL, "checkInDeviceAt" TIMESTAMP WITH TIME ZONE NOT NULL, "checkInLat" numeric(10,7), "checkInLng" numeric(10,7), "distanceMeters" integer, "abnormal" boolean NOT NULL DEFAULT false, "checkOutAt" TIMESTAMP WITH TIME ZONE, "checkOutDeviceAt" TIMESTAMP WITH TIME ZONE, "note" text, "competitorNote" character varying(500), "stockNote" character varying(500), "photos" jsonb NOT NULL DEFAULT '[]', "clientRef" character varying(100), CONSTRAINT "CHK_2f5acae61f6c6794e0311a4f6c" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_0b0b322289a41015c6ea4e8bf30" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_5672e1ccffa5e44865784a504f" ON "visits"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_visits_client_ref" ON "visits"  ("clientRef") WHERE "clientRef" IS NOT NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_visits_employee_date" ON "visits"  ("employeeId", "visitDate") `,
    );
    await queryRunner.query(
      `CREATE TABLE "uploaded_files" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "originalName" character varying(255) NOT NULL, "mimeType" character varying(100) NOT NULL, "size" integer NOT NULL, "storageKey" character varying(500) NOT NULL, "url" character varying(500) NOT NULL, CONSTRAINT "CHK_00d647ea88a404ee528104276f" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_e2d47e01bd5be386bf0067b2ed8" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_053c52cec56e229ba20b4e96c0" ON "uploaded_files"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE TABLE "rfm_runs" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "asOfDate" date NOT NULL, "lookbackMonths" integer NOT NULL, "customerCount" integer NOT NULL DEFAULT '0', "tasksCreated" integer NOT NULL DEFAULT '0', "segmentCounts" jsonb NOT NULL DEFAULT '{}', CONSTRAINT "CHK_be4a6f3694e7ea4c06abf2e66e" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_4d8b9076bb82005c052e22a298a" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_31b0c7b6084538a0458695ff48" ON "rfm_runs"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE TABLE "customer_rfm" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "runId" uuid NOT NULL, "customerId" uuid NOT NULL, "recencyDays" integer NOT NULL, "frequency" integer NOT NULL, "monetary" numeric(18,2) NOT NULL, "avgIntervalDays" numeric(10,1), "r" smallint NOT NULL, "f" smallint NOT NULL, "m" smallint NOT NULL, "segment" character varying(20) NOT NULL, "overdueRhythm" boolean NOT NULL DEFAULT false, CONSTRAINT "CHK_6ffca9cf3c068b59107723f03a" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_b8c2d66a17328c47a35ddfc134d" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_3fd9c736ce0a51ed48503d182b" ON "customer_rfm"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_customer_rfm_customer" ON "customer_rfm"  ("customerId") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_customer_rfm" ON "customer_rfm"  ("runId", "customerId") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "loyalty_programs" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "code" character varying(50) NOT NULL, "name" character varying(255) NOT NULL, "amountPerPoint" numeric(18,2) NOT NULL, "pointValue" numeric(18,2) NOT NULL, "expiryMonths" integer NOT NULL DEFAULT '12', "effectiveFrom" date NOT NULL, CONSTRAINT "CHK_28f67f6d9ae5185393c7f23b49" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_9911f010986d7730cc744f91ff4" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_e61018df79ef54d20b81432ed7" ON "loyalty_programs"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_loyalty_programs_code" ON "loyalty_programs"  ("code") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "loyalty_ledger" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "customerId" uuid NOT NULL, "programId" uuid NOT NULL, "entryType" character varying(20) NOT NULL, "points" integer NOT NULL, "remainingPoints" integer NOT NULL DEFAULT '0', "expiresAt" date, "refType" character varying(30), "refId" uuid, "note" character varying(500), CONSTRAINT "CHK_fe2071de97fce670d43fb7b8cb" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_f7347ecfcc3c05bd1c44b3d32a6" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_f17ad5efbd77d288f15aa4057e" ON "loyalty_ledger"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_loyalty_ledger_earn_ref" ON "loyalty_ledger"  ("refType", "refId", "entryType") WHERE "entryType" = 'earn' AND "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_loyalty_ledger_customer" ON "loyalty_ledger"  ("customerId", "expiresAt") `,
    );
    await queryRunner.query(
      `CREATE TABLE "contracts" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "code" character varying(50) NOT NULL, "contractNo" character varying(100), "customerId" uuid NOT NULL, "quotationId" uuid, "opportunityId" uuid, "contractType" character varying(20) NOT NULL DEFAULT 'single', "title" character varying(255) NOT NULL, "contractValue" numeric(18,2) NOT NULL DEFAULT '0', "signedDate" date, "startDate" date, "endDate" date, "status" character varying(20) NOT NULL DEFAULT 'draft', "paymentTermId" uuid, "ownerEmployeeId" uuid NOT NULL, "note" text, "terminateReason" character varying(500), "reminded60" boolean NOT NULL DEFAULT false, "reminded30" boolean NOT NULL DEFAULT false, "renewedFromId" uuid, CONSTRAINT "CHK_cb9f5985583b8f90e9096b8155" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_2c7b8f3a7b1acdd49497d83d0fb" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_3887ecaa1dc5b92f68c9eea635" ON "contracts"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_contracts_end" ON "contracts"  ("status", "endDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_contracts_code" ON "contracts"  ("code") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "invoices" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "code" character varying(50) NOT NULL, "kind" character varying(20) NOT NULL DEFAULT 'invoice', "invoiceNo" character varying(50), "invoiceSymbol" character varying(20), "customerId" uuid NOT NULL, "salesOrderId" uuid, "originalInvoiceId" uuid, "salesReturnId" uuid, "deliveryDate" date NOT NULL, "invoiceDate" date, "dueDate" date, "subtotal" numeric(18,2) NOT NULL DEFAULT '0', "taxAmount" numeric(18,2) NOT NULL DEFAULT '0', "total" numeric(18,2) NOT NULL DEFAULT '0', "paidAmount" numeric(18,2) NOT NULL DEFAULT '0', "creditedAmount" numeric(18,2) NOT NULL DEFAULT '0', "status" character varying(20) NOT NULL DEFAULT 'requested', "lastReminderDate" date, "lastReminderStage" character varying(20), CONSTRAINT "CHK_5a9671a766bbc584a0912f9d70" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "CHK_abc64aaa1be9236c69d1cf3498" CHECK ("kind" IN ('invoice','credit_note')), CONSTRAINT "PK_668cef7c22a427fd822cc1be3ce" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_bc6d80d387d012dcb8862c6b05" ON "invoices"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_invoices_customer_due" ON "invoices"  ("customerId", "status", "dueDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_invoices_code" ON "invoices"  ("code") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "invoice_lines" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "invoiceId" uuid NOT NULL, "salesOrderLineId" uuid, "productId" uuid NOT NULL, "description" character varying(255) NOT NULL, "qty" numeric(18,4) NOT NULL, "unitPrice" numeric(18,4) NOT NULL, "netAmount" numeric(18,2) NOT NULL DEFAULT '0', "taxRate" numeric(5,2) NOT NULL DEFAULT '0', "taxAmount" numeric(18,2) NOT NULL DEFAULT '0', "total" numeric(18,2) NOT NULL DEFAULT '0', CONSTRAINT "CHK_34f363edb98ab612448dd946d6" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_3d18eb48142b916f581f0c21a65" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_2615d6906d85a7b14b52386aa2" ON "invoice_lines"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE TABLE "payments" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "code" character varying(50) NOT NULL, "kind" character varying(20) NOT NULL DEFAULT 'receipt', "customerId" uuid NOT NULL, "salesOrderId" uuid, "receivedDate" date NOT NULL, "amount" numeric(18,2) NOT NULL DEFAULT '0', "unallocatedAmount" numeric(18,2) NOT NULL DEFAULT '0', "method" character varying(20) NOT NULL, "reference" character varying(100), "note" character varying(500), "status" character varying(20) NOT NULL DEFAULT 'posted', CONSTRAINT "CHK_56d583b5efb303e0b698d02f97" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_197ab7af18c93fbb0c9b28b4a59" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_a2a7a690734bca8086b0f4649e" ON "payments"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_payments_customer" ON "payments"  ("customerId", "receivedDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_payments_code" ON "payments"  ("code") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "payment_allocations" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "paymentId" uuid NOT NULL, "invoiceId" uuid NOT NULL, "amount" numeric(18,2) NOT NULL DEFAULT '0', "allocatedDate" date NOT NULL, CONSTRAINT "CHK_b2700a6d83b834094e96250f4b" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_a5c6ff22065ac772620c85f4efb" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_84285a129f4a5c8a8df5e81402" ON "payment_allocations"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_payment_allocations_invoice" ON "payment_allocations"  ("invoiceId") `,
    );
    await queryRunner.query(
      `CREATE TABLE "sales_returns" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "code" character varying(50) NOT NULL, "salesOrderId" uuid NOT NULL, "customerId" uuid NOT NULL, "requestDate" date NOT NULL, "reason" character varying(500) NOT NULL, "resolution" character varying(20) NOT NULL, "status" character varying(20) NOT NULL DEFAULT 'draft', "subtotal" numeric(18,2) NOT NULL DEFAULT '0', "taxAmount" numeric(18,2) NOT NULL DEFAULT '0', "total" numeric(18,2) NOT NULL DEFAULT '0', "approvedByName" character varying(255), "approvedAt" TIMESTAMP WITH TIME ZONE, "qualityNote" character varying(500), "creditNoteId" uuid, CONSTRAINT "CHK_e7219493ed8e2ed50b2109dd81" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_7910eebccdade339a4e49fb002f" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_f6b9a50a6c59e90c1459bbee2c" ON "sales_returns"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_sales_returns_code" ON "sales_returns"  ("code") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "sales_return_lines" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "salesReturnId" uuid NOT NULL, "salesOrderLineId" uuid NOT NULL, "productId" uuid NOT NULL, "qty" numeric(18,4) NOT NULL, "unitPrice" numeric(18,4) NOT NULL, "netAmount" numeric(18,2) NOT NULL DEFAULT '0', "taxRate" numeric(5,2) NOT NULL DEFAULT '0', "taxAmount" numeric(18,2) NOT NULL DEFAULT '0', "total" numeric(18,2) NOT NULL DEFAULT '0', CONSTRAINT "CHK_94be7f99266cc07be9e046dbef" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_bb9e5847c318e2783fc0dabf7b7" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_79082da0cbc9b193c8ce96b576" ON "sales_return_lines"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE TABLE "collection_notes" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "customerId" uuid NOT NULL, "invoiceId" uuid, "noteType" character varying(20) NOT NULL, "note" character varying(1000) NOT NULL, "promiseDate" date, "promiseAmount" numeric(18,2), "authorName" character varying(255), CONSTRAINT "CHK_0ec3cc33345a1b860495b6bacc" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_c90533f716f147567f3459217f4" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_b0ef377603a6654b64e99e8030" ON "collection_notes"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_collection_notes_customer" ON "collection_notes"  ("customerId", "createdDate") `,
    );
    await queryRunner.query(
      `CREATE TABLE "sales_teams" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "code" character varying(50) NOT NULL, "name" character varying(255) NOT NULL, "leaderEmployeeId" uuid, CONSTRAINT "CHK_15ab0a0317822f8a0cf89bf4ae" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_1af2eaf917bdd0dacdfa35b7ada" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_9af8b8904616d6d6dd576b5064" ON "sales_teams"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_sales_teams_code" ON "sales_teams"  ("code") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "sales_team_members" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "teamId" uuid NOT NULL, "employeeId" uuid NOT NULL, CONSTRAINT "CHK_ac6082405fdd99b458c867f991" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_d33ba38b1c9988098afd3e6290d" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_600c50b418b2752508daffee07" ON "sales_team_members"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_sales_team_members_employee" ON "sales_team_members"  ("employeeId") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "sales_targets" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "period" character varying(7) NOT NULL, "level" character varying(20) NOT NULL, "teamId" uuid, "employeeId" uuid, "metric" character varying(20) NOT NULL, "targetAmount" numeric(18,2) NOT NULL DEFAULT '0', CONSTRAINT "CHK_9a5061b00874e8b28fa909c8ea" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_31edd2af8f8c70fb1d3cac863d4" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_8fe79f701e053e3eda12324675" ON "sales_targets"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_sales_targets" ON "sales_targets"  ("period", "level", "metric", "teamId", "employeeId") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "commission_policies" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "name" character varying(255) NOT NULL, "ratePercent" numeric(7,4) NOT NULL, "effectiveFrom" date NOT NULL, "effectiveTo" date, "note" character varying(500), CONSTRAINT "CHK_8ca1878a565c0fb0b67f780923" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_6d3c919dbeb8e4e5a1cfc9c23bd" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_cd765ab8eae691fd826eca3b41" ON "commission_policies"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_commission_policies_from" ON "commission_policies"  ("effectiveFrom") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "order_commission_splits" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "salesOrderId" uuid NOT NULL, "employeeId" uuid NOT NULL, "sharePercent" numeric(5,2) NOT NULL, CONSTRAINT "CHK_004e02cad25012bba0cd0f5203" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_26c87ece281068b2cfa2e26f1ce" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_ad8d6cfe1acbe52188090da301" ON "order_commission_splits"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_order_commission_splits" ON "order_commission_splits"  ("salesOrderId", "employeeId") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "commission_periods" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "period" character varying(7) NOT NULL, "status" character varying(20) NOT NULL DEFAULT 'open', "lockedAt" TIMESTAMP WITH TIME ZONE, "lockedByName" character varying(255), "approvedAt" TIMESTAMP WITH TIME ZONE, "approvedByName" character varying(255), "totalAmount" numeric(18,2) NOT NULL DEFAULT '0', CONSTRAINT "CHK_360e688ec655536536922ce4f1" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_c574aba0130569c6589daaca114" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_8bef8fc594ebc7a9516ede1a64" ON "commission_periods"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_commission_periods" ON "commission_periods"  ("period") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "commission_entries" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "periodId" uuid NOT NULL, "employeeId" uuid NOT NULL, "salesOrderId" uuid NOT NULL, "allocationId" uuid NOT NULL, "baseAmount" numeric(18,2) NOT NULL DEFAULT '0', "ratePercent" numeric(7,4) NOT NULL, "sharePercent" numeric(5,2) NOT NULL, "amount" numeric(18,2) NOT NULL DEFAULT '0', "status" character varying(20) NOT NULL DEFAULT 'pending', "disputeNote" character varying(500), CONSTRAINT "CHK_ed69878e39e8b0384483bd116a" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_35b5372834c1af9e381d1bd2f97" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_4f40ab45ba8540ac2a7d8ea3c3" ON "commission_entries"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_commission_entries_source" ON "commission_entries"  ("allocationId", "employeeId") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_commission_entries_period" ON "commission_entries"  ("periodId", "employeeId") `,
    );
    await queryRunner.query(
      `CREATE TABLE "forecast_snapshots" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "period" character varying(7) NOT NULL, "ownerEmployeeId" uuid NOT NULL, "weightedAmount" numeric(18,2) NOT NULL DEFAULT '0', "commitAmount" numeric(18,2) NOT NULL DEFAULT '0', CONSTRAINT "CHK_593d02bae253503acb9542056c" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_18dfc04daa610805e8fbb3d1d57" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_79de4231327b4ee2ff20fdbde3" ON "forecast_snapshots"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_forecast_snapshots" ON "forecast_snapshots"  ("period", "ownerEmployeeId") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ADD "mustChangePassword" boolean NOT NULL DEFAULT false`,
    );
    await queryRunner.query(`ALTER TABLE "customers" ADD "latitude" numeric(10,7)`);
    await queryRunner.query(`ALTER TABLE "customers" ADD "longitude" numeric(10,7)`);
    await queryRunner.query(`ALTER TABLE "sales_orders" ADD "contractId" uuid`);
    await queryRunner.query(`ALTER TABLE "sales_orders" ADD "campaignId" uuid`);
    await queryRunner.query(`ALTER TABLE "sales_orders" ADD "commissionPolicyId" uuid`);
    await queryRunner.query(`ALTER TABLE "sales_orders" ADD "commissionRate" numeric(7,4)`);
    await queryRunner.query(`ALTER TABLE "campaigns" ADD "objective" character varying(500)`);
    await queryRunner.query(
      `ALTER TABLE "campaigns" ADD "actualCost" numeric(18,2) NOT NULL DEFAULT '0'`,
    );
    await queryRunner.query(`ALTER TABLE "campaigns" ADD "approvedByName" character varying(255)`);
    await queryRunner.query(`ALTER TABLE "campaigns" ADD "approvedAt" TIMESTAMP WITH TIME ZONE`);
    await queryRunner.query(
      `ALTER TABLE "activities" ADD CONSTRAINT "FK_238056098bed64cd04f6302cc92" FOREIGN KEY ("ownerEmployeeId") REFERENCES "employees"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "activities" ADD CONSTRAINT "FK_be7bab5ac162025f924c03aec37" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "routes" ADD CONSTRAINT "FK_bc1a04791685505a291befd287d" FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "route_stops" ADD CONSTRAINT "FK_352e45964a86c097a435f643004" FOREIGN KEY ("routeId") REFERENCES "routes"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "route_stops" ADD CONSTRAINT "FK_d244f941a760255553bd589e11f" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "visits" ADD CONSTRAINT "FK_75f05529507320445c79ac9b33e" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "visits" ADD CONSTRAINT "FK_427fe1f5c622f4eb8bf27ea2f72" FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "customer_rfm" ADD CONSTRAINT "FK_3577e448756c82656e252a156ef" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "contracts" ADD CONSTRAINT "FK_22c6e574e547c5b5d79e9c84380" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "contracts" ADD CONSTRAINT "FK_890d839650983d7f33de45a5641" FOREIGN KEY ("ownerEmployeeId") REFERENCES "employees"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "contracts" ADD CONSTRAINT "FK_f2c1b3d647d02754feee3f92178" FOREIGN KEY ("paymentTermId") REFERENCES "payment_terms"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoices" ADD CONSTRAINT "FK_1df049f8943c6be0c1115541efb" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoices" ADD CONSTRAINT "FK_8927499592cf39c177c46399769" FOREIGN KEY ("salesOrderId") REFERENCES "sales_orders"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoice_lines" ADD CONSTRAINT "FK_9f57f31e620fe759b452feb776e" FOREIGN KEY ("invoiceId") REFERENCES "invoices"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoice_lines" ADD CONSTRAINT "FK_7376131bb52b083849e35318500" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "payments" ADD CONSTRAINT "FK_824be6feda5e655c49c4e0c534b" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "payment_allocations" ADD CONSTRAINT "FK_68129272bde8768a20d6967a62c" FOREIGN KEY ("paymentId") REFERENCES "payments"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "payment_allocations" ADD CONSTRAINT "FK_6ef3658d2831bd99e2f848d55a9" FOREIGN KEY ("invoiceId") REFERENCES "invoices"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "sales_returns" ADD CONSTRAINT "FK_fdd31c52e54b0686baf1173119a" FOREIGN KEY ("salesOrderId") REFERENCES "sales_orders"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "sales_returns" ADD CONSTRAINT "FK_923abe9769efff15d475733beeb" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "sales_return_lines" ADD CONSTRAINT "FK_354a941dbaaa9778e5321d06c64" FOREIGN KEY ("salesReturnId") REFERENCES "sales_returns"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "sales_return_lines" ADD CONSTRAINT "FK_52f81701578d2d901fcbf7436bb" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "sales_teams" ADD CONSTRAINT "FK_c04bc203322ea782586b38d0285" FOREIGN KEY ("leaderEmployeeId") REFERENCES "employees"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "sales_team_members" ADD CONSTRAINT "FK_bdea0b7d04ba558e48eb34fcb99" FOREIGN KEY ("teamId") REFERENCES "sales_teams"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "sales_team_members" ADD CONSTRAINT "FK_0ad58ab2fdc626ab6b3372b5dc1" FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "sales_targets" ADD CONSTRAINT "FK_91f498ca21c90bcc6d944d58613" FOREIGN KEY ("teamId") REFERENCES "sales_teams"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "sales_targets" ADD CONSTRAINT "FK_8cc31019f6a07585e77290c222e" FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_commission_splits" ADD CONSTRAINT "FK_178e13015ac3f157908b7d44368" FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_commission_splits" ADD CONSTRAINT "FK_e89802b783b2c759312488bc5e0" FOREIGN KEY ("salesOrderId") REFERENCES "sales_orders"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "commission_entries" ADD CONSTRAINT "FK_6ae7b6f590fc99dd3bc5cd4b7e1" FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "commission_entries" ADD CONSTRAINT "FK_81ed07d678c1d66a44357e95338" FOREIGN KEY ("salesOrderId") REFERENCES "sales_orders"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "commission_entries" DROP CONSTRAINT "FK_81ed07d678c1d66a44357e95338"`,
    );
    await queryRunner.query(
      `ALTER TABLE "commission_entries" DROP CONSTRAINT "FK_6ae7b6f590fc99dd3bc5cd4b7e1"`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_commission_splits" DROP CONSTRAINT "FK_e89802b783b2c759312488bc5e0"`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_commission_splits" DROP CONSTRAINT "FK_178e13015ac3f157908b7d44368"`,
    );
    await queryRunner.query(
      `ALTER TABLE "sales_targets" DROP CONSTRAINT "FK_8cc31019f6a07585e77290c222e"`,
    );
    await queryRunner.query(
      `ALTER TABLE "sales_targets" DROP CONSTRAINT "FK_91f498ca21c90bcc6d944d58613"`,
    );
    await queryRunner.query(
      `ALTER TABLE "sales_team_members" DROP CONSTRAINT "FK_0ad58ab2fdc626ab6b3372b5dc1"`,
    );
    await queryRunner.query(
      `ALTER TABLE "sales_team_members" DROP CONSTRAINT "FK_bdea0b7d04ba558e48eb34fcb99"`,
    );
    await queryRunner.query(
      `ALTER TABLE "sales_teams" DROP CONSTRAINT "FK_c04bc203322ea782586b38d0285"`,
    );
    await queryRunner.query(
      `ALTER TABLE "sales_return_lines" DROP CONSTRAINT "FK_52f81701578d2d901fcbf7436bb"`,
    );
    await queryRunner.query(
      `ALTER TABLE "sales_return_lines" DROP CONSTRAINT "FK_354a941dbaaa9778e5321d06c64"`,
    );
    await queryRunner.query(
      `ALTER TABLE "sales_returns" DROP CONSTRAINT "FK_923abe9769efff15d475733beeb"`,
    );
    await queryRunner.query(
      `ALTER TABLE "sales_returns" DROP CONSTRAINT "FK_fdd31c52e54b0686baf1173119a"`,
    );
    await queryRunner.query(
      `ALTER TABLE "payment_allocations" DROP CONSTRAINT "FK_6ef3658d2831bd99e2f848d55a9"`,
    );
    await queryRunner.query(
      `ALTER TABLE "payment_allocations" DROP CONSTRAINT "FK_68129272bde8768a20d6967a62c"`,
    );
    await queryRunner.query(
      `ALTER TABLE "payments" DROP CONSTRAINT "FK_824be6feda5e655c49c4e0c534b"`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoice_lines" DROP CONSTRAINT "FK_7376131bb52b083849e35318500"`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoice_lines" DROP CONSTRAINT "FK_9f57f31e620fe759b452feb776e"`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoices" DROP CONSTRAINT "FK_8927499592cf39c177c46399769"`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoices" DROP CONSTRAINT "FK_1df049f8943c6be0c1115541efb"`,
    );
    await queryRunner.query(
      `ALTER TABLE "contracts" DROP CONSTRAINT "FK_f2c1b3d647d02754feee3f92178"`,
    );
    await queryRunner.query(
      `ALTER TABLE "contracts" DROP CONSTRAINT "FK_890d839650983d7f33de45a5641"`,
    );
    await queryRunner.query(
      `ALTER TABLE "contracts" DROP CONSTRAINT "FK_22c6e574e547c5b5d79e9c84380"`,
    );
    await queryRunner.query(
      `ALTER TABLE "customer_rfm" DROP CONSTRAINT "FK_3577e448756c82656e252a156ef"`,
    );
    await queryRunner.query(
      `ALTER TABLE "visits" DROP CONSTRAINT "FK_427fe1f5c622f4eb8bf27ea2f72"`,
    );
    await queryRunner.query(
      `ALTER TABLE "visits" DROP CONSTRAINT "FK_75f05529507320445c79ac9b33e"`,
    );
    await queryRunner.query(
      `ALTER TABLE "route_stops" DROP CONSTRAINT "FK_d244f941a760255553bd589e11f"`,
    );
    await queryRunner.query(
      `ALTER TABLE "route_stops" DROP CONSTRAINT "FK_352e45964a86c097a435f643004"`,
    );
    await queryRunner.query(
      `ALTER TABLE "routes" DROP CONSTRAINT "FK_bc1a04791685505a291befd287d"`,
    );
    await queryRunner.query(
      `ALTER TABLE "activities" DROP CONSTRAINT "FK_be7bab5ac162025f924c03aec37"`,
    );
    await queryRunner.query(
      `ALTER TABLE "activities" DROP CONSTRAINT "FK_238056098bed64cd04f6302cc92"`,
    );
    await queryRunner.query(`ALTER TABLE "campaigns" DROP COLUMN "approvedAt"`);
    await queryRunner.query(`ALTER TABLE "campaigns" DROP COLUMN "approvedByName"`);
    await queryRunner.query(`ALTER TABLE "campaigns" DROP COLUMN "actualCost"`);
    await queryRunner.query(`ALTER TABLE "campaigns" DROP COLUMN "objective"`);
    await queryRunner.query(`ALTER TABLE "sales_orders" DROP COLUMN "commissionRate"`);
    await queryRunner.query(`ALTER TABLE "sales_orders" DROP COLUMN "commissionPolicyId"`);
    await queryRunner.query(`ALTER TABLE "sales_orders" DROP COLUMN "campaignId"`);
    await queryRunner.query(`ALTER TABLE "sales_orders" DROP COLUMN "contractId"`);
    await queryRunner.query(`ALTER TABLE "customers" DROP COLUMN "longitude"`);
    await queryRunner.query(`ALTER TABLE "customers" DROP COLUMN "latitude"`);
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "mustChangePassword"`);
    await queryRunner.query(`DROP INDEX "public"."ux_forecast_snapshots"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_79de4231327b4ee2ff20fdbde3"`);
    await queryRunner.query(`DROP TABLE "forecast_snapshots"`);
    await queryRunner.query(`DROP INDEX "public"."ix_commission_entries_period"`);
    await queryRunner.query(`DROP INDEX "public"."ux_commission_entries_source"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_4f40ab45ba8540ac2a7d8ea3c3"`);
    await queryRunner.query(`DROP TABLE "commission_entries"`);
    await queryRunner.query(`DROP INDEX "public"."ux_commission_periods"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_8bef8fc594ebc7a9516ede1a64"`);
    await queryRunner.query(`DROP TABLE "commission_periods"`);
    await queryRunner.query(`DROP INDEX "public"."ux_order_commission_splits"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_ad8d6cfe1acbe52188090da301"`);
    await queryRunner.query(`DROP TABLE "order_commission_splits"`);
    await queryRunner.query(`DROP INDEX "public"."ux_commission_policies_from"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_cd765ab8eae691fd826eca3b41"`);
    await queryRunner.query(`DROP TABLE "commission_policies"`);
    await queryRunner.query(`DROP INDEX "public"."ux_sales_targets"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_8fe79f701e053e3eda12324675"`);
    await queryRunner.query(`DROP TABLE "sales_targets"`);
    await queryRunner.query(`DROP INDEX "public"."ux_sales_team_members_employee"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_600c50b418b2752508daffee07"`);
    await queryRunner.query(`DROP TABLE "sales_team_members"`);
    await queryRunner.query(`DROP INDEX "public"."ux_sales_teams_code"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_9af8b8904616d6d6dd576b5064"`);
    await queryRunner.query(`DROP TABLE "sales_teams"`);
    await queryRunner.query(`DROP INDEX "public"."ix_collection_notes_customer"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_b0ef377603a6654b64e99e8030"`);
    await queryRunner.query(`DROP TABLE "collection_notes"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_79082da0cbc9b193c8ce96b576"`);
    await queryRunner.query(`DROP TABLE "sales_return_lines"`);
    await queryRunner.query(`DROP INDEX "public"."ux_sales_returns_code"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_f6b9a50a6c59e90c1459bbee2c"`);
    await queryRunner.query(`DROP TABLE "sales_returns"`);
    await queryRunner.query(`DROP INDEX "public"."ix_payment_allocations_invoice"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_84285a129f4a5c8a8df5e81402"`);
    await queryRunner.query(`DROP TABLE "payment_allocations"`);
    await queryRunner.query(`DROP INDEX "public"."ux_payments_code"`);
    await queryRunner.query(`DROP INDEX "public"."ix_payments_customer"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_a2a7a690734bca8086b0f4649e"`);
    await queryRunner.query(`DROP TABLE "payments"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_2615d6906d85a7b14b52386aa2"`);
    await queryRunner.query(`DROP TABLE "invoice_lines"`);
    await queryRunner.query(`DROP INDEX "public"."ux_invoices_code"`);
    await queryRunner.query(`DROP INDEX "public"."ix_invoices_customer_due"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_bc6d80d387d012dcb8862c6b05"`);
    await queryRunner.query(`DROP TABLE "invoices"`);
    await queryRunner.query(`DROP INDEX "public"."ux_contracts_code"`);
    await queryRunner.query(`DROP INDEX "public"."ix_contracts_end"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_3887ecaa1dc5b92f68c9eea635"`);
    await queryRunner.query(`DROP TABLE "contracts"`);
    await queryRunner.query(`DROP INDEX "public"."ix_loyalty_ledger_customer"`);
    await queryRunner.query(`DROP INDEX "public"."ux_loyalty_ledger_earn_ref"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_f17ad5efbd77d288f15aa4057e"`);
    await queryRunner.query(`DROP TABLE "loyalty_ledger"`);
    await queryRunner.query(`DROP INDEX "public"."ux_loyalty_programs_code"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_e61018df79ef54d20b81432ed7"`);
    await queryRunner.query(`DROP TABLE "loyalty_programs"`);
    await queryRunner.query(`DROP INDEX "public"."ux_customer_rfm"`);
    await queryRunner.query(`DROP INDEX "public"."ix_customer_rfm_customer"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_3fd9c736ce0a51ed48503d182b"`);
    await queryRunner.query(`DROP TABLE "customer_rfm"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_31b0c7b6084538a0458695ff48"`);
    await queryRunner.query(`DROP TABLE "rfm_runs"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_053c52cec56e229ba20b4e96c0"`);
    await queryRunner.query(`DROP TABLE "uploaded_files"`);
    await queryRunner.query(`DROP INDEX "public"."ix_visits_employee_date"`);
    await queryRunner.query(`DROP INDEX "public"."ux_visits_client_ref"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_5672e1ccffa5e44865784a504f"`);
    await queryRunner.query(`DROP TABLE "visits"`);
    await queryRunner.query(`DROP INDEX "public"."ux_route_stops"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_550e7755ddc96e0f9e291bb870"`);
    await queryRunner.query(`DROP TABLE "route_stops"`);
    await queryRunner.query(`DROP INDEX "public"."ux_routes_code"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_a5605ff9275783adf684bea3ce"`);
    await queryRunner.query(`DROP TABLE "routes"`);
    await queryRunner.query(`DROP INDEX "public"."ix_activities_owner_due"`);
    await queryRunner.query(`DROP INDEX "public"."ix_activities_customer"`);
    await queryRunner.query(`DROP INDEX "public"."ix_activities_opportunity"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_979c76d32bdf98fe4b0ec2f3fc"`);
    await queryRunner.query(`DROP TABLE "activities"`);
  }
}
