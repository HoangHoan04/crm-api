import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { from, Observable } from 'rxjs';
import { mergeMap } from 'rxjs/operators';
import { DataSource } from 'typeorm';
import { hidesCost, stripCost } from '~/common/helpers/cost.helper';
import { getRoleCodes } from '~/common/helpers/role.helper';

/**
 * Phải đứng ngoài cùng để nhận dữ liệu đã được ClassSerializerInterceptor sao ra bản thuần.
 * Bỏ giá vốn, lãi gộp khỏi kết quả trả cho vai trò không được xem; chặn ở máy chủ, không chỉ ẩn trên màn hình.
 */
@Injectable()
export class HideCostInterceptor implements NestInterceptor {
  constructor(private readonly dataSource: DataSource) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const user = context.switchToHttp().getRequest()?.user;
    if (!user?.id || user.isAdmin) return next.handle();
    return from(getRoleCodes(this.dataSource.manager, user.id)).pipe(
      mergeMap(roles => {
        const hide = !!user.customerId || hidesCost(roles);
        return hide
          ? next.handle().pipe(mergeMap(async data => stripCost(await data)))
          : next.handle();
      }),
    );
  }
}
