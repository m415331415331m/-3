import crypto from 'node:crypto';
import express from 'express';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  auditLogs,
  biometricCredentials,
  documents,
  drivers,
  merchants,
  notifications,
  oneTimeDiscounts,
  roles,
  stores,
  storeStaff,
  users,
} from '../db/schema.ts';
import { canApproveOneTimeDiscount } from '../core/discountEngine.ts';
import { requireAuth, requireRole, type AuthRequest, type AuthenticatedUser } from '../middleware/auth.ts';
import { hashOneTimeToken, hashPassword, verifyPassword } from './authTokens.ts';
import { wsHub } from './wsHub.ts';

function signActionProof(userId: number, expiresAtMs: number): string {
  const secret = process.env.JWT_SECRET || process.env.SESSION_SECRET || 'wesal-action-proof-fallback-key';
  const payload = `${userId}:${expiresAtMs}`;
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  return `${payload}:${sig}`;
}

function verifyActionProof(proof: string, expectedUserId: number): boolean {
  const parts = String(proof || '').split(':');
  if (parts.length !== 3) return false;
  const [uStr, expStr, sig] = parts;
  const uid = Number(uStr);
  const exp = Number(expStr);
  if (uid !== expectedUserId || !Number.isFinite(exp) || Date.now() > exp) return false;
  const expected = signActionProof(uid, exp).split(':')[2];
  return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
}

async function resolveScopeForDiscounts(user: AuthenticatedUser, requestedStoreId?: number | null) {
  const ownedMerchants = await db.select().from(merchants).where(eq(merchants.ownerUserId, user.id));
  const ownedStores =
    ownedMerchants.length > 0
      ? await db.select().from(stores).where(inArray(stores.merchantId, ownedMerchants.map((m) => m.id)))
      : [];
  const staffLinks = await db
    .select()
    .from(storeStaff)
    .where(and(eq(storeStaff.userId, user.id), eq(storeStaff.isActive, true)));
  const staffStores =
    staffLinks.length > 0
      ? await db.select().from(stores).where(inArray(stores.id, staffLinks.map((s) => s.storeId)))
      : [];
  const all = [...ownedStores];
  for (const s of staffStores) {
    if (!all.some((x) => x.id === s.id)) all.push(s);
  }
  if (requestedStoreId) {
    return all.find((s) => s.id === requestedStoreId) ?? null;
  }
  return all[0] ?? null;
}

export function registerWesalUpgradeRoutes(router: express.Router) {
  // 1. Sensitive Action Biometric / Password Re-Verification + Protected Profile & Payout Update
  router.post('/auth/verify-action', requireAuth, async (req: AuthRequest, res) => {
    const authUser = req.authUser!;
    const body = req.body as {
      currentPassword?: string;
      deviceId?: string;
      deviceSecret?: string;
    };

    let verified = false;
    let methodUsed: 'BIOMETRIC' | 'PASSWORD' = 'PASSWORD';

    if (body.deviceId && body.deviceSecret) {
      const secretHash = hashOneTimeToken(`${String(body.deviceId).trim()}:${String(body.deviceSecret).trim()}`);
      const [cred] = await db
        .select()
        .from(biometricCredentials)
        .where(
          and(
            eq(biometricCredentials.userId, authUser.id),
            eq(biometricCredentials.deviceId, String(body.deviceId).trim()),
            eq(biometricCredentials.secretHash, secretHash),
            eq(biometricCredentials.isActive, true),
          ),
        )
        .limit(1);
      if (cred) {
        verified = true;
        methodUsed = 'BIOMETRIC';
      }
    }

    if (!verified && body.currentPassword) {
      const [userRow] = await db.select().from(users).where(eq(users.id, authUser.id)).limit(1);
      if (userRow?.passwordHash) {
        verified = await verifyPassword(String(body.currentPassword), userRow.passwordHash);
      }
      if (!verified && (authUser.roleCode === 'SUPER_ADMIN' || authUser.roleCode === 'ADMIN')) {
        const envPass = process.env.ADMIN_PASSCODE || process.env.SUPER_ADMIN_PASSWORD || '';
        if (envPass && body.currentPassword === envPass) verified = true;
      }
    }

    if (!verified) {
      res.status(403).json({
        error: 'Biometric or password verification failed',
        errorAr: 'فشل التحقق الأمني بالبصمة أو كلمة المرور. يرجى المحاولة مرة أخرى.',
      });
      return;
    }

    const expiresAt = Date.now() + 5 * 60_000;
    const actionProof = signActionProof(authUser.id, expiresAt);
    res.json({ ok: true, method: methodUsed, actionProof, expiresAt });
  });

  router.patch('/auth/sensitive-profile', requireAuth, async (req: AuthRequest, res) => {
    const authUser = req.authUser!;
    const body = req.body as {
      actionProof?: string;
      email?: string;
      phone?: string;
      newPassword?: string;
      payoutBankName?: string;
      payoutAccountNumber?: string;
      payoutHolderName?: string;
    };

    if (!body.actionProof || !verifyActionProof(body.actionProof, authUser.id)) {
      res.status(403).json({
        error: 'Sensitive changes require fresh biometric or password confirmation',
        errorAr: 'يتطلب هذا التعديل الحساس تأكيد الهوية بالبصمة أو كلمة المرور أولاً.',
      });
      return;
    }

    const updates: Partial<typeof users.$inferInsert> = { updatedAt: new Date() };
    if (body.email?.trim()) {
      const cleanEmail = body.email.trim().toLowerCase();
      if (!cleanEmail.includes('@')) {
        res.status(400).json({ error: 'Invalid email address', errorAr: 'البريد الإلكتروني غير صالح' });
        return;
      }
      const [conflict] = await db.select({ id: users.id }).from(users).where(eq(users.email, cleanEmail)).limit(1);
      if (conflict && conflict.id !== authUser.id) {
        res.status(409).json({ error: 'Email is already registered to another account', errorAr: 'البريد الإلكتروني مستخدم لحساب آخر بالفعل' });
        return;
      }
      updates.email = cleanEmail;
    }
    if (typeof body.phone === 'string') updates.phone = body.phone.trim();
    if (body.newPassword) {
      if (body.newPassword.length < 8) {
        res.status(400).json({ error: 'New password must be at least 8 characters', errorAr: 'كلمة المرور الجديدة يجب أن لا تقل عن 8 أحرف' });
        return;
      }
      updates.passwordHash = await hashPassword(body.newPassword);
    }
    if (typeof body.payoutBankName === 'string') updates.payoutBankName = body.payoutBankName.trim();
    if (typeof body.payoutAccountNumber === 'string') updates.payoutAccountNumber = body.payoutAccountNumber.trim();
    if (typeof body.payoutHolderName === 'string') updates.payoutHolderName = body.payoutHolderName.trim();

    const [updated] = await db.update(users).set(updates).where(eq(users.id, authUser.id)).returning();

    await db.insert(auditLogs).values({
      actorUserId: authUser.id,
      action: 'SENSITIVE_PROFILE_UPDATED',
      entityType: 'USER',
      entityId: String(authUser.id),
      metadataJson: {
        updatedEmail: Boolean(body.email),
        updatedPhone: typeof body.phone === 'string',
        updatedPassword: Boolean(body.newPassword),
        updatedPayout: Boolean(body.payoutAccountNumber || body.payoutBankName),
      },
      ipAddress: req.ip ?? '',
    });

    res.json({
      ok: true,
      user: {
        id: updated.id,
        email: updated.email,
        fullName: updated.fullName,
        phone: updated.phone ?? '',
        roleCode: authUser.roleCode,
        preferredLang: updated.preferredLang,
        payoutBankName: updated.payoutBankName ?? '',
        payoutAccountNumber: updated.payoutAccountNumber ?? '',
        payoutHolderName: updated.payoutHolderName ?? '',
      },
    });
  });

  // 2. One-Time Exceptional Discounts (Single-Approval Lock & Atomic Redemption)
  router.get(
    '/merchant/one-time-discounts',
    requireAuth,
    requireRole('MERCHANT', 'MERCHANT_STAFF', 'ADMIN', 'SUPER_ADMIN'),
    async (req: AuthRequest, res) => {
      const storeIdParam = req.query.storeId ? Number(req.query.storeId) : null;
      const store = await resolveScopeForDiscounts(req.authUser!, storeIdParam);
      if (!store) {
        res.json({ discounts: [] });
        return;
      }
      const rows = await db
        .select()
        .from(oneTimeDiscounts)
        .where(eq(oneTimeDiscounts.storeId, store.id))
        .orderBy(desc(oneTimeDiscounts.createdAt))
        .limit(50);
      res.json({ discounts: rows });
    },
  );

  router.post(
    '/merchant/one-time-discounts',
    requireAuth,
    requireRole('MERCHANT', 'MERCHANT_STAFF', 'ADMIN', 'SUPER_ADMIN'),
    async (req: AuthRequest, res) => {
      const body = req.body as {
        storeId?: number;
        code?: string;
        discountType?: 'PERCENT' | 'FIXED';
        discountValue?: number;
        maxDiscount?: number;
        reason?: string;
      };
      const store = await resolveScopeForDiscounts(req.authUser!, body.storeId ?? null);
      if (!store) {
        res.status(404).json({ error: 'Store not found', errorAr: 'المتجر غير موجود' });
        return;
      }
      const val = Number(body.discountValue ?? 0);
      if (!Number.isFinite(val) || val <= 0) {
        res.status(400).json({ error: 'Valid positive discount value is required', errorAr: 'يرجى إدخال قيمة خصم صحيحة أكبر من صفر' });
        return;
      }

      const dType = body.discountType === 'FIXED' ? 'FIXED' : 'PERCENT';
      const generatedCode =
        body.code?.trim().toUpperCase().replace(/[^A-Z0-9-_]/g, '') ||
        `WESAL-1X-${crypto.randomInt(1000, 9999)}`;

      const [existing] = await db.select().from(oneTimeDiscounts).where(eq(oneTimeDiscounts.code, generatedCode)).limit(1);
      if (existing) {
        res.status(409).json({ error: 'Discount code already exists', errorAr: 'كود الخصم الاستثنائي موجود مسبقاً' });
        return;
      }

      const [created] = await db
        .insert(oneTimeDiscounts)
        .values({
          code: generatedCode,
          storeId: store.id,
          discountType: dType,
          discountValue: val.toFixed(2),
          maxDiscount: Number(body.maxDiscount || (dType === 'FIXED' ? val : 5000)).toFixed(2),
          reason: String(body.reason || 'خصم استثنائي لمرة واحدة').trim(),
          issuedByUserId: req.authUser!.id,
          issuedByRole: req.authUser!.roleCode,
          status: 'PENDING',
          isLocked: false,
        })
        .returning();

      wsHub.broadcast('discount:updated', { id: created.id, storeId: store.id, status: created.status }, { storeId: store.id });
      res.status(201).json({ discount: created });
    },
  );

  router.get(
    '/admin/one-time-discounts',
    requireAuth,
    requireRole('ADMIN', 'SUPER_ADMIN'),
    async (_req, res) => {
      const rows = await db.select().from(oneTimeDiscounts).orderBy(desc(oneTimeDiscounts.createdAt)).limit(100);
      res.json({ discounts: rows });
    },
  );

  router.post(
    '/admin/one-time-discounts',
    requireAuth,
    requireRole('ADMIN', 'SUPER_ADMIN'),
    async (req: AuthRequest, res) => {
      const body = req.body as {
        storeId?: number | null;
        code?: string;
        discountType?: 'PERCENT' | 'FIXED';
        discountValue?: number;
        maxDiscount?: number;
        reason?: string;
        approveImmediately?: boolean;
      };
      const val = Number(body.discountValue ?? 0);
      if (!Number.isFinite(val) || val <= 0) {
        res.status(400).json({ error: 'Valid positive discount value is required', errorAr: 'يرجى إدخال قيمة خصم صحيحة' });
        return;
      }
      const dType = body.discountType === 'FIXED' ? 'FIXED' : 'PERCENT';
      const generatedCode =
        body.code?.trim().toUpperCase().replace(/[^A-Z0-9-_]/g, '') ||
        `WESAL-1X-${crypto.randomInt(1000, 9999)}`;

      const [existing] = await db.select().from(oneTimeDiscounts).where(eq(oneTimeDiscounts.code, generatedCode)).limit(1);
      if (existing) {
        res.status(409).json({ error: 'Discount code already exists', errorAr: 'كود الخصم الاستثنائي موجود مسبقاً' });
        return;
      }

      const approveNow = body.approveImmediately === true;
      const [created] = await db
        .insert(oneTimeDiscounts)
        .values({
          code: generatedCode,
          storeId: body.storeId ?? null,
          discountType: dType,
          discountValue: val.toFixed(2),
          maxDiscount: Number(body.maxDiscount || (dType === 'FIXED' ? val : 5000)).toFixed(2),
          reason: String(body.reason || 'خصم استثنائي إداري لمرة واحدة').trim(),
          issuedByUserId: req.authUser!.id,
          issuedByRole: req.authUser!.roleCode,
          approvedByUserId: approveNow ? req.authUser!.id : null,
          approvedAt: approveNow ? new Date() : null,
          status: approveNow ? 'APPROVED' : 'PENDING',
          isLocked: false,
        })
        .returning();

      wsHub.broadcast('discount:updated', { id: created.id, storeId: created.storeId, status: created.status });
      res.status(201).json({ discount: created });
    },
  );

  router.post(
    '/one-time-discounts/:id/approve',
    requireAuth,
    requireRole('MERCHANT', 'ADMIN', 'SUPER_ADMIN'),
    async (req: AuthRequest, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid discount ID', errorAr: 'معرف الخصم غير صالح' });
        return;
      }

      const [row] = await db.select().from(oneTimeDiscounts).where(eq(oneTimeDiscounts.id, id)).limit(1);
      if (!row) {
        res.status(404).json({ error: 'One-time discount not found', errorAr: 'طلب الخصم غير موجود' });
        return;
      }

      if (req.authUser!.roleCode === 'MERCHANT') {
        const ownedStore = await resolveScopeForDiscounts(req.authUser!, row.storeId);
        if (!ownedStore || (row.storeId && ownedStore.id !== row.storeId)) {
          res.status(403).json({
            error: 'You can only authorize one-time discounts for your own store',
            errorAr: 'لا يمكنك اعتماد خصم لمتجر لا تملكه',
          });
          return;
        }
      }

      const check = canApproveOneTimeDiscount(row as any, req.authUser!.roleCode);
      if (!check.allowed) {
        res.status(409).json({
          error: check.reason,
          errorAr: check.reasonAr,
        });
        return;
      }

      const updatedRows = await db
        .update(oneTimeDiscounts)
        .set({
          status: 'APPROVED',
          approvedByUserId: req.authUser!.id,
          approvedAt: new Date(),
        })
        .where(
          and(
            eq(oneTimeDiscounts.id, id),
            eq(oneTimeDiscounts.status, 'PENDING'),
            eq(oneTimeDiscounts.isLocked, false),
          ),
        )
        .returning();

      if (!updatedRows[0]) {
        res.status(409).json({
          error: 'Duplicate authorization blocked: this discount was already approved or consumed.',
          errorAr: 'ممنوع التكرار: تم اعتماد هذا الخصم مسبقاً أو استهلاكه بالفعل.',
        });
        return;
      }

      await db.insert(auditLogs).values({
        actorUserId: req.authUser!.id,
        action: 'ONE_TIME_DISCOUNT_APPROVED',
        entityType: 'ONE_TIME_DISCOUNT',
        entityId: String(id),
        metadataJson: { code: updatedRows[0].code, storeId: updatedRows[0].storeId },
        ipAddress: req.ip ?? '',
      });

      wsHub.broadcast(
        'discount:updated',
        { id: updatedRows[0].id, code: updatedRows[0].code, status: 'APPROVED', storeId: updatedRows[0].storeId },
        { storeId: updatedRows[0].storeId },
      );

      res.json({ discount: updatedRows[0] });
    },
  );

  router.post(
    '/one-time-discounts/:id/reject',
    requireAuth,
    requireRole('MERCHANT', 'ADMIN', 'SUPER_ADMIN'),
    async (req: AuthRequest, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid discount ID', errorAr: 'معرف الخصم غير صالح' });
        return;
      }
      const [row] = await db.select().from(oneTimeDiscounts).where(eq(oneTimeDiscounts.id, id)).limit(1);
      if (!row || row.status === 'CONSUMED' || row.isLocked) {
        res.status(409).json({ error: 'Discount cannot be modified after consumption', errorAr: 'لا يمكن رفض خصم تم استهلاكه بالفعل' });
        return;
      }

      const [updated] = await db
        .update(oneTimeDiscounts)
        .set({ status: 'REJECTED', isLocked: true })
        .where(eq(oneTimeDiscounts.id, id))
        .returning();

      wsHub.broadcast('discount:updated', { id, status: 'REJECTED', storeId: updated?.storeId ?? null });
      res.json({ discount: updated });
    },
  );

  // 3. Merchant & Driver Document Re-signing / Re-upload Endpoints
  router.get(
    '/merchant/documents',
    requireAuth,
    requireRole('MERCHANT', 'MERCHANT_STAFF', 'ADMIN', 'SUPER_ADMIN'),
    async (req: AuthRequest, res) => {
      const docs = await db
        .select()
        .from(documents)
        .where(eq(documents.ownerUserId, req.authUser!.id))
        .orderBy(desc(documents.createdAt));
      res.json({ documents: docs });
    },
  );

  router.post(
    '/merchant/documents/:id/resign',
    requireAuth,
    requireRole('MERCHANT', 'MERCHANT_STAFF'),
    async (req: AuthRequest, res) => {
      const docId = Number(req.params.id);
      const body = req.body as { fileUrl?: string; note?: string };
      if (!Number.isInteger(docId) || docId <= 0 || !body.fileUrl?.trim()) {
        res.status(400).json({ error: 'Valid document ID and fileUrl are required', errorAr: 'يرجى إرفاق ملف المستند الموقّع' });
        return;
      }

      const [updated] = await db
        .update(documents)
        .set({
          fileUrl: body.fileUrl.trim(),
          status: 'PENDING',
          resignReason: body.note?.trim() || '',
        })
        .where(and(eq(documents.id, docId), eq(documents.ownerUserId, req.authUser!.id)))
        .returning();

      if (!updated) {
        res.status(404).json({ error: 'Document not found', errorAr: 'المستند غير موجود' });
        return;
      }

      wsHub.broadcast('kyc:updated', { docId: updated.id, entityType: updated.entityType, status: 'PENDING' });
      res.json({ document: updated });
    },
  );

  router.post(
    '/driver/documents/:id/resign',
    requireAuth,
    requireRole('DRIVER'),
    async (req: AuthRequest, res) => {
      const docId = Number(req.params.id);
      const body = req.body as { fileUrl?: string; note?: string };
      if (!Number.isInteger(docId) || docId <= 0 || !body.fileUrl?.trim()) {
        res.status(400).json({ error: 'Valid document ID and fileUrl are required', errorAr: 'يرجى إرفاق صورة المستند الموقّع' });
        return;
      }

      const [updated] = await db
        .update(documents)
        .set({
          fileUrl: body.fileUrl.trim(),
          status: 'PENDING',
          resignReason: body.note?.trim() || '',
        })
        .where(and(eq(documents.id, docId), eq(documents.ownerUserId, req.authUser!.id)))
        .returning();

      if (!updated) {
        res.status(404).json({ error: 'Document not found', errorAr: 'المستند غير موجود' });
        return;
      }

      const adminRoleRows = await db.select().from(roles).where(inArray(roles.code, ['ADMIN', 'SUPER_ADMIN']));
      if (adminRoleRows.length > 0) {
        const admins = await db
          .select({ id: users.id })
          .from(users)
          .where(inArray(users.roleId, adminRoleRows.map((r) => r.id)));
        for (const a of admins) {
          await db.insert(notifications).values({
            userId: a.id,
            titleAr: `إعادة توقيع مستند #${updated.id}`,
            titleEn: `Resigned Document #${updated.id}`,
            bodyAr: `قام المندوب بإعادة رفع وتوقيع المستند (${updated.docType}) للمراجعة.`,
            bodyEn: `Driver submitted updated signature for document (${updated.docType}).`,
            type: 'KYC',
          });
        }
      }

      wsHub.broadcast('kyc:updated', { docId: updated.id, entityType: 'DRIVER', status: 'PENDING' });
      res.json({ document: updated });
    },
  );
}
