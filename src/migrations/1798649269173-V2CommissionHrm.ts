import { MigrationInterface, QueryRunner } from 'typeorm';

export class V2CommissionHrm1798649269173 implements MigrationInterface {
  name = 'V2CommissionHrm1798649269173';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "commission_periods" ADD "hrmSentAt" TIMESTAMP WITH TIME ZONE`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "commission_periods" DROP COLUMN "hrmSentAt"`);
  }
}
