import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';

import { type AuthenticatedRequest } from '@src/api/middleware/auth.js';
import { validate } from '@src/api/middleware/validate.js';
import { createCategoryRequest, updateCategoryRequest } from '@src/schemas/index.js';
import {
  createCategory,
  deleteCategory,
  getCategories,
  getCategoryById,
  updateCategory,
} from '@src/services/category.service.js';

const categoryIdParams = z.object({
  id: z.string().uuid(),
});

const emptyQuery = z.object({});

const categoriesRouter = Router();

categoriesRouter.post(
  '/',
  validate(createCategoryRequest, 'body'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { userId } = req as AuthenticatedRequest;
      const category = await createCategory({
        data: createCategoryRequest.parse(req.body),
        userId,
      });
      res.json({ data: category });
    } catch (error) {
      next(error);
    }
  },
);

categoriesRouter.get('/', validate(emptyQuery, 'query'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { userId } = req as AuthenticatedRequest;
    const tree = await getCategories({ userId });
    res.json({ data: tree });
  } catch (error) {
    next(error);
  }
});

categoriesRouter.get(
  '/:id',
  validate(categoryIdParams, 'params'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { userId } = req as AuthenticatedRequest;
      const { id } = categoryIdParams.parse(req.params);
      const category = await getCategoryById({
        categoryId: id,
        userId,
      });
      res.json({ data: category });
    } catch (error) {
      next(error);
    }
  },
);

categoriesRouter.patch(
  '/:id',
  validate(categoryIdParams, 'params'),
  validate(updateCategoryRequest, 'body'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { userId } = req as AuthenticatedRequest;
      const { id } = categoryIdParams.parse(req.params);
      const category = await updateCategory({
        categoryId: id,
        data: updateCategoryRequest.parse(req.body),
        userId,
      });
      res.json({ data: category });
    } catch (error) {
      next(error);
    }
  },
);

categoriesRouter.delete(
  '/:id',
  validate(categoryIdParams, 'params'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { userId } = req as AuthenticatedRequest;
      const { id } = categoryIdParams.parse(req.params);
      await deleteCategory({ categoryId: id, userId });
      res.json({ data: { deleted: true } });
    } catch (error) {
      next(error);
    }
  },
);

export { categoriesRouter };
