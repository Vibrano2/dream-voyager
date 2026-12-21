import express from 'express';
import {
    getBlogs,
    getBlogById,
    createBlog,
    updateBlog,
    deleteBlog,
    generateAIBlog
} from '../controllers/blogController.js';
import { requireAuth, requireRole, optionalAuth } from '../middleware/auth.js';

const router = express.Router();

// Public routes
router.get('/', optionalAuth, getBlogs);
router.get('/:id', optionalAuth, getBlogById);

// Admin routes
router.post('/generate', requireAuth, requireRole(['admin']), generateAIBlog);
router.post('/', requireAuth, requireRole(['admin']), createBlog);
router.put('/:id', requireAuth, requireRole(['admin']), updateBlog);
router.delete('/:id', requireAuth, requireRole(['admin']), deleteBlog);

export default router;
