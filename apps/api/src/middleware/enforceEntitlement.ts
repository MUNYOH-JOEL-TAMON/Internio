import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { ERROR_CODES, type ProductModuleCode } from '@internio/shared';
import { AppError } from '../common/AppError.js';
import {
  evaluateModuleEntitlement,
  type EntitlementOptions,
} from '../modules/subscriptions/subscriptions.service.js';

export function enforceEntitlement(
  productCode: ProductModuleCode,
  options: EntitlementOptions = {},
): RequestHandler {
  return async (req: Request, _res: Response, next: NextFunction) => {
    try {
      if (!req.tenant) {
        throw new AppError('Tenant context missing', 403, ERROR_CODES.TENANT_SCOPE_VIOLATION);
      }

      await evaluateModuleEntitlement(req.tenant.companyId, productCode, options);
      next();
    } catch (error) {
      next(error);
    }
  };
}
