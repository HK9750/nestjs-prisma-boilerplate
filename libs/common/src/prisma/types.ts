// Re-export Prisma types that don't conflict with app constants
export {
    EventType,
    NotificationChannel,
    NotificationPriority,
    NotificationStatus,
    // Models
    type User,
    type NotificationEvent,
    type UserPreference,
    type NotificationTemplate,
    type NotificationLog,
    type DeadLetterMessage,
} from './generated/client';
