// @ts-ignore core.js dùng chung với server/local.mjs
import { handle } from './core.js';

// deno-lint-ignore no-explicit-any
const D = (globalThis as any).Deno;
D.serve((req: Request) => handle(req, { SHOP_KEY: D.env.get('CHECKSKIN_KEY'), ALLOWED_ORIGINS: D.env.get('CHECKSKIN_ORIGINS') }));
