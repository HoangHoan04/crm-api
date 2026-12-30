import { Body, Param, ParseUUIDPipe, UseGuards } from '@nestjs/common';
import { CurrentUser, DefController, DefGet, DefPut } from '~/common/core/decorator';
import { JwtAuthGuard, PermissionGuard } from '~/common/guards';
import { UserDto } from '~/dto';
import { CustomEntity, CustomFieldService } from './custom-field.service';
import { PrintService } from './print.service';

/** Đặt dưới đường dẫn của từng đối tượng để dùng luôn quyền sẵn có của đối tượng đó. */
function customFieldController(path: string, entity: CustomEntity) {
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @DefController(path)
  class C {
    constructor(readonly service: CustomFieldService) {}
    @DefGet(':id/custom-fields') get(
      @CurrentUser() user: UserDto,
      @Param('id', ParseUUIDPipe) id: string,
    ) {
      return this.service.get(user, entity, id);
    }
    @DefPut(':id/custom-fields') save(
      @CurrentUser() user: UserDto,
      @Param('id', ParseUUIDPipe) id: string,
      @Body() body: Record<string, any>,
    ) {
      return this.service.save(user, entity, id, body);
    }
  }
  return C;
}
function printController(path: string, kind: 'quotation' | 'order') {
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @DefController(path)
  class C {
    constructor(readonly service: PrintService) {}
    @DefGet(':id/print') print(
      @CurrentUser() user: UserDto,
      @Param('id', ParseUUIDPipe) id: string,
    ) {
      return this.service.render(user, kind, id);
    }
  }
  return C;
}

export const CORE_EXT_CONTROLLERS = [
  customFieldController('customers', 'customer'),
  customFieldController('leads', 'lead'),
  customFieldController('opportunities', 'opportunity'),
  printController('quotations', 'quotation'),
  printController('sales-orders', 'order'),
];
