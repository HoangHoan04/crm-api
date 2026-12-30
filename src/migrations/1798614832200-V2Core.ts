import { MigrationInterface, QueryRunner } from 'typeorm';

export class V2Core1798614832200 implements MigrationInterface {
  name = 'V2Core1798614832200';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "core_tickets" ("id" character varying(64) NOT NULL, "userId" uuid NOT NULL, "coreSid" character varying(100), "challenge" character varying(64) NOT NULL, "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL, CONSTRAINT "PK_0c2565cb13cbd77841b8288570b" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(`ALTER TABLE "users" ADD "coreUserId" character varying(100)`);
    await queryRunner.query(
      `ALTER TABLE "users" ADD CONSTRAINT "UQ_9651b646c183614deb2b061092b" UNIQUE ("coreUserId")`,
    );
    await queryRunner.query(`ALTER TABLE "users" ADD "coreLocked" boolean NOT NULL DEFAULT false`);
    await queryRunner.query(
      `ALTER TABLE "user_roles" ADD "fromCore" boolean NOT NULL DEFAULT false`,
    );
    await queryRunner.query(`ALTER TABLE "user_tokens" ADD "coreSid" character varying(100)`);
    await queryRunner.query(
      `CREATE INDEX "IDX_97966c007cdaa4ce4f2edc6718" ON "user_tokens"  ("coreSid") `,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "public"."IDX_97966c007cdaa4ce4f2edc6718"`);
    await queryRunner.query(`ALTER TABLE "user_tokens" DROP COLUMN "coreSid"`);
    await queryRunner.query(`ALTER TABLE "user_roles" DROP COLUMN "fromCore"`);
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "coreLocked"`);
    await queryRunner.query(`ALTER TABLE "users" DROP CONSTRAINT "UQ_9651b646c183614deb2b061092b"`);
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "coreUserId"`);
    await queryRunner.query(`DROP TABLE "core_tickets"`);
  }
}
