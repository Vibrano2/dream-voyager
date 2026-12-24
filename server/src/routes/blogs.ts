import express from 'express';
import {
    getBlogs,
    getBlogById,
    createBlog,
    updateBlog,
    deleteBlog,
    generateAIBlog
} from '../controllers/blogController.js';
import { requireAuth, requireScope, optionalAuth } from '../middleware/auth.js';

const router = express.Router();

// Public routes
router.get('/', optionalAuth, getBlogs);
router.get('/:id', optionalAuth, getBlogById);

// Admin routes
router.post('/generate', requireAuth, requireScope('catalogue'), generateAIBlog);
router.post('/', requireAuth, requireScope('catalogue'), createBlog);
router.put('/:id', requireAuth, requireScope('catalogue'), updateBlog);
router.delete('/:id', requireAuth, requireScope('catalogue'), deleteBlog);

export default router;
