import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { Role, UserStatus } from '@prisma/client';
import { DriversService } from '../src/drivers/drivers.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { RequestUser } from '../src/common/types/request-user.type';

describe('driver GPS location security', () => {
  const driver = { id: 'driver-1', role: Role.DRIVER, status: UserStatus.ACTIVE };
  const actor = { id: driver.id, role: Role.DRIVER } as RequestUser;

  function setup(
    activeDelivery: { id: string } | null = { id: 'order-1' },
    user: { id: string; role: Role; status: UserStatus } = driver,
  ) {
    const userUpdate = jest.fn().mockResolvedValue({});
    const prisma: any = {
      user: {
        findUnique: jest.fn().mockResolvedValue(user),
        update: userUpdate,
      },
      order: { findFirst: jest.fn().mockResolvedValue(activeDelivery) },
    };
    return { service: new DriversService(prisma as PrismaService), prisma, userUpdate };
  }

  it('accepts GPS coordinates only for an active delivery', async () => {
    const { service, prisma, userUpdate } = setup();
    await expect(service.updateLocation(actor, 12.6392, -8.0029)).resolves.toEqual({ received: true });
    expect(prisma.order.findFirst).toHaveBeenCalledWith({
      where: { driverId: driver.id, status: 'DELIVERING' },
      select: { id: true },
    });
    expect(userUpdate).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: driver.id },
      data: {
        driverLastLatitude: 12.6392,
        driverLastLongitude: -8.0029,
        driverLocationUpdatedAt: expect.any(Date),
      },
    }));
  });

  it('rejects GPS updates when the driver has no active delivery', async () => {
    const { service, userUpdate } = setup(null);
    await expect(service.updateLocation(actor, 12.6392, -8.0029)).rejects.toBeInstanceOf(ForbiddenException);
    expect(userUpdate).not.toHaveBeenCalled();
  });

  it('rejects invalid coordinates before writing them', async () => {
    const { service, userUpdate } = setup();
    await expect(service.updateLocation(actor, 95, -8)).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.updateLocation(actor, 12, 190)).rejects.toBeInstanceOf(BadRequestException);
    expect(userUpdate).not.toHaveBeenCalled();
  });

  it('rejects suspended driver accounts', async () => {
    const { service, userUpdate } = setup({ id: 'order-1' }, { ...driver, status: UserStatus.SUSPENDED });
    await expect(service.updateLocation(actor, 12.6392, -8.0029)).rejects.toBeInstanceOf(ForbiddenException);
    expect(userUpdate).not.toHaveBeenCalled();
  });

  it('rejects callers who are not drivers', async () => {
    const { service, prisma } = setup();
    await expect(service.updateLocation({ id: 'client-1', role: Role.CLIENT } as RequestUser, 12, -8))
      .rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });
});
