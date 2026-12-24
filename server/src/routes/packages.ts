import express from 'express';
import { requireAuth, requireScope, optionalAuth } from '../middleware/auth.js';
import {
    getPackages,
    getPackageById,
    createPackage,
    updatePackage,
    deletePackage
} from '../controllers/packageController.js';

const router = express.Router();

router.get('/', optionalAuth, getPackages);
router.get('/:id', optionalAuth, getPackageById);

// Admin Routes
router.post('/', requireAuth, requireScope('catalogue'), createPackage);
router.put('/:id', requireAuth, requireScope('catalogue'), updatePackage);
router.delete('/:id', requireAuth, requireScope('catalogue'), deletePackage);

export default router;
