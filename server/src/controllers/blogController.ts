import { Request, Response } from 'express';
import { hasScope } from '../services/adminScopes.js';
import crypto from 'crypto';
import OpenAI from 'openai';
import { query, queryOne, execute, normalizeRow, normalizeRows, buildUpdate, buildInsert } from '../config/db.js';
import { cleanString, cleanBoolean, cleanStringArray, parsePagination } from '../utils/validate.js';

const normalizeBlog = (row: any) => normalizeRow(row, ['published']);

// Allowlisted, type-checked blog fields — raw bodies never reach the DB.
const sanitizeBlog = (body: any): Record<string, any> | null => {
    if (!body || typeof body !== 'object') return null;
    const out: Record<string, any> = {};
    const stringFields: Array<[string, number]> = [
        ['title', 200], ['content', 50000], ['author', 120], ['image_url', 1000]
    ];
    for (const [field, max] of stringFields) {
        if (body[field] !== undefined) {
            const value = cleanString(body[field], max, false);
            if (value === null) return null;
            out[field] = value;
        }
    }
    if (body.tags !== undefined) {
        const tags = cleanStringArray(body.tags, 20, 50);
        if (tags === null) return null;
        out.tags = tags;
    }
    if (body.published !== undefined) {
        const published = cleanBoolean(body.published);
        if (published === null) return null;
        out.published = published;
    }
    return out;
};

// @desc    Get all published blogs (public) or all blogs (admin)
export const getBlogs = async (req: Request, res: Response) => {
    try {
        const { show_hidden } = req.query;
        const where = (show_hidden === 'true' && hasScope(req.scopes, 'catalogue'))
            ? '' : 'WHERE published = 1';
        const { limit, offset } = parsePagination(req);
        const blogs = await query(
            `SELECT * FROM blogs ${where} ORDER BY created_at DESC LIMIT ${limit} OFFSET ${offset}`
        );
        res.status(200).json({ blogs: normalizeRows(blogs, ['published']) });
    } catch (error: any) {
        console.error('Get blogs error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

// @desc    Get a single blog by ID
export const getBlogById = async (req: Request, res: Response) => {
    try {
        const blog = await queryOne('SELECT * FROM blogs WHERE id = ? LIMIT 1', [req.params.id]);
        if (!blog || (!blog.published && !hasScope(req.scopes, 'catalogue'))) {
            return res.status(404).json({ error: 'Blog post not found' });
        }
        res.status(200).json({ blog: normalizeBlog(blog) });
    } catch (error: any) {
        console.error('Get blog error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

// @desc    Create a new blog post (admin only)
export const createBlog = async (req: Request, res: Response) => {
    try {
        const blogData = sanitizeBlog(req.body);
        if (!blogData || !blogData.title) {
            return res.status(400).json({ error: 'Invalid blog data (title is required)' });
        }
        if (blogData.published === undefined) blogData.published = true;
        blogData.id = crypto.randomUUID();

        const { sql, params } = buildInsert('blogs', blogData);
        await execute(sql, params);
        const newBlog = await queryOne('SELECT * FROM blogs WHERE id = ?', [blogData.id]);
        res.status(201).json({ blog: normalizeBlog(newBlog), message: 'Blog post created successfully' });
    } catch (error: any) {
        console.error('Create blog error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

// @desc    Update a blog post (admin only)
export const updateBlog = async (req: Request, res: Response) => {
    try {
        const updates = sanitizeBlog(req.body);
        if (!updates || Object.keys(updates).length === 0) {
            return res.status(400).json({ error: 'No valid fields to update' });
        }
        const { clause, params } = buildUpdate(updates);
        await execute(`UPDATE blogs SET ${clause} WHERE id = ?`, [...params, req.params.id]);
        const updated = await queryOne('SELECT * FROM blogs WHERE id = ?', [req.params.id]);
        if (!updated) return res.status(404).json({ error: 'Blog post not found' });
        res.status(200).json({ blog: normalizeBlog(updated), message: 'Blog post updated successfully' });
    } catch (error: any) {
        console.error('Update blog error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

// @desc    Delete a blog post (admin only)
export const deleteBlog = async (req: Request, res: Response) => {
    try {
        await execute('DELETE FROM blogs WHERE id = ?', [req.params.id]);
        res.status(200).json({ message: 'Blog post deleted successfully' });
    } catch (error: any) {
        console.error('Delete blog error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

// @desc    Generate a blog post using AI (admin only)
export const generateAIBlog = async (req: Request, res: Response) => {
    try {
        const topic = cleanString(req.body?.topic, 200);

        if (!topic) {
            return res.status(400).json({ error: 'Topic is required (max 200 characters)' });
        }

        const apiKey = process.env.OPENAI_API_KEY || '';

        if (!apiKey || apiKey === 'your_openai_api_key_here') {
            return res.status(503).json({
                error: 'AI blog generation is not configured (OPENAI_API_KEY missing on the server)'
            });
        }

        const openai = new OpenAI({ apiKey });

        const prompt = `
You are an expert travel blogger for Dream Voyager, a luxury travel agency.
Generate a comprehensive, engaging, and SEO-friendly travel blog post about the following topic: "${topic}"

Your response MUST be a valid JSON object with the following structure:
{
    "title": "A catchy, SEO-friendly title for the blog post",
    "content": "The full blog post content formatted as simple, plain text paragraphs separated by newlines. DO NOT use any Markdown formatting like **, ##, or bullet points. Just use standard text and line breaks.",
    "tags": ["travel", "luxury", "relevant-tag-1", "relevant-tag-2"],
    "imageKeyword": "A short search term (1-3 words) that would find a good cover image for this post on Unsplash (e.g., 'paris eiffel tower')"
}

Ensure the response is strict JSON. Do not include markdown code block wrappers (like \`\`\`json) around the response.
`;

        const completion = await openai.chat.completions.create({
            messages: [{ role: "system", content: prompt }],
            model: "gpt-3.5-turbo",
            temperature: 0.7,
            response_format: { type: "json_object" }
        });

        const text = completion.choices[0].message.content;
        
        if (!text) {
            throw new Error('Failed to generate content');
        }

        const generatedData = JSON.parse(text);
        
        let imageUrl = '';
        try {
            const imageResponse = await openai.images.generate({
                model: "dall-e-3",
                prompt: `A highly realistic, beautiful, wide-aspect photography shot of ${generatedData.imageKeyword || topic}. High quality travel photography style, 4k.`,
                n: 1,
                size: "1024x1024",
            });
            imageUrl = imageResponse.data?.[0]?.url || '';
        } catch (imgError) {
            console.error('DALL-E image generation error:', imgError);
            // Fallback if DALL-E fails
            imageUrl = 'https://images.unsplash.com/photo-1488646953014-85cb44e25828?auto=format&fit=crop&q=80';
        }

        generatedData.image_url = imageUrl;

        res.status(200).json({ blog: generatedData });

    } catch (error: any) {
        console.error('AI Blog Generation error:', error);
        res.status(500).json({ error: 'Failed to generate blog post' });
    }
};
