import { DurableObject } from 'cloudflare:workers';
import { createRemoteJWKSet, jwtVerify } from 'jose';

const JSON_HEADERS = { 'Cache-Control': 'private, no-store' };

function json(data, status = 200) {
    return Response.json(data, { status, headers: JSON_HEADERS });
}

function validName(name) {
    return typeof name === 'string' && name.trim().length > 0 && name.length <= 500;
}

function validItem(item, checkName = validName) {
    if (!item || !checkName(item.name) || !Number.isSafeInteger(item.target) || item.target < 1) {
        return false;
    }
    const { lastSeen } = item;
    if (typeof lastSeen !== 'string' || !/^\d{4,}-\d{2}-\d{2}$/.test(lastSeen)) return false;
    const date = new Date(lastSeen);
    return Number.isFinite(date.getTime()) && date.toISOString().split('T')[0] === lastSeen;
}

function validId(id) {
    return typeof id === 'string' && id.length > 0 && id.length <= 100;
}

function itemFields({ name, target, lastSeen }) {
    return { name, target, lastSeen };
}

function readBackup(backup) {
    if (!Array.isArray(backup?.categories)) return null;

    const categories = [];
    const categoryIds = new Set();
    const backupName = name => typeof name === 'string' && name.length > 0;
    for (const category of backup.categories) {
        if (!validId(category?.id) || categoryIds.has(category.id) ||
            !backupName(category.name) || !Array.isArray(category.items)) return null;

        const items = [];
        const itemIds = new Set();
        for (const item of category.items) {
            if (!validId(item?.id) || itemIds.has(item.id) || !validItem(item, backupName)) return null;
            items.push({ id: item.id, ...itemFields(item) });
            itemIds.add(item.id);
        }
        categories.push({ id: category.id, name: category.name, items });
        categoryIds.add(category.id);
    }

    const activeCategoryId = categoryIds.has(backup.activeCategoryId)
        ? backup.activeCategoryId : categories[0]?.id ?? null;
    return { categories, activeCategoryId };
}

function applyChange(state, change) {
    if (!change || typeof change !== 'object') return 400;
    const { action, categoryId, itemId, item, name } = change;
    if (!validId(categoryId)) return 400;

    const category = state.categories.find(entry => entry.id === categoryId);
    if (action === 'addCategory') {
        if (!validName(name)) return 400;
        if (!category) {
            state.categories.push({ id: categoryId, name, items: [] });
            state.activeCategoryId ??= categoryId;
        }
        return 200;
    }
    if (!category) return action === 'deleteCategory' ? 200 : 404;
    switch (action) {
        case 'updateCategory':
            if (!validName(name)) return 400;
            category.name = name;
            return 200;
        case 'deleteCategory':
            state.categories = state.categories.filter(entry => entry.id !== categoryId);
            if (state.activeCategoryId === categoryId) {
                state.activeCategoryId = state.categories[0]?.id ?? null;
            }
            return 200;
        case 'setActiveCategory':
            state.activeCategoryId = categoryId;
            return 200;
    }

    if (!validId(itemId)) return 400;
    const existing = category.items.find(entry => entry.id === itemId);
    switch (action) {
        case 'addItem':
        case 'updateItem':
            if (!validItem(item)) return 400;
            if (action === 'updateItem' && !existing) return 404;
            if (action === 'addItem' && existing) return 200;
            const fields = itemFields(item);
            if (existing) Object.assign(existing, fields);
            else category.items.push({ id: itemId, ...fields });
            return 200;
        case 'deleteItem':
            category.items = category.items.filter(entry => entry.id !== itemId);
            return 200;
        default:
            return 400;
    }
}

export class UserData extends DurableObject {
    async fetch(request) {
        const storage = this.ctx.storage.kv;
        if (request.method === 'GET') {
            return json(storage.get('state') ?? { categories: [], activeCategoryId: null });
        }

        const change = await request.json().catch(() => null);
        return this.ctx.storage.transactionSync(() => {
            const state = storage.get('state') ?? { categories: [], activeCategoryId: null };
            if (change?.action === 'import') {
                if (state.categories.length > 0) return json({ error: 'Import requires an empty account.' }, 409);
                const imported = readBackup(change.state);
                if (!imported) return json({ error: 'Invalid How Long Since backup.' }, 400);
                storage.put('state', imported);
                return json(imported);
            }
            const status = applyChange(state, change);
            if (status !== 200) return json({ error: 'The requested change could not be applied.' }, status);
            storage.put('state', state);
            return json(state);
        });
    }
}

let signingKeys;
let signingKeyIssuer;

export default {
    async fetch(request, env) {
        const url = new URL(request.url);
        if (url.pathname !== '/api/state') return json({ error: 'Not found.' }, 404);
        const token = request.headers.get('Cf-Access-Jwt-Assertion');
        if (!token) return json({ error: 'Sign in to access your data.' }, 401);
        if (!env.ACCESS_ISSUER || !env.ACCESS_AUDIENCE) {
            return json({ error: 'Cloudflare Access is not configured for the data API.' }, 503);
        }

        let email;
        try {
            const issuer = new URL(env.ACCESS_ISSUER).origin;
            if (signingKeyIssuer !== issuer) {
                signingKeys = createRemoteJWKSet(new URL('/cdn-cgi/access/certs', issuer));
                signingKeyIssuer = issuer;
            }
            const { payload } = await jwtVerify(token, signingKeys, {
                issuer,
                audience: env.ACCESS_AUDIENCE,
                algorithms: ['RS256'],
                requiredClaims: ['exp', 'email', 'type'],
            });
            if (payload.type === 'app' && typeof payload.email === 'string') {
                email = payload.email.trim().toLowerCase();
            }
        } catch {
            return json({ error: 'Sign in again to access your data.' }, 401);
        }
        if (!email) return json({ error: 'An authenticated email is required.' }, 403);

        if (request.method !== 'GET' && request.method !== 'POST') {
            return new Response(null, { status: 405, headers: { ...JSON_HEADERS, Allow: 'GET, POST' } });
        }
        if (request.method === 'POST' &&
            (request.headers.get('Origin') !== url.origin ||
             request.headers.get('Content-Type')?.split(';')[0].trim() !== 'application/json')) {
            return json({ error: 'A same-origin JSON request is required.' }, 403);
        }
        return env.USER_DATA.getByName(email).fetch(request);
    },
};
