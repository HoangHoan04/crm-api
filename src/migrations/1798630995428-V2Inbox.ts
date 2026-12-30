import { MigrationInterface, QueryRunner } from 'typeorm';

export class V2Inbox1798630995428 implements MigrationInterface {
  name = 'V2Inbox1798630995428';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "inbox_channels" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "channelType" character varying(20) NOT NULL, "name" character varying(255) NOT NULL, "externalId" character varying(100) NOT NULL, "credentials" text, "status" character varying(20) NOT NULL DEFAULT 'connected', "lastError" character varying(500), "config" jsonb NOT NULL DEFAULT '{}', "employeeIds" uuid array NOT NULL DEFAULT '{}', "lastEmployeeId" uuid, CONSTRAINT "CHK_daafb841aa6108e97a7dd88c72" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "CHK_13ba7df6fff8e515c50d7d5872" CHECK ("channelType" IN ('facebook','zalo','web')), CONSTRAINT "PK_267f1945e401c9727bf1b5ab8b5" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_81278e91050a04ac830687d0f9" ON "inbox_channels"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_inbox_channels_external" ON "inbox_channels"  ("channelType", "externalId") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "inbox_conversations" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "channelId" uuid NOT NULL, "externalUserId" character varying(100) NOT NULL, "displayName" character varying(255) NOT NULL, "avatarUrl" character varying(1000), "phone" character varying(20), "customerId" uuid, "leadId" uuid, "assigneeEmployeeId" uuid, "status" character varying(10) NOT NULL DEFAULT 'open', "lastMessageAt" TIMESTAMP WITH TIME ZONE NOT NULL, "lastInboundAt" TIMESTAMP WITH TIME ZONE, "lastMessageText" character varying(300), "unreadCount" integer NOT NULL DEFAULT '0', CONSTRAINT "CHK_62b962f6fedb392aec676c5567" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "CHK_bebdee065910b5563761eca76c" CHECK ("status" IN ('open','closed')), CONSTRAINT "PK_12c811fe023827f660ab0cdce87" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_7d6b02b2372188817eb7df121a" ON "inbox_conversations"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_inbox_conversations_customer" ON "inbox_conversations"  ("customerId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_inbox_conversations_last" ON "inbox_conversations"  ("status", "lastMessageAt") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_inbox_conversations_user" ON "inbox_conversations"  ("channelId", "externalUserId") `,
    );
    await queryRunner.query(
      `CREATE TABLE "inbox_messages" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "conversationId" uuid NOT NULL, "direction" character varying(10) NOT NULL, "text" text NOT NULL DEFAULT '', "attachments" jsonb NOT NULL DEFAULT '[]', "externalId" character varying(255), "status" character varying(10) NOT NULL, "error" character varying(500), "senderUserId" uuid, "senderName" character varying(255), "sentAt" TIMESTAMP WITH TIME ZONE NOT NULL, CONSTRAINT "CHK_7a7e4dc2644b45ff93d41aa4dd" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "CHK_78894d7abb6c4714681c21af9a" CHECK ("direction" IN ('in','out','note')), CONSTRAINT "PK_f12cf14472c0a9d19bb57cc8478" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_8e9e90ebf5ae7cdf6ec8dc5a63" ON "inbox_messages"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_inbox_messages_time" ON "inbox_messages"  ("conversationId", "sentAt") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_inbox_messages_external" ON "inbox_messages"  ("conversationId", "externalId") WHERE "externalId" IS NOT NULL`,
    );
    await queryRunner.query(
      `CREATE TABLE "channel_events" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "channelType" character varying(20) NOT NULL, "dedupKey" character varying(300) NOT NULL, "payload" jsonb NOT NULL, "attempts" integer NOT NULL DEFAULT '0', "nextAttemptAt" TIMESTAMP WITH TIME ZONE NOT NULL, "processedAt" TIMESTAMP WITH TIME ZONE, "error" character varying(500), CONSTRAINT "CHK_fd6854aa38c64ad54db398ed55" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_539b00cdda7ba74bee34aa21b91" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_4a20c9fab5a3c4792717943679" ON "channel_events"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_channel_events_pending" ON "channel_events"  ("nextAttemptAt") WHERE "processedAt" IS NULL`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_channel_events_key" ON "channel_events"  ("dedupKey") `,
    );
    await queryRunner.query(
      `ALTER TABLE "inbox_conversations" ADD CONSTRAINT "FK_ce6fb79ae90f9decb6f69c966d8" FOREIGN KEY ("channelId") REFERENCES "inbox_channels"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "inbox_conversations" ADD CONSTRAINT "FK_9b47bea8333ecf1ca6e91b3bc21" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "inbox_conversations" DROP CONSTRAINT "FK_9b47bea8333ecf1ca6e91b3bc21"`,
    );
    await queryRunner.query(
      `ALTER TABLE "inbox_conversations" DROP CONSTRAINT "FK_ce6fb79ae90f9decb6f69c966d8"`,
    );
    await queryRunner.query(`DROP INDEX "public"."ux_channel_events_key"`);
    await queryRunner.query(`DROP INDEX "public"."ix_channel_events_pending"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_4a20c9fab5a3c4792717943679"`);
    await queryRunner.query(`DROP TABLE "channel_events"`);
    await queryRunner.query(`DROP INDEX "public"."ux_inbox_messages_external"`);
    await queryRunner.query(`DROP INDEX "public"."ix_inbox_messages_time"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_8e9e90ebf5ae7cdf6ec8dc5a63"`);
    await queryRunner.query(`DROP TABLE "inbox_messages"`);
    await queryRunner.query(`DROP INDEX "public"."ux_inbox_conversations_user"`);
    await queryRunner.query(`DROP INDEX "public"."ix_inbox_conversations_last"`);
    await queryRunner.query(`DROP INDEX "public"."ix_inbox_conversations_customer"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_7d6b02b2372188817eb7df121a"`);
    await queryRunner.query(`DROP TABLE "inbox_conversations"`);
    await queryRunner.query(`DROP INDEX "public"."ux_inbox_channels_external"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_81278e91050a04ac830687d0f9"`);
    await queryRunner.query(`DROP TABLE "inbox_channels"`);
  }
}
