import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ClaimsService } from '../src/claims/claims.service';
import { PrismaService } from '../src/prisma/prisma.service';

describe('claim attachments', () => {
  const prisma: any = {
    claim: { findUnique: jest.fn() },
    claimAttachment: {
      createMany: jest.fn(),
      findMany: jest.fn(),
      findFirst: jest.fn(),
    },
  };
  let service: ClaimsService;
  const attachment = {
    id: 'attachment-1',
    storageKey: 'random-key.pdf',
    originalName: 'preuve.pdf',
    mimeType: 'application/pdf',
    size: 1024,
  };

  beforeEach(() => {
    jest.clearAllMocks();
    service = new ClaimsService(prisma as PrismaService);
  });

  it('stores attachment metadata only for the claim owner', async () => {
    prisma.claim.findUnique.mockResolvedValue({ id: 'claim-1', customerId: 'client-1' });
    prisma.claimAttachment.createMany.mockResolvedValue({ count: 1 });
    prisma.claimAttachment.findMany.mockResolvedValue([{ id: attachment.id, originalName: attachment.originalName }]);

    await expect(service.addCustomerAttachments('claim-1', 'client-1', [attachment]))
      .resolves.toEqual([{ id: attachment.id, originalName: attachment.originalName }]);

    expect(prisma.claimAttachment.createMany).toHaveBeenCalledWith({
      data: [{ ...attachment, claimId: 'claim-1', uploadedById: 'client-1' }],
    });
  });

  it('rejects uploads when the claim belongs to another customer', async () => {
    prisma.claim.findUnique.mockResolvedValue({ id: 'claim-1', customerId: 'client-2' });

    await expect(service.addCustomerAttachments('claim-1', 'client-1', [attachment]))
      .rejects.toBeInstanceOf(BadRequestException);

    expect(prisma.claimAttachment.createMany).not.toHaveBeenCalled();
  });

  it('returns not found for an unknown claim', async () => {
    prisma.claim.findUnique.mockResolvedValue(null);

    await expect(service.addCustomerAttachments('missing', 'client-1', [attachment]))
      .rejects.toBeInstanceOf(NotFoundException);

    expect(prisma.claimAttachment.createMany).not.toHaveBeenCalled();
  });

  it('checks both claim and attachment identifiers when downloading', async () => {
    prisma.claimAttachment.findFirst.mockResolvedValue({ id: attachment.id, claimId: 'claim-1' });

    await expect(service.getAttachment('claim-1', attachment.id))
      .resolves.toEqual({ id: attachment.id, claimId: 'claim-1' });

    expect(prisma.claimAttachment.findFirst).toHaveBeenCalledWith({
      where: { id: attachment.id, claimId: 'claim-1' },
    });
  });

  it('does not expose an attachment under another claim identifier', async () => {
    prisma.claimAttachment.findFirst.mockResolvedValue(null);

    await expect(service.getAttachment('claim-2', attachment.id))
      .rejects.toBeInstanceOf(NotFoundException);
  });

  it('rejects downloads by a customer who does not own the claim', async () => {
    prisma.claim.findUnique.mockResolvedValue({ customerId: 'client-2' });

    await expect(service.getCustomerAttachment('claim-1', attachment.id, 'client-1'))
      .rejects.toBeInstanceOf(BadRequestException);

    expect(prisma.claimAttachment.findFirst).not.toHaveBeenCalled();
  });
});
