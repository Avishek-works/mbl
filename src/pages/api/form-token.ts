import type { APIRoute } from 'astro';
import { createFormToken } from '../../lib/forms/server';

export const prerender = false;

export const GET: APIRoute = () =>
  new Response(JSON.stringify({ token: createFormToken() }), {
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
