import { Injectable } from '@nestjs/common';
import { BaseEnum } from '~/common/enums';
import { UserDto } from '~/dto';
import { ApprovalLogRepo } from '~/repositories';
import { ActionLogService } from '../../action-log/action-log.service';

/** Ghi nhật ký thao tác (action_logs) và lịch sử duyệt (approval_logs) cho chứng từ bán hàng. */
@Injectable()
export class SalesLogService {
  constructor(
    private readonly actionLogService: ActionLogService,
    private readonly approvalRepo: ApprovalLogRepo,
  ) {}

  async action(
    user: UserDto,
    entityType: string,
    entityId: string,
    action: keyof typeof BaseEnum.ACTION_LOG,
    description: string,
    before: unknown = {},
    after: unknown = {},
  ) {
    await this.actionLogService.create({
      entityId,
      entityType,
      actionType: BaseEnum.ACTION_LOG[action].code,
      createdBy: user.id,
      actorCode: user.code,
      actorName: user.name,
      description,
      dataBefore: JSON.stringify(before ?? {}),
      dataAfter: JSON.stringify(after ?? {}),
    } as any);
  }

  async approval(
    user: UserDto,
    docType: string,
    docId: string,
    action: string,
    stepNo = 0,
    comment?: string,
  ) {
    await this.approvalRepo.insert(
      this.approvalRepo.create({
        docType,
        docId,
        action,
        stepNo,
        comment,
        actorId: user.id,
        actorName: user.name ?? user.username,
        actedAt: new Date(),
        createdBy: user.id,
      }),
    );
  }

  approvals(docType: string, docId: string) {
    return this.approvalRepo.find({
      where: { docType, docId, isDeleted: false },
      order: { actedAt: 'ASC' },
    });
  }
}
