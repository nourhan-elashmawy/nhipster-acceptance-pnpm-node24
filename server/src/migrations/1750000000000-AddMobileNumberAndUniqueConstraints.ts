import { MigrationInterface, QueryRunner, TableColumn, TableIndex } from 'typeorm';

/**
 * Adds mobileNumber column and unique indexes for email and mobileNumber to jhi_user.
 *
 * This migration is safe to run against an existing database:
 * - mobileNumber is nullable so existing rows are unaffected.
 * - The unique index on email uses IF NOT EXISTS / conditional logic via try/catch
 *   because the test profile uses synchronize:true and may already have created it.
 */
export class AddMobileNumberAndUniqueConstraints1750000000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable('jhi_user');

    // --- mobileNumber column ---
    const mobileColumn = table?.findColumnByName('mobile_number');
    if (!mobileColumn) {
      await queryRunner.addColumn(
        'jhi_user',
        new TableColumn({
          name: 'mobile_number',
          type: 'varchar',
          isNullable: true,
        }),
      );
    }

    // --- Unique index on mobile_number (partial: only when not null) ---
    const hasMobileIndex = table?.indices?.some(i => i.name === 'IDX_JHI_USER_MOBILE_NUMBER');
    if (!hasMobileIndex) {
      // SQLite does not support partial (WHERE) indexes through TypeORM TableIndex,
      // so we use a plain unique column constraint (null values are always distinct in SQLite).
      const isPostgres = queryRunner.connection.options.type === 'postgres';
      if (isPostgres) {
        await queryRunner.query(
          `CREATE UNIQUE INDEX IF NOT EXISTS "IDX_JHI_USER_MOBILE_NUMBER" ON "jhi_user" ("mobile_number") WHERE "mobile_number" IS NOT NULL`,
        );
      } else {
        await queryRunner.createIndex(
          'jhi_user',
          new TableIndex({
            name: 'IDX_JHI_USER_MOBILE_NUMBER',
            columnNames: ['mobile_number'],
            isUnique: true,
          }),
        );
      }
    }

    // --- Unique index on email ---
    const hasEmailIndex = table?.indices?.some(i => i.columnNames.includes('email') && i.isUnique);
    if (!hasEmailIndex) {
      try {
        const isPostgres = queryRunner.connection.options.type === 'postgres';
        if (isPostgres) {
          await queryRunner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_JHI_USER_EMAIL" ON "jhi_user" ("email")`);
        } else {
          await queryRunner.createIndex(
            'jhi_user',
            new TableIndex({
              name: 'IDX_JHI_USER_EMAIL',
              columnNames: ['email'],
              isUnique: true,
            }),
          );
        }
      } catch {
        // Index may already exist if synchronize created it
      }
    }
  }

  // eslint-disable-next-line
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropIndex('jhi_user', 'IDX_JHI_USER_MOBILE_NUMBER').catch(() => {});
    await queryRunner.dropIndex('jhi_user', 'IDX_JHI_USER_EMAIL').catch(() => {});
    await queryRunner.dropColumn('jhi_user', 'mobile_number').catch(() => {});
  }
}
