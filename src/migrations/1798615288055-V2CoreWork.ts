import { MigrationInterface, QueryRunner } from 'typeorm';

export class V2CoreWork1798615288055 implements MigrationInterface {
  name = 'V2CoreWork1798615288055';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "core_decisions" ("id" character varying(200) NOT NULL, "userId" uuid NOT NULL, "target" character varying(100) NOT NULL, "action" character varying(10) NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_63c6e672887a600e33a700fa4c6" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(`ALTER TABLE "customers" ADD "customData" jsonb`);
    await queryRunner.query(`ALTER TABLE "opportunities" ADD "customData" jsonb`);
    await queryRunner.query(`ALTER TABLE "leads" ADD "customData" jsonb`);
    await queryRunner.query(
      `ALTER TABLE "notifications" ADD "coreSentAt" TIMESTAMP WITH TIME ZONE`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "notifications" DROP COLUMN "coreSentAt"`);
    await queryRunner.query(`ALTER TABLE "leads" DROP COLUMN "customData"`);
    await queryRunner.query(`ALTER TABLE "opportunities" DROP COLUMN "customData"`);
    await queryRunner.query(`ALTER TABLE "customers" DROP COLUMN "customData"`);
    await queryRunner.query(`DROP TABLE "core_decisions"`);
  }
}
