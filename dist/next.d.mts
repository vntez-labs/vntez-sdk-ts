import { VntezUser } from './index.mjs';

interface VntezAuthHandlerConfig {
    clientId: string;
    clientSecret?: string;
    iamUrl?: string;
    sessionSecret: string;
    /** Base path where the catch-all route is mounted. Default: '/api/auth' */
    basePath?: string;
    /** Default path to redirect after login. Default: '/' */
    defaultRedirect?: string;
    /** Default path to redirect after IAM SSO logout. Default: '/login' */
    postLogoutPath?: string;
    /** Cookie name prefix. Default: 'vntez' */
    cookiePrefix?: string;
}
interface ResolvedSession {
    user: VntezUser;
    accessToken: string;
    refreshed: boolean;
    setCookieHeader?: string;
}

declare function createAuthHandler(config: VntezAuthHandlerConfig): {
    GET: (request: Request) => Promise<Response>;
    POST: (request: Request) => Promise<Response>;
    getSession: (request: Request) => Promise<ResolvedSession | null>;
    requireAuth: (request: Request) => Promise<{
        authorized: false;
        status: 401;
        error: string;
    } | {
        user: VntezUser;
        accessToken: string;
        refreshed: boolean;
        setCookieHeader?: string;
        authorized: true;
        status?: undefined;
        error?: undefined;
    }>;
    requirePermission: (request: Request, permission: string) => Promise<{
        authorized: false;
        status: 401;
        error: string;
    } | {
        user: VntezUser;
        accessToken: string;
        refreshed: boolean;
        setCookieHeader?: string;
        authorized: true;
        status?: undefined;
        error?: undefined;
    } | {
        authorized: false;
        status: 403;
        error: string;
    }>;
    requireRole: (request: Request, role: string) => Promise<{
        authorized: false;
        status: 401;
        error: string;
    } | {
        user: VntezUser;
        accessToken: string;
        refreshed: boolean;
        setCookieHeader?: string;
        authorized: true;
        status?: undefined;
        error?: undefined;
    } | {
        authorized: false;
        status: 403;
        error: string;
    }>;
};
/** @deprecated Use createAuthHandler. Kept as a compatibility alias. */
declare const createVntezAuthHandler: typeof createAuthHandler;

export { createAuthHandler, createVntezAuthHandler };
export type { ResolvedSession, VntezAuthHandlerConfig };
