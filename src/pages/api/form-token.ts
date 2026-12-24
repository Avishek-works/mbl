import type { APIRoute } from 'astro';
import { json, limitVisitor, methodNotAllowed } from '../../lib/api';
import { createFormToken } from '../../lib/forms/server';

export const prerender = false;

export const GET: APIRoute = async (context) => (await limitVisitor('token', context)) ?? json(200, { token: createFormToken() });

export const HEAD = GET;
export const ALL = methodNotAllowed('GET, HEAD');
