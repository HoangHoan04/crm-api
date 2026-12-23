import { MigrationInterface, QueryRunner } from 'typeorm';

export class SupportTicketSla1797996858978 implements MigrationInterface {
  name = 'SupportTicketSla1797996858978';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "business_calendars" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "code" character varying(50) NOT NULL, "name" character varying(255) NOT NULL, "description" character varying(500), "timezone" character varying(50) NOT NULL DEFAULT 'Asia/Ho_Chi_Minh', "weeklyHours" jsonb NOT NULL, CONSTRAINT "CHK_6865a48144fbd8fd0777b9c275" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_5824d9553787220e55e159fa16b" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_301195ad399e1b20c2075df496" ON "business_calendars"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_business_calendars_code" ON "business_calendars"  ("code") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "business_holidays" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "businessCalendarId" uuid NOT NULL, "holidayDate" date NOT NULL, "name" character varying(255) NOT NULL, CONSTRAINT "CHK_9f5bacaa445946d9642d0d2eaa" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_68f4aecc3865803eb42cda8b4a4" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_b7a7b6781fe332dabf176c72f9" ON "business_holidays"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_business_holidays_day" ON "business_holidays"  ("businessCalendarId", "holidayDate") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "sla_policies" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "code" character varying(50) NOT NULL, "name" character varying(255) NOT NULL, "description" character varying(500), "priority" character varying(10) NOT NULL, "firstResponseMinutes" integer NOT NULL, "resolutionMinutes" integer NOT NULL, "warnAtPercent" numeric(7,4) NOT NULL DEFAULT '80', "businessCalendarId" uuid NOT NULL, CONSTRAINT "CHK_1ba172d63f796896d404e3ffa3" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "CHK_3fc7188077cbb825997b71e20a" CHECK ("warnAtPercent" > 0 AND "warnAtPercent" < 100), CONSTRAINT "CHK_a0b4c720478d324ba460881599" CHECK ("resolutionMinutes" >= "firstResponseMinutes"), CONSTRAINT "CHK_d057f78b0569140793205e5429" CHECK ("firstResponseMinutes" > 0), CONSTRAINT "CHK_27fcb4d74e6152ae198d2c52f2" CHECK ("priority" IN ('urgent','high','normal','low')), CONSTRAINT "PK_41b6803cef982534243a67b6302" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_e6ca1f4ac42fb82c4970f34546" ON "sla_policies"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_sla_policies_priority_active" ON "sla_policies"  ("priority") WHERE "isDeleted" = false AND "isActive" = true`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_sla_policies_code" ON "sla_policies"  ("code") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "tickets" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "code" character varying(50) NOT NULL, "customerId" uuid NOT NULL, "contactId" uuid, "salesOrderId" uuid, "productId" uuid, "serialNo" character varying(50), "parentTicketId" uuid, "ticketType" character varying(20) NOT NULL, "channel" character varying(20) NOT NULL, "priority" character varying(10) NOT NULL, "subject" character varying(255) NOT NULL, "description" text, "slaPolicyId" uuid NOT NULL, "assigneeEmployeeId" uuid, "status" character varying(20) NOT NULL DEFAULT 'new', "waitingFor" character varying(500), "firstResponseDueAt" TIMESTAMP WITH TIME ZONE NOT NULL, "resolutionDueAt" TIMESTAMP WITH TIME ZONE NOT NULL, "pausedMinutes" integer NOT NULL DEFAULT '0', "firstRespondedAt" TIMESTAMP WITH TIME ZONE, "resolvedAt" TIMESTAMP WITH TIME ZONE, "closedAt" TIMESTAMP WITH TIME ZONE, "reopenCount" integer NOT NULL DEFAULT '0', "rootCause" character varying(500), "resolution" text, "csatScore" integer, "csatComment" character varying(500), "slaWarnedAt" TIMESTAMP WITH TIME ZONE, "slaBreachedAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "CHK_0a84770b6a14cd9339fc137252" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "CHK_1af586b041ff958b50790ee3fb" CHECK ("status" <> 'closed' OR "closedAt" IS NOT NULL), CONSTRAINT "CHK_27618efb7aad2beaf691b37659" CHECK ("status" NOT IN ('resolved','closed') OR "resolvedAt" IS NOT NULL), CONSTRAINT "CHK_384f01a3bd21dd6b4910b0c433" CHECK ("csatScore" IS NULL OR "csatScore" BETWEEN 1 AND 5), CONSTRAINT "CHK_17dca8c423d3d1303ad5c60a99" CHECK ("status" IN ('new','in_progress','waiting_customer','resolved','closed')), CONSTRAINT "CHK_eea25e0c1886cff00fbf4dfbce" CHECK ("priority" IN ('urgent','high','normal','low')), CONSTRAINT "CHK_4cf718f53714cd60b598592034" CHECK ("channel" IN ('phone','email','chat','portal','visit')), CONSTRAINT "CHK_6688236142abf82b0f16fc3b1b" CHECK ("ticketType" IN ('question','complaint','technical','warranty','return','data_request')), CONSTRAINT "PK_343bc942ae261cf7a1377f48fd0" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_d578138da7a0626cafcfe694ce" ON "tickets"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_tickets_assignee" ON "tickets"  ("assigneeEmployeeId", "status") `,
    );
    await queryRunner.query(`CREATE INDEX "ix_tickets_customer" ON "tickets"  ("customerId") `);
    await queryRunner.query(
      `CREATE INDEX "ix_tickets_status_due" ON "tickets"  ("status", "resolutionDueAt") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_tickets_code" ON "tickets"  ("code") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "ticket_pauses" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "ticketId" uuid NOT NULL, "pausedAt" TIMESTAMP WITH TIME ZONE NOT NULL, "resumedAt" TIMESTAMP WITH TIME ZONE, "reason" character varying(500) NOT NULL, "businessMinutes" integer NOT NULL DEFAULT '0', CONSTRAINT "CHK_11729d771d6cff31243ac841b9" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "CHK_b3033317ca5a87e66bed64ebc0" CHECK ("resumedAt" IS NULL OR "resumedAt" >= "pausedAt"), CONSTRAINT "PK_95e2e2437ddc0149fc87164f5eb" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_823330b5808b4ade4a9e67d300" ON "ticket_pauses"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_ticket_pauses_open" ON "ticket_pauses"  ("ticketId") WHERE "isDeleted" = false AND "resumedAt" IS NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_ticket_pauses_ticket" ON "ticket_pauses"  ("ticketId") `,
    );
    await queryRunner.query(
      `CREATE TABLE "ticket_comments" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "ticketId" uuid NOT NULL, "kind" character varying(20) NOT NULL, "body" text NOT NULL, "authorName" character varying(255), CONSTRAINT "CHK_221d566a39eb0f9020393e734c" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "CHK_2c5ecf0baa95d099146b68d5c0" CHECK ("kind" IN ('reply','internal','auto','customer','system')), CONSTRAINT "PK_811ed3b81dd8df6b9a92058d89c" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_1a17cb108ab33c29543e150ef6" ON "ticket_comments"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_ticket_comments_ticket" ON "ticket_comments"  ("ticketId", "createdDate") `,
    );
    await queryRunner.query(
      `ALTER TABLE "business_holidays" ADD CONSTRAINT "FK_d14737820aecec5f761f83e974a" FOREIGN KEY ("businessCalendarId") REFERENCES "business_calendars"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "sla_policies" ADD CONSTRAINT "FK_654f9c135577030c1930c7f95d9" FOREIGN KEY ("businessCalendarId") REFERENCES "business_calendars"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "tickets" ADD CONSTRAINT "FK_7a1f978a1c1a6b2b1133014b4b2" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "tickets" ADD CONSTRAINT "FK_7b38d2bacd0eff4228449136f71" FOREIGN KEY ("contactId") REFERENCES "contacts"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "tickets" ADD CONSTRAINT "FK_97f2cd3e546e9b4b17dfdede0e8" FOREIGN KEY ("salesOrderId") REFERENCES "sales_orders"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "tickets" ADD CONSTRAINT "FK_01bb3ecad23ba4553928e7706b4" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "tickets" ADD CONSTRAINT "FK_92956078210b77b3704fc5befc4" FOREIGN KEY ("slaPolicyId") REFERENCES "sla_policies"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "tickets" ADD CONSTRAINT "FK_d10b76bc5c1ec6572341d865993" FOREIGN KEY ("assigneeEmployeeId") REFERENCES "employees"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "tickets" DROP CONSTRAINT "FK_d10b76bc5c1ec6572341d865993"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tickets" DROP CONSTRAINT "FK_92956078210b77b3704fc5befc4"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tickets" DROP CONSTRAINT "FK_01bb3ecad23ba4553928e7706b4"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tickets" DROP CONSTRAINT "FK_97f2cd3e546e9b4b17dfdede0e8"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tickets" DROP CONSTRAINT "FK_7b38d2bacd0eff4228449136f71"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tickets" DROP CONSTRAINT "FK_7a1f978a1c1a6b2b1133014b4b2"`,
    );
    await queryRunner.query(
      `ALTER TABLE "sla_policies" DROP CONSTRAINT "FK_654f9c135577030c1930c7f95d9"`,
    );
    await queryRunner.query(
      `ALTER TABLE "business_holidays" DROP CONSTRAINT "FK_d14737820aecec5f761f83e974a"`,
    );
    await queryRunner.query(`DROP INDEX "public"."ix_ticket_comments_ticket"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_1a17cb108ab33c29543e150ef6"`);
    await queryRunner.query(`DROP TABLE "ticket_comments"`);
    await queryRunner.query(`DROP INDEX "public"."ix_ticket_pauses_ticket"`);
    await queryRunner.query(`DROP INDEX "public"."ux_ticket_pauses_open"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_823330b5808b4ade4a9e67d300"`);
    await queryRunner.query(`DROP TABLE "ticket_pauses"`);
    await queryRunner.query(`DROP INDEX "public"."ux_tickets_code"`);
    await queryRunner.query(`DROP INDEX "public"."ix_tickets_status_due"`);
    await queryRunner.query(`DROP INDEX "public"."ix_tickets_customer"`);
    await queryRunner.query(`DROP INDEX "public"."ix_tickets_assignee"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_d578138da7a0626cafcfe694ce"`);
    await queryRunner.query(`DROP TABLE "tickets"`);
    await queryRunner.query(`DROP INDEX "public"."ux_sla_policies_code"`);
    await queryRunner.query(`DROP INDEX "public"."ux_sla_policies_priority_active"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_e6ca1f4ac42fb82c4970f34546"`);
    await queryRunner.query(`DROP TABLE "sla_policies"`);
    await queryRunner.query(`DROP INDEX "public"."ux_business_holidays_day"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_b7a7b6781fe332dabf176c72f9"`);
    await queryRunner.query(`DROP TABLE "business_holidays"`);
    await queryRunner.query(`DROP INDEX "public"."ux_business_calendars_code"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_301195ad399e1b20c2075df496"`);
    await queryRunner.query(`DROP TABLE "business_calendars"`);
  }
}
