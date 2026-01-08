export const APP_NAME = 'Dole API';
export const API_VERSION = '1.0.0';
export const API_PREFIX = 'api';

export const JWT_STRATEGY = 'jwt';
export const IS_PUBLIC_KEY = 'isPublic';
export const ROLES_KEY = 'roles';

export enum UserRole {
    ADMIN = 'admin',
    USER = 'user',
}

export enum WebSocketEvents {
    CONNECTION = 'connection',
    DISCONNECT = 'disconnect',
    MESSAGE = 'message',
    BROADCAST = 'broadcast',
    JOIN_ROOM = 'join_room',
    LEAVE_ROOM = 'leave_room',
    ERROR = 'error',
}

export const DEFAULT_PAGE_SIZE = 10;
export const MAX_PAGE_SIZE = 100;
